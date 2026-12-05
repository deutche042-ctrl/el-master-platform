import { MessageCircle } from "lucide-react";
import { SUPPORT_MESSAGE, SUPPORT_WHATSAPP } from "@/lib/supabase";
import { whatsappUrl } from "@/lib/utils";

export function SupportFab() {
  return (
    <a
      href={whatsappUrl(SUPPORT_WHATSAPP, SUPPORT_MESSAGE)}
      target="_blank"
      rel="noreferrer"
      aria-label="تواصل مع الدعم على واتساب"
      title="الدعم الفني"
      className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-5 z-40 flex size-12 items-center justify-center rounded-full bg-[#BE123C] text-white shadow-lg transition-transform hover:scale-105 hover:bg-[#9F1239]"
    >
      <MessageCircle className="size-5" />
    </a>
  );
}
