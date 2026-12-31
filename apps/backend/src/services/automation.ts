import { automationEvents, type Transaction } from "@mschools/database";
import { DeliveryError } from "./delivery.js";

export type AutomationEventType =
  | "user.registered"
  | "application.submitted"
  | "application.approved"
  | "application.rejected"
  | "booking.confirmed"
  | "booking.cancelled"
  | "booking.completed"
  | "booking.no_show"
  | "course.published"
  | "course.enrolled";

export interface AutomationMessage {
  /** Stays the same when an event is sent again, so a workflow can ignore repeats. */
  id: string;
  type: string;
  occurredAt: string;
  data: unknown;
}

export type SendAutomationEvent = (message: AutomationMessage) => Promise<void>;

let isQueueOpen = false;

/** Events are kept only while something receives them. Set once, at the start. */
export function setAutomationEnabled(isEnabled: boolean) {
  isQueueOpen = isEnabled;
}

/** Queues an event for n8n. Pass record IDs and times only, never personal data. */
export async function recordAutomationEvent(
  tx: Transaction,
  type: AutomationEventType,
  data: Record<string, string | number | null>,
) {
  if (isQueueOpen) await tx.insert(automationEvents).values({ type, data });
}

/** Posts events to an n8n webhook, which checks the secret with its header authentication. */
export function createWebhookSender(url: string, secret: string): SendAutomationEvent {
  return async (message) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": secret },
      body: JSON.stringify(message),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (!response.ok) throw DeliveryError.fromStatus("n8n", response.status);
  };
}
