import { useEffect, useMemo, useRef } from "react";

function hashSeed(input: string) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return phone;
  if (digits.length < 11) {
    return `${"•".repeat(digits.length - 4)}${digits.slice(-4)}`;
  }
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}

const GHOST_COLUMNS = 3;
const GHOST_ROWS = 2;

export function StudentWatermark({
  name,
  phone,
  lessonKey,
}: {
  name: string;
  phone: string;
  lessonKey: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);

  const maskedPhone = maskPhone(phone);
  const label = maskedPhone ? `${name} • ${maskedPhone}` : name;
  const seed = useMemo(
    () => hashSeed(`${name}|${phone}|${lessonKey}`),
    [name, phone, lessonKey],
  );

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let frame = 0;
    const draw = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const random = mulberry32(seed);
      const fontSize = Math.min(14, Math.max(10, Math.round(width * 0.017)));
      ctx.font = `600 ${fontSize}px Cairo, "Segoe UI", sans-serif`;
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const cellWidth = width / GHOST_COLUMNS;
      const cellHeight = height / GHOST_ROWS;
      for (let index = 0; index < GHOST_COLUMNS * GHOST_ROWS; index += 1) {
        const column = index % GHOST_COLUMNS;
        const row = Math.floor(index / GHOST_COLUMNS);
        const centerX =
          (column + 0.5) * cellWidth + (random() - 0.5) * cellWidth * 0.4;
        const centerY =
          (row + 0.5) * cellHeight + (random() - 0.5) * cellHeight * 0.35;
        const angle = (random() - 0.5) * (Math.PI / 3);
        const alpha = 0.08 + random() * 0.04;

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(angle);
        ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
        ctx.shadowBlur = 2;
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
    };

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    observer.observe(host);
    draw();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [label, seed]);

  useEffect(() => {
    const host = hostRef.current;
    const badge = badgeRef.current;
    if (!host || !badge) return;

    let animation: Animation | null = null;
    let resizeTimer = 0;

    const place = (x: number, y: number) => {
      badge.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const start = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      const badgeWidth = badge.offsetWidth;
      const badgeHeight = badge.offsetHeight;
      if (!width || !height || !badgeWidth) return;

      const paddingX = Math.max(12, width * 0.06);
      const paddingY = Math.max(12, height * 0.08);
      const maxX = Math.max(paddingX, width - badgeWidth - paddingX);
      const maxY = Math.max(paddingY, height - height * 0.22 - badgeHeight);

      const random = mulberry32((Math.random() * 2 ** 32) >>> 0);
      const points = Array.from({ length: 5 }, () => ({
        x: paddingX + random() * (maxX - paddingX),
        y: paddingY + random() * Math.max(0, maxY - paddingY),
      }));

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const point = points[0];
        place(point.x, point.y);
        return;
      }

      const keyframes = [...points, points[0]].map((point) => ({
        transform: `translate3d(${point.x}px, ${point.y}px, 0)`,
      }));

      badge.style.transform = keyframes[0].transform;
      animation = badge.animate(keyframes, {
        duration: 22000 + random() * 18000,
        delay: random() * 4000,
        iterations: Infinity,
        easing: "linear",
      });
    };

    start();

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => {
      animation?.cancel();
      animation = null;
      start();
    };
    motionQuery.addEventListener("change", onMotionChange);

    const observer = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        animation?.cancel();
        animation = null;
        start();
      }, 150);
    });
    observer.observe(host);

    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
      observer.disconnect();
      window.clearTimeout(resizeTimer);
      animation?.cancel();
    };
  }, [label]);

  useEffect(() => {
    const badge = badgeRef.current;
    if (!badge) return;
    badge.style.setProperty("opacity", "1", "important");
    badge.style.setProperty("visibility", "visible", "important");
    badge.style.setProperty("display", "block", "important");
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden
      translate="no"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      <div
        ref={badgeRef}
        dir="rtl"
        className="absolute left-0 top-0 whitespace-nowrap rounded-md bg-black/45 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/75 shadow-sm will-change-transform sm:text-[11px]"
        style={{ opacity: 1, visibility: "visible" }}
      >
        {name}
        {maskedPhone ? (
          <>
            {" • "}
            <bdi dir="ltr" className="font-en">
              {maskedPhone}
            </bdi>
          </>
        ) : null}
      </div>
    </div>
  );
}
