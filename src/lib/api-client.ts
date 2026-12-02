export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function needsLogin(err: unknown): boolean {
  return err instanceof ApiError && err.code === "login";
}

export function loginPath(): string {
  if (typeof window === "undefined") return "/login";
  const next = window.location.pathname + window.location.search;
  if (!next || next === "/login") return "/login";
  return `/login?next=${encodeURIComponent(next)}`;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("content-type", "application/json");
  if (init?.method && init.method !== "GET" && init.method !== "HEAD") {
    headers.set("x-nail-book", "1");
  }
  const response = await fetch(path, { ...init, headers, cache: "no-store" });
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => null)) as { error?: unknown; code?: unknown } | null;
  if (!response.ok) {
    const message = data && typeof data.error === "string" ? data.error : "没有完成，请再试一次";
    const code = data && typeof data.code === "string" ? data.code : undefined;
    throw new ApiError(response.status, message, code);
  }
  return data as T;
}

export async function apiForm<T>(path: string, body: FormData): Promise<T> {
  const headers = new Headers();
  headers.set("x-nail-book", "1");
  const response = await fetch(path, { method: "POST", body, headers, cache: "no-store" });
  const data = (await response.json().catch(() => null)) as { error?: unknown; code?: unknown } | null;
  if (!response.ok) {
    const message = data && typeof data.error === "string" ? data.error : "没有完成，请再试一次";
    const code = data && typeof data.code === "string" ? data.code : undefined;
    throw new ApiError(response.status, message, code);
  }
  return data as T;
}
