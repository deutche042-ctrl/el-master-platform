import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  KeyRound,
  ListChecks,
  RefreshCcw,
  UserCheck,
  Users,
} from "lucide-react";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { data } from "@/lib/data";
import { cn, formatNumber, percent } from "@/lib/utils";
import { Reveal } from "@/components/common/SectionHeading";

const RANGE_OPTIONS = [7, 30, 90] as const;

export function AdminAnalytics() {
  const [days, setDays] = useState<(typeof RANGE_OPTIONS)[number]>(30);
  const { data: summary, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-analytics", days],
    queryFn: () => data.adminAnalyticsSummary(days),
    staleTime: 30_000,
  });

  const funnel = summary?.funnel;
  const visitorBase = Math.max(1, funnel?.visitors ?? 0);
  const funnelRows = funnel
    ? [
        { label: "بدأ التسجيل", value: funnel.signup_started, icon: Users },
        { label: "أنشأ حساب", value: funnel.signup_created, icon: UserCheck },
        { label: "تم اعتماده", value: funnel.approved, icon: UserCheck },
        { label: "فعّل كود", value: funnel.code_redeemed, icon: KeyRound },
        { label: "بدأ درس", value: funnel.started_lesson, icon: BookOpen },
        { label: "سلّم كويز", value: funnel.submitted_quiz, icon: ListChecks },
      ]
    : [];

  return (
    <div>
      <AdminHeader
        eyebrow="التحليلات"
        title="رحلة الطالب والأداء"
        description="مؤشرات مجهولة الهوية عن الزيارات والتسجيل والتفعيل وأول درس وأول كويز."
        action={
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-border bg-card p-1">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setDays(option)}
                  className={cn(
                    "min-h-9 rounded-md px-3 text-[11px] font-bold transition",
                    days === option
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option} يوم
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refetch()}
            >
              <RefreshCcw />
              تحديث
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : isError || !summary || !funnel ? (
        <Card className="p-8 text-center">
          <Activity className="mx-auto size-7 text-muted-foreground" />
          <p className="mt-3 text-sm font-bold">تعذّر تحميل التحليلات</p>
          <p className="mt-1 text-xs text-muted-foreground">
            راجع اتصال قاعدة البيانات ثم جرّب تحديث الصفحة.
          </p>
          <Button className="mt-4" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <AdminStat
              label="زيارات فريدة"
              value={formatNumber(summary.unique_visitors)}
              icon={Users}
            />
            <AdminStat
              label="حسابات جديدة"
              value={formatNumber(funnel.signup_created)}
              icon={UserCheck}
              tone="success"
            />
            <AdminStat
              label="أكواد مفعّلة"
              value={formatNumber(funnel.code_redeemed)}
              icon={KeyRound}
              tone="gold"
            />
            <AdminStat
              label="كويزات مسلّمة"
              value={formatNumber(funnel.submitted_quiz)}
              icon={ListChecks}
              tone="gold"
            />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
            <Reveal>
              <Card className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">قمع التحويل</h2>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      من أول زيارة لحد تسليم أول كويز خلال آخر {summary.days} يوم.
                    </p>
                  </div>
                  <Activity className="size-4 text-primary-text" />
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold">زيارات المنصة</span>
                      <span className="font-en font-bold">
                        {formatNumber(funnel.visitors)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-full rounded-full bg-primary" />
                    </div>
                  </div>

                  {funnelRows.map((row, index) => {
                    const value = Math.min(100, percent(row.value, visitorBase));
                    return (
                      <div key={row.label}>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <row.icon className="size-3.5 text-muted-foreground" />
                            {row.label}
                          </span>
                          <span className="font-en font-bold">
                            {formatNumber(row.value)}
                            <span className="ms-1 text-[10px] font-medium text-muted-foreground">
                              ({value}%)
                            </span>
                          </span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full transition-[width] duration-700 ease-out",
                              index < 2
                                ? "bg-primary"
                                : index < 4
                                  ? "bg-gold"
                                  : "bg-success",
                            )}
                            style={{ width: `${value}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </Reveal>

            <Reveal delay={0.08}>
              <Card className="p-5">
                <h2 className="text-sm font-bold">أكثر الأحداث</h2>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  الأحداث المسجلة بدون بيانات شخصية.
                </p>
                <div className="mt-4 space-y-2">
                  {Object.entries(summary.events).length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                      مفيش أحداث مسجلة في الفترة دي.
                    </p>
                  ) : (
                    Object.entries(summary.events)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 8)
                      .map(([name, count]) => (
                        <div
                          key={name}
                          className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2"
                        >
                          <span className="font-en text-[10px] text-muted-foreground">
                            {name}
                          </span>
                          <span className="font-en text-xs font-bold">
                            {formatNumber(count)}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </Card>
            </Reveal>
          </div>
        </>
      )}
    </div>
  );
}
