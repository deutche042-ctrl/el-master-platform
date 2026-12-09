import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const enabled = process.env.RUN_SUPABASE_INTEGRATION === "1";
const url = process.env.VITE_SUPABASE_URL ?? "";
const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? "";

if (enabled && (!url || !anonKey)) {
  throw new Error(
    "RUN_SUPABASE_INTEGRATION=1 requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
  );
}

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required integration variable: ${name}`);
  }
  return value;
}

describe.skipIf(!enabled)("Supabase integration", () => {
  it("anonymous users cannot read private enrollments", async () => {
    const client = createClient(url, anonKey);
    const { data, error } = await client.from("enrollments").select("*").limit(1);

    expect(error).toBeNull();
    expect(data ?? []).toEqual([]);
  });

  it("a non-admin cannot call admin RPCs", async () => {
    const email = requireEnv("TEST_STUDENT_EMAIL");
    const password = requireEnv("TEST_STUDENT_PASSWORD");

    const client = createClient(url, anonKey);
    const login = await client.auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();

    const { error } = await client.rpc("admin_overview");
    expect(error?.message).toContain("not_authorized");
  });

  it(
    "a fourth quiz session is blocked after three attempts",
    async () => {
      const email = requireEnv("TEST_STUDENT_EMAIL");
      const password = requireEnv("TEST_STUDENT_PASSWORD");
      const quizId = requireEnv("TEST_QUIZ_ID");

      const client = createClient(url, anonKey);
      const login = await client.auth.signInWithPassword({ email, password });
      expect(login.error).toBeNull();

      const existing = await client
        .from("quiz_attempts")
        .select("id", { count: "exact", head: true })
        .eq("quiz_id", quizId);
      expect(existing.error).toBeNull();
      if ((existing.count ?? 0) > 0) {
        throw new Error(
          "Staging test quiz already has attempts. Reset it before running the quiz-limit test.",
        );
      }

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { data: session, error } = await client.rpc("start_quiz_session", {
          p_quiz_id: quizId,
        });
        expect(error).toBeNull();
        expect(session).toMatchObject({ id: expect.any(String) });

        const submitted = await client.rpc("submit_quiz_session_attempt", {
          p_session_id: (session as { id: string }).id,
          p_answers: {},
        });
        expect(submitted.error).toBeNull();
      }

      const { error: fourth } = await client.rpc("start_quiz_session", {
        p_quiz_id: quizId,
      });
      expect(fourth?.message).toContain("attempt_limit_reached");
    },
    30_000,
  );
});
