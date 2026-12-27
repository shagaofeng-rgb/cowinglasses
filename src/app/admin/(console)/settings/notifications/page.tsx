import Link from "next/link";
import { businessDetails } from "@/config/business";
import { requirePermission } from "@/lib/admin/auth";
import { getNotificationIntegrationStatus } from "@/lib/commerce/providers/config";

export default async function NotificationSettingsPage() {
  await requirePermission("settings.read");
  const integration = getNotificationIntegrationStatus();
  return (
    <div className="mx-auto max-w-5xl px-5 py-7 sm:px-8 lg:px-10">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#538a42]">数据与系统</p>
      <h1 className="mt-2 font-serif text-4xl font-bold tracking-[-0.04em]">通知设置</h1>
      <section className="mt-6 rounded-2xl border border-black/10 bg-white p-6">
        <span className={`rounded-full px-3 py-1.5 text-sm font-bold ${integration.configured ? "bg-[#edf4e9] text-[#3e752e]" : "bg-[#fff4df] text-[#9a5a00]"}`}>
          {integration.configured ? "SMTP 已配置" : "等待 SMTP 配置"}
        </span>
        <h2 className="mt-4 text-xl font-bold">采购询价邮件</h2>
        <p className="mt-3 text-sm text-black/65">新询价、联系和质保请求保存后，通知发送至 {businessDetails.supportEmail}。</p>
        <Link href="/admin/sync" className="mt-3 inline-block text-sm font-bold text-[#3e7230] underline">查看邮件任务回执</Link>
        {integration.missing.length > 0 && (
          <ul className="mt-6 grid gap-2 font-mono text-xs text-black/65" aria-label="待配置变量">
            {integration.missing.map((item) => <li key={item}>{item}</li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
