import { writeAudit } from "@/lib/audit";
import { sql, withTransaction, type Query } from "@/lib/db";
import { SERVICE_GROUPS, SERVICES } from "@/lib/services";
import type { CatalogService, ServiceCategory, Stage } from "@/lib/types";

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function asIntOrNull(value: unknown): number | null {
  if (value == null) return null;
  return asInt(value);
}

export function mapService(row: Record<string, unknown>): CatalogService {
  return {
    id: String(row.id),
    key: String(row.key),
    name: String(row.name),
    priceCents: asIntOrNull(row.price_cents),
    durationMinutes: asInt(row.duration_minutes),
    categoryId: String(row.category_id),
    categoryName: String(row.category_name ?? ""),
    manualPrice: Boolean(row.manual_price),
    active: Boolean(row.active),
    sortOrder: asInt(row.sort_order),
  };
}

const serviceSelect = `
  select s.id, s.key, s.name, s.price_cents, s.duration_minutes, s.category_id,
         s.manual_price, s.active, s.sort_order, c.name as category_name
  from services s
  join service_categories c on c.id = s.category_id
`;

export async function listServices(stage: Stage, includeInactive = false): Promise<CatalogService[]> {
  const rows = await sql(
    `${serviceSelect}
     where s.stage = $1 and ($2::boolean or s.active = true)
     order by c.sort_order asc, s.sort_order asc, s.name asc`,
    [stage, includeInactive],
  );
  return rows.map(mapService);
}

export async function listCategories(stage: Stage): Promise<ServiceCategory[]> {
  const rows = await sql(
    `select id, name, sort_order from service_categories where stage = $1 order by sort_order asc, name asc`,
    [stage],
  );
  return rows.map((row) => ({ id: String(row.id), name: String(row.name), sortOrder: asInt(row.sort_order) }));
}

export async function serviceById(query: Query, stage: Stage, id: string): Promise<CatalogService | null> {
  const rows = await query<Record<string, unknown>>(
    `${serviceSelect} where s.stage = $1 and s.id = $2`,
    [stage, id],
  );
  return rows[0] ? mapService(rows[0]) : null;
}

export async function categoryIdFor(stage: Stage, name: string, query: Query = sql): Promise<string> {
  const trimmed = name.trim();
  const existing = await query<{ id: string }>(
    `select id from service_categories where stage = $1 and name = $2`,
    [stage, trimmed],
  );
  if (existing[0]) return String(existing[0].id);
  const id = crypto.randomUUID();
  const order = await query<{ next: number }>(
    `select coalesce(max(sort_order), 0)::int + 1 as next from service_categories where stage = $1`,
    [stage],
  );
  await query(
    `insert into service_categories (id, stage, name, sort_order) values ($1, $2, $3, $4)`,
    [id, stage, trimmed, asInt(order[0]?.next) || 1],
  );
  return id;
}

export async function createService(
  stage: Stage,
  actorId: string,
  input: {
    name: string;
    priceCents: number | null;
    durationMinutes: number;
    categoryName: string;
    manualPrice: boolean;
  },
): Promise<{ service: CatalogService } | { error: string }> {
  if (!input.manualPrice && input.priceCents == null) return { error: "请填写价格" };
  return withTransaction(async (query) => {
    const categoryId = await categoryIdFor(stage, input.categoryName, query);
    const order = await query<{ next: number }>(
      `select coalesce(max(sort_order), 0)::int + 1 as next from services where stage = $1`,
      [stage],
    );
    const id = crypto.randomUUID();
    const key = `custom-${id.slice(0, 8)}`;
    await query(
      `insert into services (
         id, stage, key, name, price_cents, duration_minutes, category_id, manual_price, active, sort_order
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)`,
      [id, stage, key, input.name, input.manualPrice ? null : input.priceCents, input.durationMinutes, categoryId, input.manualPrice, asInt(order[0]?.next)],
    );
    await writeAudit(query, {
      stage,
      actorId,
      action: "service.create",
      entity: "service",
      entityId: id,
      detail: input.name,
    });
    const service = await serviceById(query, stage, id);
    if (!service) return { error: "没有加上这个项目" };
    return { service };
  });
}

export async function updateService(
  stage: Stage,
  actorId: string,
  id: string,
  patch: {
    name?: string;
    priceCents?: number | null;
    durationMinutes?: number;
    categoryName?: string;
    manualPrice?: boolean;
    active?: boolean;
  },
): Promise<{ service: CatalogService } | { error: string } | null> {
  const current = await serviceById(sql, stage, id);
  if (!current) return null;
  const manual = patch.manualPrice ?? current.manualPrice;
  const price = patch.priceCents === undefined ? current.priceCents : patch.priceCents;
  if (!manual && (price == null || price <= 0)) return { error: "请填写价格" };
  const categoryId = patch.categoryName ? await categoryIdFor(stage, patch.categoryName) : current.categoryId;
  const rows = await sql(
    `update services
     set name = $3, price_cents = $4, duration_minutes = $5, category_id = $6, manual_price = $7, active = $8
     where id = $1 and stage = $2
     returning id`,
    [
      id,
      stage,
      patch.name ?? current.name,
      manual ? null : price,
      patch.durationMinutes ?? current.durationMinutes,
      categoryId,
      manual,
      patch.active ?? current.active,
    ],
  );
  if (rows.length === 0) return null;
  const priceChanged = !manual && price !== current.priceCents;
  await writeAudit(sql, {
    stage,
    actorId,
    action: priceChanged ? "service.price" : "service.update",
    entity: "service",
    entityId: id,
    detail: priceChanged ? `${current.name} ${current.priceCents ?? ""} -> ${price}` : (patch.name ?? current.name),
  });
  const service = await serviceById(sql, stage, id);
  return service ? { service } : null;
}

export async function seedCatalog(stage: Stage, query: Query = sql): Promise<void> {
  for (const [index, group] of SERVICE_GROUPS.entries()) {
    const id = `cat_${stage}_${group.id}`;
    await query(
      `insert into service_categories (id, stage, name, sort_order)
       values ($1, $2, $3, $4)
       on conflict (id) do nothing`,
      [id, stage, group.label, index],
    );
  }
  for (const [index, service] of SERVICES.entries()) {
    const id = `svc_${stage}_${service.key}`;
    const categoryId = `cat_${stage}_${service.group}`;
    await query(
      `insert into services (
         id, stage, key, name, price_cents, duration_minutes, category_id, manual_price, active, sort_order
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)
       on conflict (id) do nothing`,
      [
        id,
        stage,
        service.key,
        service.name,
        service.cents,
        service.minutes,
        categoryId,
        service.cents == null,
        index,
      ],
    );
  }
}
