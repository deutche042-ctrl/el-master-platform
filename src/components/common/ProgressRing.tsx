import { useId } from "react";
import { cn } from "@/lib/utils";

export function ProgressRing({
  value,
  size = 84,
  stroke = 8,
  className,
  label,
  trackClassName,
  indicatorClassName,
}: {
  value: number;
  size?: number;
  stroke?: number;
  className?: string;
  label?: React.ReactNode;
  trackClassName?: string;
  indicatorClassName?: string;
}) {
  const id = useId();
  const capped = Math.min(100, Math.max(0, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (capped / 100) * circumference;

  return (
    <div
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={`ring-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#BE123C" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className={cn("stroke-muted", trackClassName)}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.16,1,0.3,1)" }}
          stroke={`url(#ring-${id})`}
          className={indicatorClassName}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label ?? (
          <>
            <span className="font-en text-lg font-extrabold leading-none">{Math.round(capped)}%</span>
            <span className="mt-0.5 text-[10px] text-muted-foreground">مكتمل</span>
          </>
        )}
      </div>
    </div>
  );
}
