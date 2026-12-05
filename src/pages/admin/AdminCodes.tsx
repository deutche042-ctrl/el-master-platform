import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import type { EnrollmentCode } from "@/types/database";
import {
  cn,
  downloadCsv,
  formatDate,
  formatNumber,
} from "@/lib/utils";

const ALL = "all";

export function AdminCodes() {
  const queryClient = useQueryClient();
  const [courseId, setCourseId] = useState("");
  const [quantity, setQuantity] = useState("50");
  const [batchName, setBatchName] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [generated, setGenerated] = useState<EnrollmentCode[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [courseFilter, setCourseFilter] = useState(ALL);
  const [visible, setVisible] = useState(60);

  const { data: codes = [], isLoading } = useQuery({
    queryKey: queryKeys.adminCodes,
    queryFn: () => data.adminListCodes(),
  });

  const { data: courses = [] } = useQuery({
    queryKey: queryKeys.adminCourses,
    queryFn: () => data.adminListCourses(),
  });

  useEffect(() => {
    if (!courseId && courses[0]) setCourseId(courses[0].id);
  }, [courses, courseId]);

  const stats = useMemo(() => {
    const used = codes.filter((code) => code.is_used).length;
    const expired = codes.filter(
      (code) => !code.is_used && code.expires_at && new Date(code.expires_at) < new Date(),
    ).length;
    return {
      total: codes.length,
      used,
      available: codes.length - used - expired,
      expired,
    };
  }, [codes]);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return codes.filter((code) => {
      if (status === "used" && !code.is_used) return false;
      if (status === "unused" && code.is_used) return false;
      if (courseFilter !== ALL && code.course_id !== courseFilter) return false;
      if (
        normalized &&
        !`${code.code} ${code.batch_name ?? ""} ${code.course_title} ${code.used_by_name ?? ""}`
          .toLowerCase()
          .includes(normalized)
      )
        return false;
      return true;
    });
  }, [codes, search, status, courseFilter]);

  const generate = useMutation({
    mutationFn: () =>
      data.adminGenerateCodes({
        course_id: courseId,
        quantity: Number(quantity) || 0,
        batch_name: batchName.trim(),
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    onSuccess: (rows) => {
      setGenerated(rows);
      toast.success(`تم إنشاء ${rows.length} كود بنجاح`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminCodes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر إنشاء الأكواد."),
  });

  const removeCode = useMutation({
    mutationFn: (codeId: string) => data.adminDeleteCode(codeId),
    onSuccess: () => {
      toast.success("تم حذف الكود");
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminCodes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف الكود."),
  });

  const copy = async (text: string, label = "تم النسخ") => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("تعذّر النسخ من المتصفح.");
    }
  };

  const exportCodes = (
    rows: Array<
      EnrollmentCode & { course_title?: string; used_by_name?: string | null }
    >,
    filename: string,
  ) => {
    downloadCsv(filename, [
      ["الكود", "الكورس", "الدفعة", "الحالة", "المستخدم", "تاريخ الإنشاء", "تاريخ الانتهاء"],
      ...rows.map((code) => [
        code.code,
        courses.find((course) => course.id === code.course_id)?.title ??
          code.course_title ??
          "—",
        code.batch_name ?? "",
        code.is_used ? "مستخدم" : "متاح",
        code.used_by_name ?? "",
        formatDate(code.created_at),
        code.expires_at ? formatDate(code.expires_at) : "—",
      ]),
    ]);
  };

  const shown = filtered.slice(0, visible);

  return (
    <div>
      <AdminHeader
        eyebrow="الوصول والاشتراكات"
        title="أكواد التفعيل"
        description="أنشئ أكواد اشتراك دفعات، حمّلها CSV، وتابع مين استخدم كل كود. الطالب بيفعّل الكود من المنصة مباشرة."
        action={
          <Button
            variant="outline"
            onClick={() => exportCodes(filtered, `elmaster-codes-${Date.now()}.csv`)}
            disabled={!filtered.length}
          >
            <Download />
            تصدير CSV
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat label="إجمالي الأكواد" value={formatNumber(stats.total)} icon={KeyRound} />
        <AdminStat
          label="أكواد متاحة"
          value={formatNumber(stats.available)}
          icon={Sparkles}
          tone="success"
        />
        <AdminStat
          label="أكواد مستخدمة"
          value={formatNumber(stats.used)}
          icon={Copy}
          tone="gold"
        />
        <AdminStat
          label="أكواد منتهية"
          value={formatNumber(stats.expired)}
          icon={CalendarClock}
          tone="danger"
        />
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">توليد دفعة أكواد</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              الكود بصيغة ENG-XXXX-XXXX ومش بيتكرر.
            </p>
          </div>
          <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary">
            <KeyRound className="size-4" />
          </span>
        </div>

        <form
          className="mt-4 grid gap-3 lg:grid-cols-[1.3fr_0.6fr_1fr_0.8fr_auto] lg:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!courseId) return;
            generate.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label>الكورس</Label>
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger>
                <SelectValue placeholder="اختر الكورس" />
              </SelectTrigger>
              <SelectContent>
                {courses.map((course) => (
                  <SelectItem key={course.id} value={course.id}>
                    {course.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quantity">العدد</Label>
            <Input
              id="quantity"
              type="number"
              min={1}
              max={500}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="batch">اسم الدفعة</Label>
            <Input
              id="batch"
              value={batchName}
              onChange={(event) => setBatchName(event.target.value)}
              placeholder="October-Unit3-GroupA"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expires">تنتهي في</Label>
            <Input
              id="expires"
              type="date"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              className="font-en"
            />
          </div>
          <Button
            type="submit"
            disabled={!courseId || generate.isPending || Number(quantity) < 1}
          >
            {generate.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
            توليد
          </Button>
        </form>

        {generated.length ? (
          <div className="mt-4 rounded-xl border border-success/25 bg-success-soft/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-success">
                  تم إنشاء {generated.length} كود — جاهزة للتوزيع
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {generated[0]?.batch_name || "بدون اسم دفعة"} •{" "}
                  {courses.find((course) => course.id === generated[0]?.course_id)?.title}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copy(generated.map((code) => code.code).join("\n"), "تم نسخ كل الأكواد")
                  }
                >
                  <Copy />
                  نسخ الكل
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportCodes(generated, `elmaster-batch-${Date.now()}.csv`)}
                >
                  <Download />
                  CSV
                </Button>
              </div>
            </div>
            <div className="mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              {generated.map((code) => (
                <span
                  key={code.id}
                  className="rounded-md border border-success/20 bg-card px-2 py-1 font-en text-[10px] font-bold tracking-wider"
                >
                  {code.code}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="mt-5 overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold">كل الأكواد</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {filtered.length} كود مطابق للفلاتر
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث بالكود أو الدفعة..."
                className="h-9 w-full pe-9 text-xs sm:w-56"
              />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الحالات</SelectItem>
                <SelectItem value="unused">متاح</SelectItem>
                <SelectItem value="used">مستخدم</SelectItem>
              </SelectContent>
            </Select>
            <Select value={courseFilter} onValueChange={setCourseFilter}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل الكورسات</SelectItem>
                {courses.map((course) => (
                  <SelectItem key={course.id} value={course.id}>
                    {course.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            className="m-4 border-0"
            icon={KeyRound}
            title="مفيش أكواد مطابقة"
            description="جرّب تغيّر الفلاتر، أو ولّد دفعة جديدة من فوق."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/50 text-start text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2.5 text-start font-semibold">الكود</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الكورس</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الدفعة</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الحالة</th>
                    <th className="px-3 py-2.5 text-start font-semibold">المستخدم</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الإنشاء</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الانتهاء</th>
                    <th className="px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shown.map((code) => {
                    const expired =
                      !code.is_used &&
                      code.expires_at &&
                      new Date(code.expires_at) < new Date();
                    return (
                      <tr key={code.id} className="transition hover:bg-muted/30">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-en text-[11px] font-bold tracking-wider">
                              {code.code}
                            </span>
                            <button
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              onClick={() => void copy(code.code)}
                              aria-label="نسخ الكود"
                            >
                              <Copy className="size-3" />
                            </button>
                          </div>
                        </td>
                        <td className="max-w-48 truncate px-3 py-2.5 text-muted-foreground">
                          {code.course_title}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {code.batch_name || "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          {code.is_used ? (
                            <Badge variant="secondary">مستخدم</Badge>
                          ) : expired ? (
                            <Badge variant="danger">منتهي</Badge>
                          ) : (
                            <Badge variant="success">متاح</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {code.used_by_name || "—"}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {formatDate(code.created_at)}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2.5 text-muted-foreground",
                            expired && "text-danger",
                          )}
                        >
                          {code.expires_at ? formatDate(code.expires_at) : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            className="rounded p-1 text-muted-foreground transition hover:bg-danger/10 hover:text-danger"
                            onClick={() => {
                              if (window.confirm(`حذف الكود ${code.code}؟`))
                                removeCode.mutate(code.id);
                            }}
                            aria-label="حذف الكود"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length > visible ? (
              <div className="border-t border-border p-3 text-center">
                <Button variant="outline" size="sm" onClick={() => setVisible((value) => value + 60)}>
                  عرض المزيد ({filtered.length - visible})
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}
