import { DeliveryError } from "./delivery.js";

export interface Email {
  /** Stays the same when an email is tried again, so it is never sent twice. */
  idempotencyKey: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Returns the provider's ID of the message. */
export type SendEmail = (email: Email) => Promise<string>;

export function createResendMailer(
  apiKey: string,
  from: string,
  endpoint = "https://api.resend.com/emails",
): SendEmail {
  return async ({ idempotencyKey, ...message }) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({ from, ...message }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json().catch(() => ({}))) as { id?: string; name?: string };
    if (!response.ok) throw DeliveryError.fromStatus("Resend", response.status, body.name);
    return body.id ?? "";
  };
}
