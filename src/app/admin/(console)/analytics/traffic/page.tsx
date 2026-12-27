import Link from "next/link";
import { DateRangeFilter } from "@/components/admin/date-range-filter";
import { getDateRange } from "@/lib/admin/date-range";
import { getTrafficSummary } from "@/lib/analytics/traffic";
import { requirePermission } from "@/lib/admin/auth";

function displayTime(value: Date | string | null) {
  if (!value) return "暂无记录";
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default async function TrafficPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  await requirePermission("analytics.read");
  const range = getDateRange(await searchParams);
  const summary = await getTrafficSummary(range);
  const metrics = [["页面浏览", summary.pageViews], ["访问会话", summary.sessions], ["匿名访客", summary.visitors], ["商品浏览", summary.productViews], ["加入购物车", summary.carts], ["开始结账", summary.checkouts], ["创建订单", summary.orders], ["开始询价",summary.quoteStarted],["询价提交",summary.quoteSubmitted],["客服表单提交",summary.formsSubmitted]];
  return (
    <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="font-serif text-4xl font-bold">访问分析</h1><p className="mt-2 max-w-3xl text-sm text-black/65">仅统计已同意分析的访问。此处按北京时间筛选原始事件，日汇总按会话开始日（UTC）归档。提交事件用于观察流程，业务数量以询价和客户表单为准。</p>
          <p className="mt-2 text-sm text-black/55">明细缓存每 60 秒刷新。总会话含 {summary.qaSessions} 次已标记测试访问，流量统计不等同于服务器请求数。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/analytics/visitors" className="rounded-xl bg-[#17231c] px-4 py-2.5 text-sm font-bold text-white">查看访客明细</Link>
          <Link href="/admin/analytics/paths" className="rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-bold">查看访问路径</Link>
        </div>
      </div>
      <dl className="mt-5 grid gap-3 rounded-2xl border border-black/10 bg-white p-4 text-sm sm:grid-cols-3">
        <div><dt className="text-black/55">最近访问入库</dt><dd className="mt-1 font-semibold">{displayTime(summary.latestEventAt)}</dd></div>
        <div><dt className="text-black/55">最近汇总任务完成</dt><dd className="mt-1 font-semibold">{displayTime(summary.latestRollupRunAt)}</dd></div>
        <div><dt className="text-black/55">最近汇总数据写入</dt><dd className="mt-1 font-semibold">{displayTime(summary.latestRollupAt)}</dd></div>
      </dl>
      <form className="mt-5 rounded-2xl border border-black/10 bg-white p-4">
        <DateRangeFilter range={range}/>
        <button className="mt-3 rounded-xl bg-[#17231c] px-4 py-2.5 text-sm font-bold text-white">更新分析</button>
      </form>
      <section className="my-4 rounded-2xl border border-black/10 bg-white p-5">
        <h2 className="font-semibold">业务入库与访问对照</h2>
        <p className="mt-2 text-sm">采购询价 {summary.persistedInquiries} 笔，其中 {summary.linkedInquiries} 笔有同期同编号的授权访问记录。联系和质保 {summary.persistedForms} 笔。</p>
        <p className="mt-1 text-xs leading-5 text-black/70">以上入库数量不含订阅和 @example.test 记录，另有 {summary.qaInquiries} 笔测试询价。拒绝分析不影响提交。邮件接收需另查收件箱。</p>
      </section>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-black/10 bg-white p-5">
          <p className="text-sm text-black/55">{label}</p><p className="mt-3 text-3xl font-bold">{value}</p>
        </article>)}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-black/10 bg-white">
          <h2 className="border-b border-black/8 p-5 font-serif text-2xl font-bold">访问来源</h2>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f5f7f4]"><tr><th className="p-4">来源 / 媒介</th><th className="p-4">会话</th><th className="p-4">访客</th></tr></thead>
            <tbody>{summary.sources.length ? summary.sources.map((row) => (
              <tr key={JSON.stringify([row.source, row.medium])} className="border-t border-black/8">
                <td className="break-all p-4"><strong>{row.source ?? "未知"}</strong><span className="ms-2 text-xs text-black/55">{row.medium ?? "—"}</span></td>
                <td className="p-4">{row.sessions}</td><td className="p-4">{row.visitors}</td>
              </tr>
            )) : <tr><td colSpan={3} className="p-8 text-center text-black/55">当前日期范围内暂无来源记录。</td></tr>}</tbody>
          </table>
        </section>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-black/10 bg-white">
          <h2 className="border-b border-black/8 p-5 font-serif text-2xl font-bold">访问国家 / 地区</h2>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f5f7f4]"><tr><th className="p-4">国家 / 地区</th><th className="p-4">会话数</th></tr></thead>
            <tbody>{summary.countries.length ? summary.countries.map((row) => (
              <tr key={row.countryCode ?? "unknown"} className="border-t border-black/8">
                <td className="p-4"><strong>{row.countryName ?? "未知"}</strong><span className="ms-2 text-xs text-black/55">{row.countryCode ?? "—"}</span></td><td className="p-4">{row.sessions}</td>
              </tr>
            )) : <tr><td colSpan={2} className="p-8 text-center text-black/55">当前日期范围内暂无地区记录。</td></tr>}</tbody>
          </table>
        </section>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-black/10 bg-white lg:col-span-2">
          <h2 className="border-b border-black/8 p-5 font-serif text-2xl font-bold">热门页面</h2>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f5f7f4]"><tr><th className="p-4">页面路径</th><th className="p-4">浏览量</th></tr></thead>
            <tbody>{summary.paths.length ? summary.paths.map((row) => (
              <tr key={row.path} className="border-t border-black/8"><td className="break-all p-4 font-mono text-xs">{row.path || "/"}</td><td className="p-4">{row.views}</td></tr>
            )) : <tr><td colSpan={2} className="p-8 text-center text-black/55">当前日期范围内暂无访问事件。</td></tr>}</tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
