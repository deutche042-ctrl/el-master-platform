import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { SiteLayout } from "@/components/layout/SiteLayout";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { PageLoader } from "@/components/common/PageLoader";
import { trackEvent } from "@/lib/analytics";

const HomePage = lazy(() =>
  import("@/pages/HomePage").then((module) => ({ default: module.HomePage })),
);
const CoursesPage = lazy(() =>
  import("@/pages/CoursesPage").then((module) => ({ default: module.CoursesPage })),
);
const CourseDetailPage = lazy(() =>
  import("@/pages/CourseDetailPage").then((module) => ({
    default: module.CourseDetailPage,
  })),
);
const AuthPage = lazy(() =>
  import("@/pages/AuthPage").then((module) => ({ default: module.AuthPage })),
);
const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);
const NotFoundPage = lazy(() =>
  import("@/pages/NotFoundPage").then((module) => ({
    default: module.NotFoundPage,
  })),
);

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
const AdminAnalytics = lazy(() =>
  import("@/pages/admin/AdminAnalytics").then((module) => ({
    default: module.AdminAnalytics,
  })),
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    trackEvent("page_view");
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

        <Route
          path="/auth"
          element={
            <Suspense fallback={<PageLoader label="بنجهّز صفحة الدخول..." />}>
              <AuthPage />
            </Suspense>
          }
        />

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
          <Route path="analytics" element={<AdminAnalytics />} />
        </Route>
      </Routes>
    </>
  );
}
