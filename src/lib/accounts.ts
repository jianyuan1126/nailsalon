import { STARTER_ACCOUNTS, type AccountRole } from "@/lib/account-seed";
import { sql, type Query } from "@/lib/db";
import { hashPassword, newSessionId, verifyPassword } from "@/lib/salon-access";

type Stage = "production" | "preview";

export type ShopUser = {
  id: string;
  username: string;
  displayName: string;
  role: AccountRole;
  stage: Stage;
  technicianId: string | null;
};

type UserRow = {
  id: string;
  username: string;
  display_name: string;
  role: string;
  stage: string;
  technician_id?: string | null;
  password_hash?: string;
};

function asUser(row: UserRow): ShopUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role === "admin" ? "admin" : "staff",
    stage: row.stage === "preview" ? "preview" : "production",
    technicianId: row.technician_id ? String(row.technician_id) : null,
  };
}

export async function seedAccounts(stage: Stage, query: Query = sql): Promise<void> {
  for (const account of STARTER_ACCOUNTS) {
    const id = stage === "preview" ? `user_${account.username}_preview` : `user_${account.username}`;
    await query(
      `insert into users (id, stage, username, display_name, password_hash, role)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do nothing`,
      [id, stage, account.username, account.displayName, account.passwordHash, account.role],
    );
  }
}

export async function findUser(stage: Stage, username: string): Promise<(ShopUser & { passwordHash: string }) | null> {
  const rows = await sql<UserRow & { password_hash: string }>(
    `select id, username, display_name, role, stage, technician_id, password_hash
     from users where stage = $1 and username = $2`,
    [stage, username],
  );
  const row = rows[0];
  if (!row) return null;
  return { ...asUser(row), passwordHash: row.password_hash };
}

export async function userFromSession(sessionId: string, stage: Stage): Promise<ShopUser | null> {
  const rows = await sql<UserRow>(
    `select u.id, u.username, u.display_name, u.role, u.stage, u.technician_id
     from sessions s
     join users u on u.id = s.user_id
     where s.id = $1 and s.stage = $2 and s.expires_at > now()`,
    [sessionId, stage],
  );
  const row = rows[0];
  return row ? asUser(row) : null;
}

export async function openSession(userId: string, stage: Stage): Promise<string> {
  const id = newSessionId();
  await sql(
    `insert into sessions (id, user_id, stage, expires_at)
     values ($1, $2, $3, now() + interval '30 days')`,
    [id, userId, stage],
  );
  return id;
}

export async function replaceSession(userId: string, stage: Stage): Promise<string> {
  const id = newSessionId();
  await sql(`delete from sessions where user_id = $1`, [userId]);
  await sql(
    `insert into sessions (id, user_id, stage, expires_at)
     values ($1, $2, $3, now() + interval '30 days')`,
    [id, userId, stage],
  );
  return id;
}

export async function closeSession(sessionId: string): Promise<void> {
  await sql(`delete from sessions where id = $1`, [sessionId]);
}

export async function changeOwnPassword(userId: string, current: string, next: string): Promise<boolean> {
  const rows = await sql<{ password_hash: string }>(`select password_hash from users where id = $1`, [userId]);
  const row = rows[0];
  if (!row || !verifyPassword(current, row.password_hash)) return false;
  await sql(`update users set password_hash = $2 where id = $1`, [userId, hashPassword(next)]);
  return true;
}
