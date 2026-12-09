import { Suspense, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import { cn, GRADE_SHORT, initials } from "@/lib/utils";

const adminNav = [
  { to: "/admin", label: "نظرة عامة", icon: LayoutDashboard, end: true },
  { to: "/admin/courses", label: "الكورسات والمحتوى", icon: BookOpen },
  { to: "/admin/codes", label: "أكواد الاشتراك", icon: KeyRound },
  { to: "/admin/students", label: "الطلاب والاشتراكات", icon: Users },
  { to: "/admin/quizzes", label: "بنك الأسئلة", icon: ListChecks },
  { to: "/admin/analytics", label: "التحليلات", icon: BarChart3 },
];

export function AdminLayout() {
  const { user, signOut } = useAuth();
  const { data: overview } = useQuery({
    queryKey: queryKeys.adminOverview,
    queryFn: () => data.adminOverview(),
    staleTime: 30_000,
  });
  const pendingStudents = overview?.students_pending ?? 0;
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const nav = (
    <nav className="mt-2 space-y-1 px-3">
      {adminNav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              isActive
                ? "bg-primary text-white shadow-[0_10px_24px_-14px_rgba(190,18,60,0.85)]"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )
          }
        >
          <item.icon className="size-4.5" />
          {item.label}
          {item.to === "/admin/students" && pendingStudents > 0 ? (
            <span className="ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 font-en text-[10px] font-bold text-[#0F172A]">
              {pendingStudents}
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  );

  const userBlock = (
    <div className="border-t border-border p-3">
      <div className="flex items-center gap-2.5 rounded-xl bg-muted/60 p-2.5">
        <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-xs font-bold text-primary-text">
          {initials(user?.full_name ?? "مدير")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold">{user?.full_name}</p>
          <p className="text-[10px] text-muted-foreground">مدير المنصة</p>
        </div>
        <button
          onClick={() => void handleSignOut()}
          className="rounded-md p-1.5 text-muted-foreground transition hover:bg-card hover:text-danger"
          aria-label="تسجيل الخروج"
        >
          <LogOut className="size-4" />
        </button>
      </div>
      <Link
        to="/"
        className="mt-2 flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] text-muted-foreground transition hover:text-foreground"
      >
        <ArrowRight className="size-3.5" />
        العودة للموقع
      </Link>
    </div>
  );

  return (
    <div className="min-h-svh bg-background">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-72 flex-col border-e border-border bg-card lg:flex">
        <div className="border-b border-border p-5">
          <Logo />
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-semibold text-primary-text">
            <ShieldCheck className="size-3" />
            لوحة إدارة المنصة
          </div>
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <p className="px-5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            لوحة التحكم
          </p>
          {nav}
        </div>
        {userBlock}
      </aside>

      <div className="lg:ps-72">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl lg:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="القائمة">
            <Menu className="size-5" />
          </Button>
          <Logo compact />
          <span className="ms-auto inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-semibold text-primary-text">
            <ShieldCheck className="size-3" />
            إدارة
          </span>
        </header>
        <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
          <Suspense
            fallback={
              <div className="flex min-h-[50vh] items-center justify-center">
                <span className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="إغلاق القائمة"
          />
          <div className="absolute inset-y-0 start-0 flex w-72 flex-col border-e border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border p-4">
              <Logo />
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto py-3">
              {nav}
              <div className="mt-6 px-5">
                {user && user.role !== "admin" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[10px] text-muted-foreground">
                    {GRADE_SHORT[user.grade_level]}
                  </span>
                ) : null}
              </div>
            </div>
            {userBlock}
          </div>
        </div>
      ) : null}
    </div>
  );
}
