import { Hono } from "hono";

type Bindings = {
  VIDEO_SIGNING_SECRET?: string;
  VIDEO_CDN_BASE?: string;
};

type VideoProvider = "youtube_unlisted" | "r2" | "bunny";

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: "elmaster-edge",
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
  let body: { provider?: VideoProvider; ref?: string; userId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid_json" }, 400);
  }

  const provider = body.provider;
  const ref = (body.ref ?? "").trim();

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

  // Already-absolute URLs are passed through (useful for externally hosted
  // media during evaluation); relative object keys get signed.
  if (/^https:\/\//i.test(ref)) {
    return c.json({ provider, url: ref, embed: false });
  }

  const secret = c.env.VIDEO_SIGNING_SECRET ?? "";
  const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 4;
  const payload = `${provider}:${ref}:${expires}`;
  const signature = await hmacHex(secret, payload);
  const base = (c.env.VIDEO_CDN_BASE ?? "").replace(/\/$/, "");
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
