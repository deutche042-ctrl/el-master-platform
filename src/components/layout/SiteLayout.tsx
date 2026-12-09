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
      <Navbar />
      <main key={pathname} className="page-enter flex-1">
        <Suspense fallback={<PageLoader label="بنجهّز الصفحة..." />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      {/^\/(learn|dashboard|admin)/.test(pathname) ? null : <SupportFab />}
    </div>
  );
}
