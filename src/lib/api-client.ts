export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("content-type", "application/json");
  if (init?.method && init.method !== "GET" && init.method !== "HEAD") {
    headers.set("x-nail-book", "1");
  }
  const response = await fetch(path, { ...init, headers, cache: "no-store" });
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
  if (!response.ok) {
    const message = data && typeof data.error === "string" ? data.error : "没有完成，请再试一次";
    throw new ApiError(response.status, message);
  }
  return data as T;
}
