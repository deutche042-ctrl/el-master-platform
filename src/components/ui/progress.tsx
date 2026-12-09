import * as ProgressPrimitive from "@radix-ui/react-progress";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function Progress({
  className,
  value = 0,
  indicatorClassName,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & { indicatorClassName?: string }) {
  const reduced = useReducedMotion();
  const capped = Math.min(100, Math.max(0, value ?? 0));
  return (
    <ProgressPrimitive.Root
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-muted", className)}
      value={value}
      {...props}
    >
      <ProgressPrimitive.Indicator asChild>
        <motion.div
          className={cn("h-full rounded-full bg-primary", indicatorClassName)}
          initial={reduced ? false : { width: 0 }}
          animate={{ width: `${capped}%` }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
          }
        />
      </ProgressPrimitive.Indicator>
    </ProgressPrimitive.Root>
  );
}
