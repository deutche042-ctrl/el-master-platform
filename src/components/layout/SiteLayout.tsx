import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SupportFab } from "@/components/common/SupportFab";
import { PageLoader } from "@/components/common/PageLoader";

export function SiteLayout() {
  const { pathname } = useLocation();
  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[100] focus:rounded-xl focus:bg-card focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-foreground focus:shadow-lift focus:ring-2 focus:ring-ring"
      >
        تخطَّ إلى المحتوى الرئيسي
      </a>
      <Navbar />
      <main id="main-content" key={pathname} className="page-enter flex-1">
        <Suspense
          fallback={
            <PageLoader label="بنجهّز الصفحة..." className="min-h-[100svh]" />
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      {/^\/(learn|dashboard|admin)/.test(pathname) ? null : <SupportFab />}
    </div>
  );
}
