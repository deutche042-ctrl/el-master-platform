import { cn } from "@/lib/utils";

export function AdminHeader({
  title,
  description,
  action,
  eyebrow,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary-text">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1.5 text-balance text-[26px] font-black tracking-tight sm:text-[30px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function AdminStat({
  label,
  value,
  icon: Icon,
  tone = "primary",
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  tone?: "primary" | "success" | "gold" | "danger";
}) {
  const tones = {
    primary: "bg-primary-soft text-primary-text",
    success: "bg-success-soft text-success",
    gold: "bg-gold-soft text-gold-text",
    danger: "bg-danger/10 text-danger",
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold leading-relaxed text-muted-foreground">{label}</p>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tones[tone])}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 truncate font-en text-[26px] font-black leading-none tracking-tight">
        {value}
      </p>
    </div>
  );
}
