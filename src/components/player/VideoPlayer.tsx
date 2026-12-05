import { useCallback, useEffect, useRef, useState } from "react";
import {
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { VideoProvider } from "@/types/database";
import { supabase } from "@/lib/supabase";

interface SignedSource {
  url: string;
  embed: boolean;
}

export function VideoPlayer({
  provider,
  videoRef,
  title,
  watermarkName,
  watermarkPhone,
  userId,
  lessonId,
  initialPosition = 0,
  onProgress,
  onEnded,
}: {
  provider: VideoProvider;
  videoRef: string | null;
  title: string;
  watermarkName: string;
  watermarkPhone: string;
  userId?: string;
  lessonId?: string;
  initialPosition?: number;
  onProgress?: (position: number, duration: number) => void;
  onEnded?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);
  const lastReported = useRef(0);
  const progressCallback = useRef(onProgress);
  progressCallback.current = onProgress;

  const [source, setSource] = useState<SignedSource | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [shield, setShield] = useState(false);
  const shieldTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!videoRef) return;
    let cancelled = false;
    setSource(null);
    setFailed(false);

    const fallback = (): SignedSource | null => {
      if (provider === "youtube_unlisted") {
        const id = extractYouTubeId(videoRef);
        return id
          ? {
              url: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`,
              embed: true,
            }
          : null;
      }
      if (/^https:\/\//i.test(videoRef)) return { url: videoRef, embed: false };
      return null;
    };

    const load = async () => {
      try {
        const session = supabase ? (await supabase.auth.getSession()).data.session : null;
        const response = await fetch("/api/video/sign", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
          },
          body: JSON.stringify({ provider, ref: videoRef, userId, lessonId }),
        });
        if (!response.ok) throw new Error("sign_failed");
        const payload = (await response.json()) as SignedSource;
        if (!cancelled) setSource(payload);
      } catch {
        const fallbackSource = fallback();
        if (cancelled) return;
        if (fallbackSource) setSource(fallbackSource);
        else setFailed(true);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [provider, videoRef, userId, lessonId]);

  useEffect(() => {
    const handler = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  // Deterrents: pause when the tab is hidden and cover the frame on the
  // classic screenshot shortcuts. Browsers cannot block OS-level capture.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") mediaRef.current?.pause();
    };
    const armShield = () => {
      mediaRef.current?.pause();
      setShield(true);
      if (shieldTimer.current) window.clearTimeout(shieldTimer.current);
      shieldTimer.current = window.setTimeout(() => setShield(false), 1800);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "PrintScreen") {
        event.preventDefault();
        armShield();
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && (key === "p" || key === "s")) {
        event.preventDefault();
        armShield();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keyup", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keyup", onKey);
      if (shieldTimer.current) window.clearTimeout(shieldTimer.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      const element = mediaRef.current;
      if (element && element.currentTime > 0) {
        progressCallback.current?.(element.currentTime, element.duration || 0);
      }
    };
  }, []);

  const report = useCallback((position: number, total: number, force = false) => {
    if (!Number.isFinite(position) || position <= 0) return;
    if (!force && position - lastReported.current < 10) return;
    lastReported.current = position;
    progressCallback.current?.(position, total);
  }, []);

  const togglePlay = async () => {
    const element = mediaRef.current;
    if (!element) return;
    if (element.paused) {
      try {
        await element.play();
      } catch {
        /* autoplay policies — user can tap again */
      }
    } else {
      element.pause();
    }
  };

  const seekBy = (delta: number) => {
    const element = mediaRef.current;
    if (!element) return;
    element.currentTime = Math.min(
      Math.max(0, element.currentTime + delta),
      element.duration || Number.MAX_SAFE_INTEGER,
    );
  };

  const handleSeek = (value: number) => {
    const element = mediaRef.current;
    if (!element) return;
    element.currentTime = value;
    setCurrent(value);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await containerRef.current?.requestFullscreen();
    } catch {
      /* unsupported */
    }
  };

  const cycleRate = () => {
    const rates = [1, 1.25, 1.5, 1.75, 2];
    const next = rates[(rates.indexOf(rate) + 1) % rates.length];
    setRate(next);
    if (mediaRef.current) mediaRef.current.playbackRate = next;
  };

  return (
    <div
      ref={containerRef}
      className="video-shell group relative aspect-video select-none overflow-hidden rounded-2xl border border-[#1E293B] bg-[#09131F] shadow-lift"
      tabIndex={0}
      onContextMenu={(event) => event.preventDefault()}
      onCopy={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (!source || source.embed) return;
        if (event.code === "Space") {
          event.preventDefault();
          void togglePlay();
        }
        if (event.code === "ArrowRight") seekBy(-5);
        if (event.code === "ArrowLeft") seekBy(5);
      }}
    >
      {source?.embed ? (
        <iframe
          src={source.url}
          title={title}
          className="absolute inset-0 size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : source ? (
        <video
          ref={mediaRef}
          src={source.url}
          className="absolute inset-0 size-full object-contain"
          preload="metadata"
          playsInline
          disablePictureInPicture
          controlsList="nodownload noplaybackrate noremoteplayback"
          onContextMenu={(event) => event.preventDefault()}
          onError={() => setFailed(true)}
          onLoadedMetadata={(event) => {
            const element = event.currentTarget;
            setDuration(element.duration || 0);
            setVolume(element.volume);
            setMuted(element.muted);
            if (
              initialPosition > 0 &&
              initialPosition < (element.duration || 0) - 5
            ) {
              element.currentTime = initialPosition;
              setCurrent(initialPosition);
            }
          }}
          onTimeUpdate={(event) => {
            const element = event.currentTarget;
            setCurrent(element.currentTime);
            report(element.currentTime, element.duration || 0);
          }}
          onPlay={() => setPlaying(true)}
          onPause={(event) => {
            setPlaying(false);
            report(event.currentTarget.currentTime, event.currentTarget.duration || 0, true);
          }}
          onEnded={(event) => {
            setPlaying(false);
            report(event.currentTarget.duration || 0, event.currentTarget.duration || 0, true);
            onEnded?.();
          }}
          onVolumeChange={(event) => {
            setVolume(event.currentTarget.volume);
            setMuted(event.currentTarget.muted);
          }}
          onClick={() => void togglePlay()}
        />
      ) : failed ? (
        <div className="absolute inset-0 grid place-items-center bg-slate-950 p-6 text-center">
          <div>
            <p className="text-sm font-semibold text-white">تعذّر تحميل الفيديو</p>
            <p className="mt-1 text-xs text-white/60">
              تأكد من الاتصال بالإنترنت، أو تواصل مع الدعم.
            </p>
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-900 via-[#102A38] to-slate-900">
          <Loader2 className="size-7 animate-spin text-white/70" />
        </div>
      )}

      {/* Dynamic student watermark */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
        <div className="watermark-float absolute whitespace-nowrap rounded-md bg-black/50 px-2.5 py-1 font-en text-[10px] tracking-wide text-white/65 sm:text-[11px]">
          {watermarkName} • {watermarkPhone}
        </div>
      </div>

      {shield ? (
        <div className="absolute inset-0 z-40 grid place-items-center bg-[#0B1120]/95 p-6 text-center">
          <div>
            <p className="text-sm font-bold text-white">تم إيقاف الفيديو مؤقتًا</p>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              المحتوى محمي ومسجّل باسمك ورقمك. التصوير أو إعادة النشر بيعرّض الحساب للإيقاف.
            </p>
          </div>
        </div>
      ) : null}

      {!playing && source && !source.embed ? (
        <button
          onClick={() => void togglePlay()}
          className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-gradient-to-t from-[#09131F]/90 via-[#09131F]/30 to-[#09131F]/50"
          aria-label="تشغيل الفيديو"
        >
          <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-4">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#BE123C] px-3 py-1 text-xs font-bold text-white">
                محاضرة الشرح
              </span>
              <span className="rounded-lg bg-white/10 px-2.5 py-1 font-en text-[11px] text-slate-200">
                1080p HD
              </span>
            </div>
            <span className="flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="size-3.5" />
              بث محمي
            </span>
          </div>

          <img
            src="/images/teacher_cutout.png"
            alt=""
            aria-hidden
            className="pointer-events-none absolute bottom-0 left-4 h-[78%] w-auto select-none object-contain opacity-20"
          />

          <span className="relative z-10 grid size-16 place-items-center rounded-full bg-[#F59E0B] text-[#0F172A] shadow-xl transition-transform hover:scale-105 hover:bg-[#D97706] sm:size-20">
            <Play className="ms-1 size-7 fill-current" />
          </span>

          <span className="absolute bottom-20 start-4 end-4 z-10 mx-auto max-w-md text-center sm:bottom-24">
            <span className="block text-sm font-bold text-white/95 sm:text-base">
              {title}
            </span>
            <span className="mt-1 block text-[10px] font-normal text-white/55">
              اضغط للتشغيل — العلامة المائية تتحرك تلقائيًا لحماية المحتوى
            </span>
          </span>
        </button>
      ) : null}

      {source && !source.embed ? (
        <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-[#09131F]/95 via-[#09131F]/70 to-transparent px-3 pb-2.5 pt-10 sm:px-4">
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(current, duration || 0)}
            onChange={(event) => handleSeek(Number(event.target.value))}
            aria-label="موضع الفيديو"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/25 accent-[#F59E0B]"
          />
          <div className="mt-2 flex items-center gap-1 text-white sm:gap-2">
            <button
              onClick={() => void togglePlay()}
              className="grid size-8 place-items-center rounded-lg transition hover:bg-white/15 sm:size-9"
              aria-label={playing ? "إيقاف مؤقت" : "تشغيل"}
            >
              {playing ? (
                <Pause className="size-4 fill-current" />
              ) : (
                <Play className="size-4 fill-current" />
              )}
            </button>
            <button
              onClick={() => seekBy(-10)}
              className="grid size-8 place-items-center rounded-lg transition hover:bg-white/15"
              aria-label="رجوع 10 ثوانٍ"
            >
              <RotateCcw className="size-4" />
            </button>
            <span className="ms-1 font-en text-[10px] tabular-nums text-white/80 sm:text-xs">
              {clock(current)} / {clock(duration)}
            </span>

            <div className="ms-auto flex items-center gap-1 sm:gap-2">
              <button
                onClick={() => {
                  const element = mediaRef.current;
                  if (!element) return;
                  element.muted = !element.muted;
                }}
                className="hidden size-8 place-items-center rounded-lg transition hover:bg-white/15 sm:grid"
                aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="size-4" />
                ) : (
                  <Volume2 className="size-4" />
                )}
              </button>
              <button
                onClick={cycleRate}
                className="rounded-lg px-1.5 py-1 font-en text-[10px] font-bold transition hover:bg-white/15 sm:text-xs"
                aria-label="سرعة التشغيل"
              >
                {rate}x
              </button>
              <button
                onClick={() => void toggleFullscreen()}
                className="grid size-8 place-items-center rounded-lg transition hover:bg-white/15"
                aria-label="شاشة كاملة"
              >
                {fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function extractYouTubeId(ref: string): string | null {
  if (/^[\w-]{11}$/.test(ref)) return ref;
  const match = ref.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/,
  );
  return match ? match[1] : null;
}

function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
