import type { AdminNavigationItem } from "@/features/admin/navigation";

export function AdminModulePage({ item }: { item: AdminNavigationItem }) {
  return (
    <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8 lg:px-10">
      <p className="text-xs font-bold uppercase tracking-widest text-[#3e7230]">渠道管理</p>
      <h1 className="mt-2 font-serif text-3xl font-bold">{item.label}</h1>
      <p className="mt-2 text-sm text-black/70">{item.description}</p>
      <section className="mt-6 max-w-3xl rounded-2xl border border-black/10 bg-white p-6">
        <h2 className="font-bold">暂未连接</h2>
        <p className="mt-3 text-sm leading-6 text-black/70">
          尚未启用此渠道的数据同步。此处不统计外部订单或会话，请先在相应平台查看。启用前需核对数据授权范围、测试账户、回调验签和对账规则。
        </p>
        {item.href === "/admin/channels/google" && (
          <p className="mt-3 text-sm font-semibold">Google Search Console 的站点地图提交记录在「数据同步」中单独管理。</p>
        )}
      </section>
    </main>
  );
}
