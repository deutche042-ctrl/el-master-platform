import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function SuccessMark({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      className={cn("relative inline-grid place-items-center", className)}
      initial={reduced ? false : { opacity: 0, scale: 0.65, rotate: -10 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={
        reduced
          ? { duration: 0 }
          : { type: "spring", stiffness: 260, damping: 18, mass: 0.8 }
      }
    >
      <motion.span
        aria-hidden="true"
        className="absolute inset-[-8px] rounded-full border border-current/20"
        initial={reduced ? false : { opacity: 0.7, scale: 0.7 }}
        animate={{ opacity: 0, scale: 1.3 }}
        transition={reduced ? { duration: 0 } : { duration: 0.7, ease: "easeOut" }}
      />
      {children}
    </motion.span>
  );
}
