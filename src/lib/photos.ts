import { sql } from "@/lib/db";
import type { CustomerPhoto, Stage } from "@/lib/types";

const MAX_BYTES = 1_200_000;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function photoBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (typeof value === "string" && value.startsWith("\\x")) {
    const hex = value.slice(2);
    const bytes = new Uint8Array(hex.length / 2);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
  }
  return null;
}

export async function listPhotos(stage: Stage, customerId: string): Promise<CustomerPhoto[]> {
  const rows = await sql(
    `select id, caption, content_type, created_at from customer_photos
     where stage = $1 and customer_id = $2
     order by created_at desc`,
    [stage, customerId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    caption: String(row.caption ?? ""),
    contentType: String(row.content_type),
    createdAt: iso(row.created_at),
  }));
}

export async function addPhoto(
  stage: Stage,
  customerId: string,
  file: { type: string; bytes: Uint8Array; caption: string },
): Promise<{ photo: CustomerPhoto } | { error: string }> {
  if (!TYPES.has(file.type)) return { error: "请上传 jpg、png、webp 或 gif" };
  if (file.bytes.byteLength === 0 || file.bytes.byteLength > MAX_BYTES) return { error: "图片请小于 1.2 MB" };
  const customer = await sql(`select id from customers where id = $1 and stage = $2`, [customerId, stage]);
  if (customer.length === 0) return { error: "找不到这位顾客" };
  const count = await sql<{ count: number }>(
    `select count(*)::int as count from customer_photos where customer_id = $1`,
    [customerId],
  );
  if (Number(count[0]?.count ?? 0) >= 30) return { error: "最多保存 30 张照片" };
  const id = crypto.randomUUID();
  const rows = await sql(
    `insert into customer_photos (id, stage, customer_id, content_type, bytes, caption)
     values ($1, $2, $3, $4, $5, $6)
     returning id, caption, content_type, created_at`,
    [id, stage, customerId, file.type, file.bytes, file.caption],
  );
  const row = rows[0];
  return {
    photo: {
      id: String(row.id),
      caption: String(row.caption ?? ""),
      contentType: String(row.content_type),
      createdAt: iso(row.created_at),
    },
  };
}

export async function readPhoto(
  stage: Stage,
  customerId: string,
  photoId: string,
): Promise<{ type: string; bytes: Uint8Array } | null> {
  const rows = await sql<{ content_type: string; bytes: unknown }>(
    `select content_type, bytes from customer_photos
     where id = $1 and customer_id = $2 and stage = $3`,
    [photoId, customerId, stage],
  );
  const row = rows[0];
  if (!row) return null;
  const bytes = photoBytes(row.bytes);
  if (!bytes) return null;
  return { type: row.content_type, bytes };
}

export async function removePhoto(stage: Stage, customerId: string, photoId: string): Promise<boolean> {
  const rows = await sql(
    `delete from customer_photos where id = $1 and customer_id = $2 and stage = $3 returning id`,
    [photoId, customerId, stage],
  );
  return rows.length > 0;
}
