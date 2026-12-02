import { writeAudit } from "@/lib/audit";
import { sql } from "@/lib/db";
import { isBookmarkColor, type Bookmark, type BookmarkColor } from "@/lib/label-colors";
import type { BookmarkMark, Stage } from "@/lib/types";

function asDate(value: unknown): string {
  if (value instanceof Date) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function mapBookmark(row: { id: string; name: string; color: string }): Bookmark | null {
  if (!isBookmarkColor(row.color)) return null;
  return { id: row.id, name: row.name, color: row.color };
}

function mapMark(row: Record<string, unknown>): BookmarkMark | null {
  const color = String(row.color);
  if (!isBookmarkColor(color)) return null;
  return {
    id: String(row.id),
    bookmarkId: String(row.bookmark_id),
    name: String(row.name),
    color,
    technicianId: row.technician_id == null ? null : String(row.technician_id),
    startsOn: asDate(row.starts_on),
    endsOn: asDate(row.ends_on),
  };
}

export async function listBookmarks(stage: Stage): Promise<Bookmark[]> {
  const rows = await sql<{ id: string; name: string; color: string }>(
    `select id, name, color from bookmarks where stage = $1 order by created_at asc, name asc`,
    [stage],
  );
  return rows.flatMap((row) => {
    const bookmark = mapBookmark(row);
    return bookmark ? [bookmark] : [];
  });
}

export async function addBookmark(stage: Stage, name: string, color: BookmarkColor): Promise<Bookmark | { error: string }> {
  const taken = await sql(`select id from bookmarks where stage = $1 and name = $2`, [stage, name]);
  if (taken.length > 0) return { error: "已经有这个书签" };
  const count = await sql<{ total: number }>(`select count(*)::int as total from bookmarks where stage = $1`, [stage]);
  if ((count[0]?.total ?? 0) >= 40) return { error: "书签太多了" };
  const id = crypto.randomUUID();
  const rows = await sql<{ id: string; name: string; color: string }>(
    `insert into bookmarks (id, stage, name, color) values ($1, $2, $3, $4) returning id, name, color`,
    [id, stage, name, color],
  );
  const bookmark = rows[0] ? mapBookmark(rows[0]) : null;
  if (!bookmark) return { error: "没有记下书签" };
  return bookmark;
}

export async function removeBookmark(stage: Stage, id: string): Promise<boolean> {
  const rows = await sql(`delete from bookmarks where id = $1 and stage = $2 returning id`, [id, stage]);
  return rows.length > 0;
}

export async function listMarks(stage: Stage, from: string, to: string): Promise<BookmarkMark[]> {
  const rows = await sql(
    `select m.id, m.bookmark_id, b.name, b.color, m.technician_id, m.starts_on, m.ends_on
     from bookmark_marks m
     join bookmarks b on b.id = m.bookmark_id
     where b.stage = $1 and m.ends_on >= $2 and m.starts_on < $3
     order by m.starts_on asc, b.name asc`,
    [stage, from, to],
  );
  return rows.flatMap((row) => {
    const mark = mapMark(row);
    return mark ? [mark] : [];
  });
}

function spanDays(start: string, end: string): number {
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = Date.parse(`${end}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

export async function addMark(
  stage: Stage,
  actorId: string,
  input: { bookmarkId: string; technicianId: string | null; startsOn: string; endsOn: string },
): Promise<{ mark: BookmarkMark } | { error: string }> {
  if (input.endsOn < input.startsOn) return { error: "结束要晚于开始" };
  if (spanDays(input.startsOn, input.endsOn) > 366) return { error: "日期太长了" };
  const bookmarks = await sql<{ id: string; name: string }>(
    `select id, name from bookmarks where id = $1 and stage = $2`,
    [input.bookmarkId, stage],
  );
  const bookmark = bookmarks[0];
  if (!bookmark) return { error: "找不到这个书签" };
  if (input.technicianId) {
    const people = await sql(`select id from technicians where id = $1 and stage = $2`, [input.technicianId, stage]);
    if (people.length === 0) return { error: "找不到这位美甲师" };
  }
  const id = crypto.randomUUID();
  await sql(
    `insert into bookmark_marks (id, bookmark_id, technician_id, starts_on, ends_on)
     values ($1, $2, $3, $4, $5)`,
    [id, input.bookmarkId, input.technicianId, input.startsOn, input.endsOn],
  );
  const rows = await sql(
    `select m.id, m.bookmark_id, b.name, b.color, m.technician_id, m.starts_on, m.ends_on
     from bookmark_marks m
     join bookmarks b on b.id = m.bookmark_id
     where m.id = $1 and b.stage = $2`,
    [id, stage],
  );
  const mark = rows[0] ? mapMark(rows[0]) : null;
  if (!mark) return { error: "没有记下书签" };
  await writeAudit(sql, {
    stage,
    actorId,
    action: "bookmark.mark",
    entity: "bookmark",
    entityId: id,
    detail: `${bookmark.name} ${input.startsOn}–${input.endsOn}`,
  });
  return { mark };
}

export async function removeMark(stage: Stage, actorId: string, id: string): Promise<boolean> {
  const rows = await sql<{ id: string; name: string }>(
    `delete from bookmark_marks m
     using bookmarks b
     where m.id = $1 and m.bookmark_id = b.id and b.stage = $2
     returning m.id, b.name`,
    [id, stage],
  );
  const row = rows[0];
  if (!row) return false;
  await writeAudit(sql, {
    stage,
    actorId,
    action: "bookmark.mark.remove",
    entity: "bookmark",
    entityId: id,
    detail: row.name,
  });
  return true;
}
