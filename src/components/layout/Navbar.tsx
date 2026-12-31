import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Bell,
  ChevronDown,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/useAuth";
import { RedeemCodeModal } from "@/components/modals/RedeemCodeModal";
import {
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/useNotifications";
import { cn, GRADE_SHORT, initials } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const navItems = [
  { to: "/", label: "الرئيسية" },
  { to: "/courses", label: "الكورسات" },
  { to: "/dashboard", label: "لوحتي", protected: true },
];

export function Navbar() {
  const { user, isAdmin, signOut } = useAuth();
  const { data: notifications = [] } = useNotifications(user?.id);
  const markNotificationRead = useMarkNotificationRead(user?.id);
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === "/";
  const unreadNotifications = notifications.filter((item) => !item.read_at).length;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const links = navItems.filter((item) => !item.protected || user);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <>
      <header
        className={cn(
          "z-40 w-full",
          isHome
            ? "absolute inset-x-0 top-0"
            : "sticky top-0 border-b border-border/80 bg-background/85 backdrop-blur-xl",
        )}
      >
        <div className="container-page flex h-16 items-center justify-between gap-3 sm:h-[4.5rem]">
          <div className="flex items-center gap-3 sm:gap-5">
            <Logo framed={!isHome} />
            <button
              type="button"
              dir="ltr"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
              className={cn(
                "flex h-11 w-16 shrink-0 items-center rounded-full p-1 transition-colors",
                theme === "dark" ? "bg-slate-700" : "bg-amber-200/95",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full bg-white text-amber-500 shadow transition-transform",
                  theme === "dark" && "translate-x-5",
                )}
              >
                {theme === "dark" ? (
                  <Moon className="size-3.5 text-slate-800" />
                ) : (
                  <Sun className="size-3.5" />
                )}
              </span>
            </button>
          </div>

          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  cn(
                    "inline-flex min-h-11 items-center rounded-lg px-3.5 py-2 text-sm font-bold transition-colors",
                    isHome
                      ? isActive
                        ? "bg-white/12 text-amber-300"
                        : "text-white/80 hover:bg-white/10 hover:text-white"
                      : isActive
                        ? "bg-primary-soft text-primary-text"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            {isAdmin ? (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  cn(
                    "inline-flex min-h-11 items-center rounded-lg px-3.5 py-2 text-sm font-bold transition-colors",
                    isHome
                      ? isActive
                        ? "bg-white/12 text-amber-300"
                        : "text-white/80 hover:bg-white/10 hover:text-white"
                      : isActive
                        ? "bg-primary-soft text-primary-text"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )
                }
              >
                لوحة التحكم
              </NavLink>
            ) : null}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRedeemOpen(true)}
              className={cn(
                "hidden min-h-11 items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition-colors sm:inline-flex sm:text-sm",
                isHome
                  ? "border-amber-400/80 text-amber-300 hover:bg-amber-400/10"
                  : "border-primary/30 text-primary-text hover:bg-primary-soft",
              )}
            >
              <KeyRound className="size-4" />
              تفعيل كود
            </button>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      unreadNotifications
                        ? `الإشعارات، ${unreadNotifications} غير مقروء`
                        : "الإشعارات"
                    }
                    className={cn(
                      "relative grid size-11 place-items-center rounded-xl border transition",
                      isHome
                        ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
                        : "border-border bg-card hover:border-border-strong",
                    )}
                  >
                    <Bell className="size-4" />
                    {unreadNotifications ? (
                      <span className="absolute -end-1 -top-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 py-0.5 font-en text-[10px] font-bold leading-none text-white">
                        {unreadNotifications > 9 ? "9+" : unreadNotifications}
                      </span>
                    ) : null}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                  <DropdownMenuLabel>الإشعارات</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {notifications.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                      مفيش إشعارات جديدة.
                    </p>
                  ) : (
                    notifications.map((notification) => (
                      <DropdownMenuItem
                        key={notification.id}
                        onSelect={() =>
                          !notification.read_at &&
                          markNotificationRead.mutate(notification.id)
                        }
                        className="items-start gap-2"
                      >
                        <span
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            notification.read_at ? "bg-border" : "bg-primary",
                          )}
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold">
                            {notification.title}
                          </span>
                          <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">
                            {notification.body}
                          </span>
                        </span>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-2 py-1.5 transition",
                      isHome
                        ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
                        : "border-border bg-card hover:border-border-strong",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8 place-items-center rounded-lg text-xs font-black",
                        isHome ? "bg-amber-400 text-[#0F172A]" : "bg-primary/10 text-primary-text",
                      )}
                    >
                      {initials(user.full_name)}
                    </span>
                    <span className="hidden text-start sm:block">
                      <span className="block max-w-28 truncate text-xs font-bold">
                        {user.full_name}
                      </span>
                      <span
                        className={cn(
                          "block text-[11px]",
                          isHome ? "text-slate-300" : "text-muted-foreground",
                        )}
                      >
                        {GRADE_SHORT[user.grade_level]}
                      </span>
                    </span>
                    <ChevronDown className="size-3.5 opacity-70" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="font-normal">
                    <span className="block text-sm font-bold text-foreground">
                      {user.full_name}
                    </span>
                    <span
                      dir="ltr"
                      className="block font-en text-xs text-muted-foreground"
                    >
                      {user.email}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard">
                      <LayoutDashboard />
                      لوحتي
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/courses">
                      <BookOpen />
                      الكورسات
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin ? (
                    <DropdownMenuItem asChild>
                      <Link to="/admin">
                        <ShieldCheck />
                        لوحة التحكم
                      </Link>
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void handleSignOut()}>
                    <LogOut />
                    تسجيل الخروج
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="gold"
                  asChild
                  className="font-black"
                >
                  <Link to="/auth?mode=register">حساب جديد</Link>
                </Button>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "lg:hidden",
                isHome ? "text-white hover:bg-white/10" : "text-foreground",
              )}
              onClick={() => setMobileOpen((open) => !open)}
              aria-label="القائمة"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
          </div>
        </div>

        {mobileOpen ? (
          <div
            id="mobile-nav"
            className={cn(
              "border-t lg:hidden",
              isHome
                ? "border-white/10 bg-[#0B1120]/95 backdrop-blur-xl"
                : "border-border bg-card",
            )}
          >
            <div className="container-page flex flex-col gap-1 py-4">
              {links.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    cn(
                      "inline-flex min-h-12 items-center rounded-xl px-3 py-2.5 text-sm font-bold",
                      isHome
                        ? isActive
                          ? "bg-white/10 text-amber-300"
                          : "text-white/80"
                        : isActive
                          ? "bg-primary-soft text-primary-text"
                          : "text-muted-foreground",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {isAdmin ? (
                <NavLink
                  to="/admin"
                  className={cn(
                      "inline-flex min-h-12 items-center rounded-xl px-3 py-2.5 text-sm font-bold",
                    isHome ? "text-white/80" : "text-muted-foreground",
                  )}
                >
                  لوحة التحكم
                </NavLink>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setRedeemOpen(true);
                }}
                className={cn(
                  "mt-2 flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-bold",
                  isHome
                    ? "border-amber-400/70 text-amber-300"
                    : "border-primary/30 text-primary-text",
                )}
              >
                <KeyRound className="size-4" />
                تفعيل كود
              </button>

              {!user ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button variant="outline" asChild>
                    <Link to="/auth">تسجيل الدخول</Link>
                  </Button>
                  <Button variant="gold" asChild className="font-black">
                    <Link to="/auth?mode=register">حساب جديد</Link>
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  className="mt-2"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut />
                  تسجيل الخروج
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </header>

      <RedeemCodeModal open={redeemOpen} onOpenChange={setRedeemOpen} />
    </>
  );
}
