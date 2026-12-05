import { demoApi } from "@/lib/demo/api";
import { remoteApi } from "@/lib/remote/api";
import { DEMO_MODE } from "@/lib/supabase";
import type { PlatformApi } from "@/types/api";

export const data: PlatformApi = DEMO_MODE ? demoApi : remoteApi;

export { DEMO_MODE };
