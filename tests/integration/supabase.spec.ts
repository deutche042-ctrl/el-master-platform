import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const enabled = process.env.RUN_SUPABASE_INTEGRATION === "1";
const url = process.env.VITE_SUPABASE_URL ?? "";
const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? "";

describe.skipIf(!enabled || !url || !anonKey)("Supabase integration", () => {
  it("anonymous users cannot read private enrollments", async () => {
    const client = createClient(url, anonKey);
    const { data, error } = await client.from("enrollments").select("*").limit(1);

    expect(error).toBeNull();
    expect(data ?? []).toEqual([]);
  });

  it("a non-admin cannot call admin RPCs", async () => {
    const email = process.env.TEST_STUDENT_EMAIL;
    const password = process.env.TEST_STUDENT_PASSWORD;
    if (!email || !password) return;

    const client = createClient(url, anonKey);
    const login = await client.auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();

    const { error } = await client.rpc("admin_overview");
    expect(error?.message).toContain("not_authorized");
  });

  it(
    "a fourth quiz session is blocked after three attempts",
    async () => {
      const email = process.env.TEST_STUDENT_EMAIL;
      const password = process.env.TEST_STUDENT_PASSWORD;
      const quizId = process.env.TEST_QUIZ_ID;
      if (!email || !password || !quizId) return;

      const client = createClient(url, anonKey);
      const login = await client.auth.signInWithPassword({ email, password });
      expect(login.error).toBeNull();

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { error } = await client.rpc("start_quiz_session", {
          p_quiz_id: quizId,
        });
        expect(error).toBeNull();
      }

      const { error: fourth } = await client.rpc("start_quiz_session", {
        p_quiz_id: quizId,
      });
      expect(fourth?.message).toContain("attempt_limit_reached");
    },
    30_000,
  );
});
