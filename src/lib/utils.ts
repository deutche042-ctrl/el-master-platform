import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const GRADE_LABELS: Record<number, string> = {
  1: "الصف الأول الثانوي",
  2: "الصف الثاني الثانوي",
  3: "الصف الثالث الثانوي",
};

export const GRADE_SHORT: Record<number, string> = {
  1: "أولى ثانوي",
  2: "تانية ثانوي",
  3: "تالتة ثانوي",
};

export const COURSE_TYPE_LABELS: Record<string, string> = {
  foundation: "تأسيس",
  unit: "وحدة دراسية",
  workshop: "ورشة",
  final_revision: "مراجعة نهائية",
  annual: "باقة سنوية",
};

export const COURSE_GRADIENTS: Record<string, string> = {
  foundation: "from-[#881337] via-[#BE123C] to-[#E11D48]",
  unit: "from-[#0F172A] via-[#1E293B] to-[#7F1D1D]",
  workshop: "from-[#064E3B] via-[#047857] to-[#10B981]",
  final_revision: "from-[#78350F] via-[#B45309] to-[#F59E0B]",
  annual: "from-[#0F172A] via-[#334155] to-[#0F172A]",
};

export const COURSE_TYPE_STYLES: Record<string, string> = {
  foundation: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  unit: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
  workshop: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  final_revision: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  annual: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
};

export const LESSON_TYPE_LABELS: Record<string, string> = {
  explanation: "شرح",
  homework_solution: "حل واجب",
  pdf: "ملخص PDF",
  quiz: "كويز",
};

export function formatDuration(minutes?: number | null) {
  if (!minutes || minutes <= 0) return "—";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} دقيقة`;
  if (mins === 0) return `${hours} ساعة`;
  return `${hours} س ${mins} د`;
}

export function formatDate(value?: string | null) {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(value));
  } catch {
    return "—";
  }
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "؟";
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("");
}

export function normalizePhone(phone: string) {
  return phone.replace(/[^\d]/g, "");
}

export function isValidEgyptPhone(phone: string) {
  return /^01[0125]\d{8}$/.test(normalizePhone(phone));
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Keeps the code the student typed (uppercase) without forcing the ENG-XXXX-XXXX
 * shape, so legacy or manually issued codes still reach the server unchanged.
 */
export function formatActivationCode(raw: string) {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 32);

  if (cleaned.includes("-")) return cleaned;

  if (/^ENG[A-Z0-9]{8}$/.test(cleaned)) {
    return `ENG-${cleaned.slice(3, 7)}-${cleaned.slice(7)}`;
  }

  return cleaned;
}

const ACTIVATION_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function secureRandomIndex(maxExclusive: number) {
  const limit = 256 - (256 % maxExclusive);
  while (true) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0];
    if (byte < limit) return byte % maxExclusive;
  }
}

export function secureActivationCode() {
  const chars = Array.from(
    { length: 8 },
    () => ACTIVATION_ALPHABET[secureRandomIndex(ACTIVATION_ALPHABET.length)],
  );
  return `ENG-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

export function whatsappUrl(phone: string, message: string) {
  const digits = phone.replace(/[^\d]/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (cell: string | number) => {
    let text = String(cell ?? "");
    // Spreadsheet apps execute cells that start with these characters, so a
    // student-controlled name could run a formula when an admin opens the file.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const content = rows.map((row) => row.map(escape).join(",")).join("\r\n");
  const blob = new Blob([`\uFEFF${content}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function scoreTone(score: number, total: number) {
  const ratio = total ? score / total : 0;
  if (ratio >= 0.8)
    return { label: "ممتاز", className: "text-success-text", color: "var(--success-text)" };
  if (ratio >= 0.6)
    return { label: "جيد جدًا", className: "text-gold-text", color: "var(--gold-text)" };
  return { label: "يحتاج مراجعة", className: "text-danger", color: "var(--danger)" };
}

export function uid(prefix = "id") {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi) {
    throw new Error("Secure random generator is unavailable.");
  }
  if (typeof cryptoApi.randomUUID === "function") {
    return `${prefix}_${cryptoApi.randomUUID()}`;
  }
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  return `${prefix}_${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function sleep(ms = 250) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isRetryableQueryError(error: unknown) {
  const candidate = error as {
    status?: number;
    code?: string;
    message?: string;
  };
  const status = Number(candidate?.status);
  if ([400, 401, 403, 404, 409, 422].includes(status)) return false;
  if ([408, 425, 429].includes(status) || status >= 500) return true;
  const message = `${candidate?.message ?? error ?? ""}`.toLowerCase();
  return /network|fetch|timeout|timed out|temporar|connection|offline|503|502|504/.test(
    message,
  );
}
