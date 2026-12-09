import { describe, expect, it } from "vitest";
import { publishWarnings } from "@/lib/publishGuidance";

describe("publishWarnings", () => {
  it("warns about sample videos without requiring a PDF or an exam", () => {
    const gaps = {
      courses: [
        {
          course_id: "c1",
          title: "Course",
          is_published: false,
          missing_video: 0,
          missing_pdf: 2,
          missing_quiz: true,
          sample_videos: 3,
          readiness_score: 70,
        },
      ],
    } as any;

    expect(publishWarnings(gaps, "c1")).toEqual([
      "الكورس فيه 3 فيديوهات تجريبية. استبدلها قبل النشر النهائي.",
    ]);
  });
});
