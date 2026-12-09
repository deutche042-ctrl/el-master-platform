import type { AdminContentGaps } from "@/types/database";

export function publishWarnings(gaps: AdminContentGaps, courseId: string) {
  const row = gaps.courses.find((course) => course.course_id === courseId);
  if (!row) return ["مفيش بيانات جاهزية للكورس ده. راجعه يدويًا قبل النشر."];

  const warnings: string[] = [];
  if (row.sample_videos > 0) {
    warnings.push(
      `الكورس فيه ${row.sample_videos} فيديوهات تجريبية. استبدلها قبل النشر النهائي.`,
    );
  }
  if (row.missing_video > 0) {
    warnings.push(`فيه ${row.missing_video} دروس ميديا بدون مصدر. راجعها قبل النشر.`);
  }
  return warnings;
}
