import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Card } from "@/components/ui/card";

export function SplitComprehension({
  passage,
  children,
}: {
  passage: string | null;
  children: React.ReactNode;
}) {
  const [fontSize, setFontSize] = useState(14);

  if (!passage) return <div className="grid grid-cols-1 gap-4">{children}</div>;

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      <Card
        dir="ltr"
        className="bg-card p-6 shadow-sm lg:sticky lg:top-32 lg:col-span-5 lg:max-h-[calc(100svh-10rem)] lg:overflow-y-auto"
      >
        <div className="mb-4 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1 font-en text-xs font-bold text-foreground">
            <BookOpen className="size-3.5 text-[#BE123C]" />
            Reading Comprehension
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFontSize((size) => Math.max(12, size - 1))}
              className="flex size-7 items-center justify-center rounded-lg border border-border font-en text-xs font-bold transition hover:border-[#BE123C] hover:text-[#BE123C]"
              aria-label="تصغير خط القطعة"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => setFontSize((size) => Math.min(18, size + 1))}
              className="flex size-7 items-center justify-center rounded-lg border border-border font-en text-xs font-bold transition hover:border-[#BE123C] hover:text-[#BE123C]"
              aria-label="تكبير خط القطعة"
            >
              A+
            </button>
          </div>
        </div>

        <div className="space-y-3 text-slate-700 dark:text-slate-300">
          {passage.split(/\n+/).map((paragraph, index) => (
            <p
              key={index}
              className="font-en leading-7"
              style={{ fontSize, textAlign: "left" }}
            >
              {paragraph}
            </p>
          ))}
        </div>
      </Card>

      <div className="space-y-4 lg:col-span-7">{children}</div>
    </div>
  );
}
