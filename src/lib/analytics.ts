import { data } from "@/lib/data";
import type { AnalyticsEventInput } from "@/types/database";
import { uid } from "@/lib/utils";

const ANON_KEY = "elmestar.analytics.anonymous-id";
const ALLOWED_METADATA_KEYS = new Set([
  "course_id",
  "lesson_id",
  "quiz_id",
  "attempt",
  "scope",
  "grade_level",
  "result",
  "reason",
  "source",
]);

function anonymousId() {
  try {
    const existing = window.localStorage.getItem(ANON_KEY);
    if (existing) return existing;
    const next = uid("anon");
    window.localStorage.setItem(ANON_KEY, next);
    return next;
  } catch {
    return "anon_unavailable";
  }
}

function sanitizeMetadata(metadata?: AnalyticsEventInput["metadata"]) {
  if (!metadata) return {};
  return Object.fromEntries(
    Object.entries(metadata).filter(
      ([key, value]) =>
        ALLOWED_METADATA_KEYS.has(key) &&
        (value === null ||
          typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"),
    ),
  );
}

export function trackEvent(
  event_name: AnalyticsEventInput["event_name"],
  metadata?: AnalyticsEventInput["metadata"],
  path = window.location.pathname,
) {
  void data
    .recordAnalyticsEvent({
      event_name,
      anonymous_id: anonymousId(),
      path,
      metadata: sanitizeMetadata(metadata),
    })
    .catch(() => undefined);
}

