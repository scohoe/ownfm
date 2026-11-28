import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { openDb, type Db } from "./db.js";
import { ConnectionService } from "./connections/service.js";
import { StationService } from "./stations/service.js";
import { UserService } from "./services/users.js";
import { SettingsService } from "./services/settings.js";
import { LoginRateLimiter } from "./services/loginRateLimit.js";
import { Scheduler } from "./stations/scheduler.js";
import { createConnector } from "./connectors/index.js";
import type { Connection, Station } from "./connectors/types.js";
import { authPreHandler, issueToken, openMode, requireAdmin } from "./auth.js";
import {
  CreateConnectionSchema,
  PatchConnectionSchema,
} from "./stations/schema.js";
import {
  CreateStationSchema,
  PatchStationSchema,
  parseRules as parseStationRules,
} from "./stations/schema.js";
import {
  BroadcastService,
  assignBroadcastSlugs,
  isBroadcast,
  slugify,
} from "./broadcast/service.js";
import { registerRest } from "./rest/routes.js";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { resolve } from "node:path";
import { z } from "zod";
import os from "node:os";
import { APP_VERSION } from "./version.js";

function publicConnection(connection: Connection) {
  const { auth, ...safe } = connection;
  return { ...safe, auth: {}, authConfigured: Object.keys(auth).length > 0 };
}

export interface AppOptions {
  db?: Db;
  dbPath?: string;
  connectorFactory?: (c: Connection) => ReturnType<typeof createConnector>;
  playlistDir?: string;
  cacheTracks?: boolean;
  loginRateLimiter?: LoginRateLimiter;
}

export function buildApp(opts: AppOptions = {}): FastifyInstance {
  const db = opts.db ?? openDb(opts.dbPath ?? ":memory:");
  const connections = new ConnectionService(db);
  const stations = new StationService(db);
  const stationSlug = (station: Station): string =>
    assignBroadcastSlugs(stations.list()).get(station.id) ??
    slugify(station.name, station.id);
  const users = new UserService(db);
  const settings = new SettingsService(db);
  // seed an admin account from env on first run (when password auth is enabled)
  try {
    users.seedFromEnv(config.adminUser, config.adminPassword);
  } catch {}
  const connectorFactory = opts.connectorFactory ?? createConnector;
  const scheduler = new Scheduler(db, connections, connectorFactory);
  const broadcast = new BroadcastService(
    stations,
    scheduler,
    opts.playlistDir,
    undefined,
    opts.cacheTracks,
    () => settings.get("stream"),
  );

  const loginRateLimiter =
    opts.loginRateLimiter ??
    new LoginRateLimiter({
      maxAttempts: config.loginRateLimitMaxAttempts,
      windowMs: config.loginRateLimitWindowSec * 1000,
    });

  const app = Fastify({ logger: false, trustProxy: config.trustProxy });
  (app as any).broadcast = broadcast;
  app.register(cors, { origin: true });

  // health
  app.get("/healthz", async () => ({
    ok: true,
    openMode: openMode(),
    version: APP_VERSION,
  }));

  // lightweight resource monitor endpoints
  function resourceMetrics() {
    const mem = process.memoryUsage();
    const load = os.loadavg();
    const cpus = os.cpus();
    const stationList = stations.list();
    return {
      ok: true,
      openMode: openMode(),
      uptimeSec: Math.round(process.uptime()),
      memory: {
        rss: mem.rss,
        heapUsed: mem.heapUsed,
        heapTotal: mem.heapTotal,
        external: mem.external,
      },
      cpu: {
        load1: load[0] ?? 0,
        load5: load[1] ?? 0,
        load15: load[2] ?? 0,
        cores: cpus.length || 1,
      },
      app: {
        stations: stationList.length,
        activeStations: stationList.filter((s: any) => s.active !== false)
          .length,
        connections: connections.list().length,
      },
      timestamp: new Date().toISOString(),
    };
  }
  // endpoints registered after `guard` is declared (see below)

  // auth
  app.post("/api/auth/login", async (req, reply) => {
    if (openMode() && users.list().length === 0) {
      const token = await issueToken("dev");
      return { token, openMode: true };
    }
    const body = z
      .object({
        username: z.string().min(1).max(254),
        password: z.string().min(1).max(1024),
      })
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "bad body" });
    const limitKey = LoginRateLimiter.key(req.ip, body.data.username);
    const retryAfter = loginRateLimiter.retryAfter(limitKey);
    if (retryAfter > 0) {
      reply.header("Retry-After", String(retryAfter));
      return reply.code(429).send({ error: "too many login attempts" });
    }
    // try user accounts first
    const u = users.authenticate(body.data.username, body.data.password);
    if (u) {
      loginRateLimiter.reset(limitKey);
      const token = await issueToken(u.username, u.role);
      return {
        token,
        openMode: false,
        user: { username: u.username, role: u.role },
      };
    }
    // legacy env admin fallback
    if (
      body.data.username === config.adminUser &&
      body.data.password === config.adminPassword
    ) {
      if (config.adminPassword) {
        loginRateLimiter.reset(limitKey);
        const token = await issueToken(body.data.username);
        return { token, openMode: false };
      }
    }
    loginRateLimiter.recordFailure(limitKey);
    return reply.code(401).send({ error: "invalid credentials" });
  });

  // protected scope
  const guard = { preHandler: authPreHandler };
  const adminGuard = { preHandler: requireAdmin() };

  for (const p of [
    "/api/metrics",
    "/api/resource-usage",
    "/api/resources",
    "/api/status",
    "/api/resource",
    "/api/usage",
    "/api/monitor",
    "/api/resource-monitor",
  ]) {
    app.get(p, guard, async () => resourceMetrics());
  }

  // connections
  app.get("/api/connections", guard, async () =>
    connections.list().map(publicConnection),
  );
  app.get("/api/connections/:id", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = connections.get(id);
    if (!c) return reply.code(404).send({ error: "not found" });
    return publicConnection(c);
  });
  app.post("/api/connections", adminGuard, async (req, reply) => {
    const parsed = CreateConnectionSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.code(400).send({ error: parsed.error.flatten() });
    const c = connections.create(parsed.data);
    return reply.code(201).send(publicConnection(c));
  });
  app.patch("/api/connections/:id", adminGuard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = PatchConnectionSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.code(400).send({ error: parsed.error.flatten() });
    const c = connections.patch(id, parsed.data);
    if (!c) return reply.code(404).send({ error: "not found" });
    return publicConnection(c);
  });
  app.delete("/api/connections/:id", adminGuard, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!connections.delete(id))
      return reply.code(404).send({ error: "not found" });
    return reply.code(204).send();
  });
  app.post("/api/connections/:id/test", adminGuard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = connections.get(id);
    if (!c) return reply.code(404).send({ error: "not found" });
    const connector = connectorFactory(c);
    const res = await connector.test();
    return res;
  });
  app.get("/api/connections/:id/meta", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = connections.get(id);
    if (!c) return reply.code(404).send({ error: "not found" });
    const connector = connectorFactory(c);
    const meta = await connector.getLibraryMeta();
    connections.touchSync(id);
    return meta;
  });

  // stations
  app.get("/api/stations", guard, async (req) => {
    const base = stations.list();
    const q = (req.query as any) ?? {};
    const wantRes = String(q.resources ?? q.resource ?? "").toLowerCase();
    if (!wantRes || wantRes === "0" || wantRes === "false" || wantRes === "no")
      return base;
    return Promise.all(
      base.map(async (s) => {
        try {
          const pool = await scheduler.getPool(s);
          return { ...s, poolSize: pool.length };
        } catch {
          return { ...s, poolSize: null };
        }
      }),
    );
  });
  app.get("/api/stations/:id", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    return s;
  });
  app.post("/api/stations", guard, async (req, reply) => {
    const parsed = CreateStationSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.code(400).send({ error: parsed.error.flatten() });
    const s = stations.create({
      ...parsed.data,
      rules: parseStationRules(parsed.data.rules),
      artwork: parsed.data.artwork ?? null,
    });
    if (s.active && isBroadcast(s)) {
      broadcast
        .regenerate(s)
        .catch((e) => console.warn("[broadcast] regenerate failed:", e));
    }
    return reply.code(201).send(s);
  });
  app.patch("/api/stations/:id", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = PatchStationSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.code(400).send({ error: parsed.error.flatten() });
    const patchData = { ...parsed.data };
    if (patchData.rules) patchData.rules = parseStationRules(patchData.rules);
    scheduler.invalidatePool(id);
    const updated = stations.patch(id, patchData);
    if (!updated) return reply.code(404).send({ error: "not found" });
    if (updated.active && isBroadcast(updated)) {
      broadcast
        .regenerate(updated)
        .catch((e) => console.warn("[broadcast] regenerate failed:", e));
    } else {
      broadcast.regenerateAll().catch(() => {});
    }
    return updated;
  });
  app.delete("/api/stations/:id", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = stations.get(id);
    scheduler.invalidatePool(id);
    if (!stations.delete(id))
      return reply.code(404).send({ error: "not found" });
    if (existing && isBroadcast(existing)) {
      broadcast.regenerateAll().catch(() => {});
    }
    return reply.code(204).send();
  });

  app.post("/api/stations/:id/resolve", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    const pool = await scheduler.getPool(s, true);
    const info = scheduler.poolInfo(s, pool);
    return { ...info, sample: pool.slice(0, 10) };
  });
  // lightweight station resource usage (GET)
  app.get("/api/stations/:id/resources", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    const pool = await scheduler.getPool(s);
    const info = scheduler.poolInfo(s, pool);
    return { stationId: s.id, name: s.name, ...info };
  });
  app.get("/api/stations/:id/resource-usage", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    const pool = await scheduler.getPool(s);
    const info = scheduler.poolInfo(s, pool);
    return { stationId: s.id, name: s.name, ...info };
  });

  app.post("/api/stations/preview", guard, async (req, reply) => {
    const body = z
      .object({
        rules: z.any(),
        connectionId: z.string().optional(),
        connectionIds: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: body.error.flatten() });
    let rules;
    try {
      rules = parseStationRules(body.data.rules);
    } catch (e: any) {
      return reply.code(400).send({ error: e?.message || "invalid rules" });
    }
    const ids =
      body.data.connectionIds ??
      (body.data.connectionId ? [body.data.connectionId] : undefined);
    const pool = await scheduler.resolveRules(rules, ids);
    const info = scheduler.previewInfo(rules, pool);
    return { ...info, sample: pool.slice(0, 10) };
  });
  app.get("/api/stations/presets", guard, async () => {
    const { STATION_PRESETS } = await import("./stations/presets.js");
    return STATION_PRESETS;
  });
  app.get("/api/presets", guard, async () => {
    const { STATION_PRESETS } = await import("./stations/presets.js");
    return STATION_PRESETS;
  });

  app.post("/api/stations/from-preset", guard, async (req, reply) => {
    const body = z
      .object({
        presetId: z.string().min(1),
        name: z.string().min(1).max(120).optional(),
        mode: z.enum(["broadcast", "personal", "both"]).optional(),
        description: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: body.error.flatten() });
    const { getPreset } = await import("./stations/presets.js");
    const preset = getPreset(body.data.presetId);
    if (!preset) return reply.code(404).send({ error: "preset not found" });
    const s = stations.create({
      name: body.data.name ?? preset.name,
      mode: body.data.mode ?? "both",
      description: body.data.description ?? preset.description,
      artwork: null,
      rules: parseStationRules(preset.rules),
      active: true,
    });
    if (s.active && isBroadcast(s)) {
      broadcast
        .regenerate(s)
        .catch((e) => console.warn("[broadcast] regenerate failed:", e));
    }
    return reply.code(201).send(s);
  });

  app.get("/api/stations/:id/personal", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    const q = z
      .object({ n: z.coerce.number().int().min(1).max(50).default(10) })
      .safeParse(req.query);
    const n = q.success ? q.data.n : 10;
    const listener = ((req as any).auth?.user as string | undefined) ?? "anon";
    const tracks = await scheduler.next(s, listener, n);
    return { station: s.id, listener, tracks };
  });

  app.get("/api/stations/:id/stream", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    if (!isBroadcast(s))
      return reply
        .code(400)
        .send({ error: "station is not a broadcast station" });
    if (!s.active)
      return reply.code(400).send({ error: "station is inactive" });
    const slug = stationSlug(s);
    return {
      url: tuneInUrl(slug),
      liveUrl: `/api/stations/${id}/stream/live`,
      mount: `/${slug}.mp3`,
      slug,
    };
  });

  // settings (admin only)
  app.get("/api/settings", adminGuard, async () => settings.getAll());
  app.patch("/api/settings", adminGuard, async (req, reply) => {
    const body = z
      .object({
        stream: z
          .object({
            bitrateKbps: z.number().int().min(32).max(320).optional(),
            sampleRate: z
              .number()
              .int()
              .refine(
                (v) => [22050, 32000, 44100, 48000].includes(v),
                "unsupported sample rate",
              )
              .optional(),
            channels: z.union([z.literal(1), z.literal(2)]).optional(),
            format: z.literal("mp3").optional(),
            tuneInBaseUrl: z.string().max(300).optional(),
          })
          .optional(),
        player: z
          .object({
            autoplayBroadcast: z.boolean().optional(),
            defaultVolume: z.number().min(0).max(1).optional(),
            showStreamUrl: z.boolean().optional(),
            theme: z
              .enum(["radio", "neon", "dawn", "light", "dark", "system"])
              .optional(),
            showAlbumArt: z.boolean().optional(),
            showHistory: z.boolean().optional(),
            showTuneInLink: z.boolean().optional(),
            showTrackProgress: z.boolean().optional(),
            showVolumeControls: z.boolean().optional(),
            layout: z.enum(["horizontal", "vertical"]).optional(),
            showStationDescription: z.boolean().optional(),
            showPoolTracks: z.boolean().optional(),
            showSearchLinks: z.boolean().optional(),
            albumArtAsBackground: z.boolean().optional(),
            backgroundBlurPx: z.number().int().min(0).max(60).optional(),
            backgroundOverlay: z.number().min(0).max(1).optional(),
            fadeTransition: z.boolean().optional(),
            fadeDurationMs: z.number().int().min(100).max(2000).optional(),
            showSettingsButton: z.boolean().optional(),
            tunerMotion: z.enum(["animate", "mouse", "off"]).optional(),
          })
          .optional(),
      })
      .safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: body.error.flatten() });
    const updated = settings.setAll(body.data as any);
    // refresh broadcast engine config so quality changes take effect
    broadcast.regenerateAll().catch(() => {});
    return updated;
  });
  app.post("/api/settings/reset", adminGuard, async () => {
    const r = settings.reset();
    broadcast.regenerateAll().catch(() => {});
    return r;
  });

  // user accounts (admin only)
  app.get("/api/users", adminGuard, async () => users.list());
  app.post("/api/users", adminGuard, async (req, reply) => {
    const body = z
      .object({
        username: z.string().min(1).max(64),
        password: z.string().min(8).max(256),
        role: z.enum(["admin", "user"]).default("user"),
      })
      .safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: body.error.flatten() });
    if (users.getByUsername(body.data.username))
      return reply.code(409).send({ error: "username already exists" });
    const u = users.create(body.data);
    return reply.code(201).send(u);
  });
  app.patch("/api/users/:id", adminGuard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const u = users.get(id);
    if (!u) return reply.code(404).send({ error: "not found" });
    const body = z
      .object({
        password: z.string().min(8).max(256).optional(),
        role: z.enum(["admin", "user"]).optional(),
      })
      .safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: body.error.flatten() });
    if (
      u.role === "admin" &&
      body.data.role === "user" &&
      users.list().filter((user) => user.role === "admin").length <= 1
    ) {
      return reply.code(409).send({ error: "cannot demote the last admin" });
    }
    if (body.data.password) users.setPassword(id, body.data.password);
    if (body.data.role) users.setRole(id, body.data.role);
    return users.get(id);
  });
  app.delete("/api/users/:id", adminGuard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const u = users.get(id);
    if (!u) return reply.code(404).send({ error: "not found" });
    if (
      u.role === "admin" &&
      users.list().filter((user) => user.role === "admin").length <= 1
    ) {
      return reply.code(409).send({ error: "cannot delete the last admin" });
    }
    if (!users.delete(id)) return reply.code(404).send({ error: "not found" });
    return reply.code(204).send();
  });

  // Generic media proxy: fetches a media-server stream URL (validated against
  // known connections) and pipes it. Used by Liquidsoap so it never has to fetch
  // from remote media servers directly (avoids timeouts / Cloudflare blocks).
  app.get("/api/proxy/stream", async (req, reply) => {
    const q = z
      .object({ url: z.string().url(), token: z.string().max(512).optional() })
      .safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: "bad query" });
    if (!openMode()) {
      const provided = Buffer.from(q.data.token ?? "");
      const expected = Buffer.from(config.broadcastProxySecret);
      if (
        !expected.length ||
        provided.length !== expected.length ||
        !timingSafeEqual(provided, expected)
      ) {
        return reply
          .code(401)
          .send({ error: "invalid broadcast proxy credential" });
      }
    }
    const target = q.data.url;
    // validate origin against known connections
    const targetOrigin = new URL(target).origin;
    const allowed = connections.list().some((c) => {
      try {
        return new URL(c.baseUrl).origin === targetOrigin;
      } catch {
        return false;
      }
    });
    if (!allowed) return reply.code(403).send({ error: "origin not allowed" });
    let res: Response;
    try {
      res = await fetch(target);
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
    if (!res.ok || !res.body)
      return reply.code(502).send({ error: `upstream ${res.status}` });
    const ct = res.headers.get("content-type") || "audio/mpeg";
    reply.raw.writeHead(200, {
      "Content-Type": ct,
      "Cache-Control": "no-cache, no-store",
      Connection: "keep-alive",
      "Accept-Ranges": "none",
      "Access-Control-Allow-Origin": "*",
    });
    const reader = res.body.getReader();
    const cleanup = () => {
      try {
        reader.cancel();
      } catch {}
    };
    req.raw.on("close", cleanup);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        reply.raw.write(Buffer.from(value));
      }
    } catch {
      // client gone
    } finally {
      cleanup();
      try {
        reply.raw.end();
      } catch {}
    }
  });

  // Browser-friendly proxy of the Icecast mount: buffers until an MP3 frame boundary
  // so web <audio> can play the (otherwise mid-frame) live stream.
  // tune-in URL: honors the settings override, else the configured public Icecast URL
  function tuneInUrl(slug: string): string {
    const base = settings
      .get("stream")
      .tuneInBaseUrl?.trim()
      .replace(/\/+$/, "");
    if (base) return `${base}/${slug}.mp3`;
    return broadcast.mountUrl(slug);
  }

  app.get("/api/stations/:id/nowplaying", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    if (!isBroadcast(s))
      return reply
        .code(400)
        .send({ error: "station is not a broadcast station" });
    if (!s.active)
      return reply.code(400).send({ error: "station is inactive" });
    return broadcast.nowPlaying(s);
  });

  // Public (no auth) so browser <audio> elements can load the proxied stream
  // without attaching a Bearer token; the mount itself is not sensitive.
  app.get("/api/stations/:id/stream/live", async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    if (!isBroadcast(s))
      return reply
        .code(400)
        .send({ error: "station is not a broadcast station" });
    if (!s.active)
      return reply.code(400).send({ error: "station is inactive" });
    const slug = stationSlug(s);
    const upstream = `${config.icecastInternalUrl}/${slug}.mp3`;
    // Players that support ICY ask for it; forward the mount's metadata blocks
    // verbatim so they show the current track. Browsers don't ask, so they get
    // clean frame-aligned audio without metadata bytes mixed into the decode.
    const wantsIcy = String(req.headers["icy-metadata"] ?? "") === "1";
    let res: Response;
    try {
      res = await fetch(
        upstream,
        wantsIcy ? { headers: { "Icy-MetaData": "1" } } : undefined,
      );
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
    if (!res.ok || !res.body)
      return reply.code(502).send({ error: `upstream ${res.status}` });
    const upstreamMetaint = Number(res.headers.get("icy-metaint") || 0);
    const passIcy = wantsIcy && upstreamMetaint > 0;
    const headers: Record<string, string> = {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-cache, no-store",
      Connection: "keep-alive",
      "Accept-Ranges": "none",
      "Access-Control-Allow-Origin": "*",
    };
    if (passIcy) {
      headers["icy-metaint"] = String(upstreamMetaint);
      for (const h of [
        "icy-name",
        "icy-br",
        "icy-description",
        "icy-genre",
        "ice-audio-info",
        "icy-pub",
      ]) {
        const v = res.headers.get(h);
        if (v) headers[h] = v;
      }
    }
    reply.raw.writeHead(200, headers);
    const reader = res.body.getReader();
    let buf = Buffer.alloc(0);
    let aligned = false;
    const cleanup = () => {
      try {
        reader.cancel();
      } catch {}
    };
    req.raw.on("close", cleanup);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        if (passIcy) {
          // Keep upstream ICY layout (audio + metadata blocks) exactly intact.
          reply.raw.write(chunk);
          continue;
        }
        if (!aligned) {
          buf = Buffer.concat([buf, chunk]);
          let idx = -1;
          for (let i = 0; i < buf.length - 1; i++) {
            if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0) {
              idx = i;
              break;
            }
          }
          if (idx >= 0) {
            aligned = true;
            reply.raw.write(buf.subarray(idx));
            buf = Buffer.alloc(0);
          }
        } else {
          reply.raw.write(chunk);
        }
      }
    } catch {
      // client gone
    } finally {
      cleanup();
      try {
        reply.raw.end();
      } catch {}
    }
  });

  app.post("/api/stations/:id/broadcast/refresh", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    if (!isBroadcast(s))
      return reply
        .code(400)
        .send({ error: "station is not a broadcast station" });
    if (!s.active)
      return reply.code(400).send({ error: "station is inactive" });
    const info = await broadcast.regenerate(s);
    return info;
  });

  // Optional: serve the built web player if present (production / docker)
  const webDist =
    process.env.WEB_DIST_DIR ?? resolve(process.cwd(), "..", "web", "dist");
  if (existsSync(webDist)) {
    app.register(fastifyStatic, { root: webDist, prefix: "/" });
    app.setNotFoundHandler((req, reply) => {
      if (
        req.url.startsWith("/api") ||
        req.url.startsWith("/rest") ||
        req.url === "/healthz"
      ) {
        reply.code(404).send({ error: "not found" });
      } else {
        reply.sendFile("index.html");
      }
    });
  }

  // Plex PIN (OAuth) flow helpers
  const plexPins = new Map<number, string>(); // pinId -> clientId
  app.post("/api/connections/plex/pin", adminGuard, async (_req, reply) => {
    const clientId =
      globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
    const res = await fetch("https://plex.tv/api/v2/pins?strong=true", {
      method: "POST",
      headers: {
        "X-Plex-Client-Identifier": clientId,
        "X-Plex-Product": "OwnFM",
        "X-Plex-Version": APP_VERSION,
        Accept: "application/json",
      },
    });
    if (!res.ok)
      return reply
        .code(502)
        .send({ error: `plex pin create failed: ${res.status}` });
    const data = await res.json();
    plexPins.set(data.id, clientId);
    const authUrl = `https://app.plex.tv/auth#?clientID=${encodeURIComponent(clientId)}&code=${encodeURIComponent(data.code)}&context[device][product]=OwnFM`;
    return { id: data.id, code: data.code, clientId, authUrl };
  });
  app.get("/api/connections/plex/pin/:id", adminGuard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const clientId = plexPins.get(Number(id));
    if (!clientId) return reply.code(404).send({ error: "unknown pin" });
    const res = await fetch(`https://plex.tv/api/v2/pins/${id}`, {
      headers: {
        "X-Plex-Client-Identifier": clientId,
        Accept: "application/json",
      },
    });
    if (!res.ok)
      return reply
        .code(502)
        .send({ error: `plex pin poll failed: ${res.status}` });
    const data = await res.json();
    if (data.authToken) plexPins.delete(Number(id));
    return {
      id: data.id,
      claimed: !!data.authToken,
      authToken: data.authToken ?? null,
    };
  });

  registerRest(app, {
    stations,
    broadcast,
    scheduler,
    connections,
    settings,
    loginRateLimiter,
  });

  app.get("/api/stations/:id/m3u", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = stations.get(id);
    if (!s) return reply.code(404).send({ error: "not found" });
    reply.header("Content-Type", "audio/x-mpegurl");
    if (isBroadcast(s)) {
      if (!s.active)
        return reply.code(400).send({ error: "station is inactive" });
      const url = tuneInUrl(stationSlug(s));
      return `#EXTM3U\n#EXTINF:-1,${s.name}\n${url}\n`;
    }
    const pool = await scheduler.getPool(s);
    const lines = ["#EXTM3U"];
    for (const t of pool.slice(0, 200))
      lines.push(
        `#EXTINF:${t.durationSec},${t.artist} - ${t.title}\n${t.playUrl}`,
      );
    return lines.join("\n") + "\n";
  });
  app.addHook("onClose", async () => {
    db.close();
  });

  return app;
}
