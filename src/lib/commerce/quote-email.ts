import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { createTransport } from "nodemailer";
import { businessDetails } from "@/config/business";
import { siteConfig } from "@/config/site";
import { getDatabase } from "@/db/client";
import { productSkus, quoteRequests, syncJobs } from "@/db/schema";
import { quoteEmailJobType, type getSmtpConfiguration } from "@/lib/commerce/providers/config";

type SmtpConfiguration = NonNullable<ReturnType<typeof getSmtpConfiguration>>;

export async function deliverQueuedQuoteEmails(smtp: SmtpConfiguration) {
  const jobs = await getDatabase().select({ id: syncJobs.id }).from(syncJobs)
    .where(and(eq(syncJobs.type, quoteEmailJobType), eq(syncJobs.status, "queued")))
    .orderBy(asc(syncJobs.createdAt), asc(syncJobs.id))
    .limit(3);
  await Promise.all(jobs.map(({ id }) => sendQueuedQuoteEmail(id, smtp)));
  return jobs.length;
}

export async function sendQueuedQuoteEmail(quoteId: string, smtp: SmtpConfiguration) {
  const db = getDatabase();
  const job = and(eq(syncJobs.id, quoteId), eq(syncJobs.type, quoteEmailJobType));
  const running = and(job, eq(syncJobs.status, "running"));
  let claimed = false;
  let accepted = false;

  try {
    // A repeated request can dispatch an unclaimed job. Only one worker can send it.
    const [claim] = await db.update(syncJobs).set({ status: "running", startedAt: new Date() })
      .where(and(job, eq(syncJobs.status, "queued"))).returning({ id: syncJobs.id });
    if (!claim) return;
    claimed = true;

    const [quote] = await db.select({
      reference: quoteRequests.reference,
      model: quoteRequests.model,
      sku: productSkus.sku,
      quantity: quoteRequests.quantity,
      purpose: quoteRequests.purpose,
    }).from(quoteRequests).leftJoin(productSkus, eq(quoteRequests.skuId, productSkus.id))
      .where(eq(quoteRequests.id, quoteId));
    if (!quote) throw new Error("Quote missing");

    const transport = createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      requireTLS: !smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 8_000,
      greetingTimeout: 6_000,
      socketTimeout: 9_000,
      tls: { minVersion: "TLSv1.2" },
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const info = await transport.sendMail({
      from: smtp.from,
      to: businessDetails.supportEmail,
      messageId: `<quote-${quoteId}@cowinglasses.com>`,
      subject: `[CoWin RFQ] ${quote.reference}`,
      text: [
        "A new CoWin Glasses inquiry is ready for review.",
        "",
        `Inquiry: ${quote.reference}`,
        `Model: ${quote.model ?? "Any model"}`,
        `SKU: ${quote.sku ?? "Any SKU"}`,
        `Quantity: ${quote.quantity}`,
        `Purpose: ${quote.purpose}`,
        "",
        new URL(`/admin/quotes/${quoteId}`, siteConfig.url).href,
      ].join("\n"),
    });
    if (info.accepted.length !== 1 || info.rejected.length) throw new Error("Recipient not accepted");
    accepted = true;
    await db.update(syncJobs).set({
      status: "succeeded",
      result: { reference: quote.reference, messageId: info.messageId, smtpAccepted: true },
      finishedAt: new Date(),
    }).where(running);
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    const safeCode = typeof code === "string" && /^[A-Z0-9_]{1,32}$/.test(code) ? code : null;
    console.error("Quote email task did not finish", { quoteId, accepted, code: safeCode });
    if (claimed) {
      // A timeout can occur after acceptance. Leave an audit record for mailbox review.
      await db.update(syncJobs).set({
        status: "failed",
        errorMessage: accepted ? "SMTP 已接收，回执保存异常" : `发信结果待核对${safeCode ? ` (${safeCode})` : ""}`,
        finishedAt: new Date(),
      }).where(running).catch(() => console.error("Quote email status could not be saved", { quoteId }));
    }
  }
}
