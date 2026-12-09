import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import { CheckCircle2, KeyRound, Loader2, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useRedeemCode } from "@/hooks/useCourses";
import { DEMO_CODES } from "@/lib/demo/seed";
import { DEMO_MODE } from "@/lib/data";
import { SUPPORT_MESSAGE, SUPPORT_WHATSAPP } from "@/lib/supabase";
import type { Course, RedeemError } from "@/types/database";
import { REDEEM_ERROR_MESSAGES } from "@/types/database";
import { formatActivationCode, whatsappUrl } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";
import { SuccessMark } from "@/components/common/SuccessMark";

export function RedeemCodeModal({
  open,
  onOpenChange,
  course,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course?: Course | null;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const redeem = useRedeemCode();
  const [code, setCode] = useState("");
  const [error, setError] = useState<RedeemError | string | null>(null);
  const [successCourse, setSuccessCourse] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [successTitle, setSuccessTitle] = useState("تم تفعيل الكورس!");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setCode("");
      setError(null);
      setSuccessCourse(null);
      setSuccess(false);
      setSuccessTitle("تم تفعيل الكورس!");
      if (timerRef.current) window.clearTimeout(timerRef.current);
    }
  }, [open]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      onOpenChange(false);
      navigate("/auth", { state: { from: course ? `/courses/${course.id}` : "/dashboard" } });
      return;
    }
    if (code.replace(/[^A-Z0-9]/g, "").length < 6) {
      setError("اكتب كود التفعيل كامل.");
      return;
    }
    setError(null);
    trackEvent("code_redeem_attempt", {
      course_id: course?.id ?? null,
    });
    let result;
    try {
      result = await redeem.mutateAsync(code);
    } catch (error) {
      setError(error instanceof Error ? error.message : "تعذّر الاتصال. جرّب تاني.");
      return;
    }
    if (result.success) {
      trackEvent("code_redeem_success", {
        course_id: result.course_id ?? null,
        scope: result.scope ?? null,
      });
      setSuccess(true);
      setSuccessCourse(result.course_id ?? null);
      setSuccessTitle(
        result.scope === "lesson"
          ? "تم فتح الحصة!"
          : result.scope === "grade"
            ? "تم فتح السنة الدراسية!"
            : result.scope === "term"
              ? "تم فتح الترم!"
              : "تم تفعيل الكورس!",
      );
      confetti({
        particleCount: 130,
        spread: 75,
        startVelocity: 42,
        origin: { y: 0.65 },
        colors: ["#BE123C", "#F59E0B", "#10B981", "#E11D48"],
      });
      window.setTimeout(
        () =>
          confetti({
            particleCount: 70,
            spread: 100,
            origin: { y: 0.4 },
            colors: ["#BE123C", "#F59E0B", "#10B981"],
          }),
        240,
      );
      toast.success("تم تفعيل الكود بنجاح");
      timerRef.current = window.setTimeout(() => {
        onOpenChange(false);
        navigate(result.course_id ? `/learn/${result.course_id}` : "/dashboard");
      }, 1400);
    } else {
      setError(result.error ?? "unknown");
    }
  };

  const supportHref = whatsappUrl(
    SUPPORT_WHATSAPP,
    course
      ? `السلام عليكم، محتاج كود اشتراك في كورس: ${course.title}`
      : SUPPORT_MESSAGE,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-md">
        <div className="hero-bg relative overflow-hidden px-6 pb-8 pt-7 text-white">
          <div className="hero-dots absolute inset-0 opacity-30" />
          <DialogHeader className="relative pe-0">
            <span className="grid size-11 place-items-center rounded-xl border border-white/25 bg-white/15 backdrop-blur">
              <KeyRound className="size-5" />
            </span>
            <DialogTitle className="mt-3 text-xl text-white">فعّل كود الاشتراك</DialogTitle>
            <DialogDescription className="text-white/80">
              {course
                ? `أدخل الكود لفتح ${course.title} بالكامل.`
                : "أدخل كود التفعيل اللي وصلك، وافتح كورسك فورًا."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6 pt-5">
          {success ? (
            <div className="flex flex-col items-center py-6 text-center">
              <SuccessMark className="size-16 rounded-full bg-success-soft text-success-text">
                <CheckCircle2 className="size-8" />
              </SuccessMark>
              <h3 className="mt-4 text-lg font-bold">{successTitle}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {successCourse
                  ? "بنجهّز لك أول درس… هتتحول للمشغل تلقائيًا."
                  : "هتتحول لصفحتك عشان تبدأ من الكورسات المفتوحة."}
              </p>
            </div>
          ) : !user ? (
            <div className="text-center">
              <p className="text-sm leading-relaxed text-muted-foreground">
                عشان تفعّل الكود، سجّل الدخول أو اعمل حساب جديد في دقيقة.
              </p>
              <div className="mt-5 grid gap-2">
                <Button asChild>
                  <Link
                    to="/auth"
                    state={{ from: course ? `/courses/${course.id}` : "/dashboard" }}
                    onClick={() => onOpenChange(false)}
                  >
                    تسجيل الدخول / إنشاء حساب
                  </Link>
                </Button>
                <Button variant="ghost" onClick={() => onOpenChange(false)}>
                  لاحقًا
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="activation-code">كود التفعيل</Label>
                <Input
                  id="activation-code"
                  dir="ltr"
                  value={code}
                  onChange={(event) => {
                    setCode(formatActivationCode(event.target.value));
                    setError(null);
                  }}
                  placeholder="ENG-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-12 text-center font-en text-base font-semibold tracking-[0.18em]"
                  autoFocus
                />
                {error ? (
                  <p className="text-xs font-medium text-danger">
                    {typeof error === "string" && error in REDEEM_ERROR_MESSAGES
                      ? REDEEM_ERROR_MESSAGES[error as RedeemError]
                      : error}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    اكتب الكود زي ما وصلك بالظبط — الشرطات مش إلزامية.
                  </p>
                )}
              </div>

              {DEMO_MODE ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/60 p-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-gold-text" />
                    نسخة استعراضية
                  </span>
                  <p className="mt-1">
                    للتجربة استخدم:{" "}
                    <button
                      type="button"
                      className="font-en font-bold tracking-wider text-primary-text underline decoration-dotted"
                      onClick={() => setCode(DEMO_CODES[0])}
                    >
                      {DEMO_CODES[0]}
                    </button>
                  </p>
                </div>
              ) : null}

              <Button
                type="submit"
                size="lg"
                variant="gold"
                className="w-full"
                disabled={redeem.isPending || code.length < 4}
              >
                {redeem.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
                تفعيل الكورس
              </Button>

              <a
                href={supportHref}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 text-xs font-medium text-muted-foreground transition hover:text-foreground"
              >
                <MessageCircle className="size-3.5 text-success-text" />
                تواصل معنا للحصول على كود الاشتراك
              </a>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
