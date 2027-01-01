// Loaded only when error monitoring is set up, so it costs other visitors nothing.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  void import("@/lib/error-monitoring").then(({ startErrorMonitoring }) =>
    startErrorMonitoring(process.env.NEXT_PUBLIC_SENTRY_DSN!),
  );
}
