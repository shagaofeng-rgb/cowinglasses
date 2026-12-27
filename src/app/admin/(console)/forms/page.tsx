import { revalidatePath } from "next/cache";
import { writeAuditLog } from "@/lib/admin/audit";
import { sql } from "drizzle-orm";
import { and, count, desc, eq, gte, lte } from "drizzle-orm";
import { DateRangeFilter } from "@/components/admin/date-range-filter";
import { PageSizeSelect } from "@/components/admin/page-size-select";
import { TablePagination } from "@/components/admin/table-pagination";
import { getDatabase } from "@/db/client";
import { storefrontEvents } from "@/db/schema";
import { requirePermission, getAdminPermissionCodes } from "@/lib/admin/auth";
import { dateRangeQuery, getDateRange } from "@/lib/admin/date-range";
import { getAdminPageHref, getAdminPagination } from "@/lib/admin/pagination";

type Submission = {
  state?: string;
  kind?: string;
  name?: string;
  email?: string;
  orderNumber?: string;
  productModel?: string;
  message?: string;
  mediaUrl?: string;
  submissionId?: string;
};
type Search = {
  kind?: string;
  state?: string;
  range?: string;
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
};

async function changeStatus(form: FormData) {
  "use server";
  const admin = await requirePermission("customers.update");
  const id = String(form.get("id"));
  const state = String(form.get("state"));
  if (!["new", "in_progress", "closed"].includes(state) || !/^[a-f0-9-]{36}$/.test(id)) return;
  const [saved] = await getDatabase()
    .update(storefrontEvents)
    .set({
      metadata: sql`jsonb_set(${storefrontEvents.metadata},'{state}',to_jsonb(${state}::text))`,
    })
    .where(and(eq(storefrontEvents.id, id), eq(storefrontEvents.eventName, "support_form")))
    .returning({ id: storefrontEvents.id });
  if (saved)
    await writeAuditLog({
      actorId: admin.id,
      action: "form." + state,
      resourceType: "support_form",
      resourceId: id,
      result: "success",
    });
  revalidatePath("/admin/forms");
}
export default async function CustomerFormsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const admin = await requirePermission("customers.read");
  const editable = (await getAdminPermissionCodes(admin.id)).includes("customers.update");
  const query = await searchParams;
  const range = getDateRange({ ...query, range: query.range ?? "month" });
  const { page, pageSize, offset } = getAdminPagination(query, 20);
  const db = getDatabase();
  const where = and(
    gte(storefrontEvents.createdAt, range.from),
    lte(storefrontEvents.createdAt, range.to),
    eq(storefrontEvents.eventName, "support_form"),
    query.kind ? sql`${storefrontEvents.metadata}->>'kind' = ${query.kind}` : undefined,
    query.state ? sql`coalesce(${storefrontEvents.metadata}->>'state','new') = ${query.state}` : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(storefrontEvents).where(where);
  const rows = await db
    .select({
      id: storefrontEvents.id,
      createdAt: storefrontEvents.createdAt,
      metadata: storefrontEvents.metadata,
    })
    .from(storefrontEvents)
    .where(where)
    .orderBy(desc(storefrontEvents.createdAt),desc(storefrontEvents.id))
    .limit(pageSize)
    .offset(offset);
  const params = { ...dateRangeQuery(range), kind: query.kind, state: query.state, pageSize: String(pageSize) };
  const href = (nextPage: number) => getAdminPageHref("/admin/forms", params, nextPage);

  return (
    <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8 lg:px-10">
      <h1 className="font-serif text-4xl font-bold">客户表单</h1>
      <p className="mt-2 text-sm text-black/55">联系、保修与订阅在此跟进。采购询价请到询价管理。</p>
      <form className="mt-5 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-black/10 bg-white p-4">
        <DateRangeFilter range={range} preserve={{ pageSize: String(pageSize) }} />
        <div className="flex flex-wrap items-end gap-3">
          <select name="kind" aria-label="类型" defaultValue={query.kind ?? ""}>
            <option value="">全部类型</option>
            <option value="support">联系</option>
            <option value="warranty">质保</option>
            <option value="newsletter">订阅</option>
          </select>
          <select name="state" aria-label="状态" defaultValue={query.state ?? ""}>
            <option value="">全部状态</option>
            <option value="new">待跟进</option>
            <option value="in_progress">跟进中</option>
            <option value="closed">已处理</option>
          </select>
          <PageSizeSelect value={pageSize} />
          <button className="rounded-xl bg-[#17231c] px-4 py-2.5 text-sm font-bold text-white">筛选表单</button>
        </div>
      </form>
      <section className="mt-6 overflow-hidden rounded-2xl border border-black/10 bg-white">
        <div className="grid gap-4 p-4">
          {rows.length ? (
            rows.map((row) => {
              const submission = row.metadata as Submission;
              return (
                <article key={row.id} className="rounded-2xl border border-black/10 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="rounded-full bg-[#edf4e9] px-3 py-1 text-xs font-bold text-[#397431]">
                      {submission.kind === "warranty"
                        ? "保修申请"
                        : submission.kind === "newsletter"
                          ? "订阅"
                          : "联系支持"}
                    </span>
                    <div className="text-right">
                      <time className="block text-xs text-black/50">{row.createdAt.toLocaleString("zh-CN")}</time>
                      <code className="mt-1 inline-block text-xs text-black/60">
                        {submission.submissionId || row.id}
                      </code>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <p>
                      <strong>客户：</strong>
                      {submission.name || "—"}
                    </p>
                    <p>
                      <strong>邮箱：</strong>
                      {submission.email || "—"}
                    </p>
                    {submission.orderNumber ? (
                      <p>
                        <strong>订单号：</strong>
                        {submission.orderNumber}
                      </p>
                    ) : null}
                    {submission.productModel ? (
                      <p>
                        <strong>产品：</strong>
                        {submission.productModel}
                      </p>
                    ) : null}
                  </div>
                  {submission.message ? (
                    <p className="mt-4 whitespace-pre-wrap rounded-xl bg-[#f5f7f4] p-4 text-sm leading-6">
                      {submission.message}
                    </p>
                  ) : null}
                  {submission.mediaUrl ? (
                    <a
                      className="mt-4 inline-block text-sm font-bold text-[#477a39] underline"
                      href={submission.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      查看客户提供的媒体链接
                    </a>
                  ) : null}
                  <form
                    action={changeStatus}
                    className="mt-4 flex flex-wrap items-center gap-3 border-t border-black/10 pt-3"
                  >
                    <input type="hidden" name="id" value={row.id} />
                    <select
                      aria-label="处理进度"
                      name="state"
                      key={submission.state}
                      disabled={!editable}
                      defaultValue={submission.state ?? "new"}
                      className="rounded-md border border-black/15 px-3 py-2"
                    >
                      <option value="new">待跟进</option>
                      <option value="in_progress">跟进中</option>
                      <option value="closed">已处理</option>
                    </select>
                    {editable && (
                      <button className="rounded-lg bg-[#17231c] px-4 py-2 text-sm text-white">更新进度</button>
                    )}
                  </form>
                </article>
              );
            })
          ) : (
            <div className="rounded-2xl border border-dashed border-black/15 bg-white p-14 text-center text-black/55">
              当前日期范围内暂无前台表单提交。
            </div>
          )}
        </div>
        <TablePagination page={page} pageSize={pageSize} total={total} href={href} label="份表单" />
      </section>
    </main>
  );
}
