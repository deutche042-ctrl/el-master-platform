import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Smartphone,
  Sun,
  User,
} from "lucide-react";
import { toast } from "sonner";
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

type Confirmation = {
  email: string;
  kind: "approval" | "email";
};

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

const STRENGTH_LABELS = ["", "ضعيفة", "متوسطة", "قوية", "قوية جدًا"];

/** Lightweight strength hint: length plus a small variety bonus. */
function scorePassword(value: string) {
  if (!value) return 0;
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[0-9]/.test(value) && /[A-Za-z\u0600-\u06FF]/.test(value)) score += 1;
  if (/[^A-Za-z0-9\u0600-\u06FF]/.test(value)) score += 1;
  return Math.min(score, 4);
}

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
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [shake, setShake] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const previousTitle = useRef<string | null>(null);

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, from, navigate]);

  // Keep the document surface behind the auth scene in sync with the theme,
  // so overscroll and scrollbars never flash the wrong colour.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const surface = theme === "dark" ? "auth-surface-dark" : "auth-surface-light";
    root.classList.add(surface);
    return () => root.classList.remove(surface);
  }, [theme]);

  useEffect(() => {
    if (previousTitle.current === null) previousTitle.current = document.title;
    document.title =
      mode === "register" ? "حساب جديد — المستر" : "تسجيل الدخول — المستر";
  }, [mode]);

  useEffect(() => {
    if (!previousTitle.current) return;
    return () => {
      document.title = previousTitle.current ?? document.title;
    };
  }, []);

  useEffect(() => {
    if (!confirmation) return;
    window.requestAnimationFrame(() => successRef.current?.focus());
  }, [confirmation]);

  const strength = scorePassword(password);

  const focusFirstField = (next: Mode) => {
    window.requestAnimationFrame(() => {
      (next === "register" ? nameRef.current : emailRef.current)?.focus();
    });
  };

  const switchMode = (next: Mode, focusField = false) => {
    setErrors({});
    setConfirmation(null);
    setCapsLock(false);
    setSearchParams(next === "register" ? { mode: "register" } : {}, { replace: true });
    if (focusField) focusFirstField(next);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const order: Mode[] = ["login", "register"];
    const index = order.indexOf(mode);
    let next: Mode | null = null;
    if (event.key === "ArrowLeft") next = order[(index + 1) % order.length];
    else if (event.key === "ArrowRight")
      next = order[(index - 1 + order.length) % order.length];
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
      setShake(true);
      window.requestAnimationFrame(() =>
        document.getElementById(FIELD_IDS[first])?.focus(),
      );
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
          setConfirmation({
            email: email.trim(),
            kind: result.needsEmailConfirmation ? "email" : "approval",
          });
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

  const syncCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.("CapsLock") ?? false);
  };

  const emailField = (
    <div className={`auth-field${errors.email ? " is-invalid" : ""}`}>
      <div className="auth-label-row">
        <label htmlFor="auth-email">البريد الإلكتروني</label>
      </div>
      <div className="auth-control">
        <span className="auth-icon" aria-hidden="true">
          <Mail />
        </span>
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
      </div>
      <p className="auth-error" id="auth-email-error" role="alert">
        {errors.email}
      </p>
    </div>
  );

  const passwordField = (
    <div className={`auth-field${errors.password ? " is-invalid" : ""}`}>
      <div className="auth-label-row">
        <label htmlFor="auth-password">كلمة المرور</label>
        {mode === "login" ? (
          <button
            type="button"
            className="auth-text-link"
            onClick={() => setForgotOpen(true)}
          >
            نسيت كلمة المرور؟
          </button>
        ) : null}
      </div>
      <div className="auth-control">
        <span className="auth-icon" aria-hidden="true">
          <Lock />
        </span>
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
          onKeyDown={syncCapsLock}
          onKeyUp={syncCapsLock}
          onBlur={() => setCapsLock(false)}
          className="auth-input auth-input--password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={
            errors.password
              ? "auth-password-error"
              : mode === "register"
                ? password
                  ? "auth-password-strength"
                  : "auth-password-hint"
                : undefined
          }
        />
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

      {mode === "register" && password ? (
        <div className="auth-strength-wrap" id="auth-password-strength">
          <div
            className={`auth-strength auth-strength--${strength}`}
            aria-hidden="true"
          >
            <i />
            <i />
            <i />
            <i />
          </div>
          <p className="auth-strength-label" aria-live="polite">
            قوة كلمة المرور: <b>{STRENGTH_LABELS[strength]}</b>
          </p>
        </div>
      ) : null}

      {mode === "register" && !password ? (
        <p className="auth-field-hint" id="auth-password-hint">
          8 حروف على الأقل، ويفضّل حروف وأرقام ورموز.
        </p>
      ) : null}

      {capsLock ? (
        <p className="auth-caps" role="status">
          Caps Lock مفعّل — اتأكد من حروف كلمة المرور.
        </p>
      ) : null}

      <p className="auth-error" id="auth-password-error" role="alert">
        {errors.password}
      </p>
    </div>
  );

  return (
    <div className="auth-page">
      <a className="auth-skip" href="#auth-card">
        تجاوز إلى نموذج الدخول
      </a>

      <div className="auth-scene">
        <header className="auth-topbar">
          <Link className="auth-brand" to="/" aria-label="المستر — الصفحة الرئيسية">
            <span className="auth-brand__mark">
              <img src="/images/logo-brand.webp" alt="" width={320} height={179} />
            </span>
            <span className="auth-brand__name">
              المستر<span>EL MESTAR</span>
            </span>
          </Link>

          <div className="auth-topbar__actions">
            <Link className="auth-home-link" to="/">
              الرئيسية
            </Link>
            <button
              className="auth-theme"
              type="button"
              onClick={toggleTheme}
              aria-pressed={theme === "dark"}
              aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
              title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            <button
              className="auth-top-cta"
              type="button"
              onClick={() => switchMode(mode === "register" ? "login" : "register", true)}
            >
              {mode === "register" ? "تسجيل الدخول" : "حساب جديد"}
            </button>
          </div>
        </header>

        <main className="auth-content" id="main">
          <section className="auth-poster" aria-label="عن المنصة">
            <span className="auth-poster__ghost" aria-hidden="true">
              EL MESTAR · 2027
            </span>
            <div className="auth-poster__copy">
              <p className="auth-kicker">The English Platform · Season 2027</p>
              <h1>
                مستقبلك بيبدأ
                <br />
                بجملة إنجليزية <em>صح.</em>
              </h1>
              <p className="auth-poster__lead">
                كل درس مشروح خطوة بخطوة، وكل تدريب بيقربك من الدرجة اللي بتستحقها. منصة
                واحدة، لكل حاجة محتاجها في الإنجليزي.
              </p>
              <div className="auth-stats">
                <div className="auth-stat">
                  <b>دروس مصوّرة</b>
                  <span>شرح خطوة بخطوة</span>
                </div>
                <div className="auth-stat">
                  <b>امتحانات تفاعلية</b>
                  <span>تصحيح فوري</span>
                </div>
                <div className="auth-stat">
                  <b>متابعة وتقييم</b>
                  <span>تقدّمك أول بأول</span>
                </div>
              </div>
            </div>

            <div className="auth-poster__teacher">
              <span className="auth-teacher-glow" aria-hidden="true" />
              <img
                src="/images/teacher/cutout/auth.webp"
                alt="المستر — مدرّس اللغة الإنجليزية"
                width={717}
                height={960}
              />
              <div className="auth-quote">
                <b>المستر بيقول:</b>
                <p>الدرجة النهائية مش حظ. هي نتيجة نظام واضح، ومتابعة كل يوم.</p>
              </div>
            </div>
          </section>

          <section className="auth-mini" aria-label="عن المنصة">
            <div className="auth-mini__copy">
              <p className="auth-kicker">The English Platform</p>
              <h1 className="auth-mini__title">
                مستقبلك بيبدأ بجملة إنجليزية <em>صح.</em>
              </h1>
              <div className="auth-mini__stats">
                <span>دروس مصوّرة</span>
                <span>امتحانات تفاعلية</span>
                <span>متابعة وتقييم</span>
              </div>
            </div>
            <span className="auth-mini__glow" aria-hidden="true" />
            <img
              src="/images/teacher/cutout/auth.webp"
              alt=""
              aria-hidden="true"
              width={717}
              height={960}
            />
          </section>

          <section className="auth-card" id="auth-card" aria-labelledby="auth-title">
            <div className="auth-card__inner">
              <div className="auth-head">
                <h2 id="auth-title">
                  {confirmation
                    ? confirmation.kind === "email"
                      ? "أكد بريدك الإلكتروني"
                      : "حسابك في انتظار الموافقة"
                    : mode === "login"
                      ? "دخول سريع لحسابك"
                      : "اعمل حسابك في دقيقة"}
                </h2>
                <span className="auth-status" title="حالة الاتصال">
                  <i aria-hidden="true" />
                  ONLINE
                </span>
              </div>
              <p className="auth-lead">
                {confirmation
                  ? confirmation.kind === "email"
                    ? "خطوة واحدة كمان وهتبدأ أول درس."
                    : "راجعنا بياناتك وهنفعّل حسابك في أقرب وقت."
                  : mode === "login"
                    ? "كمّل من حيث ما وقفت، وافتح كل كورساتك المحفوظة."
                    : "سجّل بياناتك، وفعّل كود اشتراكك، وابدأ أول درس فورًا."}
              </p>

              {confirmation ? (
                <div className="auth-success" tabIndex={-1} ref={successRef}>
                  <div className="auth-success__mark" aria-hidden="true">
                    <CheckCircle2 />
                  </div>
                  <h3>
                    {confirmation.kind === "email" ? "بعتنا رسالة التأكيد" : "أهلاً بيك!"}
                  </h3>
                  <p>
                    {confirmation.kind === "email" ? (
                      <>
                        افتح الرسالة اللي وصلت على{" "}
                        <bdi dir="ltr" className="auth-success__email">
                          {confirmation.email}
                        </bdi>{" "}
                        واضغط على رابط التأكيد، وبعدها تقدر تسجّل الدخول وتفتح كورساتك.
                      </>
                    ) : (
                      <>
                        سجّلنا حسابك على{" "}
                        <bdi dir="ltr" className="auth-success__email">
                          {confirmation.email}
                        </bdi>
                        . هيتم مراجعة الحساب وتفعيله من إدارة المنصة، وبعدها تقدر تسجّل
                        الدخول وتفتح كورساتك.
                      </>
                    )}
                  </p>
                  <button
                    className="auth-back-btn"
                    type="button"
                    onClick={() => switchMode("login", true)}
                  >
                    رجعت، سجّل الدخول
                  </button>
                </div>
              ) : (
                <>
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
                    <form
                      className={`auth-form${shake ? " is-shaking" : ""}`}
                      onSubmit={handleSubmit}
                      onAnimationEnd={(event) => {
                        if (event.target === event.currentTarget) setShake(false);
                      }}
                      noValidate
                    >
                      {mode === "register" ? (
                        <>
                          <div
                            className={`auth-field auth-reveal${errors.fullName ? " is-invalid" : ""}`}
                          >
                            <div className="auth-label-row">
                              <label htmlFor="auth-name">الاسم الكامل</label>
                            </div>
                            <div className="auth-control">
                              <span className="auth-icon" aria-hidden="true">
                                <User />
                              </span>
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
                            </div>
                            <p className="auth-error" id="auth-name-error" role="alert">
                              {errors.fullName}
                            </p>
                          </div>

                          <div className="auth-row">
                            <div
                              className={`auth-field auth-reveal${errors.phone ? " is-invalid" : ""}`}
                            >
                              <div className="auth-label-row">
                                <label htmlFor="auth-phone">رقم الموبايل</label>
                              </div>
                              <div className="auth-control">
                                <span className="auth-icon" aria-hidden="true">
                                  <Smartphone />
                                </span>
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
                                    setPhone(
                                      event.target.value.replace(/[^\d]/g, "").slice(0, 11),
                                    );
                                    clearError("phone");
                                  }}
                                  className="auth-input auth-input--icon"
                                  aria-invalid={Boolean(errors.phone)}
                                  aria-describedby={
                                    errors.phone ? "auth-phone-error" : undefined
                                  }
                                />
                              </div>
                              <p className="auth-error" id="auth-phone-error" role="alert">
                                {errors.phone}
                              </p>
                            </div>

                            <div
                              className={`auth-field auth-reveal${errors.grade ? " is-invalid" : ""}`}
                            >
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
                        className={`auth-submit${submitting ? " is-loading" : ""}`}
                        type="submit"
                        disabled={submitting}
                        aria-busy={submitting}
                      >
                        <span className="auth-spinner" aria-hidden="true" />
                        <span>{mode === "login" ? "تسجيل الدخول" : "إنشاء الحساب"}</span>
                        <ArrowLeft className="auth-submit__arrow" aria-hidden="true" />
                      </button>

                      <p className="auth-legal">
                        بالدخول أنت بتوافق على استخدام المنصة لشخص واحد فقط. مشاركة الحساب
                        بتوقف الجلسة تلقائيًا.
                      </p>
                    </form>
                  </div>
                </>
              )}
            </div>

            <div className="auth-cardfoot">
              <a
                className="auth-support"
                href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
                target="_blank"
                rel="noreferrer"
              >
                <span className="auth-support__icon" aria-hidden="true">
                  <WhatsAppIcon />
                </span>
                <span>
                  محتاج مساعدة؟ <b>كلّم الدعم</b>
                </span>
              </a>
              <span className="auth-batch">
                دفعة <b>2027</b>
              </span>
            </div>
          </section>
        </main>

        <footer className="auth-footer">
          <p>
            © {new Date().getFullYear()} <b>منصة المستر</b> — جميع الحقوق محفوظة.
          </p>
          <p>إنجليزي الثانوية · دفعة 2027</p>
        </footer>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="auth-dialog">
          <DialogHeader>
            <DialogTitle>استعادة كلمة المرور</DialogTitle>
            <DialogDescription className="auth-dialog__lead">
              كلمات المرور على المنصة مشفّرة، ومحدش — ولا الإدارة — يقدر يشوفها. الحل الآمن
              إننا نعملك كلمة مرور مؤقتة.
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
              className="auth-dialog__primary"
              href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppIcon />
              كلّم الدعم على واتساب
            </a>
            <button
              className="auth-dialog__ghost"
              type="button"
              onClick={() => setForgotOpen(false)}
            >
              إلغاء
            </button>
          </div>

          <p className="auth-dialog__note">
            الدعم على واتساب: <bdi dir="ltr">{SUPPORT_DISPLAY}</bdi>
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
