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
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? (
          <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-text">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-balance text-2xl font-extrabold tracking-tight">{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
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
    gold: "bg-gold-soft text-gold",
    danger: "bg-danger/10 text-danger",
  };
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 shadow-sm">
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", tones[tone])}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-en text-lg font-extrabold leading-none">{value}</p>
        <p className="mt-1 truncate text-[11px] text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
