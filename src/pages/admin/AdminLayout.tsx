import { Suspense, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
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

  const current =
    [...adminNav]
      .sort((a, b) => b.to.length - a.to.length)
      .find((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))
      ?.label ?? "لوحة الإدارة";

  const nav = (
    <nav className="space-y-1 px-3">
      {adminNav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors",
              isActive
                ? "bg-white/10 text-white"
                : "text-white/55 hover:bg-white/[0.06] hover:text-white",
            )
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={cn(
                  "absolute inset-y-2 start-0 w-0.5 rounded-full transition-colors",
                  isActive ? "bg-indigo-400" : "bg-transparent",
                )}
              />
              <item.icon className="size-4.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.to === "/admin/students" && pendingStudents > 0 ? (
                <span className="ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-en text-[10px] font-bold text-[#0B1220]">
                  {pendingStudents}
                </span>
              ) : null}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );

  const userBlock = (
    <div className="border-t border-white/10 p-3">
      <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.06] p-2.5">
        <span className="grid size-9 place-items-center rounded-lg bg-indigo-500/20 text-xs font-bold text-indigo-200">
          {initials(user?.full_name ?? "مدير")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white">{user?.full_name}</p>
          <p className="text-[10px] text-white/45">مدير المنصة</p>
        </div>
        <button
          onClick={() => void handleSignOut()}
          className="rounded-md p-1.5 text-white/45 transition hover:bg-white/10 hover:text-white"
          aria-label="تسجيل الخروج"
        >
          <LogOut className="size-4" />
        </button>
      </div>
      <Link
        to="/"
        className="mt-2 flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] text-white/45 transition hover:text-white"
      >
        <ArrowRight className="size-3.5" />
        العودة للموقع
      </Link>
    </div>
  );

  return (
    <div className="admin-shell min-h-svh bg-background">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-[268px] flex-col bg-[#0B1220] lg:flex">
        <div className="px-4 pb-4 pt-5">
          <div className="rounded-xl bg-white px-3 py-2.5 shadow-sm">
            <Logo />
          </div>
          <div className="mt-3 flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/35">
            <ShieldCheck className="size-3" />
            مساحة إدارة المنصة
          </div>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          <p className="px-5 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">
            لوحة التحكم
          </p>
          {nav}
        </div>
        {userBlock}
      </aside>

      <div className="lg:ps-[268px]">
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between border-b border-border bg-background/85 px-8 backdrop-blur-xl lg:flex">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              لوحة الإدارة
            </p>
            <p className="mt-0.5 text-sm font-bold">{current}</p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground transition hover:text-foreground"
            >
              عرض الموقع
            </Link>
            <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
              <span className="grid size-6 place-items-center rounded-md bg-primary-soft text-[10px] font-bold text-primary-text">
                {initials(user?.full_name ?? "مدير")}
              </span>
              <span className="text-[11px] font-semibold">{user?.full_name}</span>
            </span>
          </div>
        </header>

        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-xl lg:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="القائمة">
            <Menu className="size-5" />
          </Button>
          <Logo compact />
          <span className="ms-auto inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-semibold text-primary-text">
            <ShieldCheck className="size-3" />
            إدارة
          </span>
        </header>

        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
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
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="إغلاق القائمة"
          />
          <div className="absolute inset-y-0 start-0 flex w-[280px] flex-col bg-[#0B1220] shadow-2xl">
            <div className="flex items-center justify-between p-4">
              <div className="rounded-lg bg-white px-3 py-2">
                <Logo compact />
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                className="text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto py-3">
              {nav}
              <div className="mt-6 px-5">
                {user && user.role !== "admin" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] text-white/60">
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
