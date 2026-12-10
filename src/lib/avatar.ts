import { sql } from "@/lib/db";
import { photoBytes } from "@/lib/photos";

const MAX_BYTES = 1_200_000;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function iso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  return text === "" ? null : text;
}

export async function avatarStamp(userId: string): Promise<string | null> {
  const rows = await sql<{ avatar_at: unknown }>(
    `select avatar_at from users
     where id = $1 and avatar_type is not null and avatar_bytes is not null`,
    [userId],
  );
  return iso(rows[0]?.avatar_at);
}

export async function readAvatar(userId: string): Promise<{ type: string; bytes: Uint8Array } | null> {
  const rows = await sql<{ avatar_type: string; avatar_bytes: unknown }>(
    `select avatar_type, avatar_bytes from users
     where id = $1 and avatar_type is not null and avatar_bytes is not null`,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  const bytes = photoBytes(row.avatar_bytes);
  if (!bytes) return null;
  return { type: String(row.avatar_type), bytes };
}

export async function saveAvatar(
  userId: string,
  file: { type: string; bytes: Uint8Array },
): Promise<{ avatarAt: string } | { error: string }> {
  if (!TYPES.has(file.type)) return { error: "请上传 jpg、png、webp 或 gif" };
  if (file.bytes.byteLength === 0 || file.bytes.byteLength > MAX_BYTES) return { error: "图片请小于 1.2 MB" };
  const rows = await sql<{ avatar_at: unknown }>(
    `update users
     set avatar_type = $2, avatar_bytes = $3, avatar_at = now()
     where id = $1
     returning avatar_at`,
    [userId, file.type, file.bytes],
  );
  const avatarAt = iso(rows[0]?.avatar_at);
  if (!avatarAt) return { error: "这个登录不能改头像" };
  return { avatarAt };
}

export async function clearAvatar(userId: string): Promise<boolean> {
  const rows = await sql(
    `update users
     set avatar_type = null, avatar_bytes = null, avatar_at = null
     where id = $1
     returning id`,
    [userId],
  );
  return rows.length > 0;
}
