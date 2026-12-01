import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE = "jiayi";

export function salonPassword(): string {
  return process.env.SALON_PASSWORD?.trim() ?? "";
}

export function sessionToken(password: string): string {
  return createHmac("sha256", password).update("jiayi-session-v1").digest("base64url");
}

export function passwordMatches(given: string, expected: string): boolean {
  const a = createHmac("sha256", "jiayi-password").update(given).digest();
  const b = createHmac("sha256", "jiayi-password").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function readCookie(request: Request, name = COOKIE): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function hasSalonSession(request: Request, password: string): boolean {
  const value = readCookie(request);
  if (!value) return false;
  const expected = sessionToken(password);
  const actual = Buffer.from(value);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length) return false;
  return timingSafeEqual(actual, wanted);
}

export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(password: string, secure: boolean): string {
  const token = sessionToken(password);
  const secureFlag = secure ? "; Secure" : "";
  return `${COOKIE}=${token}; HttpOnly${secureFlag}; SameSite=Lax; Path=/; Max-Age=31536000`;
}

export function clearSessionCookie(secure: boolean): string {
  const secureFlag = secure ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly${secureFlag}; SameSite=Lax; Path=/; Max-Age=0`;
}
