import type {
  AnalyticsEventRecord,
  ClientErrorInput,
  Course,
  Enrollment,
  EnrollmentCode,
  GradeLevel,
  Lesson,
  LessonProgress,
  LessonType,
  Module,
  Profile,
  Question,
  Quiz,
  QuizAttempt,
  QuizSession,
  UserNotification,
} from "@/types/database";

const SAMPLE_VIDEO_A = "https://media.w3.org/2010/05/sintel/trailer.mp4";
const SAMPLE_VIDEO_B =
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";
const SAMPLE_VIDEO_C =
  "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4";
const SAMPLE_PDF: string | null = null;

interface LessonSeed extends Omit<Lesson, "module_id" | "sort_order"> {
  sort_order?: number;
}

interface ModuleSeed extends Omit<Module, "sort_order"> {
  sort_order?: number;
  lessons: LessonSeed[];
}

interface CourseSeed extends Course {
  modules: ModuleSeed[];
}

const explanation = (
  id: string,
  title: string,
  duration_minutes: number,
  extra: Partial<LessonSeed> = {},
): LessonSeed => ({
  id,
  title,
  lesson_type: "explanation",
  video_provider: "r2",
  video_ref: SAMPLE_VIDEO_A,
  pdf_url: null,
  duration_minutes,
  is_free_preview: false,
  ...extra,
});

const homework = (id: string, title: string, duration_minutes: number): LessonSeed => ({
  id,
  title,
  lesson_type: "homework_solution",
  video_provider: "r2",
  video_ref: SAMPLE_VIDEO_B,
  pdf_url: null,
  duration_minutes,
  is_free_preview: false,
});

const pdfLesson = (id: string, title: string): LessonSeed => ({
  id,
  title,
  lesson_type: "pdf",
  video_provider: "r2",
  video_ref: null,
  pdf_url: SAMPLE_PDF,
  duration_minutes: 6,
  is_free_preview: false,
});

const quizLesson = (
  id: string,
  title: string,
  duration_minutes: number,
  isFreePreview = false,
): LessonSeed => ({
  id,
  title,
  lesson_type: "quiz",
  video_provider: "r2",
  video_ref: null,
  pdf_url: null,
  duration_minutes,
  is_free_preview: isFreePreview,
});

const makeCourse = (
  course: Omit<Course, "created_at" | "term"> & { term?: 1 | 2 | null },
  modules: ModuleSeed[],
): CourseSeed => ({
  ...course,
  term:
    course.term ??
    (course.course_type === "annual"
      ? null
      : course.title.startsWith("Unit 2")
        ? 2
        : 1),
  created_at: "2026-09-14T09:00:00.000Z",
  modules,
});

const COURSES: CourseSeed[] = [
  /* ------------------------------- Grade 1 ------------------------------- */
  makeCourse(
    {
      id: "c-g1-foundation",
      title: "تأسيس الإنجليزي: ابنِ أساسك صح",
      description:
        "كورس مجاني يبدأ معاك من الصفر: النطق، الكلمات الأساسية، وأول قواعد تحتاجها قبل ما تدخل منهج أولى ثانوي. مناسب لو حاسس إن أساسك ضعيف وعايز تبدأ صح.",
      grade_level: 1,
      course_type: "foundation",
      thumbnail_url: null,
      is_free: true,
      is_published: true,
      price_display: 0,
      sort_order: 1,
    },
    [
      {
        id: "m-g1f-1",
        course_id: "c-g1-foundation",
        title: "القراءة والنطق من الصفر",
        lessons: [
          explanation("l-g1f-1", "Sounds & Letters: نطق الحروف والمقاطع", 18, {
            is_free_preview: true,
            video_ref: SAMPLE_VIDEO_A,
          }),
          explanation("l-g1f-2", "50 كلمة أساسية بتفرق في كل امتحان", 22, {
            is_free_preview: true,
            video_ref: SAMPLE_VIDEO_B,
          }),
          pdfLesson("l-g1f-3", "ملخص: قواعد النطق والكلمات الأساسية"),
        ],
      },
      {
        id: "m-g1f-2",
        course_id: "c-g1-foundation",
        title: "أول خطوة في القواعد",
        lessons: [
          explanation("l-g1f-4", "Present Simple في 14 دقيقة", 14, {
            video_ref: SAMPLE_VIDEO_C,
          }),
          homework("l-g1f-5", "حل واجب: Present Simple خطوة بخطوة", 12),
          quizLesson("l-g1f-6", "كويز التأسيس السريع", 8),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g1-unit1",
      title: "Unit 1: A New Start",
      description:
        "شرح كامل لوحدة A New Start: القراءة، الكلمات، القواعد، والاستماع، مع حل الواجب وكويز شامل على الوحدة. كل درس مقسّم لجزئيات صغيرة تخلصها في وقتك.",
      grade_level: 1,
      course_type: "unit",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 350,
      sort_order: 2,
    },
    [
      {
        id: "m-g1u1-1",
        course_id: "c-g1-unit1",
        title: "شرح الوحدة",
        lessons: [
          explanation("l-g1u1-1", "Lesson 1: School Life — قراءة وشرح", 32, {
            is_free_preview: true,
          }),
          explanation("l-g1u1-2", "Lesson 2: Present Simple & Adverbs of Frequency", 28),
          explanation("l-g1u1-3", "Lesson 3: Listening & Speaking", 24, {
            video_ref: SAMPLE_VIDEO_B,
          }),
          pdfLesson("l-g1u1-4", "ملخص الوحدة كامل PDF"),
        ],
      },
      {
        id: "m-g1u1-2",
        course_id: "c-g1-unit1",
        title: "الواجب والتقييم",
        lessons: [
          homework("l-g1u1-5", "حل واجب الوحدة كامل", 35),
          quizLesson("l-g1u1-6", "كويز Unit 1 الشامل", 10),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g1-unit2",
      title: "Unit 2: Healthy Habits",
      description:
        "وحدة Healthy Habits بشرح مبسّط: عادات صحية، أكل، ورياضة، مع تدريبات على الأزمنة والكلمات الجديدة وأسئلة الامتحان المتوقعة.",
      grade_level: 1,
      course_type: "unit",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 350,
      sort_order: 3,
    },
    [
      {
        id: "m-g1u2-1",
        course_id: "c-g1-unit2",
        title: "شرح وقراءة",
        lessons: [
          explanation("l-g1u2-1", "Lesson 1: Healthy Food — قراءة وترجمة", 30, {
            is_free_preview: true,
          }),
          explanation("l-g1u2-2", "Lesson 2: Giving Advice (should / shouldn't)", 26),
          pdfLesson("l-g1u2-3", "ملخص القواعد والكلمات PDF"),
        ],
      },
      {
        id: "m-g1u2-2",
        course_id: "c-g1-unit2",
        title: "تدريب وإتقان",
        lessons: [
          homework("l-g1u2-4", "حل تدريبات الوحدة", 28),
          explanation("l-g1u2-5", "أسئلة الامتحان المتوقعة على الوحدة", 20, {
            video_ref: SAMPLE_VIDEO_C,
          }),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g1-grammar",
      title: "ورشة الأزمنة: Present & Past بدون لخبطة",
      description:
        "ورشة مركزة على أكثر نقطة بتضيّع درجات: الأزمنة. هتفهم الفرق بين كل زمن وامتى تستخدمه، مع 40 جملة تدريبية محلولة.",
      grade_level: 1,
      course_type: "workshop",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 200,
      sort_order: 4,
    },
    [
      {
        id: "m-g1g-1",
        course_id: "c-g1-grammar",
        title: "الورشة الكاملة",
        lessons: [
          explanation("l-g1g-1", "خريطة الأزمنة في 20 دقيقة", 20, {
            is_free_preview: true,
          }),
          explanation("l-g1g-2", "Present Perfect: الحل النهائي", 24),
          homework("l-g1g-3", "حل 40 جملة على الأزمنة", 30),
          pdfLesson("l-g1g-4", "ملخص الورشة + جدول الأزمنة"),
        ],
      },
    ],
  ),

  /* ------------------------------- Grade 2 ------------------------------- */
  makeCourse(
    {
      id: "c-g2-unit1",
      title: "Unit 1: The Digital World",
      description:
        "شرح كامل لوحدة The Digital World: قراءة، كلمات في سياق، Present Perfect، وحل واجب، وكويز شامل بأسئلة قطع فهم زي الامتحان بالظبط.",
      grade_level: 2,
      course_type: "unit",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 400,
      sort_order: 1,
    },
    [
      {
        id: "m-g2u1-1",
        course_id: "c-g2-unit1",
        title: "Reading & Vocabulary",
        lessons: [
          explanation("l-g2u1-1", "قراءة الدرس + أهم 20 كلمة", 30, {
            is_free_preview: true,
          }),
          explanation("l-g2u1-2", "Vocabulary in Context: إزاي تحل سؤال المعنى", 20),
          pdfLesson("l-g2u1-3", "ملخص الوحدة PDF"),
        ],
      },
      {
        id: "m-g2u1-2",
        course_id: "c-g2-unit1",
        title: "Grammar في المضمون",
        lessons: [
          explanation("l-g2u1-4", "Present Perfect vs Past Simple", 26),
          homework("l-g2u1-5", "حل واجب القواعد كامل", 18),
        ],
      },
      {
        id: "m-g2u1-3",
        course_id: "c-g2-unit1",
        title: "التقييم",
        lessons: [quizLesson("l-g2u1-6", "كويز Unit 1 الشامل", 12)],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g2-unit2",
      title: "Unit 2: Choices & Consequences",
      description:
        "وحدة Choices & Consequences بشرح كامل وربط بين القواعد والقطعة، مع تدريبات على Conditionals والكلمات المتقابلة وأسئلة التفكير النقدي.",
      grade_level: 2,
      course_type: "unit",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 400,
      sort_order: 2,
    },
    [
      {
        id: "m-g2u2-1",
        course_id: "c-g2-unit2",
        title: "شرح الوحدة",
        lessons: [
          explanation("l-g2u2-1", "Lesson 1: Making Choices — قراءة", 28, {
            is_free_preview: true,
          }),
          explanation("l-g2u2-2", "Lesson 2: Conditionals Type 1 & 2", 25, {
            video_ref: SAMPLE_VIDEO_C,
          }),
          pdfLesson("l-g2u2-3", "ملخص الوحدة والكلمات"),
        ],
      },
      {
        id: "m-g2u2-2",
        course_id: "c-g2-unit2",
        title: "الواجب",
        lessons: [
          homework("l-g2u2-4", "حل واجب القطعة والقواعد", 26),
          explanation("l-g2u2-5", "أخطاء شائعة في امتحان الوحدة", 16),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g2-comprehension",
      title: "ورشة القطعة: Reading Like a Pro",
      description:
        "أهم ورشة لو بتخسر درجات في القطعة. استراتيجيات قراءة سريعة، إزاي تلاقي الإجابة، والفرق بين main idea و detail، مع تدريب مؤقت زي الامتحان.",
      grade_level: 2,
      course_type: "workshop",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 250,
      sort_order: 3,
    },
    [
      {
        id: "m-g2c-1",
        course_id: "c-g2-comprehension",
        title: "استراتيجية القراءة",
        lessons: [
          explanation("l-g2c-1", "إزاي تقرا القطعة في 3 دقايق", 18, {
            is_free_preview: true,
          }),
          explanation("l-g2c-2", "أنواع أسئلة القطعة وطريقة حلها", 22),
          pdfLesson("l-g2c-3", "ملخص الاستراتيجيات + 10 قطع تدريبية"),
        ],
      },
      {
        id: "m-g2c-2",
        course_id: "c-g2-comprehension",
        title: "تدريب مؤقت",
        lessons: [quizLesson("l-g2c-4", "Timed Reading Practice", 10)],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g2-revision",
      title: "مراجعة نصف العام الشاملة",
      description:
        "مراجعة مكثفة على منهج الترم الأول كله: قواعد، كلمات، قطع، وأسئلة متوقعة. مناسبة قبل الامتحان بأسبوع لو عايز تضمن درجاتك.",
      grade_level: 2,
      course_type: "final_revision",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 300,
      sort_order: 4,
    },
    [
      {
        id: "m-g2r-1",
        course_id: "c-g2-revision",
        title: "المراجعة",
        lessons: [
          explanation("l-g2r-1", "مراجعة القواعد: كل الأزمنة في ساعة", 55, {
            is_free_preview: true,
          }),
          explanation("l-g2r-2", "مراجعة الكلمات والمواقف", 40),
          homework("l-g2r-3", "حل أهم 30 سؤال قواعد", 45),
          pdfLesson("l-g2r-4", "ملخص المراجعة النهائي PDF"),
          explanation("l-g2r-5", "نصايح ليلة الامتحان", 12),
        ],
      },
    ],
  ),

  /* ------------------------------- Grade 3 ------------------------------- */
  makeCourse(
    {
      id: "c-g3-unit1",
      title: "Unit 1: Ambition & Achievement",
      description:
        "شرح كامل لوحدة Ambition & Achievement، مع تركيز على أسئلة الثانوية العامة: inference، vocabulary، والمقال. كويز شامل في الآخر بمستوى الامتحان.",
      grade_level: 3,
      course_type: "unit",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 450,
      sort_order: 1,
    },
    [
      {
        id: "m-g3u1-1",
        course_id: "c-g3-unit1",
        title: "الشرح الأساسي",
        lessons: [
          explanation("l-g3u1-1", "Reading: Ambition & Achievement", 35, {
            is_free_preview: true,
          }),
          explanation("l-g3u1-2", "الكلمات عالية التكرار في الثانوية", 24),
          explanation("l-g3u1-3", "Passive Voice بكل أشكاله", 27),
          pdfLesson("l-g3u1-4", "ملخص الوحدة + 30 كلمة مهمة"),
        ],
      },
      {
        id: "m-g3u1-2",
        course_id: "c-g3-unit1",
        title: "التدريب والتقييم",
        lessons: [
          homework("l-g3u1-5", "حل واجب الوحدة + قطعة إضافية", 30),
          quizLesson("l-g3u1-6", "كويز Unit 1 — مستوى الامتحان", 15),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g3-writing",
      title: "ورشة الكتابة: Essay في 5 خطوات",
      description:
        "الكتابة مش موهبة، دي خطوات. هتعرف تبني paragraph وessay من الصفر، بجمل جاهزة وقوالب ترفع درجتك في سؤال الكتابة.",
      grade_level: 3,
      course_type: "workshop",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 250,
      sort_order: 2,
    },
    [
      {
        id: "m-g3w-1",
        course_id: "c-g3-writing",
        title: "الورشة",
        lessons: [
          explanation("l-g3w-1", "بناء الـ Paragraph في 15 دقيقة", 15, {
            is_free_preview: true,
          }),
          explanation("l-g3w-2", "5 أنواع Essays بتتكرر في الامتحان", 28, {
            video_ref: SAMPLE_VIDEO_B,
          }),
          homework("l-g3w-3", "حل نماذج كتابة وتصحيحها", 32),
          pdfLesson("l-g3w-4", "قوالب وجمل جاهزة للكتابة"),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g3-revision",
      title: "المراجعة النهائية: 10 امتحانات متوقعة",
      description:
        "أقوى مراجعة ليلة الامتحان: حل 10 امتحانات متوقعة بالتفصيل، أهم الكلمات، وأسئلة المقال. كل امتحان بشرح الإجابة وليه دي الإجابة الصح.",
      grade_level: 3,
      course_type: "final_revision",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 500,
      sort_order: 3,
    },
    [
      {
        id: "m-g3r-1",
        course_id: "c-g3-revision",
        title: "الامتحانات المحلولة",
        lessons: [
          explanation("l-g3r-1", "امتحان 1 و2 محلولين بالتفصيل", 60, {
            is_free_preview: true,
          }),
          explanation("l-g3r-2", "امتحان 3 و4 — أسئلة القطع", 48),
          homework("l-g3r-3", "امتحان 5 — حل فردي ثم الشرح", 40),
          explanation("l-g3r-4", "أهم 100 كلمة قبل الامتحان", 35),
          pdfLesson("l-g3r-5", "ملف المراجعة النهائية PDF"),
        ],
      },
    ],
  ),
  makeCourse(
    {
      id: "c-g3-annual",
      title: "الباقة السنوية الكاملة — تالتة ثانوي",
      description:
        "كل حاجة محتاجها السنة دي في مكان واحد: شرح الوحدات، ورش الكتابة والقطع، والمراجعة النهائية. أوفر اختيار لو عايز تمشي بخطة من أول السنة.",
      grade_level: 3,
      course_type: "annual",
      thumbnail_url: null,
      is_free: false,
      is_published: true,
      price_display: 1200,
      sort_order: 4,
    },
    [
      {
        id: "m-g3a-1",
        course_id: "c-g3-annual",
        title: "خطة السنة",
        lessons: [
          explanation("l-g3a-1", "خطة المذاكرة من أول السنة للامتحان", 18, {
            is_free_preview: true,
          }),
          explanation("l-g3a-2", "Unit 1 كاملة", 70),
          explanation("l-g3a-3", "Unit 2 كاملة", 65, { video_ref: SAMPLE_VIDEO_C }),
        ],
      },
      {
        id: "m-g3a-2",
        course_id: "c-g3-annual",
        title: "المهارات",
        lessons: [
          explanation("l-g3a-4", "القطعة: منهجية الحل الكاملة", 45),
          explanation("l-g3a-5", "الكتابة: 5 قوالب جاهزة", 40),
          pdfLesson("l-g3a-6", "حزمة ملخصات السنة PDF"),
        ],
      },
    ],
  ),
];

/* ------------------------------ Quizzes ------------------------------ */

const QUIZZES: Array<
  Omit<Quiz, "id"> & {
    id: string;
    questions: Array<Omit<Question, "quiz_id" | "skill_area"> & { skill_area?: Question["skill_area"] }>;
  }
> = [
  {
    id: "q-g1f",
    lesson_id: "l-g1f-6",
    title: "كويز التأسيس السريع",
    time_limit_minutes: 8,
    passing_score: 60,
    questions: [
      {
        id: "q-g1f-1",
        sort_order: 1,
        passage_text: null,
        question_text: 'Choose the correct answer: "Good morning" is used _____.',
        options: ["in the morning", "at night", "in the evening", "at midnight"],
        correct_index: 0,
        explanation:
          'التعبير "Good morning" بيستخدم في الصبح فقط. التحيّة في المساء "Good evening" وفي الليل "Good night".',
      },
      {
        id: "q-g1f-2",
        sort_order: 2,
        passage_text: null,
        question_text: 'She ____ a student at a secondary school.',
        options: ["am", "is", "are", "be"],
        correct_index: 1,
        explanation:
          'مع الضمير She بنستخدم "is". القاعدة: I am / He, She, It is / We, You, They are.',
      },
      {
        id: "q-g1f-3",
        sort_order: 3,
        passage_text: null,
        question_text: "Which word is a noun?",
        options: ["run", "teacher", "happy", "quickly"],
        correct_index: 1,
        explanation:
          '"teacher" اسم (noun) بيدل على شخص. "run" فعل، "happy" صفة، و"quickly" ظرف.',
      },
      {
        id: "q-g1f-4",
        sort_order: 4,
        passage_text: null,
        question_text: 'I go to school ____ bus every day.',
        options: ["in", "on", "by", "at"],
        correct_index: 2,
        explanation:
          'مع وسائل المواصلات بنقول "by bus / by car / by train" من غير a أو the.',
      },
    ],
  },
  {
    id: "q-g1u1",
    lesson_id: "l-g1u1-6",
    title: "Unit 1: A New Start — Quick Check",
    time_limit_minutes: 10,
    passing_score: 60,
    questions: [
      {
        id: "q-g1u1-1",
        sort_order: 1,
        passage_text:
          "Every morning, Omar wakes up at six o'clock. He has breakfast with his family, then he walks to school with his friends. After school, he does his homework before he plays football. On Fridays, he visits his grandparents and helps his grandfather in the garden.",
        question_text: "What does Omar do before he plays football?",
        options: [
          "He visits his grandparents.",
          "He does his homework.",
          "He has breakfast.",
          "He walks to school.",
        ],
        correct_index: 1,
        explanation:
          "القطعة بتقول بوضوح: he does his homework before he plays football. كلمة before بتحدد الترتيب الزمني.",
      },
      {
        id: "q-g1u1-2",
        sort_order: 2,
        passage_text:
          "Every morning, Omar wakes up at six o'clock. He has breakfast with his family, then he walks to school with his friends. After school, he does his homework before he plays football. On Fridays, he visits his grandparents and helps his grandfather in the garden.",
        question_text: "How does Omar go to school?",
        options: ["By bus", "By car", "On foot", "By train"],
        correct_index: 2,
        explanation:
          "القطعة بتقول he walks to school، يعني بيروح مدرسته ماشي (on foot).",
      },
      {
        id: "q-g1u1-3",
        sort_order: 3,
        passage_text:
          "Every morning, Omar wakes up at six o'clock. He has breakfast with his family, then he walks to school with his friends. After school, he does his homework before he plays football. On Fridays, he visits his grandparents and helps his grandfather in the garden.",
        question_text: "The word \"helps\" is closest in meaning to ____.",
        options: ["avoids", "assists", "forgets", "refuses"],
        correct_index: 1,
        explanation:
          '"helps" يعني يساعد، وأقرب معنى ليها "assists". كلمة avoids تعني يتجنب، وrefuses تعني يرفض.',
      },
      {
        id: "q-g1u1-4",
        sort_order: 4,
        passage_text: null,
        question_text: 'My sister usually ____ TV after dinner.',
        options: ["watch", "watches", "watching", "is watch"],
        correct_index: 1,
        explanation:
          "مع he/she/it في المضارع البسيط بنضيف s للفعل: My sister watches TV. كلمة usually تدل على روتين.",
      },
      {
        id: "q-g1u1-5",
        sort_order: 5,
        passage_text: null,
        question_text: 'They ____ to the club every Friday.',
        options: ["goes", "go", "going", "is going"],
        correct_index: 1,
        explanation:
          "مع They بنستخدم الفعل بدون s: They go. الـ s بتتضاف فقط مع He/She/It.",
      },
    ],
  },
  {
    id: "q-g2u1",
    lesson_id: "l-g2u1-6",
    title: "Unit 1: The Digital World — Full Quiz",
    time_limit_minutes: 12,
    passing_score: 60,
    questions: [
      {
        id: "q-g2u1-1",
        sort_order: 1,
        passage_text:
          "Digital tools have changed the way students learn. Instead of carrying heavy books, many students now use tablets to access thousands of resources. However, experts warn that spending too long in front of a screen can affect sleep and concentration. The key, they say, is balance: use technology to explore ideas, but also make time for reading on paper, exercising, and talking face to face.",
        question_text: "What is the main idea of the passage?",
        options: [
          "Tablets should replace all school books.",
          "Technology is useful when used in balance.",
          "Students should never use screens.",
          "Reading on paper is old-fashioned.",
        ],
        correct_index: 1,
        explanation:
          "الفكرة الرئيسية موجودة في الجملة الأخيرة: The key is balance. الكاتب مش ضد التكنولوجيا، لكنه بيدعو للتوازن.",
      },
      {
        id: "q-g2u1-2",
        sort_order: 2,
        passage_text:
          "Digital tools have changed the way students learn. Instead of carrying heavy books, many students now use tablets to access thousands of resources. However, experts warn that spending too long in front of a screen can affect sleep and concentration. The key, they say, is balance: use technology to explore ideas, but also make time for reading on paper, exercising, and talking face to face.",
        question_text: "According to the passage, too much screen time can affect ____.",
        options: [
          "school fees",
          "sleep and concentration",
          "the price of tablets",
          "teachers' salaries",
        ],
        correct_index: 1,
        explanation:
          "الجملة بتقول صراحة: can affect sleep and concentration. أي إجابة تانية مش مذكورة في القطعة.",
      },
      {
        id: "q-g2u1-3",
        sort_order: 3,
        passage_text:
          "Digital tools have changed the way students learn. Instead of carrying heavy books, many students now use tablets to access thousands of resources. However, experts warn that spending too long in front of a screen can affect sleep and concentration. The key, they say, is balance: use technology to explore ideas, but also make time for reading on paper, exercising, and talking face to face.",
        question_text: "The word \"resources\" is closest in meaning to ____.",
        options: ["materials", "problems", "expenses", "rules"],
        correct_index: 0,
        explanation:
          "resources = مصادر أو مواد متاحة للاستفادة، وأقرب كلمة ليها materials.",
      },
      {
        id: "q-g2u1-4",
        sort_order: 4,
        passage_text:
          "Digital tools have changed the way students learn. Instead of carrying heavy books, many students now use tablets to access thousands of resources. However, experts warn that spending too long in front of a screen can affect sleep and concentration. The key, they say, is balance: use technology to explore ideas, but also make time for reading on paper, exercising, and talking face to face.",
        question_text: "Which activity is NOT mentioned as an offline activity?",
        options: [
          "Reading on paper",
          "Exercising",
          "Playing video games",
          "Talking face to face",
        ],
        correct_index: 2,
        explanation:
          "القطعة ذكرت القراءة على الورق والرياضة والكلام وجه لوجه، لكنها لم تذكر ألعاب الفيديو. سؤال NOT بيطلب الحاجة الغير مذكورة.",
      },
      {
        id: "q-g2u1-5",
        sort_order: 5,
        passage_text:
          "Digital tools have changed the way students learn. Instead of carrying heavy books, many students now use tablets to access thousands of resources. However, experts warn that spending too long in front of a screen can affect sleep and concentration. The key, they say, is balance: use technology to explore ideas, but also make time for reading on paper, exercising, and talking face to face.",
        question_text: "The phrase \"Instead of\" indicates ____.",
        options: ["addition", "contrast", "cause", "example"],
        correct_index: 1,
        explanation:
          '"Instead of" تعني بدلًا من، وبتدل على contrast (تباين) بين حمل الكتب التقيلة واستخدام التابلت.',
      },
      {
        id: "q-g2u1-6",
        sort_order: 6,
        passage_text:
          "Digital tools have changed the way students learn. Instead of carrying heavy books, many students now use tablets to access thousands of resources. However, experts warn that spending too long in front of a screen can affect sleep and concentration. The key, they say, is balance: use technology to explore ideas, but also make time for reading on paper, exercising, and talking face to face.",
        question_text: "What is the author's purpose in writing this passage?",
        options: [
          "To sell tablets to students",
          "To warn against all technology",
          "To encourage a balanced use of technology",
          "To describe a school building",
        ],
        correct_index: 2,
        explanation:
          "هدف الكاتب هو تقديم نصيحة متوازنة: استخدم التكنولوجيا بس متسيبش الأنشطة الحقيقية. مش بيع ولا رفض كامل.",
      },
      {
        id: "q-g2u1-7",
        sort_order: 7,
        passage_text: null,
        question_text: "If I ____ more time, I would practise speaking every day.",
        options: ["have", "had", "will have", "am having"],
        correct_index: 1,
        explanation:
          "الشرط التاني (Second Conditional): If + past simple, would + infinitive. الشكل الصحيح: If I had more time, I would practise.",
      },
      {
        id: "q-g2u1-8",
        sort_order: 8,
        passage_text: null,
        question_text: "She has been studying English ____ 2019.",
        options: ["for", "since", "ago", "from"],
        correct_index: 1,
        explanation:
          "مع نقطة زمنية محددة بنستخدم since: since 2019. أما for فبتستخدم مع مدة: for five years.",
      },
    ],
  },
  {
    id: "q-g2c",
    lesson_id: "l-g2c-4",
    title: "Timed Reading Practice",
    time_limit_minutes: 10,
    passing_score: 70,
    questions: [
      {
        id: "q-g2c-1",
        sort_order: 1,
        passage_text:
          "Plastic pollution has become one of the biggest environmental challenges of our time. Every year, millions of tons of plastic end up in the oceans, harming fish and sea birds. While recycling is important, experts believe it is not enough. They argue that reducing the production of single-use plastic is the only long-term solution. Some countries have already banned plastic bags, and others are considering similar laws.",
        question_text: "What is the passage mainly about?",
        options: [
          "The history of plastic production",
          "The problem of plastic pollution and its solutions",
          "How to recycle at home",
          "The laws of developing countries",
        ],
        correct_index: 1,
        explanation:
          "القطعة بتعرض المشكلة (تلوث البلاستيك) والحلول (تقليل الإنتاج والحظر)، فالفكرة الرئيسية مشكلة وحلول.",
      },
      {
        id: "q-g2c-2",
        sort_order: 2,
        passage_text:
          "Plastic pollution has become one of the biggest environmental challenges of our time. Every year, millions of tons of plastic end up in the oceans, harming fish and sea birds. While recycling is important, experts believe it is not enough. They argue that reducing the production of single-use plastic is the only long-term solution. Some countries have already banned plastic bags, and others are considering similar laws.",
        question_text: "According to the passage, what harms sea animals?",
        options: [
          "Recycling programs",
          "Plastic waste in the oceans",
          "New laws",
          "Single-use paper bags",
        ],
        correct_index: 1,
        explanation:
          "الجملة ذكرت أن ملايين الأطنان من البلاستيك بتوصل للمحيطات وبتضر الأسماك والطيور البحرية.",
      },
      {
        id: "q-g2c-3",
        sort_order: 3,
        passage_text:
          "Plastic pollution has become one of the biggest environmental challenges of our time. Every year, millions of tons of plastic end up in the oceans, harming fish and sea birds. While recycling is important, experts believe it is not enough. They argue that reducing the production of single-use plastic is the only long-term solution. Some countries have already banned plastic bags, and others are considering similar laws.",
        question_text: "Why do experts say recycling is not enough?",
        options: [
          "Because it is too expensive.",
          "Because it does not reduce plastic production.",
          "Because nobody recycles.",
          "Because plastic cannot be recycled at all.",
        ],
        correct_index: 1,
        explanation:
          "القطعة بتقول الخبراء شايفين إن الحل بعيد المدى هو تقليل إنتاج البلاستيك، يعني إعادة التدوير لوحدها مش كفاية لأنها مش بتقلل الإنتاج.",
      },
      {
        id: "q-g2c-4",
        sort_order: 4,
        passage_text:
          "Plastic pollution has become one of the biggest environmental challenges of our time. Every year, millions of tons of plastic end up in the oceans, harming fish and sea birds. While recycling is important, experts believe it is not enough. They argue that reducing the production of single-use plastic is the only long-term solution. Some countries have already banned plastic bags, and others are considering similar laws.",
        question_text: "The word \"banned\" is closest in meaning to ____.",
        options: ["allowed", "forbidden", "encouraged", "reduced"],
        correct_index: 1,
        explanation:
          "banned = محظور/ممنوع، وأقرب معنى forbidden. عكسها allowed (مسموح).",
      },
      {
        id: "q-g2c-5",
        sort_order: 5,
        passage_text:
          "Plastic pollution has become one of the biggest environmental challenges of our time. Every year, millions of tons of plastic end up in the oceans, harming fish and sea birds. While recycling is important, experts believe it is not enough. They argue that reducing the production of single-use plastic is the only long-term solution. Some countries have already banned plastic bags, and others are considering similar laws.",
        question_text: "What can we infer about the author's attitude?",
        options: [
          "They are optimistic and indifferent.",
          "They are concerned and support stricter action.",
          "They oppose any environmental laws.",
          "They believe plastic is harmless.",
        ],
        correct_index: 1,
        explanation:
          "الكاتب قلق من حجم المشكلة وبيأيد حلول أقوى زي الحظر وتقليل الإنتاج، فاتجاهه قلق وداعم لإجراءات صارمة.",
      },
      {
        id: "q-g2c-6",
        sort_order: 6,
        passage_text:
          "Plastic pollution has become one of the biggest environmental challenges of our time. Every year, millions of tons of plastic end up in the oceans, harming fish and sea birds. While recycling is important, experts believe it is not enough. They argue that reducing the production of single-use plastic is the only long-term solution. Some countries have already banned plastic bags, and others are considering similar laws.",
        question_text: "What does the pronoun \"They\" in \"They argue\" refer to?",
        options: ["Sea birds", "Countries", "Experts", "Millions of tons"],
        correct_index: 2,
        explanation:
          'أقرب جمع مذكور قبل "They argue" هو "experts" في الجملة السابقة، وبالتالي الضمير بيرجع للخبراء.',
      },
    ],
  },
  {
    id: "q-g3u1",
    lesson_id: "l-g3u1-6",
    title: "Unit 1: Ambition & Achievement — Exam Level",
    time_limit_minutes: 15,
    passing_score: 60,
    questions: [
      {
        id: "q-g3u1-1",
        sort_order: 1,
        passage_text:
          "Ambition is not only about wanting to be successful; it is about the discipline to keep going when progress is slow. Many high achievers describe failure as their best teacher. They set clear goals, review their mistakes, and ask for feedback instead of waiting for praise. In the end, achievement is less about talent and more about consistent effort.",
        question_text: "What is the main idea of the passage?",
        options: [
          "Talent is the only key to success.",
          "Achievement depends on discipline and consistent effort.",
          "Failure should be avoided at all costs.",
          "High achievers never make mistakes.",
        ],
        correct_index: 1,
        explanation:
          "الفكرة الأساسية في آخر جملة: achievement is less about talent and more about consistent effort. الانضباط والمجهود المستمر هما المحور.",
      },
      {
        id: "q-g3u1-2",
        sort_order: 2,
        passage_text:
          "Ambition is not only about wanting to be successful; it is about the discipline to keep going when progress is slow. Many high achievers describe failure as their best teacher. They set clear goals, review their mistakes, and ask for feedback instead of waiting for praise. In the end, achievement is less about talent and more about consistent effort.",
        question_text: "According to the passage, high achievers ____.",
        options: [
          "wait for praise before working",
          "avoid feedback",
          "review their mistakes and ask for feedback",
          "depend completely on talent",
        ],
        correct_index: 2,
        explanation:
          "القطعة بتقول إنهم review their mistakes وask for feedback، عكس انتظار المدح وتجنب النقد.",
      },
      {
        id: "q-g3u1-3",
        sort_order: 3,
        passage_text:
          "Ambition is not only about wanting to be successful; it is about the discipline to keep going when progress is slow. Many high achievers describe failure as their best teacher. They set clear goals, review their mistakes, and ask for feedback instead of waiting for praise. In the end, achievement is less about talent and more about consistent effort.",
        question_text: "The word \"discipline\" in the passage means ____.",
        options: [
          "punishment",
          "controlled and persistent effort",
          "natural ability",
          "quick success",
        ],
        correct_index: 1,
        explanation:
          "في السياق ده discipline مش معناها عقاب، لكنها الانضباط والمثابرة المنظمة اللي بتخليك تكمل.",
      },
      {
        id: "q-g3u1-4",
        sort_order: 4,
        passage_text:
          "Ambition is not only about wanting to be successful; it is about the discipline to keep going when progress is slow. Many high achievers describe failure as their best teacher. They set clear goals, review their mistakes, and ask for feedback instead of waiting for praise. In the end, achievement is less about talent and more about consistent effort.",
        question_text: "The tone of the passage can best be described as ____.",
        options: ["sarcastic", "discouraging", "motivational", "neutral"],
        correct_index: 2,
        explanation:
          "الكاتب بيشجع على المثابرة والتعلم من الفشل، فالنبرة motivational (تحفيزية) وإيجابية.",
      },
      {
        id: "q-g3u1-5",
        sort_order: 5,
        passage_text: null,
        question_text: "The final results ____ tomorrow morning.",
        options: ["announce", "will announce", "will be announced", "are announcing"],
        correct_index: 2,
        explanation:
          "النتائج بتتعلن، يعني المفعول به هو اللي بيدور عليه الفعل، فبنستخدم المبني للمجهول: will be announced.",
      },
      {
        id: "q-g3u1-6",
        sort_order: 6,
        passage_text: null,
        question_text: "If she had studied harder, she ____ the exam.",
        options: ["would pass", "would have passed", "passed", "has passed"],
        correct_index: 1,
        explanation:
          "الثالث الشرطي (Third Conditional): If + had + past participle, would have + past participle. التعبير عن نتيجة لم تحدث في الماضي.",
      },
    ],
  },
];

/* --------------------------- Mock accounts --------------------------- */

const LEADERBOARD_STUDENTS: Array<{
  id: string;
  name: string;
  phone: string;
  grade: GradeLevel;
  scores: Array<[number, number]>;
}> = [
  { id: "u-youssef", name: "يوسف عمرو", phone: "01110000011", grade: 2, scores: [[8, 8], [6, 6]] },
  { id: "u-salma", name: "سلمى محمود", phone: "01220000012", grade: 2, scores: [[7, 8], [5, 6]] },
  { id: "u-omar", name: "عمر فارس", phone: "01030000013", grade: 2, scores: [[6, 8], [5, 6]] },
  { id: "u-nour", name: "نور الدين", phone: "01140000014", grade: 2, scores: [[5, 8], [6, 6]] },
  { id: "u-habiba", name: "حبيبة أسامة", phone: "01250000015", grade: 2, scores: [[4, 8], [6, 6]] },
  { id: "u-ali", name: "علي حسن", phone: "01060000016", grade: 1, scores: [[4, 4], [5, 5]] },
  { id: "u-jana", name: "جنى إبراهيم", phone: "01170000017", grade: 1, scores: [[3, 4], [4, 5]] },
  { id: "u-mazen", name: "مازن شوقي", phone: "01280000018", grade: 3, scores: [[5, 6]] },
  { id: "u-layla", name: "ليلى مصطفى", phone: "01090000019", grade: 3, scores: [[4, 6]] },
];

export interface DemoDatabase {
  profiles: Profile[];
  courses: Course[];
  modules: Module[];
  lessons: Lesson[];
  enrollments: Enrollment[];
  codes: EnrollmentCode[];
  quizzes: Quiz[];
  questions: Question[];
  attempts: QuizAttempt[];
  quizSessions: QuizSession[];
  progress: LessonProgress[];
  analyticsEvents: AnalyticsEventRecord[];
  notifications: UserNotification[];
  errorEvents: Array<ClientErrorInput & { id: string; created_at: string }>;
  lessonGrants: Array<{ user_id: string; lesson_id: string }>;
  courseBlocks: Array<{ user_id: string; course_id: string; reason: string | null }>;
  gradeGrants: Array<{ user_id: string; grade_level: number; term: number }>;
  passwords: Record<string, string>;
  emails: Record<string, string>;
}

export function buildSeedDatabase(): DemoDatabase {
  const courses: Course[] = [];
  const modules: Module[] = [];
  const lessons: Lesson[] = [];

  COURSES.forEach(({ modules: mods, ...course }) => {
    courses.push(course);
    mods.forEach((mod, moduleIndex) => {
      modules.push({
        id: mod.id,
        course_id: mod.course_id,
        title: mod.title,
        sort_order: moduleIndex + 1,
      });
      mod.lessons.forEach((lesson, lessonIndex) => {
        lessons.push({
          ...lesson,
          module_id: mod.id,
          sort_order: lessonIndex + 1,
        });
      });
    });
  });

  const profiles: Profile[] = [
    {
      id: "u-admin",
      full_name: "أحمد شريف",
      phone: "01000000001",
      grade_level: 3,
      role: "admin",
      status: "active",
      suspended_at: null,
      suspended_reason: null,
      active_session_id: null,
      created_at: "2026-08-01T08:00:00.000Z",
    },
    {
      id: "u-student",
      full_name: "مريم خالد",
      phone: "01000000002",
      grade_level: 2,
      role: "student",
      status: "active",
      suspended_at: null,
      suspended_reason: null,
      active_session_id: null,
      created_at: "2026-09-20T10:30:00.000Z",
    },
    ...LEADERBOARD_STUDENTS.map(
      (student): Profile => ({
        id: student.id,
        full_name: student.name,
        phone: student.phone,
        grade_level: student.grade,
        role: "student",
        status: "active",
        suspended_at: null,
        suspended_reason: null,
        active_session_id: null,
        created_at: "2026-09-25T12:00:00.000Z",
      }),
    ),
  ];

  const enrollments: Enrollment[] = [
    {
      id: "e-demo-1",
      user_id: "u-student",
      course_id: "c-g2-unit1",
      source: "code",
      status: "active",
      enrolled_at: "2026-10-02T18:00:00.000Z",
      expires_at: null,
    },
    {
      id: "e-demo-2",
      user_id: "u-student",
      course_id: "c-g1-foundation",
      source: "free",
      status: "active",
      enrolled_at: "2026-09-22T09:00:00.000Z",
      expires_at: null,
    },
    {
      id: "e-demo-3",
      user_id: "u-youssef",
      course_id: "c-g2-unit1",
      source: "code",
      status: "active",
      enrolled_at: "2026-10-03T11:00:00.000Z",
      expires_at: null,
    },
    {
      id: "e-demo-4",
      user_id: "u-salma",
      course_id: "c-g2-unit1",
      source: "manual_admin",
      status: "active",
      enrolled_at: "2026-10-04T13:30:00.000Z",
      expires_at: null,
    },
  ];

  const codes: EnrollmentCode[] = ([
    {
      id: "code-demo-lesson",
      code: "ENG-HISSA-2026",
      course_id: null,
      batch_name: "Demo-Lesson",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: null,
      created_at: "2026-11-12T09:00:00.000Z",
    },
    {
      id: "code-demo-term",
      code: "ENG-TERM1-G2",
      course_id: null,
      batch_name: "Demo-Term",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: null,
      created_at: "2026-11-12T09:01:00.000Z",
    },
    {
      id: "code-demo-1",
      code: "ENG-DEMO-2026",
      course_id: "c-g1-unit1",
      batch_name: "Demo-October",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: null,
      created_at: "2026-10-01T09:00:00.000Z",
    },
    {
      id: "code-demo-2",
      code: "ENG-PLUS-2026",
      course_id: "c-g2-unit2",
      batch_name: "Demo-October",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: null,
      created_at: "2026-10-01T09:01:00.000Z",
    },
    {
      id: "code-demo-3",
      code: "ENG-GOLD-2026",
      course_id: "c-g3-unit1",
      batch_name: "Demo-November",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: null,
      created_at: "2026-11-01T09:00:00.000Z",
    },
    {
      id: "code-demo-4",
      code: "ENG-USED-2026",
      course_id: "c-g2-unit1",
      batch_name: "Group-A",
      is_used: true,
      used_by: "u-youssef",
      used_at: "2026-10-03T11:00:00.000Z",
      expires_at: null,
      created_at: "2026-10-02T09:00:00.000Z",
    },
    {
      id: "code-demo-5",
      code: "ENG-READ-2026",
      course_id: "c-g2-comprehension",
      batch_name: "Group-A",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: "2027-01-31T21:00:00.000Z",
      created_at: "2026-10-02T09:01:00.000Z",
    },
    {
      id: "code-demo-6",
      code: "ENG-Final-2026".toUpperCase(),
      course_id: "c-g3-revision",
      batch_name: "Group-B",
      is_used: false,
      used_by: null,
      used_at: null,
      expires_at: "2027-06-30T21:00:00.000Z",
      created_at: "2026-11-10T09:00:00.000Z",
    },
  ] as Array<
    Omit<EnrollmentCode, "scope" | "lesson_id" | "grade_level" | "term" | "is_active"> & {
      scope?: EnrollmentCode["scope"];
      lesson_id?: string | null;
      grade_level?: EnrollmentCode["grade_level"];
      term?: number | null;
      is_active?: boolean;
    }
  >).map((row): EnrollmentCode => ({
    ...row,
    scope: row.scope ?? (row.id === "code-demo-lesson" ? "lesson" : row.id === "code-demo-term" ? "term" : "course"),
    lesson_id: row.lesson_id ?? (row.id === "code-demo-lesson" ? "l-g2u1-1" : null),
    grade_level: row.grade_level ?? (row.id === "code-demo-term" ? 2 : null),
    term: row.term ?? (row.id === "code-demo-term" ? 1 : null),
    is_active: row.is_active ?? true,
  }));

  const quizzes: Quiz[] = QUIZZES.map(({ questions: _questions, ...quiz }) => quiz);
  const questions: Question[] = QUIZZES.flatMap((quiz) =>
    quiz.questions.map((question) => ({
      ...question,
      quiz_id: quiz.id,
      skill_area: question.skill_area ?? "other",
    })),
  );

  const attempts: QuizAttempt[] = [
    {
      id: "a-demo-1",
      user_id: "u-student",
      quiz_id: "q-g2u1",
      session_id: null,
      attempt_no: 1,
      score: 5,
      total_questions: 8,
      answers: {},
      completed_at: "2026-11-14T20:10:00.000Z",
    },
    {
      id: "a-demo-2",
      user_id: "u-student",
      quiz_id: "q-g1f",
      session_id: null,
      attempt_no: 1,
      score: 4,
      total_questions: 4,
      answers: {},
      completed_at: "2026-11-20T18:40:00.000Z",
    },
  ];

  LEADERBOARD_STUDENTS.forEach((student, index) => {
    student.scores.forEach(([score, total], scoreIndex) => {
      attempts.push({
        id: `a-${student.id}-${scoreIndex}`,
        user_id: student.id,
        session_id: null,
        attempt_no: scoreIndex + 1,
        quiz_id:
          student.grade === 1
            ? "q-g1u1"
            : student.grade === 3
              ? "q-g3u1"
              : scoreIndex === 0
                ? "q-g2u1"
                : "q-g2c",
        score,
        total_questions: total,
        answers: {},
        completed_at: `2026-11-${String(10 + index).padStart(2, "0")}T19:00:00.000Z`,
      });
    });
  });

  const progress: LessonProgress[] = [
    {
      user_id: "u-student",
      lesson_id: "l-g2u1-1",
      completed: true,
      last_position_seconds: 1800,
      updated_at: "2026-11-10T19:20:00.000Z",
    },
    {
      user_id: "u-student",
      lesson_id: "l-g2u1-2",
      completed: true,
      last_position_seconds: 1200,
      updated_at: "2026-11-12T20:00:00.000Z",
    },
    {
      user_id: "u-student",
      lesson_id: "l-g2u1-3",
      completed: true,
      last_position_seconds: 360,
      updated_at: "2026-11-13T21:15:00.000Z",
    },
    {
      user_id: "u-student",
      lesson_id: "l-g2u1-4",
      completed: false,
      last_position_seconds: 420,
      updated_at: "2026-11-28T20:45:00.000Z",
    },
    {
      user_id: "u-student",
      lesson_id: "l-g1f-1",
      completed: true,
      last_position_seconds: 1080,
      updated_at: "2026-09-23T18:00:00.000Z",
    },
    {
      user_id: "u-student",
      lesson_id: "l-g1f-2",
      completed: true,
      last_position_seconds: 1320,
      updated_at: "2026-09-25T19:10:00.000Z",
    },
  ];

  return {
    profiles,
    courses,
    modules,
    lessons,
    enrollments,
    codes,
    quizzes,
    questions,
    attempts,
    quizSessions: [],
    progress,
    analyticsEvents: [],
    notifications: [],
    errorEvents: [],
    lessonGrants: [],
    courseBlocks: [],
    gradeGrants: [],
    passwords: {
      "admin@elmestar.app": "elmestar123",
      "student@elmestar.app": "elmestar123",
    },
    emails: {
      "u-admin": "admin@elmestar.app",
      "u-student": "student@elmestar.app",
      ...Object.fromEntries(
        LEADERBOARD_STUDENTS.map((student) => [
          student.id,
          `${student.id}@elmestar.app`,
        ]),
      ),
    },
  };
}

export const DEMO_LOGINS = [
  { label: "طالب تجريبي", email: "student@elmestar.app", password: "elmestar123" },
  { label: "مدير المنصة", email: "admin@elmestar.app", password: "elmestar123" },
];

export const DEMO_CODES = ["ENG-DEMO-2026", "ENG-PLUS-2026", "ENG-GOLD-2026"];

export const DEMO_ACCOUNT_EMAILS: Record<string, string> = {
  "u-admin": "admin@elmestar.app",
  "u-student": "student@elmestar.app",
};

export const DEMO_STUDENT_EMAILS: Record<string, string> = Object.fromEntries(
  LEADERBOARD_STUDENTS.map((student) => [student.id, `${student.id}@elmestar.app`]),
);

export const COURSE_SEED = COURSES;
export const LESSON_TYPE_FALLBACK: LessonType = "explanation";
