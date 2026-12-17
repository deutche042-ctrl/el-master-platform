import * as Sentry from "@sentry/react";
import { data } from "@/lib/data";

let initialized = false;

const SENSITIVE_CONTEXT_KEY = /token|secret|password|authorization|apikey/i;

export function sanitizeMonitoringContext(context?: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(context ?? {}).filter(([key, value]) => {
      if (SENSITIVE_CONTEXT_KEY.test(key)) return false;
      return (
        value === null ||
        ["string", "number", "boolean"].includes(typeof value)
      );
    }),
  ) as Record<string, string | number | boolean | null>;
}

export function initializeMonitoring() {
  const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim();
  if (!dsn || initialized) return false;

  Sentry.init({
    dsn,
    environment:
      (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined)?.trim() ||
      import.meta.env.MODE,
    release: (import.meta.env.VITE_APP_RELEASE as string | undefined)?.trim(),
    tracesSampleRate: Number(
      import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0.05,
    ),
    beforeSend(event) {
      if (event.request?.headers) {
        delete event.request.headers.Authorization;
        delete event.request.headers.apikey;
      }
      if (event.user) {
        event.user = { id: event.user.id };
      }
      return event;
    },
  });
  initialized = true;
  return true;
}

export function captureException(error: unknown, context?: Record<string, unknown>) {
  const safeContext = sanitizeMonitoringContext(context);
  if (initialized) {
    Sentry.captureException(error, {
      extra: safeContext,
    });
  }
  const candidate = error as { message?: string; stack?: string };
  void data
    .recordClientError({
      message: candidate?.message ?? String(error),
      stack: candidate?.stack ?? null,
      path: window.location.pathname,
      context: safeContext,
    })
    .catch(() => undefined);
}

