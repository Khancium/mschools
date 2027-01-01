import {
  dedupeIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
} from "@sentry/browser";

/** Reports crashes of the page. Who the user is and what the page contains stay out. */
export function startErrorMonitoring(dsn: string) {
  init({
    dsn,
    environment: process.env.NODE_ENV,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // The defaults also record clicks, typing and requests.
    defaultIntegrations: false,
    integrations: [globalHandlersIntegration(), linkedErrorsIntegration(), dedupeIntegration()],
    maxBreadcrumbs: 0,
    beforeSend: (event) => {
      // Addresses can hold IDs and, after a password reset, a token.
      delete event.request;
      return event;
    },
  });
}
