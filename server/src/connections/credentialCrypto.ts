import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { decodeCredentialsEncryptionKey } from "../config.js";

const ENCRYPTED_MARKER = "ownfm-enc";
const ENCRYPTED_VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

const INVALID_KEY_MESSAGE =
  "Invalid configuration: CREDENTIALS_ENCRYPTION_KEY must be canonical base64 encoding exactly 32 bytes.";
const MISSING_KEY_MESSAGE =
  "Unable to decrypt connection credentials: CREDENTIALS_ENCRYPTION_KEY is not configured.";
const INVALID_FORMAT_MESSAGE =
  "Unable to decrypt connection credentials: invalid or unsupported encrypted format.";
const DECRYPTION_FAILED_MESSAGE =
  "Unable to decrypt connection credentials: the encryption key is incorrect or the encrypted data is damaged.";

export function isEncryptedAuthJson(value: string): boolean {
  return value.startsWith(`${ENCRYPTED_MARKER}:`);
}

function decodeBase64Url(value: string, expectedBytes?: number): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  if (
    decoded.toString("base64url") !== value ||
    (expectedBytes !== undefined && decoded.length !== expectedBytes)
  ) {
    return null;
  }
  return decoded;
}

export function encryptAuthJson(
  plaintext: string,
  connectionId: string,
  encodedKey: string,
): string {
  const key = decodeCredentialsEncryptionKey(encodedKey);
  if (!key) throw new Error(INVALID_KEY_MESSAGE);

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(connectionId, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    `${ENCRYPTED_MARKER}:${ENCRYPTED_VERSION}`,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decryptAuthJson(
  encrypted: string,
  connectionId: string,
  encodedKey: string,
): string {
  if (!encodedKey) throw new Error(MISSING_KEY_MESSAGE);

  const parts = encrypted.split(":");
  if (
    parts.length !== 5 ||
    parts[0] !== ENCRYPTED_MARKER ||
    parts[1] !== ENCRYPTED_VERSION
  ) {
    throw new Error(INVALID_FORMAT_MESSAGE);
  }

  const iv = decodeBase64Url(parts[2], IV_BYTES);
  const tag = decodeBase64Url(parts[3], TAG_BYTES);
  const ciphertext = decodeBase64Url(parts[4]);
  if (!iv || !tag || !ciphertext) throw new Error(INVALID_FORMAT_MESSAGE);

  const key = decodeCredentialsEncryptionKey(encodedKey);
  if (!key) throw new Error(INVALID_KEY_MESSAGE);

  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(connectionId, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error(DECRYPTION_FAILED_MESSAGE);
  }
}
