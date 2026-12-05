import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_LOGINS } from "@/lib/demo/seed";
import { DEMO_MODE } from "@/lib/data";
import { SUPPORT_MESSAGE, SUPPORT_WHATSAPP } from "@/lib/supabase";
import {
  GRADE_LABELS,
  isValidEgyptPhone,
  isValidEmail,
  normalizePhone,
  whatsappUrl,
} from "@/lib/utils";
import type { GradeLevel } from "@/types/database";

type Mode = "login" | "register";

export function AuthPage() {
  const { user, signIn, signUp } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: Mode = searchParams.get("mode") === "register" ? "register" : "login";
  const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [grade, setGrade] = useState<GradeLevel | "">("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, from, navigate]);

  const switchMode = (next: Mode) => {
    setErrors({});
    setConfirmationEmail(null);
    setSearchParams(next === "register" ? { mode: "register" } : {}, { replace: true });
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (mode === "register") {
      if (fullName.trim().length < 3) next.fullName = "اكتب اسمك الكامل (3 حروف على الأقل).";
      if (!isValidEgyptPhone(phone)) next.phone = "اكتب رقم موبايل مصري صحيح (11 رقم).";
      if (!grade) next.grade = "اختار صفك الدراسي.";
    }
    if (!isValidEmail(email)) next.email = "اكتب بريد إلكتروني صحيح.";
    if (password.length < 8) next.password = "كلمة المرور 8 حروف أو أكثر.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (mode === "login") {
        await signIn(email.trim(), password);
        toast.success("أهلاً بيك تاني!");
        navigate(from, { replace: true });
      } else {
        const result = await signUp({
          full_name: fullName.trim(),
          phone: normalizePhone(phone),
          grade_level: grade as GradeLevel,
          email: email.trim(),
          password,
        });
        if (result.needsApproval || result.needsEmailConfirmation) {
          setConfirmationEmail(email.trim());
        } else {
          toast.success("حسابك جاهز — أهلاً بيك في المستر");
          navigate(from, { replace: true });
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "حصلت مشكلة. جرّب تاني.");
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPassword: string) => {
    setSubmitting(true);
    try {
      await signIn(demoEmail, demoPassword);
      toast.success("تم الدخول للنسخة الاستعراضية");
      navigate("/dashboard", { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر الدخول التجريبي.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mesh-bg min-h-svh">
      <div className="mx-auto flex min-h-svh w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-10 lg:px-8">
        <div className="flex flex-col">
          <div className="flex items-center justify-between">
            <Logo />
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label="تبديل الوضع"
                className="text-muted-foreground"
              >
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/">الرئيسية</Link>
              </Button>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center py-8 lg:py-4">
            <div className="w-full max-w-md">
              {confirmationEmail ? (
                <div className="rounded-2xl border border-border bg-card p-7 text-center shadow-soft">
                  <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary-text">
                    <Mail className="size-7" />
                  </span>
                  <h2 className="mt-4 text-xl font-bold">حسابك في انتظار الموافقة</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    سجّلنا حسابك على{" "}
                    <span dir="ltr" className="font-en font-medium text-foreground">
                      {confirmationEmail}
                    </span>
                    . هيتم مراجعة الحساب وتفعيله من إدارة المنصة، وبعدها تقدر تسجّل الدخول
                    وتفتح كورساتك.
                  </p>
                  <Button className="mt-6 w-full" onClick={() => switchMode("login")}>
                    رجعت، سجّل الدخول
                  </Button>
                </div>
              ) : (
                <>
                  <div className="mb-6">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary-text">
                      <Sparkles className="size-3" />
                      {mode === "login" ? "وحشتنا" : "خطوتك الأولى نحو درجة أعلى"}
                    </span>
                    <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                      {mode === "login" ? "دخول سريع لحسابك" : "اعمل حسابك في دقيقة"}
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {mode === "login"
                        ? "كمّل من حيث ما وقفت، وافتح كل كورساتك المحفوظة."
                        : "سجّل بياناتك، وفعّل كود اشتراكك، وابدأ أول درس فورًا."}
                    </p>
                  </div>

                  <Tabs value={mode} onValueChange={(value) => switchMode(value as Mode)}>
                    <TabsList className="w-full">
                      <TabsTrigger value="login">تسجيل الدخول</TabsTrigger>
                      <TabsTrigger value="register">حساب جديد</TabsTrigger>
                    </TabsList>
                  </Tabs>

                  <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                    {mode === "register" ? (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="full-name">الاسم الكامل</Label>
                          <div className="relative">
                            <User className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              id="full-name"
                              value={fullName}
                              onChange={(event) => setFullName(event.target.value)}
                              placeholder="مثال: مريم خالد"
                              className="pe-10"
                              autoComplete="name"
                            />
                          </div>
                          {errors.fullName ? (
                            <p className="text-xs text-danger">{errors.fullName}</p>
                          ) : null}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="phone">رقم الموبايل</Label>
                            <Input
                              id="phone"
                              dir="ltr"
                              inputMode="numeric"
                              value={phone}
                              onChange={(event) => setPhone(event.target.value)}
                              placeholder="01xxxxxxxxx"
                              maxLength={11}
                              className="text-start font-en"
                              autoComplete="tel"
                            />
                            {errors.phone ? (
                              <p className="text-xs text-danger">{errors.phone}</p>
                            ) : null}
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="grade">الصف الدراسي</Label>
                            <Select
                              value={grade ? String(grade) : ""}
                              onValueChange={(value) =>
                                setGrade(Number(value) as GradeLevel)
                              }
                            >
                              <SelectTrigger id="grade" aria-label="الصف الدراسي">
                                <SelectValue placeholder="اختار صفك" />
                              </SelectTrigger>
                              <SelectContent>
                                {([1, 2, 3] as GradeLevel[]).map((level) => (
                                  <SelectItem key={level} value={String(level)}>
                                    {GRADE_LABELS[level]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {errors.grade ? (
                              <p className="text-xs text-danger">{errors.grade}</p>
                            ) : null}
                          </div>
                        </div>
                      </>
                    ) : null}

                    <div className="space-y-1.5">
                      <Label htmlFor="email">البريد الإلكتروني</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="email"
                          type="email"
                          dir="ltr"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          placeholder="you@example.com"
                          className="pe-10 text-start font-en"
                          autoComplete="email"
                        />
                      </div>
                      {errors.email ? <p className="text-xs text-danger">{errors.email}</p> : null}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="password">كلمة المرور</Label>
                        {mode === "login" ? (
                          <button
                            type="button"
                            onClick={() => setForgotOpen(true)}
                            className="-my-1 py-1 text-xs font-medium text-primary-text hover:underline"
                          >
                            نسيت كلمة المرور؟
                          </button>
                        ) : null}
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          dir="ltr"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder="••••••••"
                          className="px-10 text-start font-en"
                          autoComplete={mode === "login" ? "current-password" : "new-password"}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          className="absolute start-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                          aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                        >
                          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                      {errors.password ? (
                        <p className="text-xs text-danger">{errors.password}</p>
                      ) : null}
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                      {submitting ? <Loader2 className="animate-spin" /> : <GraduationCap />}
                      {mode === "login" ? "تسجيل الدخول" : "إنشاء الحساب"}
                    </Button>

                    <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                      بالدخول أنت بتوافق على استخدام المنصة لشخص واحد فقط. مشاركة الحساب بتوقف
                      الجلسة تلقائيًا.
                    </p>
                  </form>

                  {DEMO_MODE ? (
                    <div className="mt-6 rounded-2xl border border-dashed border-border bg-card/70 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <ShieldCheck className="size-4 text-primary-text" />
                        نسخة استعراضية — دخول سريع
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        جرّب المنصة فورًا من غير إعداد Supabase. البيانات محفوظة على جهازك فقط.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {DEMO_LOGINS.map((account) => (
                          <Button
                            key={account.email}
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submitting}
                            onClick={() => void quickLogin(account.email, account.password)}
                          >
                            {account.label === "مدير المنصة" ? <ShieldCheck /> : <User />}
                            {account.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="hero-bg relative hidden overflow-hidden rounded-[2rem] border border-white/10 p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="hero-dots absolute inset-0 opacity-25" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(190,18,60,0.22),transparent_58%)]" />

          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold backdrop-blur">
              <Sparkles className="size-3" />
              تعلّم أذكى، مش أكتر
            </span>
            <h2 className="mt-6 max-w-sm text-balance text-3xl font-bold leading-tight">
              مستقبلك بيبدأ بجملة إنجليزية صح.
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/75">
              كل درس مشروح خطوة بخطوة، وكل تدريب بيقربك من الدرجة اللي بتستحقها.
            </p>
          </div>

          <div className="relative my-8 grid gap-3">
            {[
              { icon: BookOpen, text: "شرح مصوّر لكل درس + ملخصات PDF" },
              { icon: Check, text: "امتحانات تفاعلية بتصحيح فوري" },
              { icon: Trophy, text: "لوحة صدارة ومتابعة حقيقية لمستواك" },
            ].map((item) => (
              <div
                key={item.text}
                className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm backdrop-blur"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-white/15">
                  <item.icon className="size-4" />
                </span>
                {item.text}
              </div>
            ))}
          </div>

          <div className="relative mt-8 flex items-end justify-center">
            <div className="pointer-events-none absolute bottom-8 size-56 rounded-full bg-[radial-gradient(circle,rgba(190,18,60,0.35),transparent_65%)] blur-2xl" />
            <div className="relative z-10 -mb-10 w-40 overflow-hidden rounded-2xl border border-white/25 bg-white/10 p-1.5 shadow-[0_24px_45px_rgba(0,0,0,0.45)] backdrop-blur-sm xl:w-48">
              <img
                src="/images/teacher/auth.jpg"
                alt="المستر — مدرّس اللغة الإنجليزية"
                className="aspect-[3/4] w-full select-none rounded-xl object-cover object-top"
              />
            </div>
            <div className="absolute bottom-2 start-0 rounded-xl border border-white/20 bg-white/10 px-3 py-2 backdrop-blur">
              <p className="text-xs font-bold">المستر</p>
              <p className="text-[10px] text-white/65">مدرّس اللغة الإنجليزية — الثانوية</p>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>استعادة كلمة المرور</DialogTitle>
            <DialogDescription>
              كلمات المرور على المنصة مشفّرة، ومحدش — ولا الإدارة — يقدر يشوفها. الحل
              الآمن إننا نعملك كلمة مرور مؤقتة.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>ابعت لنا على واتساب بالبيانات دي:</p>
            <ul className="space-y-1.5 text-xs">
              <li>• اسمك بالكامل زي ما سجّلت بيه</li>
              <li>• رقم الموبايل اللي على الحساب</li>
              <li>• الصف الدراسي</li>
            </ul>
            <p className="text-xs">
              هنبعتلك كلمة مرور مؤقتة على نفس الرقم، وتقدر تدخل بيها وتكمّل من مكانك.
            </p>
          </div>

          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Button asChild className="flex-1">
              <a
                href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle />
                كلّم الدعم على واتساب
              </a>
            </Button>
            <Button variant="outline" onClick={() => setForgotOpen(false)}>
              إلغاء
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
