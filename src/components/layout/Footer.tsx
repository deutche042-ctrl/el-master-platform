import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  KeyRound,
  MessageCircle,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { RedeemCodeModal } from "@/components/modals/RedeemCodeModal";
import { SUPPORT_MESSAGE, SUPPORT_WHATSAPP } from "@/lib/supabase";
import { cn, whatsappUrl } from "@/lib/utils";

const platformLinks = [
  { to: "/", label: "الرئيسية" },
  { to: "/courses", label: "الكورسات" },
  { to: "/dashboard", label: "لوحة الطالب" },
];

const gradeLinks = [
  { to: "/courses?grade=1", label: "أولى ثانوي" },
  { to: "/courses?grade=2", label: "تانية ثانوي" },
  { to: "/courses?grade=3", label: "تالتة ثانوي" },
];

const accountLinks = [
  { to: "/auth", label: "تسجيل الدخول" },
  { to: "/auth?mode=register", label: "إنشاء حساب" },
  { to: "/dashboard", label: "متابعة التقدم" },
];

const features = [
  "شرح مصوّر لكل درس",
  "ملخصات PDF قابلة للتحميل",
  "امتحانات تفاعلية بتصحيح فوري",
];

function formatSupportPhone(digits: string) {
  if (digits.length === 12 && digits.startsWith("20")) {
    return `+${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }
  return `+${digits}`;
}

const supportHref = whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE);
const supportPhone = formatSupportPhone(SUPPORT_WHATSAPP);

function SupportCard({ className }: { className?: string }) {
  return (
    <a
      href={supportHref}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "block rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 transition-colors hover:bg-emerald-500/10",
        className,
      )}
    >
      <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-300">
        <MessageCircle className="size-3.5" />
        دعم واتساب
      </span>
      <span
        dir="ltr"
        className="mt-1.5 block font-en text-sm font-bold tracking-wide text-white"
      >
        {supportPhone}
      </span>
      <span className="mt-1 block text-[10px] text-slate-400">
        اضغط للمحادثة
      </span>
    </a>
  );
}

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="col-span-1 lg:col-span-2">
      <details className="group lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-black text-slate-400">
          {title}
          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3">{children}</div>
      </details>
      <div className="hidden lg:block">
        <h3 className="text-[11px] font-black text-slate-400">{title}</h3>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Footer() {
  const [redeemOpen, setRedeemOpen] = useState(false);

  return (
    <footer
      id="site-footer"
      className="relative overflow-hidden border-t border-white/10 bg-[#0B1120] text-slate-300"
    >
      <div className="hero-dots pointer-events-none absolute inset-0 opacity-[0.12]" />
      <div className="pointer-events-none absolute -top-44 left-1/2 size-[46rem] -translate-x-1/2 rounded-full bg-[#BE123C]/10 blur-3xl" />

      <div className="container-page relative">
        {/* Conversion strip — desktop only to keep the phone footer compact */}
        <div className="hidden gap-7 py-12 lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-12">
          <div>
            <span className="inline-flex items-center gap-2 text-[11px] font-bold text-amber-300">
              <span className="size-1.5 rounded-full bg-amber-400" />
              خطوتك الجاية
            </span>
            <h2 className="mt-3 text-balance text-2xl font-black leading-snug text-white sm:text-3xl">
              جاهز تخلي الإنجليزي{" "}
              <span className="text-amber-300">أسهل مادة</span>؟
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
              اختار كورسك، فعّل كود الاشتراك، وابدأ أول درس — شرح مصوّر، مذكرات،
              وامتحانات تفاعلية في مكان واحد.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col xl:flex-row">
            <Link
              to="/courses"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-6 py-3 text-sm font-black text-[#0F172A] shadow-lg transition-colors hover:bg-[#D97706]"
            >
              تصفّح الكورسات
              <ArrowLeft className="size-4" />
            </Link>
            <button
              type="button"
              onClick={() => setRedeemOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              <KeyRound className="size-4" />
              فعّل كود الاشتراك
            </button>
          </div>
        </div>

        <div className="hidden h-px bg-gradient-to-l from-transparent via-white/15 to-transparent lg:block" />

        {/* Compact on phone, rich five-column layout from md up */}
        <div className="grid grid-cols-3 gap-x-4 gap-y-5 py-6 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-10 xl:gap-x-8 lg:py-12">
          <div className="col-span-3 lg:col-span-4">
            <Logo framed={false} />
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400 lg:hidden">
              منصة اللغة الإنجليزية للثانوية.
            </p>
            <p className="mt-4 hidden max-w-sm text-xs leading-relaxed text-slate-400 lg:block">
              منصة المستر لإتقان اللغة الإنجليزية للصفوف الثانوية. محتوى منظم، شرح
              واضح، ومتابعة حقيقية لمستواك — في أي وقت ومن أي مكان.
            </p>

            <SupportCard className="mt-4 lg:hidden" />

            <ul className="mt-5 hidden space-y-2 lg:block">
              {features.map((feature) => (
                <li
                  key={feature}
                  className="flex items-center gap-2 text-[11px] text-slate-400"
                >
                  <span className="grid size-4 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Check className="size-2.5" />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>

            <p className="mt-5 hidden items-center gap-2 text-[10px] font-bold text-emerald-400 lg:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              منصة إلكترونية — الوصول بكود تفعيل
            </p>
          </div>

          <FooterColumn title="المنصة">
            <ul className="space-y-2 text-xs lg:space-y-2.5">
              {platformLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    className="inline-flex min-h-11 min-w-11 items-center text-slate-400 transition-colors hover:text-amber-300"
                    to={link.to}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </FooterColumn>

          <FooterColumn title="الصفوف الدراسية">
            <ul className="space-y-2 text-xs lg:space-y-2.5">
              {gradeLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    className="inline-flex min-h-11 min-w-11 items-center text-slate-400 transition-colors hover:text-amber-300"
                    to={link.to}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </FooterColumn>

          <FooterColumn title="حسابك">
            <ul className="space-y-2 text-xs lg:space-y-2.5">
              {accountLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    className="inline-flex min-h-11 min-w-11 items-center text-slate-400 transition-colors hover:text-amber-300"
                    to={link.to}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setRedeemOpen(true)}
                  className="inline-flex min-h-11 min-w-11 items-center text-slate-400 transition-colors hover:text-amber-300"
                >
                  تفعيل كود
                </button>
              </li>
            </ul>
          </FooterColumn>

          <div className="hidden lg:col-span-2 lg:block">
            <h3 className="text-[11px] font-black text-slate-400">
              تواصل معنا
            </h3>
            <SupportCard className="mt-4" />
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              للاستفسار عن الكورسات وأكواد الاشتراك.
            </p>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col gap-2 border-t border-white/10 py-4 text-[10px] text-slate-400 sm:flex-row sm:items-center sm:justify-between lg:py-5">
          <p>
            © {new Date().getFullYear()}{" "}
            <span className="font-bold text-slate-300">منصة المستر</span> — جميع
            الحقوق محفوظة.
          </p>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              منصة تعليمية إلكترونية
            </span>
            <span className="hidden text-slate-700 sm:inline">/</span>
            <span className="hidden sm:inline">الوصول بكود تفعيل</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="العودة لأعلى"
              className="grid size-11 place-items-center rounded-lg border border-white/10 text-slate-400 transition-colors hover:border-white/25 hover:text-white"
            >
              <ArrowUp className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <RedeemCodeModal open={redeemOpen} onOpenChange={setRedeemOpen} />
    </footer>
  );
}
