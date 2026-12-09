import { buildSeedDatabase, type DemoDatabase } from "@/lib/demo/seed";
import type { Profile } from "@/types/database";

export type { DemoDatabase } from "@/lib/demo/seed";

const DB_KEY = "elmestar.demo.db.v1";
const SESSION_KEY = "elmestar.demo.session.v1";
export const DB_EVENT = "elmestar:db-updated";

export interface DemoSession {
  profileId: string;
  sessionId: string;
  email: string;
  createdAt: string;
}

export function readDb(): DemoDatabase {
  if (typeof window === "undefined") return buildSeedDatabase();
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) {
      const seeded = buildSeedDatabase();
      window.localStorage.setItem(DB_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as DemoDatabase;
    parsed.quizSessions ??= [];
    parsed.analyticsEvents ??= [];
    parsed.notifications ??= [];
    parsed.errorEvents ??= [];
    parsed.questions = parsed.questions.map((question) => ({
      ...question,
      skill_area: question.skill_area ?? "other",
    }));
    parsed.attempts = parsed.attempts.map((attempt) => ({
      ...attempt,
      session_id: attempt.session_id ?? null,
      attempt_no: attempt.attempt_no ?? 1,
    }));
    return parsed;
  } catch {
    const seeded = buildSeedDatabase();
    window.localStorage.setItem(DB_KEY, JSON.stringify(seeded));
    return seeded;
  }
}

export function writeDb(db: DemoDatabase) {
  window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  window.dispatchEvent(new CustomEvent(DB_EVENT));
}

export function mutateDb<T>(mutator: (db: DemoDatabase) => T): T {
  const db = readDb();
  const result = mutator(db);
  writeDb(db);
  return result;
}

export function readSession(): DemoSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as DemoSession) : null;
  } catch {
    return null;
  }
}

export function writeSession(session: DemoSession) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  window.localStorage.removeItem(SESSION_KEY);
}

export function profileById(db: DemoDatabase, id: string): Profile | undefined {
  return db.profiles.find((profile) => profile.id === id);
}

export function resetDemoData() {
  window.localStorage.removeItem(DB_KEY);
  window.localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new CustomEvent(DB_EVENT));
}

export function subscribeDb(callback: () => void): () => void {
  const handler = () => callback();
  const storageHandler = (event: StorageEvent) => {
    if (event.key === DB_KEY || event.key === SESSION_KEY) callback();
  };
  window.addEventListener(DB_EVENT, handler);
  window.addEventListener("storage", storageHandler);
  return () => {
    window.removeEventListener(DB_EVENT, handler);
    window.removeEventListener("storage", storageHandler);
  };
}
