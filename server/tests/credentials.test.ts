import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { ConnectionService } from "../src/connections/service.js";
import { openDb, type Db } from "../src/db.js";
import type { ConnectionAuth } from "../src/connectors/types.js";

const ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";
const WRONG_KEY = Buffer.alloc(32, 0x42).toString("base64");
const AUTH: ConnectionAuth = {
  username: "media-user",
  password: "media-password-secret",
  token: "media-token-secret",
  plexToken: "plex-token-secret",
  userId: "user-id-secret",
};
const UPDATED_AUTH: ConnectionAuth = {
  username: "updated-user",
  password: "updated-password-secret",
  token: "updated-token-secret",
};

interface StoredConnection {
  auth_json: string;
  created_at: string;
  updated_at: string;
}

function captureError(action: () => unknown): Error {
  try {
    action();
  } catch (error) {
    if (error instanceof Error) return error;
    throw error;
  }
  throw new Error("Expected action to throw");
}

function expectNoSecrets(message: string): void {
  for (const secret of [
    AUTH.password!,
    AUTH.token!,
    AUTH.plexToken!,
    AUTH.userId!,
  ]) {
    expect(message).not.toContain(secret);
  }
}

function expectEncryptedAtRest(value: string): void {
  expect(value).toMatch(
    /^ownfm-enc:v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/,
  );
  const [, , iv, tag] = value.split(":");
  expect(Buffer.from(iv, "base64url")).toHaveLength(12);
  expect(Buffer.from(tag, "base64url")).toHaveLength(16);
  expectNoSecrets(value);
}

describe("connection credential encryption", () => {
  let db: Db;
  let tempDir: string | undefined;
  const originalEncryptionKey = config.credentialsEncryptionKey;

  beforeEach(() => {
    db = openDb(":memory:");
    tempDir = undefined;
  });

  afterEach(() => {
    db.close();
    config.credentialsEncryptionKey = originalEncryptionKey;
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  function stored(id: string): StoredConnection {
    return db
      .prepare(
        "SELECT auth_json, created_at, updated_at FROM connections WHERE id=?",
      )
      .get(id) as unknown as StoredConnection;
  }

  function create(service: ConnectionService, auth: ConnectionAuth = AUTH) {
    return service.create({
      type: "subsonic",
      name: "Media",
      baseUrl: "https://media.example",
      auth,
      libraryIds: ["library-1"],
    });
  }

  it("stores AES-256-GCM ciphertext instead of plaintext credentials", () => {
    const service = new ConnectionService(db, ENCRYPTION_KEY);
    const first = create(service);
    const second = create(service);

    expectEncryptedAtRest(stored(first.id).auth_json);
    expectEncryptedAtRest(stored(second.id).auth_json);
    expect(stored(first.id).auth_json).not.toBe(stored(second.id).auth_json);
  });

  it("uses config.credentialsEncryptionKey by default", () => {
    config.credentialsEncryptionKey = ENCRYPTION_KEY;
    const service = new ConnectionService(db);
    const created = create(service);

    expectEncryptedAtRest(stored(created.id).auth_json);
    expect(service.get(created.id)?.auth).toEqual(AUTH);
  });

  it("round-trips create, get, list, and patch while keeping auth encrypted", () => {
    const service = new ConnectionService(db, ENCRYPTION_KEY);
    const created = create(service);

    expect(created.auth).toEqual(AUTH);
    expect(service.get(created.id)?.auth).toEqual(AUTH);
    expect(
      service.list().find((connection) => connection.id === created.id)?.auth,
    ).toEqual(AUTH);

    const originalCiphertext = stored(created.id).auth_json;
    const patched = service.patch(created.id, {
      name: "Updated media",
      auth: UPDATED_AUTH,
      libraryIds: ["library-2"],
    });

    expect(patched?.name).toBe("Updated media");
    expect(patched?.auth).toEqual(UPDATED_AUTH);
    expect(patched?.libraryIds).toEqual(["library-2"]);
    expect(service.get(created.id)?.auth).toEqual(UPDATED_AUTH);
    expect(service.list()[0]?.auth).toEqual(UPDATED_AUTH);
    expectEncryptedAtRest(stored(created.id).auth_json);
    expect(stored(created.id).auth_json).not.toBe(originalCiphertext);
    expect(stored(created.id).auth_json).not.toContain(UPDATED_AUTH.password!);
    expect(stored(created.id).auth_json).not.toContain(UPDATED_AUTH.token!);

    const ciphertextBeforeMetadataPatch = stored(created.id).auth_json;
    expect(
      service.patch(created.id, { baseUrl: "https://updated.example" })?.auth,
    ).toEqual(UPDATED_AUTH);
    expectEncryptedAtRest(stored(created.id).auth_json);
    expect(stored(created.id).auth_json).not.toBe(
      ciphertextBeforeMetadataPatch,
    );
  });

  it("migrates legacy plaintext rows transactionally without changing timestamps", () => {
    const legacyService = new ConnectionService(db, "");
    const created = create(legacyService);
    const legacyRow = stored(created.id);
    expect(legacyRow.auth_json).toBe(JSON.stringify(AUTH));

    const service = new ConnectionService(db, ENCRYPTION_KEY);
    const migratedRow = stored(created.id);

    expectEncryptedAtRest(migratedRow.auth_json);
    expect(migratedRow.created_at).toBe(legacyRow.created_at);
    expect(migratedRow.updated_at).toBe(legacyRow.updated_at);
    expect(service.get(created.id)?.auth).toEqual(AUTH);
    expect(service.list()[0]?.auth).toEqual(AUTH);

    new ConnectionService(db, ENCRYPTION_KEY);
    expect(stored(created.id).auth_json).toBe(migratedRow.auth_json);
  });

  it("migrates and reads legacy rows from a file database across restarts", () => {
    tempDir = mkdtempSync(join(tmpdir(), "ownfm-credentials-"));
    const dbPath = join(tempDir, "ownfm.sqlite");
    db.close();
    db = openDb(dbPath);
    const created = create(new ConnectionService(db, ""));
    db.close();

    db = openDb(dbPath);
    const service = new ConnectionService(db, ENCRYPTION_KEY);
    expectEncryptedAtRest(stored(created.id).auth_json);
    expect(service.get(created.id)?.auth).toEqual(AUTH);
    expect(readFileSync(dbPath).includes(Buffer.from(AUTH.password!))).toBe(
      false,
    );
    expect(
      readFileSync(`${dbPath}-wal`).includes(Buffer.from(AUTH.password!)),
    ).toBe(false);
    db.close();

    db = openDb(dbPath);
    expect(
      new ConnectionService(db, ENCRYPTION_KEY).get(created.id)?.auth,
    ).toEqual(AUTH);
  });

  it("retains legacy plaintext behavior outside production when no key is configured", () => {
    const service = new ConnectionService(db, "");
    const created = create(service);

    expect(stored(created.id).auth_json).toBe(JSON.stringify(AUTH));
    expect(service.get(created.id)?.auth).toEqual(AUTH);
    expect(service.list()[0]?.auth).toEqual(AUTH);
    expect(service.patch(created.id, { auth: UPDATED_AUTH })?.auth).toEqual(
      UPDATED_AUTH,
    );
    expect(stored(created.id).auth_json).toBe(JSON.stringify(UPDATED_AUTH));
  });

  it("fails closed without exposing credentials when the key is missing", () => {
    const created = create(new ConnectionService(db, ENCRYPTION_KEY));
    const service = new ConnectionService(db, "");

    for (const read of [() => service.get(created.id), () => service.list()]) {
      const error = captureError(read);
      expect(error.message).toContain(
        "CREDENTIALS_ENCRYPTION_KEY is not configured",
      );
      expectNoSecrets(error.message);
    }
  });

  it("fails closed at startup without exposing credentials when the key is wrong", () => {
    create(new ConnectionService(db, ENCRYPTION_KEY));

    const error = captureError(() => new ConnectionService(db, WRONG_KEY));
    expect(error.message).toMatch(
      /encryption key is incorrect|encrypted data is damaged/,
    );
    expectNoSecrets(error.message);
  });

  it.each(["iv", "tag", "ciphertext"] as const)(
    "rejects tampering with the encrypted %s without exposing credentials",
    (part) => {
      const service = new ConnectionService(db, ENCRYPTION_KEY);
      const created = create(service);
      const parts = stored(created.id).auth_json.split(":");
      const index = part === "iv" ? 2 : part === "tag" ? 3 : 4;
      const bytes = Buffer.from(parts[index], "base64url");
      bytes[0] ^= 0xff;
      parts[index] = bytes.toString("base64url");
      db.prepare("UPDATE connections SET auth_json=? WHERE id=?").run(
        parts.join(":"),
        created.id,
      );

      const error = captureError(() => service.get(created.id));
      expect(error.message).toMatch(
        /encryption key is incorrect|encrypted data is damaged/,
      );
      expectNoSecrets(error.message);
    },
  );

  it("binds ciphertext to its connection id with AAD", () => {
    const service = new ConnectionService(db, ENCRYPTION_KEY);
    const created = create(service);
    const otherId = "different-connection-id";
    db.prepare(
      `INSERT INTO connections (id,type,name,base_url,auth_json,library_ids,created_at,updated_at)
       SELECT ?,type,name,base_url,auth_json,library_ids,created_at,updated_at
       FROM connections WHERE id=?`,
    ).run(otherId, created.id);

    const error = captureError(() => service.get(otherId));
    expect(error.message).toMatch(
      /encryption key is incorrect|encrypted data is damaged/,
    );
    expectNoSecrets(error.message);
  });
});
