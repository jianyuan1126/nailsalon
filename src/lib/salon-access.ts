import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const COOKIE = "jiayi";
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hashed = scryptSync(password, salt, 32, SCRYPT);
  return `scrypt:${salt.toString("base64url")}:${hashed.toString("base64url")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltText, hashText] = stored.split(":");
  if (scheme !== "scrypt" || !saltText || !hashText) return false;
  const salt = Buffer.from(saltText, "base64url");
  const expected = Buffer.from(hashText, "base64url");
  if (salt.length === 0 || expected.length === 0) return false;
  const actual = scryptSync(password, salt, expected.length, SCRYPT);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function passwordChangeError(current: string, next: string, confirm: string): string | null {
  if (next.length < 6) return "新密码至少 6 个字";
  if (next.length > 80) return "新密码太长了";
  if (next !== confirm) return "两次新密码不一样";
  if (next === current) return "新密码要和现用密码不一样";
  return null;
}

export function cleanUsername(value: string): string | null {
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9]{1,40}$/.test(username)) return null;
  return username;
}

export function readCookie(request: Request, name = COOKIE): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function newSessionId(): string {
  return randomBytes(32).toString("base64url");
}

export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(sessionId: string, secure: boolean): string {
  const secureFlag = secure ? "; Secure" : "";
  return `${COOKIE}=${sessionId}; HttpOnly${secureFlag}; SameSite=Lax; Path=/; Max-Age=2592000`;
}

export function clearSessionCookie(secure: boolean): string {
  const secureFlag = secure ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly${secureFlag}; SameSite=Lax; Path=/; Max-Age=0`;
}
