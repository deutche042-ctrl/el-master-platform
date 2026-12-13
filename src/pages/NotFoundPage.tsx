import { Link } from "react-router-dom";
import { ArrowLeft, Compass, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SUPPORT_MESSAGE, SUPPORT_WHATSAPP } from "@/lib/supabase";
import { whatsappUrl } from "@/lib/utils";

export function NotFoundPage() {
  return (
    <section className="hero-bg relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 hero-dots opacity-40" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0B1120] to-transparent" />

      <div className="relative mx-auto flex min-h-[78vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-white/80 backdrop-blur">
          <span className="size-1.5 rounded-full bg-[#F59E0B]" />
          خطأ 404 — الصفحة مش موجودة
        </span>

        <p
          className="blaka-regular mt-5 select-none text-[7.5rem] leading-[0.85] text-white drop-shadow-[0_18px_40px_rgba(190,18,60,0.45)] sm:text-[10rem] lg:text-[12rem]"
          aria-label="404"
        >
          404
        </p>

        <h1 className="mt-5 text-balance text-2xl font-extrabold text-white sm:text-3xl">
          الرابط ده وصلنا لمكان مش موجود
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-white/65">
          يمكن اللينك قديم أو اتكتب غلط، أو الصفحة اتشالت. متقلقش — كل الكورسات
          والدروس مستنياك من أول وجديد.
        </p>

        <div className="mt-7 flex w-full flex-col justify-center gap-2.5 sm:flex-row">
          <Button asChild className="w-full sm:w-auto">
            <Link to="/">
              <ArrowLeft />
              الصفحة الرئيسية
            </Link>
          </Button>
          <Button
            variant="outline"
            asChild
            className="w-full border-white/25 bg-white/5 text-white hover:bg-white/10 sm:w-auto"
          >
            <Link to="/courses">
              <Compass />
              تصفح الكورسات
            </Link>
          </Button>
        </div>

        <a
          href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex items-center gap-1.5 text-[11px] font-medium text-white/55 transition hover:text-white"
        >
          <MessageCircle className="size-3.5" />
          محتاج مساعدة؟ كلّم الدعم على واتساب
        </a>
      </div>
    </section>
  );
}
