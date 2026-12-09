import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Smartphone,
  Sun,
  TrendingUp,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/hooks/useAuth";
import { SUPPORT_MESSAGE, SUPPORT_WHATSAPP } from "@/lib/supabase";
import {
  GRADE_LABELS,
  isValidEgyptPhone,
  isValidEmail,
  normalizePhone,
  whatsappUrl,
} from "@/lib/utils";
import type { GradeLevel } from "@/types/database";
import { trackEvent } from "@/lib/analytics";
import "./auth/auth.css";

type Mode = "login" | "register";

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinejoin="round"
    >
      <path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20l1.2-4.3A8.5 8.5 0 1 1 20.5 11.5Z" />
      <path
        d="M8.8 8.4c.3-.7.6-.7.9-.7h.6c.2 0 .5 0 .7.5l.8 1.8c.1.3 0 .5-.1.7l-.5.6c-.1.2-.2.4 0 .7.3.5.7 1 1.2 1.4.5.4 1 .6 1.3.8.3.1.5.1.7-.1l.7-.8c.2-.2.4-.2.7-.1l1.7.8c.3.1.5.3.5.5 0 .7-.3 1.5-.8 1.9-.5.4-1.2.6-2 .5-1.2-.2-2.9-.9-4.4-2.3-1.5-1.4-2.3-3.1-2.5-4.2-.1-.8.1-1.5.5-2Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

const SUPPORT_DISPLAY = `+${SUPPORT_WHATSAPP.slice(0, 2)} ${SUPPORT_WHATSAPP.slice(
  2,
  4,
)} ${SUPPORT_WHATSAPP.slice(4, 8)} ${SUPPORT_WHATSAPP.slice(8)}`;

const FIELD_IDS: Record<string, string> = {
  fullName: "auth-name",
  phone: "auth-phone",
  grade: "auth-grade",
  email: "auth-email",
  password: "auth-password",
};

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
  const emailRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, from, navigate]);

  const focusFirstField = (next: Mode) => {
    window.requestAnimationFrame(() => {
      (next === "register" ? nameRef.current : emailRef.current)?.focus();
    });
  };

  const switchMode = (next: Mode, focusField = false) => {
    setErrors({});
    setConfirmationEmail(null);
    setSearchParams(next === "register" ? { mode: "register" } : {}, { replace: true });
    if (focusField) focusFirstField(next);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const order: Mode[] = ["login", "register"];
    const index = order.indexOf(mode);
    let next: Mode | null = null;
    if (event.key === "ArrowLeft") next = order[(index + 1) % order.length];
    else if (event.key === "ArrowRight") next = order[(index - 1 + order.length) % order.length];
    else if (event.key === "Home") next = "login";
    else if (event.key === "End") next = "register";
    if (!next) return;
    event.preventDefault();
    switchMode(next);
    window.requestAnimationFrame(() =>
      document.getElementById(`auth-tab-${next}`)?.focus(),
    );
  };

  const clearError = (key: string) => {
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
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
    const first = Object.keys(next)[0];
    if (first) {
      window.requestAnimationFrame(() => document.getElementById(FIELD_IDS[first])?.focus());
    }
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (mode === "login") {
        await signIn(email.trim(), password);
        trackEvent("login_success");
        toast.success("أهلاً بيك تاني!");
        navigate(from, { replace: true });
      } else {
        trackEvent("signup_started", { grade_level: grade as GradeLevel });
        const result = await signUp({
          full_name: fullName.trim(),
          phone: normalizePhone(phone),
          grade_level: grade as GradeLevel,
          email: email.trim(),
          password,
        });
        if (result.needsApproval || result.needsEmailConfirmation) {
          trackEvent("signup_created", { grade_level: grade as GradeLevel });
          setConfirmationEmail(email.trim());
        } else {
          trackEvent("signup_created", { grade_level: grade as GradeLevel });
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

  const emailField = (
    <div className={`auth-field${errors.email ? " has-error" : ""}`}>
      <div className="auth-label-row">
        <label htmlFor="auth-email">البريد الإلكتروني</label>
      </div>
      <div className="auth-control">
        <input
          ref={emailRef}
          id="auth-email"
          name="email"
          type="email"
          dir="ltr"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            clearError("email");
          }}
          className="auth-input auth-input--icon"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "auth-email-error" : undefined}
        />
        <Mail className="auth-field-icon" aria-hidden="true" />
      </div>
      <p className="auth-error" id="auth-email-error" role="alert">
        {errors.email}
      </p>
    </div>
  );

  const passwordField = (
    <div className={`auth-field${errors.password ? " has-error" : ""}`}>
      <div className="auth-label-row">
        <label htmlFor="auth-password">
          كلمة المرور{mode === "register" ? <span className="auth-hint"> 8 حروف على الأقل</span> : null}
        </label>
        {mode === "login" ? (
          <button
            type="button"
            className="auth-forgot-link"
            onClick={() => setForgotOpen(true)}
          >
            نسيت كلمة المرور؟
          </button>
        ) : null}
      </div>
      <div className="auth-control">
        <input
          id="auth-password"
          name="password"
          type={showPassword ? "text" : "password"}
          dir="ltr"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          placeholder="••••••••"
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            clearError("password");
          }}
          className="auth-input auth-input--password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "auth-password-error" : undefined}
        />
        <Lock className="auth-field-icon" aria-hidden="true" />
        <button
          type="button"
          className="auth-eye"
          aria-pressed={showPassword}
          aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
          onClick={() => setShowPassword((value) => !value)}
        >
          {showPassword ? <EyeOff /> : <Eye />}
        </button>
      </div>
      <p className="auth-error" id="auth-password-error" role="alert">
        {errors.password}
      </p>
    </div>
  );

  return (
    <div className="auth-page mesh-bg">
      <a className="auth-skip" href="#auth-card">
        تجاوز إلى نموذج الدخول
      </a>

      <div className="auth-site">
        <header className="auth-nav">
          <div className="auth-nav__inner">
            <Logo compact />

            <div className="auth-nav__actions">
              <button
                className="auth-theme-toggle"
                id="theme-toggle"
                type="button"
                dir="ltr"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
                aria-pressed={theme === "dark"}
              >
                <span className="auth-theme-toggle__track">
                  <span className="auth-theme-toggle__knob">
                    {theme === "dark" ? <Moon /> : <Sun />}
                  </span>
                </span>
              </button>

              <Link className="auth-nav__link" to="/">
                الرئيسية
              </Link>
              <button
                className="auth-btn auth-btn--gold auth-btn--sm"
                type="button"
                onClick={() => switchMode("register", true)}
              >
                حساب جديد
              </button>
            </div>
          </div>
        </header>

        <main className="auth-main" id="main">
          <div className="auth-shell">
            <aside className="auth-mobile-hero" aria-label="المستر — مدرّس اللغة الإنجليزية">
              <span className="auth-mobile-hero__glow" aria-hidden="true" />
              <div className="auth-mobile-hero__copy">
                <p className="auth-mobile-hero__title">مستقبلك بيبدأ بجملة إنجليزية صح.</p>
              </div>
              <img
                className="auth-mobile-hero__img"
                src="/images/teacher/cutout/auth.webp"
                alt="المستر — مدرّس اللغة الإنجليزية"
                width={717}
                height={960}
              />
            </aside>

            <section className="auth-card" id="auth-card" aria-labelledby="auth-title">
              <div className="auth-card__body">
                {confirmationEmail ? (
                  <div className="auth-success" tabIndex={-1}>
                    <div className="auth-success__mark" aria-hidden="true">
                      <CheckCircle2 />
                    </div>
                    <h2>حسابك في انتظار الموافقة</h2>
                    <p>
                      سجّلنا حسابك على{" "}
                      <span dir="ltr" className="auth-success__email">
                        {confirmationEmail}
                      </span>
                      . هيتم مراجعة الحساب وتفعيله من إدارة المنصة، وبعدها تقدر تسجّل الدخول
                      وتفتح كورساتك.
                    </p>
                    <div className="auth-success__action">
                      <button
                        className="auth-btn auth-btn--outline auth-btn--sm"
                        type="button"
                        onClick={() => switchMode("login", true)}
                      >
                        رجعت، سجّل الدخول
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h1 id="auth-title">
                      {mode === "login" ? "دخول سريع لحسابك" : "اعمل حسابك في دقيقة"}
                    </h1>
                    <p className="auth-lead" id="auth-lead">
                      {mode === "login"
                        ? "كمّل من حيث ما وقفت، وافتح كل كورساتك المحفوظة."
                        : "سجّل بياناتك، وفعّل كود اشتراكك، وابدأ أول درس فورًا."}
                    </p>

                    <div className="auth-tabs" role="tablist" aria-label="نوع الدخول">
                      <button
                        className="auth-tab"
                        id="auth-tab-login"
                        role="tab"
                        type="button"
                        aria-selected={mode === "login"}
                        aria-controls="auth-panel"
                        tabIndex={mode === "login" ? 0 : -1}
                        onClick={() => switchMode("login", true)}
                        onKeyDown={handleTabKeyDown}
                      >
                        تسجيل الدخول
                      </button>
                      <button
                        className="auth-tab"
                        id="auth-tab-register"
                        role="tab"
                        type="button"
                        aria-selected={mode === "register"}
                        aria-controls="auth-panel"
                        tabIndex={mode === "register" ? 0 : -1}
                        onClick={() => switchMode("register", true)}
                        onKeyDown={handleTabKeyDown}
                      >
                        حساب جديد
                      </button>
                    </div>

                    <div
                      id="auth-panel"
                      role="tabpanel"
                      aria-labelledby={`auth-tab-${mode}`}
                      tabIndex={-1}
                    >
                      <form className="auth-form" onSubmit={handleSubmit} noValidate>
                        {mode === "register" ? (
                          <>
                            <div className={`auth-field${errors.fullName ? " has-error" : ""}`}>
                              <div className="auth-label-row">
                                <label htmlFor="auth-name">الاسم الكامل</label>
                              </div>
                              <div className="auth-control">
                                <input
                                  ref={nameRef}
                                  id="auth-name"
                                  name="name"
                                  type="text"
                                  autoComplete="name"
                                  placeholder="مثال: مريم خالد"
                                  required
                                  value={fullName}
                                  onChange={(event) => {
                                    setFullName(event.target.value);
                                    clearError("fullName");
                                  }}
                                  className="auth-input auth-input--icon"
                                  aria-invalid={Boolean(errors.fullName)}
                                  aria-describedby={
                                    errors.fullName ? "auth-name-error" : undefined
                                  }
                                />
                                <User className="auth-field-icon" aria-hidden="true" />
                              </div>
                              {!errors.fullName ? (
                                <p className="auth-field-hint">
                                  اكتب اسمك بالكامل زي ما تحب يظهر في حسابك.
                                </p>
                              ) : null}
                              <p className="auth-error" id="auth-name-error" role="alert">
                                {errors.fullName}
                              </p>
                            </div>

                            <div className="auth-row">
                              <div className={`auth-field${errors.phone ? " has-error" : ""}`}>
                                <div className="auth-label-row">
                                  <label htmlFor="auth-phone">رقم الموبايل</label>
                                </div>
                                <div className="auth-control">
                                  <input
                                    id="auth-phone"
                                    name="phone"
                                    type="tel"
                                    dir="ltr"
                                    inputMode="numeric"
                                    maxLength={11}
                                    autoComplete="tel"
                                    placeholder="01xxxxxxxxx"
                                    required
                                    value={phone}
                                    onChange={(event) => {
                                      setPhone(event.target.value);
                                      clearError("phone");
                                    }}
                                    className="auth-input auth-input--icon"
                                    aria-invalid={Boolean(errors.phone)}
                                    aria-describedby={
                                      errors.phone ? "auth-phone-error" : undefined
                                    }
                                  />
                                  <Smartphone className="auth-field-icon" aria-hidden="true" />
                                </div>
                                <p className="auth-error" id="auth-phone-error" role="alert">
                                  {errors.phone}
                                </p>
                              </div>

                              <div className={`auth-field${errors.grade ? " has-error" : ""}`}>
                                <div className="auth-label-row">
                                  <label htmlFor="auth-grade">الصف الدراسي</label>
                                </div>
                                <div className="auth-select-wrap">
                                  <select
                                    id="auth-grade"
                                    name="grade"
                                    className="auth-select"
                                    required
                                    value={grade === "" ? "" : String(grade)}
                                    onChange={(event) => {
                                      setGrade(
                                        event.target.value
                                          ? (Number(event.target.value) as GradeLevel)
                                          : "",
                                      );
                                      clearError("grade");
                                    }}
                                    aria-invalid={Boolean(errors.grade)}
                                    aria-describedby={
                                      errors.grade ? "auth-grade-error" : undefined
                                    }
                                  >
                                    <option value="">اختار صفك</option>
                                    {([1, 2, 3] as GradeLevel[]).map((level) => (
                                      <option key={level} value={String(level)}>
                                        {GRADE_LABELS[level]}
                                      </option>
                                    ))}
                                  </select>
                                  <ChevronDown className="auth-select-icon" aria-hidden="true" />
                                </div>
                                <p className="auth-error" id="auth-grade-error" role="alert">
                                  {errors.grade}
                                </p>
                              </div>
                            </div>
                          </>
                        ) : null}

                        {emailField}
                        {passwordField}

                        <button
                          className={`auth-btn auth-btn--wide ${
                            mode === "login" ? "auth-btn--primary" : "auth-btn--gold"
                          }`}
                          type="submit"
                          disabled={submitting}
                        >
                          {submitting ? <span className="auth-spinner" aria-hidden="true" /> : null}
                          <span>{mode === "login" ? "تسجيل الدخول" : "إنشاء الحساب"}</span>
                        </button>

                        <p className="auth-legal">
                          بالدخول أنت بتوافق على استخدام المنصة لشخص واحد فقط. مشاركة الحساب بتوقف
                          الجلسة تلقائيًا.
                        </p>
                      </form>
                    </div>
                  </>
                )}
              </div>

              <div className="auth-card__foot">
                <a
                  className="auth-support"
                  href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="auth-support__text">
                    محتاج مساعدة؟ <b className="auth-support__action">كلّم الدعم</b>
                  </span>
                  <WhatsAppIcon />
                </a>
                <span className="auth-batch">
                  دفعة <b>2027</b>
                  <span className="auth-batch__sub"> · إنجليزي الثانوية</span>
                </span>
              </div>
            </section>

            <aside className="auth-hero hero-bg" aria-labelledby="hero-title">
              <div className="hero-dots auth-hero__dots" aria-hidden="true" />
              <svg className="auth-hero__star" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 2c.6 5.5 4.5 9.4 10 10-5.5.6-9.4 4.5-10 10-.6-5.5-4.5-9.4-10-10 5.5-.6 9.4-4.5 10-10Z"
                  fill="currentColor"
                />
              </svg>

              <div className="auth-hero__top">
                <h2 className="auth-hero__title" id="hero-title">
                  مستقبلك بيبدأ بجملة إنجليزية صح.
                </h2>
                <p className="auth-hero__lead">
                  كل درس مشروح خطوة بخطوة، وكل تدريب بيقربك من الدرجة اللي بتستحقها.
                </p>

                <ul className="auth-hero__features">
                  {[
                    { icon: BookOpen, text: "شرح مصوّر لكل درس + ملخصات PDF" },
                    { icon: CheckCircle2, text: "امتحانات تفاعلية بتصحيح فوري" },
                    { icon: TrendingUp, text: "متابعة تقدمك ونتائجك أول بأول" },
                  ].map((item) => (
                    <li key={item.text}>
                      <span className="auth-hero__f-icon">
                        <item.icon aria-hidden="true" />
                      </span>
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="auth-hero__bottom">
                <span className="auth-hero__glow" aria-hidden="true" />
                <img
                  className="auth-hero__img"
                  src="/images/teacher/cutout/auth.webp"
                  alt="المستر — مدرّس اللغة الإنجليزية"
                  width={717}
                  height={960}
                />
                <span className="auth-hero__caption">
                  <b>المستر</b>
                  مدرّس اللغة الإنجليزية — الثانوية
                </span>
              </div>
            </aside>
          </div>
        </main>

        <footer className="auth-foot">
          <div className="auth-foot__inner">
            <p>
              © {new Date().getFullYear()} <b>منصة المستر</b> — جميع الحقوق محفوظة.
            </p>
          </div>
        </footer>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="auth-dialog">
          <DialogHeader>
            <DialogTitle>استعادة كلمة المرور</DialogTitle>
            <DialogDescription className="auth-dialog__lead">
              كلمات المرور على المنصة مشفّرة، ومحدش — ولا الإدارة — يقدر يشوفها. الحل الآمن إننا
              نعملك كلمة مرور مؤقتة.
            </DialogDescription>
          </DialogHeader>

          <div className="auth-dialog__body">
            <p>ابعتلنا على واتساب بالبيانات دي:</p>
            <ol>
              <li>اسمك بالكامل زي ما سجّلت بيه</li>
              <li>رقم الموبايل اللي على الحساب</li>
              <li>الصف الدراسي</li>
            </ol>
            <p>هنبعتلك كلمة مرور مؤقتة على نفس الرقم، وتقدر تدخل بيها وتكمّل من مكانك.</p>
          </div>

          <div className="auth-dialog__actions">
            <a
              className="auth-btn auth-btn--primary auth-btn--sm"
              href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppIcon />
              كلّم الدعم على واتساب
            </a>
            <button
              className="auth-btn auth-btn--outline auth-btn--sm"
              type="button"
              onClick={() => setForgotOpen(false)}
            >
              إلغاء
            </button>
          </div>

          <p className="auth-dialog__note">
            الدعم على واتساب:{" "}
            <bdi dir="ltr">{SUPPORT_DISPLAY}</bdi>
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
