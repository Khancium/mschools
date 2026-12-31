/** A failed delivery to an outside service. The message never contains personal data. */
export class DeliveryError extends Error {
  override readonly name = "DeliveryError";

  constructor(
    message: string,
    /** Trying again cannot help, for example after an invalid address. */
    readonly isPermanent: boolean,
  ) {
    super(message);
  }

  static fromStatus(service: string, status: number, reason = "") {
    // Wrong keys and unknown addresses of a service can be corrected, so those are retried.
    const canRecover = status >= 500 || [401, 403, 404, 408, 409, 429].includes(status);
    return new DeliveryError(`${service} answered ${status} ${reason}`.trim(), !canRecover);
  }
}

const RETRY_MINUTES = [1, 5, 30, 120];

/** When to try again after a number of attempts, or null to give up. */
export function nextAttempt(attempts: number, error: unknown): Date | null {
  const minutes = RETRY_MINUTES[attempts - 1];
  if (minutes === undefined || (error instanceof DeliveryError && error.isPermanent)) return null;
  return new Date(Date.now() + minutes * 60_000);
}

export const describeError = (error: unknown) =>
  error instanceof DeliveryError
    ? error.message
    : error instanceof Error
      ? error.name
      : "Unknown error";
