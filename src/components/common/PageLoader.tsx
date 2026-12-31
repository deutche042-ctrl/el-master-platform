import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageLoader({
  label = "جاري التحميل...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[50vh] flex-col items-center justify-center gap-3",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="size-7 animate-spin text-primary-text" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export function FullPageLoader() {
  return (
    <div className="grid min-h-svh place-items-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <span className="rounded-2xl bg-[#0F172A] p-2 ring-1 ring-white/10 shadow-lg">
          <img
            src="/images/logo-brand.webp"
            alt="المستر"
            width={320}
            height={179}
            className="h-12 w-auto object-contain"
          />
        </span>
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    </div>
  );
}
