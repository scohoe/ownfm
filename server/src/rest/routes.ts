import type { FastifyInstance } from "fastify";
import { StationService } from "../stations/service.js";
import {
  BroadcastService,
  assignBroadcastSlugs,
  isBroadcast,
  slugify,
} from "../broadcast/service.js";
import { Scheduler } from "../stations/scheduler.js";
import { ConnectionService } from "../connections/service.js";
import { SettingsService } from "../services/settings.js";
import { createConnector } from "../connectors/index.js";
import { config } from "../config.js";
import { APP_VERSION } from "../version.js";
import { openMode } from "../auth.js";
import { LoginRateLimiter } from "../services/loginRateLimit.js";

function ok(res: any) {
  return { "subsonic-response": { status: "ok", version: "1.16.1", ...res } };
}
function fail(msg: string, code = 0) {
  return {
    "subsonic-response": {
      status: "failed",
      version: "1.16.1",
      error: { code, message: msg },
    },
  };
}

function encodeId(key: string): string {
  return Buffer.from(key, "utf8").toString("base64url");
}
function decodeId(id: string): string {
  return Buffer.from(id, "base64url").toString("utf8");
}

export function registerRest(
  app: FastifyInstance,
  ctx: {
    stations: StationService;
    broadcast: BroadcastService;
    scheduler: Scheduler;
    connections: ConnectionService;
    settings?: SettingsService;
    loginRateLimiter: LoginRateLimiter;
  },
) {
  const {
    stations,
    broadcast,
    scheduler,
    connections,
    settings,
    loginRateLimiter,
  } = ctx;
  const tuneInUrl = (slug: string): string => {
    const base = settings
      ?.get("stream")
      .tuneInBaseUrl?.trim()
      .replace(/\/+$/, "");
    if (base) return `${base}/${slug}.mp3`;
    return broadcast.mountUrl(slug);
  };

  // auth for /rest: in open mode allow; else require u+p or token
  app.addHook("preHandler", async (req, reply) => {
    if (!req.url.startsWith("/rest")) return;
    if (openMode()) return;
    const q = req.query as any;
    const username = typeof q?.u === "string" ? q.u : "";
    const limitKey = LoginRateLimiter.key(req.ip, username);
    const retryAfter = loginRateLimiter.retryAfter(limitKey);
    if (retryAfter > 0) {
      reply.header("Retry-After", String(retryAfter));
      reply.code(429).send(fail("too many authentication attempts", 40));
      return;
    }
    if (username !== config.adminUser) {
      loginRateLimiter.recordFailure(limitKey);
      reply.code(401).send(fail("bad username", 40));
      return;
    }
    // password hex or plain
    let provided = typeof q?.p === "string" ? q.p : "";
    // if hex-encoded, decode
    if (
      /^[0-9a-f]+$/i.test(provided) &&
      provided.length % 2 === 0 &&
      provided.length > 0
    ) {
      try {
        provided = Buffer.from(provided, "hex").toString("utf8");
      } catch {}
    }
    if (provided !== config.adminPassword) {
      loginRateLimiter.recordFailure(limitKey);
      reply.code(401).send(fail("bad password", 40));
      return;
    }
    loginRateLimiter.reset(limitKey);
  });

  app.get("/rest/ping", async (req, reply) => {
    const q = req.query as any;
    reply.type("application/json");
    return ok({ serverVersion: `OwnFM/${APP_VERSION}` });
  });

  app.get("/rest/getLicense", async () => ok({ license: { valid: true } }));

  app.get("/rest/getInternetRadioStations", async () => {
    const list = stations.list().filter((s) => s.active && isBroadcast(s));
    const slugs = assignBroadcastSlugs(list);
    const arr = list.map((s) => ({
      id: s.id,
      name: s.name,
      streamUrl: tuneInUrl(slugs.get(s.id) ?? slugify(s.name, s.id)),
      homepageUrl: "",
      created: s.createdAt,
      changed: s.updatedAt,
    }));
    return ok({ internetRadioStations: { internetRadioStation: arr } });
  });

  app.get("/rest/getPlaylists", async () => {
    const list = stations.list();
    const arr = list.map((s) => ({
      id: s.id,
      name: s.name,
      owner: "ownfm",
      public: false,
      songCount: 0,
      created: s.createdAt,
      changed: s.updatedAt,
    }));
    return ok({ playlists: { playlist: arr } });
  });

  app.get("/rest/getPlaylist", async (req, reply) => {
    const q = req.query as any;
    const id = q?.id;
    const s = id ? stations.get(String(id)) : null;
    if (!s) return reply.code(404).send(fail("station not found", 70));
    const pool = await (async () => {
      try {
        return await scheduler.getPool(s);
      } catch {
        return [];
      }
    })();
    const entries = pool.slice(0, 200).map((t) => ({
      id: encodeId(t.key),
      title: t.title,
      artist: t.artist,
      album: t.album,
      duration: t.durationSec,
      coverArt: t.coverUrl ?? t.id,
      streamUrl: t.playUrl,
    }));
    return ok({
      playlist: {
        id: s.id,
        name: s.name,
        songCount: entries.length,
        entry: entries,
      },
    });
  });

  app.get("/rest/stream", async (req, reply) => {
    const q = req.query as any;
    const id = q?.id;
    if (!id) return reply.code(400).send(fail("missing id", 10));
    let key: string;
    try {
      key = decodeId(String(id));
    } catch {
      key = String(id);
    }
    // find track across connections? We don't store; redirect not possible without lookup.
    // For M5, stream endpoint for a station track is not resolvable without media server;
    // return 501. Internet radio stations use /streamUrl directly (no /rest/stream).
    return reply
      .code(501)
      .send(
        fail(
          "per-track streaming via /rest/stream not implemented in M5; use internet radio stations",
          0,
        ),
      );
  });

  app.get("/rest/getCoverArt", async (req, reply) => {
    // proxy not implemented; redirect to a placeholder
    reply.code(404).send(fail("cover art proxy not implemented in M5", 0));
  });
}
