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
    <div className="min-h-svh bg-[#F7F5F0] text-[#111827] dark:bg-[#080D18] dark:text-slate-100">
      <div className="mx-auto grid min-h-svh w-full max-w-[1440px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">
        <div className="flex min-h-svh flex-col px-5 py-5 sm:px-8 lg:px-14 lg:py-8">
          <header className="flex items-center justify-between">
            <Logo />
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label="تبديل الوضع"
                className="text-muted-foreground"
              >
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </Button>
              <Button variant="ghost" size="sm" asChild className="text-xs font-bold">
                <Link to="/">الرئيسية</Link>
              </Button>
            </div>
          </header>

          <div className="flex flex-1 items-center justify-center py-10">
            <div className="w-full max-w-[430px]">
              {confirmationEmail ? (
                <div className="rounded-[1.75rem] border border-[#E3DED4] bg-white p-7 text-center shadow-[0_24px_60px_-40px_rgba(15,23,42,0.35)] dark:border-slate-800 dark:bg-slate-950">
                  <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#BE123C]/10 text-[#BE123C]">
                    <Mail className="size-6" />
                  </span>
                  <h1 className="mt-5 text-2xl font-black tracking-tight">حسابك في انتظار الموافقة</h1>
                  <p className="mt-2 text-sm leading-7 text-[#6B655B] dark:text-slate-400">
                    سجّلنا حسابك على{" "}
                    <span dir="ltr" className="font-en font-semibold text-[#111827] dark:text-slate-200">
                      {confirmationEmail}
                    </span>
                    . هيتم مراجعة الحساب وتفعيله من إدارة المنصة، وبعدها تقدر تسجّل الدخول
                    وتفتح كورساتك.
                  </p>
                  <Button
                    className="mt-6 h-12 w-full rounded-xl bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-white dark:text-[#0F172A]"
                    onClick={() => switchMode("login")}
                  >
                    رجعت، سجّل الدخول
                  </Button>
                  <a
                    href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B655B] underline decoration-dotted dark:text-slate-400"
                  >
                    <MessageCircle className="size-3.5" />
                    محتاج متابعة؟ كلّم الدعم
                  </a>
                </div>
              ) : (
                <>
                  <p className="text-[11px] font-black tracking-[0.22em] text-[#BE123C]">
                    المستر · منصة الإنجليزي
                  </p>
                  <h1 className="mt-3 text-[2rem] font-black leading-[1.15] tracking-tight sm:text-[2.4rem]">
                    {mode === "login" ? "أهلًا بعودتك." : "ابدأ من هنا."}
                  </h1>
                  <p className="mt-2 text-sm leading-7 text-[#6B655B] dark:text-slate-400">
                    {mode === "login"
                      ? "سجّل دخولك وكمّل من حيث ما وقفت — كل حاجة محفوظة باسمك."
                      : "اعمل حسابك في دقيقة، وفعّل كودك، وابدأ أول درس."}
                  </p>

                  <Tabs value={mode} onValueChange={(value) => switchMode(value as Mode)} className="mt-7">
                    <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl bg-[#ECE8E0] p-1 dark:bg-slate-900">
                      <TabsTrigger
                        value="login"
                        className="rounded-lg text-xs font-bold data-[state=active]:bg-white data-[state=active]:text-[#111827] data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-800 dark:data-[state=active]:text-white"
                      >
                        تسجيل الدخول
                      </TabsTrigger>
                      <TabsTrigger
                        value="register"
                        className="rounded-lg text-xs font-bold data-[state=active]:bg-white data-[state=active]:text-[#111827] data-[state=active]:shadow-sm dark:data-[state=active]:bg-slate-800 dark:data-[state=active]:text-white"
                      >
                        حساب جديد
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>

                  <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    {mode === "register" ? (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="full-name" className="text-xs font-bold">
                            الاسم الكامل
                          </Label>
                          <div className="relative">
                            <User className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8A8479]" />
                            <Input
                              id="full-name"
                              value={fullName}
                              onChange={(event) => setFullName(event.target.value)}
                              placeholder="مثال: مريم خالد"
                              className="h-12 rounded-xl border-[#DDD7CC] bg-white pe-11 text-sm shadow-none focus-visible:ring-2 focus-visible:ring-[#BE123C]/25 dark:border-slate-700 dark:bg-slate-950"
                              autoComplete="name"
                            />
                          </div>
                          {errors.fullName ? <p className="text-xs font-medium text-danger">{errors.fullName}</p> : null}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="phone" className="text-xs font-bold">رقم الموبايل</Label>
                            <Input
                              id="phone"
                              dir="ltr"
                              inputMode="numeric"
                              value={phone}
                              onChange={(event) => setPhone(event.target.value)}
                              placeholder="01xxxxxxxxx"
                              maxLength={11}
                              className="h-12 rounded-xl border-[#DDD7CC] bg-white text-start font-en text-sm shadow-none focus-visible:ring-2 focus-visible:ring-[#BE123C]/25 dark:border-slate-700 dark:bg-slate-950"
                              autoComplete="tel"
                            />
                            {errors.phone ? <p className="text-xs font-medium text-danger">{errors.phone}</p> : null}
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="grade" className="text-xs font-bold">الصف الدراسي</Label>
                            <Select
                              value={grade ? String(grade) : ""}
                              onValueChange={(value) => setGrade(Number(value) as GradeLevel)}
                            >
                              <SelectTrigger
                                id="grade"
                                aria-label="الصف الدراسي"
                                className="h-12 rounded-xl border-[#DDD7CC] bg-white text-sm shadow-none dark:border-slate-700 dark:bg-slate-950"
                              >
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
                            {errors.grade ? <p className="text-xs font-medium text-danger">{errors.grade}</p> : null}
                          </div>
                        </div>
                      </>
                    ) : null}

                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="text-xs font-bold">البريد الإلكتروني</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8A8479]" />
                        <Input
                          id="email"
                          type="email"
                          dir="ltr"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          placeholder="you@example.com"
                          className="h-12 rounded-xl border-[#DDD7CC] bg-white ps-11 text-start font-en text-sm shadow-none focus-visible:ring-2 focus-visible:ring-[#BE123C]/25 dark:border-slate-700 dark:bg-slate-950"
                          autoComplete="email"
                        />
                      </div>
                      {errors.email ? <p className="text-xs font-medium text-danger">{errors.email}</p> : null}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="password" className="text-xs font-bold">كلمة المرور</Label>
                        {mode === "login" ? (
                          <button
                            type="button"
                            onClick={() => setForgotOpen(true)}
                            className="-my-1 py-1 text-[11px] font-bold text-[#BE123C] hover:underline"
                          >
                            نسيت كلمة المرور؟
                          </button>
                        ) : null}
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8A8479]" />
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          dir="ltr"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder="••••••••"
                          className="h-12 rounded-xl border-[#DDD7CC] bg-white px-11 text-start font-en text-sm shadow-none focus-visible:ring-2 focus-visible:ring-[#BE123C]/25 dark:border-slate-700 dark:bg-slate-950"
                          autoComplete={mode === "login" ? "current-password" : "new-password"}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          className="absolute start-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-[#8A8479] hover:bg-[#F1EDE5] hover:text-[#111827] dark:hover:bg-slate-800 dark:hover:text-white"
                          aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                        >
                          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                      {errors.password ? <p className="text-xs font-medium text-danger">{errors.password}</p> : null}
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting}
                      className="h-12 w-full rounded-xl bg-[#BE123C] text-sm font-bold text-white shadow-[0_18px_30px_-18px_rgba(190,18,60,0.7)] hover:bg-[#9F1239]"
                    >
                      {submitting ? <Loader2 className="animate-spin" /> : <GraduationCap />}
                      {mode === "login" ? "تسجيل الدخول" : "إنشاء الحساب"}
                    </Button>

                    <p className="text-center text-[10px] leading-5 text-[#8A8479] dark:text-slate-500">
                      بالدخول أنت بتوافق على استخدام المنصة لشخص واحد فقط. مشاركة الحساب بتوقف الجلسة تلقائيًا.
                    </p>
                  </form>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                    <button
                      type="button"
                      onClick={() => switchMode(mode === "login" ? "register" : "login")}
                      className="font-bold text-[#111827] underline decoration-[#BE123C] decoration-2 underline-offset-4 dark:text-white"
                    >
                      {mode === "login" ? "معندكش حساب؟ اعمل واحد" : "عندك حساب؟ سجّل الدخول"}
                    </button>
                    <a
                      href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[#6B655B] dark:text-slate-400"
                    >
                      <MessageCircle className="size-3.5" />
                      الدعم على واتساب
                    </a>
                  </div>

                  {DEMO_MODE ? (
                    <div className="mt-6 rounded-2xl border border-dashed border-[#DDD7CC] bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-950/60">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <ShieldCheck className="size-4 text-[#BE123C]" />
                        نسخة استعراضية — دخول سريع
                      </div>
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

        <aside className="relative hidden overflow-hidden bg-[#0B1120] lg:block">
          <img
            src="/images/teacher/auth.jpg"
            alt="المستر — مدرّس اللغة الإنجليزية"
            className="absolute inset-0 size-full select-none object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/55 to-[#070B14]/10" />
          <div className="absolute inset-0 ring-1 ring-inset ring-white/10" />
          <div className="relative flex h-full flex-col justify-between p-12 text-white xl:p-14">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold backdrop-blur">
                <Sparkles className="size-3" />
                إنجليزي الثانوية · المستر
              </span>
              <span className="font-en text-[10px] tracking-[0.3em] text-white/50">2026</span>
            </div>

            <div className="max-w-md">
              <h2 className="text-balance text-[2.6rem] font-black leading-[1.1] xl:text-5xl">
                مستقبلك يبدأ بجملة إنجليزية صح.
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-7 text-white/70">
                شرح واضح، تدريب حقيقي، ومتابعة توصلك للدرجة اللي بتستحقها.
              </p>
              <ul className="mt-8 space-y-2.5">
                {[
                  { icon: BookOpen, text: "شرح مصوّر + ملخصات PDF لكل درس" },
                  { icon: Check, text: "اختبارات تفاعلية بتصحيح فوري" },
                  { icon: Trophy, text: "تقدمك ومستواك محفوظين خطوة بخطوة" },
                ].map((item) => (
                  <li key={item.text} className="flex items-center gap-3 text-sm text-white/85">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/15 bg-white/10">
                      <item.icon className="size-4" />
                    </span>
                    {item.text}
                  </li>
                ))}
              </ul>
              <div className="mt-10 flex items-center gap-3 border-t border-white/15 pt-5">
                <span className="text-sm font-bold">المستر</span>
                <span className="text-[11px] text-white/55">مدرّس اللغة الإنجليزية — الثانوية</span>
              </div>
            </div>
          </div>
        </aside>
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
