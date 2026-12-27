import { and, count, eq, inArray, lt, min, or } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { syncJobs } from "@/db/schema";
import { isCronAuthorized } from "@/lib/news/cron-auth";
import { getSmtpConfiguration } from "@/lib/commerce/providers/config";
import { deliverQueuedQuoteEmails, pendingMail, mailTypes, sendOperationsAlert } from "@/lib/commerce/quote-email";
import { getTrafficRollupLastRun } from "@/lib/analytics/traffic";

export const maxDuration = 60;
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) return Response.json({ ok: false }, { status: 401 });
  const smtp = getSmtpConfiguration();
  const selected = smtp ? await deliverQueuedQuoteEmails(smtp) : 0;
  const [[unresolved], last] = await Promise.all([
    getDatabase()
      .select({ total: count(), oldest: min(syncJobs.createdAt) })
      .from(syncJobs)
      .where(
        or(
          and(pendingMail, lt(syncJobs.createdAt, new Date(Date.now() - 3600000))),
          and(
            inArray(syncJobs.type, mailTypes),
            or(
              eq(syncJobs.status, "failed"),
              and(eq(syncJobs.status, "running"), lt(syncJobs.startedAt, new Date(Date.now() - 600000))),
            ),
          ),
        ),
      ),
    getTrafficRollupLastRun(),
  ]);
  const stale = !last || Date.now() - last.valueOf() > 36 * 3600000;
  const ok = !!smtp && !stale && unresolved.total === 0;
  if (!ok)
    await sendOperationsAlert(
      "运营任务待处理",
      `邮件待复核 ${unresolved.total} 项。流量汇总${stale ? "超过 36 小时未更新" : "正常"}。请查看 /admin/sync。`,
    );
  return Response.json(
    { ok, selected, unresolved, stale },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
