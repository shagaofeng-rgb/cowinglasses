import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { createTransport } from "nodemailer";
import { businessDetails } from "@/config/business";
import { siteConfig } from "@/config/site";
import { getDatabase } from "@/db/client";
import { productSkus, quoteRequests, storefrontEvents, syncJobs } from "@/db/schema";
import { quoteEmailJobType, getSmtpConfiguration } from "@/lib/commerce/providers/config";

type SmtpConfiguration = NonNullable<ReturnType<typeof getSmtpConfiguration>>;

export const supportEmailJobType = "support_email";
export const mailTypes = [quoteEmailJobType, supportEmailJobType];

// Avoid replaying old release tests. New messages are only addressed to our own team.
export const pendingMail = and(
  inArray(syncJobs.type, mailTypes),
  eq(syncJobs.status, "queued"),
  sql`not exists (select 1 from ${quoteRequests} q where q.id = ${syncJobs.id} and q.email ilike '%@example.test' and ${syncJobs.requestPayload}->>'version' is distinct from '2')`,
);
const due = sql`coalesce((${syncJobs.result}->>'retryAt')::timestamptz, now()) <= now()`;

export async function deliverQueuedQuoteEmails(smtp: SmtpConfiguration) {
  const jobs = await getDatabase()
    .select({ id: syncJobs.id })
    .from(syncJobs)
    .where(and(pendingMail, due))
    .orderBy(asc(syncJobs.createdAt), asc(syncJobs.id))
    .limit(3);
  await Promise.all(jobs.map(({ id }) => sendQueuedQuoteEmail(id, smtp)));
  return jobs.length;
}

function mailer(smtp: SmtpConfiguration) {
  return createTransport({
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
}

export async function sendOperationsAlert(subject: string, body: string) {
  const smtp = getSmtpConfiguration();
  if (!smtp) {
    console.error("CoWin operations alert", { subject });
    return;
  }
  try {
    await mailer(smtp).sendMail({
      from: smtp.from,
      to: businessDetails.supportEmail,
      subject: `[CoWin] ${subject}`,
      text: body,
    });
  } catch {
    console.error("CoWin operations alert undelivered", { subject });
  }
}

async function messageFor(id: string, type: string) {
  const db = getDatabase();
  if (type === supportEmailJobType) {
    const [row] = await db
      .select({ data: storefrontEvents.metadata })
      .from(storefrontEvents)
      .where(and(eq(storefrontEvents.id, id), eq(storefrontEvents.eventName, "support_form")));
    if (!row || typeof row.data.submissionId !== "string") throw new Error("Form missing");
    const reference = row.data.submissionId;
    return {
      reference,
      subject: `[CoWin Support] ${reference}`,
      text: [
        row.data.kind === "warranty" ? "New warranty request" : "New support request",
        reference,
        new URL("/admin/forms", siteConfig.url).href,
      ].join("\n"),
    };
  }
  const [quote] = await db
    .select({
      reference: quoteRequests.reference,
      model: quoteRequests.model,
      sku: productSkus.sku,
      quantity: quoteRequests.quantity,
      purpose: quoteRequests.purpose,
    })
    .from(quoteRequests)
    .leftJoin(productSkus, eq(quoteRequests.skuId, productSkus.id))
    .where(eq(quoteRequests.id, id));
  if (!quote) throw new Error("Quote missing");

  return {
    reference: quote.reference,
    subject: `[CoWin RFQ] ${quote.reference}`,
    text: [
      "A new CoWin Glasses inquiry is ready for review.",
      `Inquiry: ${quote.reference}`,
      `Model: ${quote.model ?? "Any model"}`,
      `SKU: ${quote.sku ?? "Any SKU"}`,
      `Quantity: ${quote.quantity}`,
      `Purpose: ${quote.purpose}`,
      new URL(`/admin/quotes/${id}`, siteConfig.url).href,
    ].join("\n"),
  };
}

export async function sendQueuedQuoteEmail(id: string, smtp: SmtpConfiguration) {
  const db = getDatabase();
  const running = and(eq(syncJobs.id, id), eq(syncJobs.status, "running"));
  let attempts = 0;
  let accepted = false;
  try {
    const [claim] = await db
      .update(syncJobs)
      .set({ status: "running", startedAt: new Date(), errorMessage: null })
      .where(and(eq(syncJobs.id, id), pendingMail, due))
      .returning({ type: syncJobs.type, result: syncJobs.result });
    if (!claim) return;
    attempts = Number(claim.result?.attempts ?? 0) + 1;
    const { reference, subject, text } = await messageFor(id, claim.type);
    const messageId = `<${claim.type === quoteEmailJobType ? "quote" : "support"}-${id}@cowinglasses.com>`;
    const info = await mailer(smtp).sendMail({
      from: smtp.from,
      to: businessDetails.supportEmail,
      messageId,
      subject,
      text,
    });
    if (info.accepted.length !== 1 || info.rejected.length) throw new Error("Recipient not accepted");
    accepted = true;
    await db
      .update(syncJobs)
      .set({
        status: "succeeded",
        result: { reference, messageId, smtpAccepted: true, attempts },
        finishedAt: new Date(),
      })
      .where(running);
  } catch (error) {
    const e = error as { code?: string; command?: string; responseCode?: number };
    const code = /^[A-Z0-9_]{1,32}$/.test(e?.code ?? "") ? e.code : undefined;
    console.error("CoWin mail task failed", { id, code, attempts, accepted });
    if (!attempts) return;
    // Only retry known pre-DATA network failures and explicit transient SMTP rejections.
    const rejected = !!e.responseCode && e.responseCode >= 400 && e.responseCode < 500;
    const beforeData =
      e.command === "CONN" && ["ECONNECTION", "ETIMEDOUT", "EDNS", "ESOCKET"].includes(code ?? "");
    const retry = !accepted && attempts < 3 && (rejected || beforeData);
    await db
      .update(syncJobs)
      .set({
        status: retry ? "queued" : "failed",
        result: {
          attempts,
          smtpAccepted: accepted,
          retryAt: retry ? new Date(Date.now() + attempts * 15 * 60000).toISOString() : null,
        },
        errorMessage: accepted
          ? "SMTP 已接收，回执保存异常"
          : (retry ? "待下轮重试" : "需核对收件箱，禁止自动重发") + (code ? ` (${code})` : ""),
        finishedAt: retry ? null : new Date(),
      })
      .where(running)
      .catch(() => console.error("Mail status write failed", { id }));
  }
}
