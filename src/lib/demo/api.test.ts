import { beforeEach, describe, expect, it } from "vitest";
import { demoApi } from "@/lib/demo/api";
import { DEMO_LOGINS } from "@/lib/demo/seed";
import { resetDemoData } from "@/lib/demo/store";

describe("demo quiz sessions", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDemoData();
  });

  it("resumes the same active session instead of starting a new one", async () => {
    const login = DEMO_LOGINS.find((item) => item.email === "student@elmestar.app");
    if (!login) throw new Error("demo login missing");
    await demoApi.signIn(login.email, login.password);

    const first = await demoApi.startQuizSession("q-g2u1");
    const second = await demoApi.startQuizSession("q-g2u1");

    expect(second.id).toBe(first.id);
    expect(second.attempt_no).toBe(1);
  });

  it("blocks a fourth attempt for the same quiz", async () => {
    const login = DEMO_LOGINS.find((item) => item.email === "student@elmestar.app");
    if (!login) throw new Error("demo login missing");
    await demoApi.signIn(login.email, login.password);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const session = await demoApi.startQuizSession("q-g2u1");
      await demoApi.submitQuizAttempt({
        sessionId: session.id,
        answers: {},
      });
    }

    await expect(demoApi.startQuizSession("q-g2u1")).rejects.toThrow(
      /الحد الأقصى 3 محاولات/,
    );
  });

  it("filters and paginates admin students on the server contract", async () => {
    const admin = DEMO_LOGINS.find((item) => item.email === "admin@elmestar.app");
    if (!admin) throw new Error("admin demo login missing");
    await demoApi.signIn(admin.email, admin.password);

    const page = await demoApi.adminSearchStudents({
      search: "مريم",
      page: 1,
      pageSize: 1,
    });

    expect(page.total).toBeGreaterThan(0);
    expect(page.items).toHaveLength(1);
    expect(page.items[0].full_name).toContain("مريم");
  });

  it("creates an approval notification for the student", async () => {
    const admin = DEMO_LOGINS.find((item) => item.email === "admin@elmestar.app");
    const student = DEMO_LOGINS.find((item) => item.email === "student@elmestar.app");
    if (!admin || !student) throw new Error("demo credentials missing");

    await demoApi.signIn(admin.email, admin.password);
    await demoApi.adminSetStudentStatus("u-student", "pending", null);
    await demoApi.adminSetStudentStatus("u-student", "active", null);
    await demoApi.signOut();

    await demoApi.signIn(student.email, student.password);
    const notifications = await demoApi.getMyNotifications("u-student");

    expect(notifications.some((item) => item.kind === "account_approved")).toBe(true);
  });
});

