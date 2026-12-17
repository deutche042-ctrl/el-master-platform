import { Hono } from "hono";

type Bindings = {
  VIDEO_SIGNING_SECRET?: string;
  VIDEO_CDN_BASE?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
};

type VideoProvider = "youtube_unlisted" | "r2" | "bunny";

const app = new Hono<{ Bindings: Bindings }>();

app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  c.header("Cache-Control", "no-store");
});

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: "elmestar-edge",
    ts: new Date().toISOString(),
  }),
);

/**
 * Issues a short-lived, signed playback descriptor for a lesson video.
 * YouTube links are returned as privacy-enhanced embeds; object-storage
 * providers get an HMAC signature so raw file URLs are never stored in
 * the client bundle or shareable indefinitely.
 */
app.post("/api/video/sign", async (c) => {
  let body: {
    provider?: VideoProvider;
    ref?: string;
    userId?: string;
    lessonId?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }

  const authorization = c.req.header("Authorization");
  const viewer = await verifyViewer(authorization, c.env);
  if (!viewer) {
    return c.json({ error: "unauthorized" }, 401);
  }
  if (body.userId && body.userId !== viewer.id) {
    return c.json({ error: "user_mismatch" }, 403);
  }

  // The media reference is always read from the lesson row: RLS only exposes
  // lessons the viewer may open, so a client cannot ask us to sign a lesson
  // (or an arbitrary object key) it has no entitlement to.
  if (!body.lessonId) {
    return c.json({ error: "lesson_required" }, 400);
  }
  const lesson = await fetchLesson(body.lessonId, authorization, c.env);
  if (!lesson) return c.json({ error: "forbidden" }, 403);

  const provider = lesson.video_provider;
  const ref = (lesson.video_ref ?? "").trim();

  if (!provider || !ref) {
    return c.json({ error: "missing_provider_or_ref" }, 400);
  }

  if (provider === "youtube_unlisted") {
    const id = extractYouTubeId(ref);
    if (!id) return c.json({ error: "invalid_youtube_ref" }, 400);
    return c.json({
      provider,
      url: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`,
      embed: true,
    });
  }

  if (provider !== "r2" && provider !== "bunny") {
    return c.json({ error: "unsupported_provider" }, 400);
  }

  // External absolute URLs are not ours to sign; the player falls back to a
  // direct source for those, so refuse to mint signatures for them.
  if (/^https:\/\//i.test(ref)) {
    return c.json({ error: "absolute_ref_not_allowed" }, 400);
  }

  const base = (c.env.VIDEO_CDN_BASE ?? "").replace(/\/$/, "");
  if (!base) {
    console.error(
      JSON.stringify({ message: "cdn_not_configured", path: c.req.path }),
    );
    return c.json({ error: "cdn_not_configured" }, 503);
  }

  const secret = c.env.VIDEO_SIGNING_SECRET ?? "";
  if (secret.length < 16) {
    console.error(
      JSON.stringify({ message: "signing_not_configured", path: c.req.path }),
    );
    return c.json({ error: "signing_not_configured" }, 503);
  }
  const expires = Math.floor(Date.now() / 1000) + 60 * 15;
  const payload = `${provider}:${ref}:${expires}:${viewer.id}`;
  const signature = await hmacHex(secret, payload);
  const token = new URLSearchParams({
    expires: String(expires),
    sig: signature,
    ...(body.userId ? { uid: body.userId } : {}),
  }).toString();

  return c.json({
    provider,
    url: `${base}/${ref.replace(/^\//, "")}?${token}`,
    embed: false,
    expiresAt: expires,
  });
});

app.all("/api/*", (c) => c.json({ error: "not_found" }, 404));

async function fetchLesson(
  lessonId: string,
  authorization: string | undefined,
  env: Bindings,
): Promise<{ video_provider: VideoProvider; video_ref: string | null } | null> {
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) return null;
  try {
    const base = env.SUPABASE_URL.replace(/\/$/, "");
    const response = await fetch(
      `${base}/rest/v1/lessons?id=eq.${lessonId}&select=video_provider,video_ref`,
      { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } },
    );
    if (!response.ok) return null;
    const rows = (await response.json()) as Array<{
      video_provider: VideoProvider;
      video_ref: string | null;
    }>;
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function verifyViewer(
  authorization: string | undefined,
  env: Bindings,
): Promise<{ id: string } | null> {
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  try {
    const response = await fetch(`${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/user`, {
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) return null;
    const user = (await response.json()) as { id?: string };
    if (!user.id) return null;
    const base = env.SUPABASE_URL.replace(/\/$/, "");
    const profile = await fetch(
      `${base}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=status`,
      { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } },
    );
    if (!profile.ok) return null;
    const rows = (await profile.json()) as Array<{ status?: string }>;
    if (rows[0]?.status !== "active") return null;
    return { id: user.id };
  } catch {
    return null;
  }
}

function extractYouTubeId(ref: string): string | null {
  if (/^[\w-]{11}$/.test(ref)) return ref;
  const match = ref.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/,
  );
  return match ? match[1] : null;
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  );
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default app;
