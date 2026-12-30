"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Snowflake, Sparkles } from "lucide-react";
import {
  DEFAULT_SNOW_BINS,
  MAX_SNOW_DRIFT_HEIGHT,
  MAX_SNOW_PENGUINS,
  SNOW_PER_PENGUIN,
  averageSnowDepthRatio,
  buildSnowPenguin,
  createInitialSnowbank,
  depositSnowAt,
  relaxSnowField,
  scoopSnowAt,
  type SnowPenguin,
} from "@/lib/winter-snow";

const SNOW_PREF_KEY = "aur-winter-snow-enabled";
const PENGUIN_SESSION_KEY = "aur-winter-snow-penguins-v1";
const COLLECTED_SESSION_KEY = "aur-winter-snow-collected-v1";

type FallingFlake = {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  opacity: number;
  crystal: boolean;
  rot: number;
  rotSpeed: number;
};

type PuffParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  gold?: boolean;
};

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rot: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const cx = Math.cos(angle) * radius;
    const cy = Math.sin(angle) * radius;
    ctx.moveTo(0, 0);
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  ctx.restore();
}

function MiniPenguinIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <ellipse cx="12" cy="14" rx="6.5" ry="7.2" fill="currentColor" opacity="0.22" />
      <path
        d="M12 4.2c-3.5 0-6 2.9-6 7.5 0 4.3 2.5 7.5 6 7.5s6-3.2 6-7.5c0-4.6-2.5-7.5-6-7.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <ellipse cx="12" cy="14.2" rx="3.4" ry="4.1" fill="currentColor" opacity="0.25" />
      <circle cx="9.8" cy="9.4" r="1" fill="currentColor" />
      <circle cx="14.2" cy="9.4" r="1" fill="currentColor" />
      <path d="M10.4 11.4 12 13l1.6-1.6Z" fill="#e58a24" />
    </svg>
  );
}

function SnowPenguinSprite({
  penguin,
  activeQuip,
  onGreet,
}: {
  penguin: SnowPenguin;
  activeQuip: boolean;
  onGreet: (id: string) => void;
}) {
  const hasBeanie =
    penguin.style === "beanie-cozy" ||
    penguin.style === "baby-chick" ||
    penguin.style === "auri-twin";
  const hasScarf =
    penguin.style === "scarf-classic" ||
    penguin.style === "earmuffs-gold" ||
    penguin.style === "winter-royal" ||
    penguin.style === "auri-twin";
  const hasEarmuffs = penguin.style === "earmuffs-gold";
  const hasCrown = penguin.style === "winter-royal";

  return (
    <div
      className={`winter-penguin-wrap${activeQuip ? " greeting" : ""}`}
      style={{
        left: `${penguin.xPercent}%`,
        ["--penguin-scale" as string]: String(penguin.scale),
      }}
    >
      {activeQuip && (
        <span className="winter-penguin-quip" role="status">
          {penguin.quip}
        </span>
      )}
      <button
        type="button"
        className="winter-penguin-btn"
        onClick={() => onGreet(penguin.id)}
        aria-label={`Snow penguin: ${penguin.quip}`}
        title={penguin.quip}
      >
        <svg
          className="winter-penguin-svg"
          width="66"
          height="78"
          viewBox="0 0 66 78"
          fill="none"
          style={{ transform: penguin.facing < 0 ? "scaleX(-1)" : undefined }}
          aria-hidden="true"
        >
          {/* Soft grounded snow shadow */}
          <ellipse cx="33" cy="72" rx="20" ry="5" fill="rgba(78, 108, 145, 0.24)" />

          {/* Cute orange webbed feet */}
          <ellipse cx="25" cy="69.5" rx="6.2" ry="3.1" fill="#e58322" />
          <ellipse cx="41" cy="69.5" rx="6.2" ry="3.1" fill="#e58322" />

          {/* Sculpted snowy penguin body (icy blue-slate frost outer silhouette) */}
          <ellipse
            cx="33"
            cy="49"
            rx="18.5"
            ry="20"
            fill="#d9e7f5"
            stroke="#9fb7d1"
            strokeWidth="1.5"
          />

          {/* Left & Right flippers (flap cheerfully on hover/click) */}
          <path
            className="penguin-flipper left"
            d="M16 42 C8 46, 7 58, 14 60 C18 61, 20 53, 19 46 Z"
            fill="#bfd4ea"
            stroke="#8eaac7"
            strokeWidth="1.3"
          />
          <path
            className="penguin-flipper right"
            d="M50 42 C58 46, 59 58, 52 60 C48 61, 46 53, 47 46 Z"
            fill="#bfd4ea"
            stroke="#8eaac7"
            strokeWidth="1.3"
          />

          {/* Plump snow-white belly */}
          <ellipse cx="33" cy="52" rx="12.5" ry="14.5" fill="#ffffff" />

          {/* Snow texture pebbles / buttons */}
          <circle cx="33" cy="49" r="1.4" fill="#6b809a" opacity="0.5" />
          <circle cx="33" cy="56" r="1.4" fill="#6b809a" opacity="0.5" />

          {/* Sculpted snow head */}
          <circle
            cx="33"
            cy="27"
            r="14.5"
            fill="#e4eef8"
            stroke="#9fb7d1"
            strokeWidth="1.5"
          />
          {/* Bright snow face mask */}
          <path
            d="M21.5 29 C21.5 22, 26.5 20, 33 23.5 C39.5 20, 44.5 22, 44.5 29 C44.5 36.5, 39.2 39.5, 33 39.5 C26.8 39.5, 21.5 36.5, 21.5 29 Z"
            fill="#ffffff"
          />

          {/* Rosy winter cheeks */}
          <ellipse cx="23.8" cy="31.5" rx="2.6" ry="1.5" fill="#f39ea4" opacity="0.7" />
          <ellipse cx="42.2" cy="31.5" rx="2.6" ry="1.5" fill="#f39ea4" opacity="0.7" />

          {/* Charcoal pebble eyes with lively glints */}
          <circle cx="27.2" cy="27.2" r="2.2" fill="#1e242c" />
          <circle cx="26.5" cy="26.4" r="0.75" fill="#ffffff" />
          <circle cx="38.8" cy="27.2" r="2.2" fill="#1e242c" />
          <circle cx="38.1" cy="26.4" r="0.75" fill="#ffffff" />

          {/* Warm carrot-orange beak */}
          <path
            d="M29.4 30.2 Q33 28.8 36.6 30.2 L33 35.4 Z"
            fill="#eb8420"
            stroke="#be600c"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />

          {/* Cozy knitted neck scarf (matching Auri!) */}
          {hasScarf && (
            <g className="penguin-scarf">
              <rect
                x="19.5"
                y="37.2"
                width="27"
                height="6.4"
                rx="3.2"
                fill="#b92630"
                stroke="#85171f"
                strokeWidth="0.9"
              />
              <rect x="22" y="39.4" width="22" height="1.7" rx="0.85" fill="#e2b44b" />
              <path
                d="M38.5 41.5 L44.5 42.5 L42.5 54.5 L36.5 53.5 Z"
                fill="#b92630"
                stroke="#85171f"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              <path d="M37.2 49.5 L43.1 50.5" stroke="#e2b44b" strokeWidth="1.8" />
              <path d="M37 54 L36.6 56.8 M39.5 54.4 L39.2 57.2 M42 54.7 L41.8 57.4" stroke="#faf5ee" strokeWidth="1.2" strokeLinecap="round" />
            </g>
          )}

          {/* Cozy winter beanie */}
          {hasBeanie && (
            <g>
              <path
                d="M19.5 21 C20.5 10.5, 45.5 10.5, 46.5 21 Z"
                fill={penguin.style === "baby-chick" ? "#c89628" : "#b92630"}
                stroke={penguin.style === "baby-chick" ? "#8d6613" : "#85171f"}
                strokeWidth="1.1"
              />
              <path
                d="M20.5 18.2 Q33 15.6 45.5 18.2"
                stroke="#e2b44b"
                strokeWidth="2.1"
                fill="none"
              />
              <rect
                x="18.2"
                y="18.8"
                width="29.6"
                height="4.6"
                rx="2.3"
                fill="#fbf6ef"
                stroke="#d6c8b6"
                strokeWidth="0.9"
              />
              <circle cx="33" cy="10.2" r="4.2" fill="#fbf6ef" stroke="#d6c8b6" strokeWidth="0.9" />
            </g>
          )}

          {/* Golden winter earmuffs */}
          {hasEarmuffs && (
            <g>
              <path
                d="M18.2 26 C18.2 12, 47.8 12, 47.8 26"
                stroke="#8d6613"
                strokeWidth="2.4"
                fill="none"
              />
              <ellipse cx="17.8" cy="27.5" rx="3.5" ry="5" fill="#dfb043" stroke="#8d6613" strokeWidth="1" />
              <ellipse cx="48.2" cy="27.5" rx="3.5" ry="5" fill="#dfb043" stroke="#8d6613" strokeWidth="1" />
            </g>
          )}

          {/* Frosty gold crown for the royal penguin */}
          {hasCrown && (
            <path
              d="M23 15.5 L25 8.5 L29.5 12.2 L33 7 L36.5 12.2 L41 8.5 L43 15.5 Z"
              fill="#e2b44b"
              stroke="#8d6613"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </button>
    </div>
  );
}

export function WinterSnowExperience() {
  const skyCanvasRef = useRef<HTMLCanvasElement>(null);
  const bankCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const snowFieldRef = useRef<Float32Array>(createInitialSnowbank(DEFAULT_SNOW_BINS));
  const puffsRef = useRef<PuffParticle[]>([]);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const globalMouseXRef = useRef<number | null>(null);
  const collectedRef = useRef(0);
  const lastUiSyncRef = useRef(0);
  const greetingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [snowEnabled, setSnowEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [collectedSnow, setCollectedSnow] = useState(0);
  const [penguins, setPenguins] = useState<SnowPenguin[]>([]);
  const [activeQuipId, setActiveQuipId] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Hydrate saved winter preferences & session penguin colony safely on client
  useEffect(() => {
    try {
      const savedPref = localStorage.getItem(SNOW_PREF_KEY);
      if (savedPref === "off") setSnowEnabled(false);

      const savedPenguins = sessionStorage.getItem(PENGUIN_SESSION_KEY);
      if (savedPenguins) {
        const parsed = JSON.parse(savedPenguins);
        if (Array.isArray(parsed)) {
          setPenguins(parsed.slice(0, MAX_SNOW_PENGUINS));
        }
      }
      const savedCollected = Number(sessionStorage.getItem(COLLECTED_SESSION_KEY) || "0");
      if (Number.isFinite(savedCollected) && savedCollected > 0) {
        const clamped = Math.min(SNOW_PER_PENGUIN, savedCollected);
        collectedRef.current = clamped;
        setCollectedSnow(clamped);
      }
    } catch {
      /* ignore storage restrictions */
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener?.("change", syncMotion);
    return () => mq.removeEventListener?.("change", syncMotion);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(PENGUIN_SESSION_KEY, JSON.stringify(penguins));
    } catch {
      /* ignore */
    }
  }, [penguins]);

  useEffect(() => {
    return () => {
      if (greetingTimerRef.current) clearTimeout(greetingTimerRef.current);
    };
  }, []);

  const persistCollected = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(SNOW_PER_PENGUIN, value));
    collectedRef.current = clamped;
    setCollectedSnow(clamped);
    try {
      sessionStorage.setItem(COLLECTED_SESSION_KEY, String(Math.round(clamped)));
    } catch {
      /* ignore */
    }
  }, []);

  const spawnCelebrationPuffs = useCallback((xPercent: number, count = 24) => {
    const canvas = bankCanvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth || 800;
    const height = canvas.clientHeight || 110;
    const cx = (xPercent / 100) * width;
    const cy = height * 0.56;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 1.4 + Math.random() * 3.1;
      puffsRef.current.push({
        x: cx + (Math.random() - 0.5) * 18,
        y: cy + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.1,
        r: 2 + Math.random() * 3.2,
        life: 0,
        maxLife: 28 + Math.random() * 20,
        gold: i % 4 === 0,
      });
    }
  }, []);

  const showPenguinQuip = useCallback((id: string) => {
    setActiveQuipId(id);
    if (greetingTimerRef.current) clearTimeout(greetingTimerRef.current);
    greetingTimerRef.current = setTimeout(() => setActiveQuipId(null), 3200);
  }, []);

  const handleBuildPenguin = useCallback(
    (preferredPercent?: number) => {
      const { penguin, remainingSnow } = buildSnowPenguin(
        penguins,
        collectedRef.current,
        preferredPercent
      );
      if (!penguin) return;
      setPenguins((prev) => [...prev, penguin]);
      persistCollected(remainingSnow);
      setHasInteracted(true);
      spawnCelebrationPuffs(penguin.xPercent, 26);
      showPenguinQuip(penguin.id);
    },
    [penguins, persistCollected, showPenguinQuip, spawnCelebrationPuffs]
  );

  // Keyboard / quick-tap accessible snow scoop action
  const handleManualScoop = useCallback(() => {
    const field = snowFieldRef.current;
    const targetNorm = 0.14 + Math.random() * 0.72;
    const { collectedUnits } = scoopSnowAt(field, targetNorm, 0.08, 0.75);
    relaxSnowField(field);
    setHasInteracted(true);

    const canvas = bankCanvasRef.current;
    if (canvas) {
      const x = targetNorm * (canvas.clientWidth || 800);
      const y = (canvas.clientHeight || 110) * 0.55;
      for (let i = 0; i < 10; i++) {
        puffsRef.current.push({
          x: x + (Math.random() - 0.5) * 28,
          y,
          vx: (Math.random() - 0.5) * 3.2,
          vy: -1.4 - Math.random() * 2.4,
          r: 2 + Math.random() * 2.8,
          life: 0,
          maxLife: 24 + Math.random() * 14,
        });
      }
    }

    const boost = Math.max(25, collectedUnits);
    persistCollected(collectedRef.current + boost);
  }, [persistCollected]);

  const handleReset = useCallback(() => {
    snowFieldRef.current = createInitialSnowbank(DEFAULT_SNOW_BINS);
    puffsRef.current = [];
    setPenguins([]);
    setActiveQuipId(null);
    setHasInteracted(false);
    persistCollected(0);
  }, [persistCollected]);

  const handleToggleSnow = useCallback(() => {
    setSnowEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SNOW_PREF_KEY, next ? "on" : "off");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Main animation loop: falling snowfall canvas + live accumulating interactive footer snowbank
  useEffect(() => {
    const skyCanvas = skyCanvasRef.current;
    const bankCanvas = bankCanvasRef.current;
    if (!skyCanvas || !bankCanvas) return;

    const skyCtx = skyCanvas.getContext("2d");
    const bankCtx = bankCanvas.getContext("2d");
    if (!skyCtx || !bankCtx) return;

    let rafId = 0;
    let isDark = document.documentElement.dataset.theme === "dark";
    let skyW = window.innerWidth;
    let skyH = window.innerHeight;
    let bankW = bankCanvas.clientWidth || window.innerWidth;
    const bankH = 112;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      skyW = window.innerWidth;
      skyH = window.innerHeight;
      skyCanvas.width = Math.max(1, Math.floor(skyW * dpr));
      skyCanvas.height = Math.max(1, Math.floor(skyH * dpr));
      skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bankW = bankCanvas.clientWidth || window.innerWidth;
      bankCanvas.width = Math.max(1, Math.floor(bankW * dpr));
      bankCanvas.height = Math.max(1, Math.floor(bankH * dpr));
      bankCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const makeFlake = (randomY: boolean): FallingFlake => {
      const layer = Math.random();
      const isForeground = layer > 0.78;
      const isMid = layer > 0.35 && !isForeground;
      const r = isForeground
        ? 2.8 + Math.random() * 2.1
        : isMid
          ? 1.7 + Math.random() * 1.4
          : 0.9 + Math.random() * 0.9;
      return {
        x: Math.random() * skyW,
        y: randomY ? Math.random() * skyH : -10 - Math.random() * 40,
        r,
        vy: isForeground ? 0.95 + Math.random() * 0.65 : isMid ? 0.55 + Math.random() * 0.45 : 0.32 + Math.random() * 0.28,
        vx: (Math.random() - 0.5) * 0.3,
        swayAmp: 0.25 + Math.random() * 0.55,
        swaySpeed: 0.008 + Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        opacity: isForeground ? 0.92 : isMid ? 0.72 : 0.5,
        crystal: isForeground && Math.random() > 0.45,
        rot: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.015,
      };
    };

    const flakeCount = skyW < 768 ? 38 : 68;
    const flakes: FallingFlake[] = Array.from({ length: flakeCount }, () => makeFlake(true));

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.dataset.theme === "dark";
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const onWindowMove = (e: PointerEvent) => {
      globalMouseXRef.current = e.clientX;
    };
    window.addEventListener("pointermove", onWindowMove, { passive: true });
    window.addEventListener("resize", resize);

    const drawSnowbank = (timeMs: number) => {
      bankCtx.clearRect(0, 0, bankW, bankH);
      const field = snowFieldRef.current;
      const len = field.length;
      const baseLineY = 66; // Aligns cleanly with the top rim of `.site-footer`
      const stepX = bankW / (len - 1);

      // 1. Subtle back snow ridge for depth
      bankCtx.beginPath();
      bankCtx.moveTo(0, baseLineY + 12);
      for (let i = 0; i < len; i++) {
        const x = i * stepX;
        const t = i / (len - 1);
        const ridgeLift = Math.max(0, field[i] * 0.72 + Math.sin(t * 9.5 + 1.2) * 3.5);
        const y = baseLineY - ridgeLift - (field[i] > 2 ? 4 : 0);
        if (i === 0) bankCtx.lineTo(x, y);
        else {
          const prevX = (i - 1) * stepX;
          const prevY =
            baseLineY -
            Math.max(0, field[i - 1] * 0.72 + Math.sin(((i - 1) / (len - 1)) * 9.5 + 1.2) * 3.5) -
            (field[i - 1] > 2 ? 4 : 0);
          bankCtx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
        }
      }
      bankCtx.lineTo(bankW, baseLineY + 12);
      bankCtx.closePath();
      bankCtx.fillStyle = isDark ? "rgba(170, 198, 228, 0.36)" : "rgba(196, 216, 236, 0.55)";
      bankCtx.fill();

      // 2. Main sculpted foreground snowbank with scalloped overhang draping over the footer edge
      bankCtx.beginPath();
      bankCtx.moveTo(0, baseLineY + 6);
      for (let i = 0; i < len; i++) {
        const x = i * stepX;
        const y = baseLineY - field[i];
        if (i === 0) {
          bankCtx.lineTo(x, y);
        } else {
          const prevX = (i - 1) * stepX;
          const prevY = baseLineY - field[i - 1];
          bankCtx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
        }
      }
      bankCtx.lineTo(bankW, baseLineY - field[len - 1]);

      // Gentle draped snow overhang along the bottom border where snow hangs slightly over the footer
      for (let i = len - 1; i >= 0; i -= 3) {
        const x = i * stepX;
        const depth = field[i];
        const scallop =
          depth > 4
            ? 5 + Math.sin(i * 0.38) * 3.5 + Math.min(8, depth * 0.17)
            : depth * 0.7;
        bankCtx.lineTo(x, baseLineY + scallop);
      }
      bankCtx.closePath();

      const grad = bankCtx.createLinearGradient(0, baseLineY - MAX_SNOW_DRIFT_HEIGHT, 0, baseLineY + 20);
      if (isDark) {
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.55, "#e6f0fb");
        grad.addColorStop(1, "#bdd3ea");
      } else {
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.6, "#f4f8fd");
        grad.addColorStop(1, "#dce8f5");
      }

      bankCtx.save();
      bankCtx.shadowColor = isDark ? "rgba(0, 0, 0, 0.45)" : "rgba(74, 98, 128, 0.2)";
      bankCtx.shadowBlur = 10;
      bankCtx.shadowOffsetY = 3;
      bankCtx.fillStyle = grad;
      bankCtx.fill();
      bankCtx.restore();

      // 3. Crisp glistening snow crust rim along the top curve
      bankCtx.beginPath();
      for (let i = 0; i < len; i++) {
        const x = i * stepX;
        const y = baseLineY - field[i];
        if (i === 0) bankCtx.moveTo(x, y);
        else {
          const prevX = (i - 1) * stepX;
          const prevY = baseLineY - field[i - 1];
          bankCtx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
        }
      }
      bankCtx.strokeStyle = isDark ? "rgba(255, 255, 255, 0.85)" : "rgba(148, 178, 210, 0.55)";
      bankCtx.lineWidth = 1.4;
      bankCtx.stroke();

      // 4. Subtle ice sparkles along deep drifts
      const sparkleCount = 9;
      for (let s = 0; s < sparkleCount; s++) {
        const idx = Math.floor(((s + 0.5) / sparkleCount) * (len - 1));
        if (field[idx] < 12) continue;
        const twinkle = 0.25 + 0.75 * Math.max(0, Math.sin(timeMs * 0.0025 + s * 1.9));
        if (twinkle < 0.55) continue;
        const sx = idx * stepX;
        const sy = baseLineY - field[idx] * 0.55;
        bankCtx.fillStyle = isDark
          ? `rgba(255, 248, 224, ${twinkle * 0.8})`
          : `rgba(141, 102, 19, ${twinkle * 0.42})`;
        bankCtx.beginPath();
        bankCtx.arc(sx, sy, 1.5, 0, Math.PI * 2);
        bankCtx.fill();
      }

      // 5. Render active snow powder puffs from cursor clearing & penguin builds
      const puffs = puffsRef.current;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.11;
        const alpha = 1 - p.life / p.maxLife;
        bankCtx.beginPath();
        bankCtx.arc(p.x, p.y, p.r * (0.55 + alpha * 0.45), 0, Math.PI * 2);
        if (p.gold) {
          bankCtx.fillStyle = `rgba(224, 176, 68, ${alpha * 0.9})`;
        } else {
          bankCtx.fillStyle = isDark
            ? `rgba(255, 255, 255, ${alpha * 0.92})`
            : `rgba(255, 255, 255, ${alpha * 0.95})`;
          bankCtx.strokeStyle = isDark
            ? `rgba(180, 210, 245, ${alpha * 0.35})`
            : `rgba(125, 155, 188, ${alpha * 0.45})`;
          bankCtx.lineWidth = 0.8;
          bankCtx.stroke();
        }
        bankCtx.fill();
      }

      // 6. Subtle snow-scoop cursor halo when hovering/brushing the snowbank
      if (pointerRef.current.active) {
        bankCtx.save();
        bankCtx.beginPath();
        bankCtx.arc(pointerRef.current.x, pointerRef.current.y, 22, 0, Math.PI * 2);
        bankCtx.strokeStyle = isDark ? "rgba(228, 186, 100, 0.72)" : "rgba(141, 102, 19, 0.58)";
        bankCtx.lineWidth = 1.5;
        bankCtx.setLineDash([4, 4]);
        bankCtx.stroke();
        bankCtx.restore();
      }
    };

    let tickCount = 0;
    const frame = (timeMs: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) return;
      tickCount += 1;

      // Viewport snowfall animation
      skyCtx.clearRect(0, 0, skyW, skyH);
      if (snowEnabled && !reducedMotion) {
        const windBias =
          globalMouseXRef.current !== null
            ? ((globalMouseXRef.current / Math.max(1, skyW)) - 0.5) * 0.45
            : 0;

        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.phase += f.swaySpeed;
          f.rot += f.rotSpeed;
          f.x += f.vx + Math.sin(f.phase) * f.swayAmp + windBias;
          f.y += f.vy;

          if (f.x < -12) f.x = skyW + 10;
          if (f.x > skyW + 12) f.x = -10;

          if (f.y > skyH + 8) {
            // Deposit freshly fallen snow onto the footer snowbank where this flake landed
            const normX = Math.max(0, Math.min(1, f.x / Math.max(1, skyW)));
            const lowSnowBoost = averageSnowDepthRatio(snowFieldRef.current) < 0.35 ? 2.1 : 1;
            depositSnowAt(snowFieldRef.current, normX, 0.22 * f.r * lowSnowBoost);
            flakes[i] = makeFlake(false);
            continue;
          }

          if (f.crystal) {
            skyCtx.strokeStyle = isDark
              ? `rgba(244, 249, 255, ${f.opacity})`
              : `rgba(116, 146, 178, ${f.opacity * 0.65})`;
            skyCtx.lineWidth = isDark ? 1.15 : 1.25;
            drawCrystal(skyCtx, f.x, f.y, f.r * 1.45, f.rot);
            skyCtx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
            skyCtx.beginPath();
            skyCtx.arc(f.x, f.y, f.r * 0.42, 0, Math.PI * 2);
            skyCtx.fill();
          } else {
            skyCtx.beginPath();
            skyCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            if (!isDark) {
              skyCtx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, f.opacity + 0.08)})`;
              skyCtx.fill();
              skyCtx.strokeStyle = `rgba(114, 145, 180, ${f.opacity * 0.42})`;
              skyCtx.lineWidth = 0.85;
              skyCtx.stroke();
            } else {
              skyCtx.fillStyle = `rgba(245, 250, 255, ${f.opacity})`;
              skyCtx.fill();
            }
          }
        }

        // Periodic gentle drift settling
        if (tickCount % 6 === 0) {
          relaxSnowField(snowFieldRef.current);
        }
      }

      drawSnowbank(timeMs);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("resize", resize);
    };
  }, [snowEnabled, reducedMotion]);

  const handleSnowPointer = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = bankCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;

      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      pointerRef.current = { x: localX, y: localY, active: true };

      const normX = Math.max(0, Math.min(1, localX / rect.width));
      const { removedVolume, collectedUnits } = scoopSnowAt(
        snowFieldRef.current,
        normX,
        0.045,
        0.58
      );
      if (removedVolume > 0.15) {
        relaxSnowField(snowFieldRef.current);
        setHasInteracted(true);
        const puffCount = Math.min(6, Math.max(2, Math.ceil(removedVolume * 0.25)));
        for (let i = 0; i < puffCount; i++) {
          puffsRef.current.push({
            x: localX + (Math.random() - 0.5) * 20,
            y: Math.min(72, Math.max(22, localY + (Math.random() - 0.5) * 12)),
            vx: (Math.random() - 0.5) * 2.8,
            vy: -1.1 - Math.random() * 2.1,
            r: 1.8 + Math.random() * 2.4,
            life: 0,
            maxLife: 20 + Math.random() * 14,
          });
        }

        if (penguins.length < MAX_SNOW_PENGUINS) {
          const next = Math.min(SNOW_PER_PENGUIN, collectedRef.current + collectedUnits);
          collectedRef.current = next;
          const now = performance.now();
          if (now - lastUiSyncRef.current > 70 || next >= SNOW_PER_PENGUIN) {
            lastUiSyncRef.current = now;
            persistCollected(next);
          }
        }
      }
    },
    [penguins.length, persistCollected]
  );

  const percent = Math.min(100, Math.round((collectedSnow / SNOW_PER_PENGUIN) * 100));
  const canBuildPenguin = percent >= 100 && penguins.length < MAX_SNOW_PENGUINS;
  const colonyFull = penguins.length >= MAX_SNOW_PENGUINS;

  return (
    <>
      <canvas
        ref={skyCanvasRef}
        className="winter-snowfall-canvas"
        aria-hidden="true"
      />
      <div
        ref={stageRef}
        className="winter-footer-stage"
        aria-label="Interactive footer snowbank"
      >
        <div className="winter-snowbank-layer">
          <canvas
            ref={bankCanvasRef}
            className={`winter-snowbank-canvas${canBuildPenguin ? " ready-to-build" : ""}`}
            onPointerMove={(e) => handleSnowPointer(e.clientX, e.clientY)}
            onPointerDown={(e) => {
              if (canBuildPenguin) {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
                handleBuildPenguin(pct);
              } else {
                handleSnowPointer(e.clientX, e.clientY);
              }
            }}
            onPointerLeave={() => {
              pointerRef.current.active = false;
            }}
            aria-hidden="true"
          />

          <div className="winter-penguins-layer" aria-live="polite">
            {penguins.map((penguin) => (
              <SnowPenguinSprite
                key={penguin.id}
                penguin={penguin}
                activeQuip={activeQuipId === penguin.id}
                onGreet={showPenguinQuip}
              />
            ))}
          </div>
        </div>

        <div className="winter-controls-wrap">
          <div className="winter-controls-bar">
            {canBuildPenguin ? (
              <button
                type="button"
                className="winter-build-btn"
                onClick={() => handleBuildPenguin()}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Build Snow Penguin</span>
                <MiniPenguinIcon size={16} />
              </button>
            ) : colonyFull ? (
              <div className="winter-meter-pill complete">
                <MiniPenguinIcon size={15} />
                <span>Snow Penguin colony complete ({penguins.length}/{MAX_SNOW_PENGUINS})!</span>
              </div>
            ) : (
              <div className="winter-meter-pill">
                <Snowflake size={14} className="winter-flake-spin" aria-hidden="true" />
                <span className="winter-meter-text">
                  Brush snow above to build a Snow Penguin
                </span>
                <span
                  className="winter-meter-track"
                  role="progressbar"
                  aria-label="Snow collected for a Snow Penguin"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <span className="winter-meter-fill" style={{ width: `${percent}%` }} />
                </span>
                <span className="winter-meter-pct">{percent}%</span>
                <button
                  type="button"
                  className="winter-scoop-chip"
                  onClick={handleManualScoop}
                  aria-label="Scoop snow toward building a Snow Penguin"
                >
                  Scoop
                </button>
              </div>
            )}

            <div className="winter-controls-actions">
              {penguins.length > 0 && !colonyFull && (
                <span className="winter-colony-chip" title="Snow Penguins built on this footer">
                  <MiniPenguinIcon size={14} />
                  {penguins.length}/{MAX_SNOW_PENGUINS}
                </span>
              )}
              {(penguins.length > 0 || hasInteracted || percent > 0) && (
                <button
                  type="button"
                  className="winter-icon-pill"
                  onClick={handleReset}
                  aria-label="Reset footer snow and penguins"
                  title="Fresh snow & reset penguins"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                className="winter-icon-pill"
                onClick={handleToggleSnow}
                aria-pressed={snowEnabled}
                aria-label={snowEnabled ? "Pause falling snow" : "Resume falling snow"}
                title={snowEnabled ? "Pause falling snow" : "Resume falling snow"}
              >
                {snowEnabled ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                <span>{snowEnabled ? "Snow on" : "Snow off"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
