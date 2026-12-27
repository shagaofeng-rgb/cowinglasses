import "server-only";
import { unstable_cache } from "next/cache";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { quoteRequests, storeSettings, storefrontEvents, trafficDailyRollups, webSessions } from "@/db/schema";
import type { DateRange } from "@/lib/admin/date-range";

type Summary = {
  pageViews: number;
  qaSessions:number;
  qaInquiries:number;
  persistedInquiries:number;
  persistedForms:number;
  linkedInquiries:number;
  quoteStarted:number;
  quoteSubmitted:number;
  formsSubmitted:number;
  sessions: number;
  visitors: number;
  productViews: number;
  carts: number;
  checkouts: number;
  orders: number;
  paths: { path: string | null; views: number }[];
  countries: { countryCode: string | null; countryName: string | null; sessions: number }[];
  sources: { source: string | null; medium: string | null; sessions: number; visitors: number }[];
  devices: { deviceType: string | null; sessions: number }[];
  latestEventAt: Date | null;
  latestRollupAt: Date | null;
  latestRollupRunAt: Date | null;
};

function asDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.valueOf()) ? null : parsed;
  }
  return null;
}

const trafficRollupSetting = "traffic_rollup_health";

export async function getTrafficRollupLastRun(): Promise<Date | null> {
  const [record] = await getDatabase().select({ value: storeSettings.value }).from(storeSettings)
    .where(eq(storeSettings.key, trafficRollupSetting)).limit(1).catch(() => []);
  return asDate(record?.value.completedAt);
}

const loadSummary = unstable_cache(async (from: string, to: string): Promise<Summary> => {
  const db = getDatabase();
  const start = new Date(from);
  const end = new Date(to);
  const [eventMetrics, sessionMetrics, paths, countries, sources, devices, leads] = await Promise.all([
    db.select({
      persistedForms: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'support_form' and ${storefrontEvents.metadata}->>'kind' in ('support','warranty') and coalesce(${storefrontEvents.metadata}->>'email','') not ilike '%@example.test')`,
      quoteStarted: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'quote_started')`,
      quoteSubmitted: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'quote_submitted')`,
      formsSubmitted: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'support_submitted' and ${storefrontEvents.metadata}->>'kind' in ('support','warranty'))`,
      pageViews: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'page_view')`,
      productViews: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'product_view')`,
      carts: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'add_to_cart')`,
      checkouts: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'begin_checkout')`,
      orders: sql<string>`count(*) filter (where ${storefrontEvents.eventName} = 'order_created')`,
    }).from(storefrontEvents).where(and(gte(storefrontEvents.createdAt, start), lte(storefrontEvents.createdAt, end))),
    db.select({ qaSessions:sql<string>`count(*) filter (where lower(${webSessions.source}) in ('cowin-qa','qa','release-qa'))`, sessions: sql<string>`count(*)`, visitors: sql<string>`count(distinct ${webSessions.visitorId})` }).from(webSessions).where(and(gte(webSessions.startedAt, start), lte(webSessions.startedAt, end))),
    db.select({ path: storefrontEvents.path, views: sql<string>`count(*)` }).from(storefrontEvents).where(and(gte(storefrontEvents.createdAt, start), lte(storefrontEvents.createdAt, end), sql`${storefrontEvents.eventName} = 'page_view'`)).groupBy(storefrontEvents.path).orderBy(desc(sql`count(*)`)).limit(20),
    db.select({ countryCode: webSessions.countryCode, countryName: webSessions.countryName, sessions: sql<string>`count(*)` }).from(webSessions).where(and(gte(webSessions.startedAt, start), lte(webSessions.startedAt, end))).groupBy(webSessions.countryCode, webSessions.countryName).orderBy(desc(sql`count(*)`)).limit(12),
    db.select({ source: webSessions.source, medium: webSessions.medium, sessions: sql<string>`count(*)`, visitors: sql<string>`count(distinct ${webSessions.visitorId})` }).from(webSessions).where(and(gte(webSessions.startedAt, start), lte(webSessions.startedAt, end))).groupBy(webSessions.source, webSessions.medium).orderBy(desc(sql`count(*)`)).limit(12),
    db.select({ deviceType: webSessions.deviceType, sessions: sql<string>`count(*)` }).from(webSessions).where(and(gte(webSessions.startedAt, start), lte(webSessions.startedAt, end))).groupBy(webSessions.deviceType).orderBy(desc(sql`count(*)`)).limit(6),
    db.select({
      qa:sql<string>`count(*) filter(where ${quoteRequests.email} ilike '%@example.test')`,
      actual:sql<string>`count(*) filter(where ${quoteRequests.email} not ilike '%@example.test')`,
      linked:sql<string>`count(*) filter(where ${quoteRequests.email} not ilike '%@example.test' and ${quoteRequests.reference} in
        (select e.metadata->>'reference' from storefront_events e where e.event_name='quote_submitted' and e.visit_session_id is not null and e.created_at between ${from}::timestamptz and ${to}::timestamptz))`
    }).from(quoteRequests).where(and(gte(quoteRequests.createdAt,start),lte(quoteRequests.createdAt,end)))
  ]);
  // Status metadata must never take down the operational dashboard. This also
  // lets an older production database continue serving live raw-event metrics
  // until its optional rollup table has been migrated.
  const [latestEvent, latestRollup, latestRollupRunAt] = await Promise.all([
    db.select({ latestEventAt: sql<unknown>`max(${storefrontEvents.createdAt})` }).from(storefrontEvents).where(sql`${storefrontEvents.visitSessionId} is not null`).catch(() => []),
    db.select({ latestRollupAt: sql<unknown>`max(${trafficDailyRollups.updatedAt})` }).from(trafficDailyRollups).catch(() => []),
    getTrafficRollupLastRun(),
  ]);
  return {
    qaSessions:Number(sessionMetrics[0]?.qaSessions ?? 0),
    persistedForms:Number(eventMetrics[0]?.persistedForms??0),
    persistedInquiries:Number(leads[0]?.actual??0),
    qaInquiries:Number(leads[0]?.qa??0),
    linkedInquiries:Number(leads[0]?.linked??0),
    quoteStarted: Number(eventMetrics[0]?.quoteStarted ?? 0),
    quoteSubmitted: Number(eventMetrics[0]?.quoteSubmitted ?? 0),
    formsSubmitted: Number(eventMetrics[0]?.formsSubmitted ?? 0),
    pageViews: Number(eventMetrics[0]?.pageViews ?? 0),
    productViews: Number(eventMetrics[0]?.productViews ?? 0),
    carts: Number(eventMetrics[0]?.carts ?? 0),
    checkouts: Number(eventMetrics[0]?.checkouts ?? 0),
    orders: Number(eventMetrics[0]?.orders ?? 0),
    sessions: Number(sessionMetrics[0]?.sessions ?? 0),
    visitors: Number(sessionMetrics[0]?.visitors ?? 0),
    paths: paths.map((row) => ({ path: row.path, views: Number(row.views) })),
    countries: countries.map((row) => ({ countryCode: row.countryCode, countryName: row.countryName, sessions: Number(row.sessions) })),
    sources: sources.map((row) => ({ source: row.source, medium: row.medium, sessions: Number(row.sessions), visitors: Number(row.visitors) })),
    devices: devices.map((row) => ({ deviceType: row.deviceType, sessions: Number(row.sessions) })),
    latestEventAt: asDate(latestEvent[0]?.latestEventAt),
    latestRollupAt: asDate(latestRollup[0]?.latestRollupAt),
    latestRollupRunAt,
  };
}, ["traffic-analytics-summary-v2"], { revalidate: 60, tags: ["traffic-analytics"] });

export function getTrafficSummary(range: DateRange) {
  return loadSummary(range.from.toISOString(), range.to.toISOString());
}

/**
 * Refreshes the rolling window that can still receive late events. Historical
 * days are immutable rollups; the current and previous day stay recomputable.
 */
export async function rebuildTrafficDailyRollups(days = 2) {
  const db = getDatabase();
  const safeDays = Math.min(Math.max(Math.trunc(days), 1), 7);
  await db.transaction(async (tx) => {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cowin-traffic-rollup'))`);
  await tx.execute(sql`
    delete from traffic_daily_rollups
    where day >= (current_date - (${safeDays} * interval '1 day'))::date
  `);
  await tx.execute(sql`
    insert into traffic_daily_rollups (day, source, medium, country_code, sessions, visitors, page_views, add_to_carts, checkouts, orders, updated_at)
    select
      (s.started_at at time zone 'UTC')::date as day,
      coalesce(s.source, 'direct') as source,
      coalesce(s.medium, 'none') as medium,
      coalesce(s.country_code, 'unknown') as country_code,
      count(distinct s.id)::integer as sessions,
      count(distinct s.visitor_id)::integer as visitors,
      count(e.id) filter (where e.event_name = 'page_view')::integer as page_views,
      count(e.id) filter (where e.event_name = 'add_to_cart')::integer as add_to_carts,
      count(e.id) filter (where e.event_name = 'begin_checkout')::integer as checkouts,
      count(e.id) filter (where e.event_name = 'order_created')::integer as orders,
      now()
    from web_sessions s
    left join storefront_events e on e.visit_session_id = s.id
    where s.started_at >= (current_date - (${safeDays} * interval '1 day'))
    group by 1, 2, 3, 4
  `);
    const completedAt = new Date();
    const value = { completedAt: completedAt.toISOString() };
    await tx.insert(storeSettings).values({ key: trafficRollupSetting, value, updatedAt: completedAt })
      .onConflictDoUpdate({ target: storeSettings.key, set: { value, updatedAt: completedAt } });
  });
}
