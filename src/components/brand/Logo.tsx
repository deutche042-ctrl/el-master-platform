import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  compact = false,
  framed = true,
}: {
  className?: string;
  compact?: boolean;
  framed?: boolean;
}) {
  return (
    <Link
      to="/"
      className={cn("group flex shrink-0 items-center", className)}
      aria-label="المستر — الصفحة الرئيسية"
    >
      <span
        className={cn(
          "flex items-center",
          framed &&
            "rounded-xl bg-logo-plate p-1.5 ring-1 ring-white/10 shadow-sm",
        )}
      >
        <img
          src="/images/logo-official.png"
          alt="المستر"
          width={1376}
          height={768}
          className={cn(
            "w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]",
            compact ? "h-8" : framed ? "h-10 sm:h-12" : "h-11 sm:h-14",
          )}
        />
      </span>
    </Link>
  );
}
