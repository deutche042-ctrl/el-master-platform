import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const isSupabaseConfigured = Boolean(
  url &&
    anonKey &&
    /^https?:\/\//.test(url) &&
    !url.includes("your-project") &&
    !anonKey.includes("your-anon-key"),
);

const requestedDataMode = (
  import.meta.env.VITE_DATA_MODE as string | undefined
)?.trim().toLowerCase();

export const DEMO_MODE =
  requestedDataMode === "demo" ? true : !isSupabaseConfigured;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireClient(): SupabaseClient {
  if (!supabase) {
    throw new Error("Supabase غير مهيأ. أضف بيانات المشروع في ملف .env");
  }
  return supabase;
}

export const SUPPORT_WHATSAPP =
  (import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined)?.replace(/\D/g, "") ||
  "201022318656";

export const SUPPORT_MESSAGE =
  "السلام عليكم، محتاج مساعدة بخصوص الاشتراك في منصة المستر.";
