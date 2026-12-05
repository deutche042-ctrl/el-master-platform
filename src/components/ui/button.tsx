import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-extrabold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.985]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_10px_24px_-14px_rgba(190,18,60,0.8)] hover:bg-primary-hover",
        navy: "bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700",
        secondary:
          "bg-muted text-foreground hover:bg-border/70 border border-border",
        outline:
          "border border-border-strong bg-transparent text-foreground hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary-text underline-offset-4 hover:underline",
        success:
          "bg-[#059669] text-white shadow-[0_10px_24px_-14px_rgba(5,150,105,0.7)] hover:bg-[#047857]",
        gold: "bg-[#F59E0B] text-[#0F172A] shadow-[0_10px_24px_-14px_rgba(245,158,11,0.8)] hover:bg-[#D97706]",
        destructive: "bg-[#BE123C] text-white hover:bg-[#9F1239]",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-13 rounded-xl px-7 text-base",
        icon: "size-10 rounded-lg",
        "icon-sm": "size-8 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
