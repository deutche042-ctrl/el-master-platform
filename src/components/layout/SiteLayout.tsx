import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SupportFab } from "@/components/common/SupportFab";

export function SiteLayout() {
  const { pathname } = useLocation();
  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {/^\/(learn|dashboard|admin)/.test(pathname) ? null : <SupportFab />}
    </div>
  );
}
