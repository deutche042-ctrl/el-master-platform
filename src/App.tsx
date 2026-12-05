import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { SiteLayout } from "@/components/layout/SiteLayout";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { PageLoader } from "@/components/common/PageLoader";
import { HomePage } from "@/pages/HomePage";
import { CoursesPage } from "@/pages/CoursesPage";
import { CourseDetailPage } from "@/pages/CourseDetailPage";
import { AuthPage } from "@/pages/AuthPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

const LearnPage = lazy(() =>
  import("@/pages/LearnPage").then((module) => ({ default: module.LearnPage })),
);
const AdminLayout = lazy(() =>
  import("@/pages/admin/AdminLayout").then((module) => ({ default: module.AdminLayout })),
);
const AdminOverview = lazy(() =>
  import("@/pages/admin/AdminOverview").then((module) => ({
    default: module.AdminOverview,
  })),
);
const AdminCourses = lazy(() =>
  import("@/pages/admin/AdminCourses").then((module) => ({ default: module.AdminCourses })),
);
const AdminCodes = lazy(() =>
  import("@/pages/admin/AdminCodes").then((module) => ({ default: module.AdminCodes })),
);
const AdminStudents = lazy(() =>
  import("@/pages/admin/AdminStudents").then((module) => ({
    default: module.AdminStudents,
  })),
);
const AdminQuizzes = lazy(() =>
  import("@/pages/admin/AdminQuizzes").then((module) => ({ default: module.AdminQuizzes })),
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<SiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="courses/:courseId" element={<CourseDetailPage />} />
          <Route
            path="dashboard"
            element={
              <RequireAuth>
                <DashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="learn/:courseId"
            element={
              <RequireAuth>
                <Suspense fallback={<PageLoader label="بنجهّز الدرس..." />}>
                  <LearnPage />
                </Suspense>
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route path="/auth" element={<AuthPage />} />

        <Route
          path="/admin"
          element={
            <RequireAuth adminOnly>
              <Suspense fallback={<PageLoader label="بنجهّز لوحة التحكم..." />}>
                <AdminLayout />
              </Suspense>
            </RequireAuth>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="courses" element={<AdminCourses />} />
          <Route path="codes" element={<AdminCodes />} />
          <Route path="students" element={<AdminStudents />} />
          <Route path="quizzes" element={<AdminQuizzes />} />
        </Route>
      </Routes>
    </>
  );
}
