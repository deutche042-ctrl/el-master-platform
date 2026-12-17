import { beforeEach, describe, expect, it } from "vitest";
import { demoApi } from "@/lib/demo/api";
import { DEMO_LOGINS } from "@/lib/demo/seed";
import { mutateDb, readDb, resetDemoData } from "@/lib/demo/store";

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
    expect(second.attempt_no).toBe(2);
  });

  it("counts legacy attempts toward the three-attempt limit", async () => {
    const login = DEMO_LOGINS.find((item) => item.email === "student@elmestar.app");
    if (!login) throw new Error("demo login missing");
    await demoApi.signIn(login.email, login.password);

    const first = await demoApi.startQuizSession("q-g2u1");
    expect(first.attempt_no).toBe(2);
    await demoApi.submitQuizAttempt({ sessionId: first.id, answers: {} });

    const second = await demoApi.startQuizSession("q-g2u1");
    expect(second.attempt_no).toBe(3);
    await demoApi.submitQuizAttempt({ sessionId: second.id, answers: {} });

    await expect(demoApi.startQuizSession("q-g2u1")).rejects.toThrow(
      /الحد الأقصى 3 محاولات/,
    );
  });

  it("does not consume an attempt when a quiz has no questions", async () => {
    const login = DEMO_LOGINS.find((item) => item.email === "student@elmestar.app");
    if (!login) throw new Error("demo login missing");
    await demoApi.signIn(login.email, login.password);
    mutateDb((db) => {
      db.quizzes.push({
        id: "q-empty",
        lesson_id: "l-g2u1-4",
        title: "كويز بدون أسئلة",
        time_limit_minutes: 10,
        passing_score: 60,
      });
    });

    await expect(demoApi.startQuizSession("q-empty")).rejects.toThrow(/بيتجهز/);
    expect(
      readDb().quizSessions.filter(
        (session) => session.quiz_id === "q-empty" && session.user_id === "u-student",
      ),
    ).toHaveLength(0);
  });

  it("blocks a fourth total attempt for the same quiz", async () => {
    const login = DEMO_LOGINS.find((item) => item.email === "student@elmestar.app");
    if (!login) throw new Error("demo login missing");
    await demoApi.signIn(login.email, login.password);

    for (let attempt = 0; attempt < 2; attempt += 1) {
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

  it("refuses destructive course deletion when student data exists", async () => {
    const admin = DEMO_LOGINS.find((item) => item.email === "admin@elmestar.app");
    if (!admin) throw new Error("admin demo login missing");
    await demoApi.signIn(admin.email, admin.password);

    await expect(demoApi.adminDeleteCourse("c-g2-unit1")).rejects.toThrow(
      /اشتراكات|محاولات|بيانات طلاب/,
    );
  });

  it("bulk approval only activates accounts that are still pending", async () => {
    const admin = DEMO_LOGINS.find((item) => item.email === "admin@elmestar.app");
    if (!admin) throw new Error("admin demo login missing");
    await demoApi.signIn(admin.email, admin.password);
    await demoApi.adminSetStudentStatus("u-student", "pending", null);
    await demoApi.adminSetStudentStatus("u-youssef", "suspended", "اختبار");

    const approved = await demoApi.adminApprovePendingStudents();
    const suspended = await demoApi.adminStudentDetail("u-youssef");

    expect(approved).toBeGreaterThan(0);
    expect(suspended.profile.status).toBe("suspended");
  });

  it("paginates admin codes and returns aggregate counts", async () => {
    const admin = DEMO_LOGINS.find((item) => item.email === "admin@elmestar.app");
    if (!admin) throw new Error("admin demo login missing");
    await demoApi.signIn(admin.email, admin.password);

    const page = await demoApi.adminListCodes({ page: 2, pageSize: 2 });
    const summary = await demoApi.adminCodesSummary();

    expect(page.items).toHaveLength(2);
    expect(page.page).toBe(2);
    expect(page.total).toBe(summary.total);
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

