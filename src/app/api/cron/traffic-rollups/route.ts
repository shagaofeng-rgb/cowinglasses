import { sendOperationsAlert } from "@/lib/commerce/quote-email";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { rebuildTrafficDailyRollups } from "@/lib/analytics/traffic";
import { purgeExpiredRawIps } from "@/lib/analytics/visit-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ success: false }, { status: 401 });
  try {
    await Promise.all([rebuildTrafficDailyRollups(), purgeExpiredRawIps()]);
    revalidateTag("traffic-analytics", "max");
    return NextResponse.json({ success: true, message: "Traffic rollups refreshed." });
  } catch (error) {
    await sendOperationsAlert("流量汇总失败", "请在后台核对最新汇总时间和运行日志。");
    console.error("Traffic rollup failed", { cause: error instanceof Error ? error.name : "Unknown" });
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
