import "server-only";

type IntegrationStatus = { provider: string; configured: boolean; missing: string[]; webhookPath: string };

const smtpRequired = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"] as const;
export const quoteEmailJobType = "quote_email";

export function getSmtpConfiguration() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT?.trim() || "465");
  const secure = process.env.SMTP_SECURE?.trim().toLowerCase() ?? (port === 465 ? "true" : "false");
  if (!host || !user || !pass?.trim() || !Number.isInteger(port) || port < 1 || port > 65_535) return null;
  if (secure !== "true" && secure !== "false") return null;
  return { host, port, secure: secure === "true", user, pass, from: process.env.SMTP_FROM?.trim() || user };
}

function status(provider: string, required: string[], webhookPath: string): IntegrationStatus {
  return { provider, configured: required.every((key) => Boolean(process.env[key])), missing: required.filter((key) => !process.env[key]), webhookPath };
}

export function getPaymentIntegrationStatus(): IntegrationStatus {
  const provider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase() || "unconfigured";
  if (provider === "oceanpayment") return status(provider, ["OCEANPAYMENT_ACCOUNT", "OCEANPAYMENT_CARD_TERMINAL", "OCEANPAYMENT_CARD_SECURE_CODE", "OCEANPAYMENT_CARD_PUBLIC_KEY", "OCEANPAYMENT_ENV"], "/api/webhooks/oceanpayment");
  if (provider === "qianhai") return status(provider, ["QIANHAI_MERCHANT_ID", "QIANHAI_GATEWAY_URL", "QIANHAI_SECRET_KEY", "QIANHAI_WEBHOOK_SECRET"], "/api/webhooks/qianhai");
  return { provider, configured: false, missing: ["PAYMENT_PROVIDER", "服务商专属凭据"], webhookPath: "/api/webhooks/{provider}" };
}

export function getLogisticsIntegrationStatus(): IntegrationStatus {
  const provider = process.env.LOGISTICS_PROVIDER?.trim().toLowerCase() || "unconfigured";
  return provider === "unconfigured"
    ? { provider, configured: false, missing: ["LOGISTICS_PROVIDER", "LOGISTICS_API_URL", "LOGISTICS_API_TOKEN", "LOGISTICS_WEBHOOK_SECRET"], webhookPath: "/api/webhooks/{provider}" }
    : status(provider, ["LOGISTICS_API_URL", "LOGISTICS_API_TOKEN", "LOGISTICS_WEBHOOK_SECRET"], `/api/webhooks/${provider}`);
}

export function getNotificationIntegrationStatus(): IntegrationStatus {
  const emailProvider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() || "unconfigured";
  const smsProvider = process.env.SMS_PROVIDER?.trim().toLowerCase() || "unconfigured";
  const configured = getSmtpConfiguration() !== null;
  const missing: string[] = smtpRequired.filter((key) => !process.env[key]?.trim());
  if (!configured && !missing.length) missing.push("SMTP_PORT / SMTP_SECURE");
  return { provider: `${emailProvider} / ${smsProvider}`, configured, missing, webhookPath: "不适用" };
}

export function webhookSecretFor(provider: string) {
  const name = provider.toLowerCase();
  if (name === "oceanpayment") return undefined;
  if (name === "qianhai") return process.env.QIANHAI_WEBHOOK_SECRET;
  if (name === process.env.LOGISTICS_PROVIDER?.toLowerCase()) return process.env.LOGISTICS_WEBHOOK_SECRET;
  return undefined;
}
