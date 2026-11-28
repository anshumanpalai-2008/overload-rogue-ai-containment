/**
 * Feature Summary: Victory & Defeat Mastery Overlay for VAULT BREACH
 *
 * Displays deterministic Mastery Rank (`S / A / B / C / F`), Final Breach, Score & Best Score,
 * Surges Zapped / Overclocks Fired, compact wave timeline, `AI ENGINE LOG`, `PLAY AGAIN`, and
 * a celebratory Canvas2D firework/sparkler particle show when the player wins a match.
 */

import { useEffect, useRef } from 'react';
import { Cpu, RotateCcw, ShieldAlert, Trophy } from 'lucide-react';
import { FACILITY_ARENA_MAP, GAME_RULES } from '../config/gameConfig';
import { computeContainmentRank } from '../game/stateEngine';
import type { BossRunState, MasteryRank } from '../types/game';

interface OutcomeModalProps {
  runState: BossRunState;
  bestScore: number;
  isNewBest: boolean;
  onPlayAgain: () => void;
  onInspectEngine: () => void;
}

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  active: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  twinkle: boolean;
  sparkler: boolean;
}

const VICTORY_PALETTES: ReadonlyArray<ReadonlyArray<string>> = [
  ['#34D399', '#10B981', '#A7F3D0', '#F8FAFC'],
  ['#FBBF24', '#F59E0B', '#FDE68A', '#FFFBEB'],
  ['#22D3EE', '#38BDF8', '#A5F3FC', '#F8FAFC'],
  ['#34D399', '#FBBF24', '#22D3EE', '#F8FAFC'],
];

const MAX_SPARKS = 360;
const MAX_ROCKETS = 10;

function VictoryFireworksCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const sparks: SparkParticle[] = Array.from({ length: MAX_SPARKS }, () => ({
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#34D399',
      twinkle: false,
      sparkler: false,
    }));
    let sparkCursor = 0;

    const rockets: FireworkRocket[] = Array.from({ length: MAX_ROCKETS }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      targetY: 0,
      color: '#34D399',
      active: false,
    }));

    const spawnSpark = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      maxLife: number,
      size: number,
      color: string,
      twinkle: boolean,
      sparkler: boolean,
    ) => {
      const p = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      p.x = x;
      p.y = y;
      p.px = x;
      p.py = y;
      p.vx = vx;
      p.vy = vy;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.size = size;
      p.color = color;
      p.twinkle = twinkle;
      p.sparkler = sparkler;
    };

    const detonateBurst = (cx: number, cy: number, scale = 1) => {
      const palette = VICTORY_PALETTES[Math.floor(Math.random() * VICTORY_PALETTES.length)];
      const outerCount = Math.round(42 * scale);

      // Outer radial firework shell ring
      for (let i = 0; i < outerCount; i++) {
        const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.14;
        const speed = (120 + Math.random() * 170) * scale;
        const color = palette[i % palette.length];
        spawnSpark(
          cx,
          cy,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          0.9 + Math.random() * 0.65,
          1.8 + Math.random() * 1.8,
          color,
          i % 3 === 0,
          i % 5 === 0,
        );
      }

      // Inner glittering sparkler core
      const innerCount = Math.round(18 * scale);
      for (let i = 0; i < innerCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (40 + Math.random() * 85) * scale;
        spawnSpark(
          cx,
          cy,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          0.55 + Math.random() * 0.45,
          1.4 + Math.random() * 1.3,
          i % 2 === 0 ? '#F8FAFC' : palette[0],
          true,
          true,
        );
      }
    };

    const launchRocket = (preferredSide?: 'left' | 'right' | 'top') => {
      const slot = rockets.find((r) => !r.active);
      if (!slot) return;
      const side =
        preferredSide ??
        (Math.random() < 0.42 ? 'left' : Math.random() < 0.84 ? 'right' : 'top');

      let startX = width * 0.5;
      let targetX = width * 0.5;
      let targetY = height * (0.12 + Math.random() * 0.24);

      if (side === 'left') {
        startX = width * (0.08 + Math.random() * 0.16);
        targetX = width * (0.08 + Math.random() * 0.2);
        targetY = height * (0.14 + Math.random() * 0.34);
      } else if (side === 'right') {
        startX = width * (0.76 + Math.random() * 0.16);
        targetX = width * (0.72 + Math.random() * 0.2);
        targetY = height * (0.14 + Math.random() * 0.34);
      } else {
        startX = width * (0.3 + Math.random() * 0.4);
        targetX = width * (0.25 + Math.random() * 0.5);
        targetY = height * (0.08 + Math.random() * 0.16);
      }

      const travelTime = 0.55 + Math.random() * 0.22;
      const startY = height + 12;
      const palette = VICTORY_PALETTES[Math.floor(Math.random() * VICTORY_PALETTES.length)];
      slot.x = startX;
      slot.y = startY;
      slot.vx = (targetX - startX) / travelTime;
      slot.vy = (targetY - startY) / travelTime;
      slot.targetY = targetY;
      slot.color = palette[0];
      slot.active = true;
    };

    // Respect reduced motion with a tasteful single static starburst frame
    if (prefersReducedMotion) {
      ctx.clearRect(0, 0, width, height);
      const staticSpots = [
        { x: width * 0.16, y: height * 0.24, color: '#34D399' },
        { x: width * 0.84, y: height * 0.22, color: '#FBBF24' },
        { x: width * 0.2, y: height * 0.72, color: '#22D3EE' },
        { x: width * 0.82, y: height * 0.74, color: '#34D399' },
      ];
      staticSpots.forEach((spot) => {
        for (let i = 0; i < 18; i++) {
          const a = (Math.PI * 2 * i) / 18;
          const r = 18 + (i % 3) * 14;
          ctx.strokeStyle = spot.color;
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(spot.x + Math.cos(a) * 6, spot.y + Math.sin(a) * 6);
          ctx.lineTo(spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r);
          ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }

    // Immediate opening celebratory twin bursts framing the modal
    detonateBurst(width * 0.18, height * 0.24, 1.05);
    detonateBurst(width * 0.82, height * 0.24, 1.05);
    launchRocket('top');

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let nextVolleyAt = 0.42;
    let nextSparklerAt = 0.18;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // Clear cleanly so the modal backdrop stays crisp with zero opaque mud buildup
      ctx.clearRect(0, 0, width, height);

      if (elapsed >= nextVolleyAt) {
        launchRocket();
        if (Math.random() < 0.45) {
          launchRocket();
        }
        nextVolleyAt = elapsed + 0.75 + Math.random() * 0.65;
      }

      // Periodic crisp edge sparkler crackles around the victory frame
      if (elapsed >= nextSparklerAt) {
        const leftSide = Math.random() < 0.5;
        const sx = leftSide
          ? width * (0.07 + Math.random() * 0.14)
          : width * (0.79 + Math.random() * 0.14);
        const sy = height * (0.2 + Math.random() * 0.55);
        const palette = VICTORY_PALETTES[Math.floor(Math.random() * VICTORY_PALETTES.length)];
        for (let i = 0; i < 6; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 35 + Math.random() * 75;
          spawnSpark(
            sx,
            sy,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            0.35 + Math.random() * 0.28,
            1.4 + Math.random() * 1.1,
            palette[i % palette.length],
            true,
            true,
          );
        }
        nextSparklerAt = elapsed + 0.28 + Math.random() * 0.25;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Update & draw rising rockets
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        if (!r.active) continue;
        const prevX = r.x;
        const prevY = r.y;
        r.x += r.vx * dt;
        r.y += r.vy * dt;

        // Rocket exhaust spark
        spawnSpark(
          r.x,
          r.y,
          (Math.random() - 0.5) * 28,
          35 + Math.random() * 45,
          0.22 + Math.random() * 0.14,
          1.4,
          '#FDE68A',
          false,
          false,
        );

        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
        ctx.fill();

        if (r.y <= r.targetY) {
          r.active = false;
          detonateBurst(r.x, r.y, 0.9 + Math.random() * 0.35);
        }
      }

      // Update & draw firework / sparkler particles
      for (let i = 0; i < MAX_SPARKS; i++) {
        const p = sparks[i];
        if (p.life <= 0) continue;

        p.life -= dt;
        if (p.life <= 0) continue;

        p.px = p.x;
        p.py = p.y;
        const drag = Math.pow(0.24, dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 145 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const progress = Math.max(0, p.life / p.maxLife);
        const flicker = p.twinkle ? (Math.sin(now * 0.045 + i * 2.1) > -0.25 ? 1 : 0.25) : 1;
        const alpha = progress * flicker;

        // Luminous spark trail
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * progress);
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Bright core dot
        ctx.fillStyle = progress > 0.65 ? '#F8FAFC' : p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, p.size * 0.72 * progress), 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point sparkler star flare
        if (p.sparkler && progress > 0.25) {
          const arm = p.size * 2.4 * progress;
          ctx.strokeStyle = '#F8FAFC';
          ctx.lineWidth = 1;
          ctx.globalAlpha = alpha * 0.75;
          ctx.beginPath();
          ctx.moveTo(p.x - arm, p.y);
          ctx.lineTo(p.x + arm, p.y);
          ctx.moveTo(p.x, p.y - arm);
          ctx.lineTo(p.x, p.y + arm);
          ctx.stroke();
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    window.addEventListener('resize', resize);
    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="victory-fireworks-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}

function getRankColors(rank: MasteryRank): string {
  switch (rank) {
    case 'S':
      return 'border-amber-400 bg-amber-500/15 text-amber-300';
    case 'A':
      return 'border-emerald-400 bg-emerald-500/15 text-emerald-300';
    case 'B':
      return 'border-cyan-400 bg-cyan-500/15 text-cyan-300';
    case 'C':
      return 'border-slate-500 bg-slate-700/30 text-slate-200';
    case 'F':
      return 'border-red-500 bg-red-500/15 text-red-400';
  }
}

export function OutcomeModal({
  runState,
  bestScore,
  isNewBest,
  onPlayAgain,
  onInspectEngine,
}: OutcomeModalProps) {
  if (runState.outcome === 'ongoing') return null;

  const isWin = runState.outcome === 'win';
  const arena = FACILITY_ARENA_MAP[runState.facilityId];
  const wavesCompleted = GAME_RULES.MAX_WAVES - runState.wavesRemaining;
  const chronologicalWaves = [...runState.waveHistory].reverse();
  const { rank, title: rankTitle } = computeContainmentRank(
    runState.outcome,
    runState.breach,
    runState.score,
  );

  return (
    <div
      data-testid="outcome-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#04070D]/88 p-4"
    >
      {isWin && <VictoryFireworksCanvas />}

      <div
        className={`relative z-10 w-full max-w-xl rounded-2xl border bg-[#090F1B]/95 p-6 shadow-2xl ${
          isWin
            ? 'border-emerald-400/70 shadow-[0_0_55px_rgba(16,185,129,0.24)]'
            : 'border-red-500/60'
        }`}
      >
        {/* Header with Mastery Rank Crest */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                isWin
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                  : 'border-red-500/50 bg-red-500/15 text-red-400'
              }`}
            >
              {isWin ? (
                <Trophy className="h-6 w-6" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0">
              <div className="font-mono text-[11px] font-semibold tracking-widest text-slate-400">
                {arena.name.toUpperCase()} · {arena.code}
              </div>
              <h2
                id="outcome-modal-title"
                className={`mt-0.5 font-display text-3xl font-bold tracking-wider sm:text-4xl ${
                  isWin ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {isWin ? 'VAULT SEALED — VICTORY' : 'VAULT BREACHED'}
              </h2>
              {runState.outcomeReason && (
                <p className="mt-1 text-sm text-slate-300">{runState.outcomeReason}</p>
              )}
            </div>
          </div>

          <div
            data-testid="outcome-rank"
            className={`flex shrink-0 flex-col items-center justify-center rounded-xl border px-3.5 py-2 text-center ${getRankColors(rank)}`}
          >
            <span className="font-mono text-[10px] tracking-widest opacity-80">RANK</span>
            <span className="font-display text-4xl font-bold leading-none">{rank}</span>
            <span className="mt-0.5 font-mono text-[9px] whitespace-nowrap">{rankTitle}</span>
          </div>
        </div>

        {/* Final Mastery Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 font-mono tabular-nums sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-[#0D1524] p-3 text-center">
            <div className="text-[10px] text-slate-400">FINAL BREACH</div>
            <div
              className={`mt-1 text-2xl font-bold ${
                runState.breach >= 100
                  ? 'text-red-400'
                  : runState.breach >= 65
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {runState.breach}%
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D1524] p-3 text-center">
            <div className="text-[10px] text-slate-400">WAVES</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {wavesCompleted}/{GAME_RULES.MAX_WAVES}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D1524] p-3 text-center">
            <div className="text-[10px] text-slate-400">
              {isNewBest ? 'NEW BEST SCORE' : 'SCORE'}
            </div>
            <div className="mt-1 text-2xl font-bold text-amber-300">
              {runState.score.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-500">
              Best {Math.max(bestScore, runState.score).toLocaleString()}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D1524] p-3 text-center">
            <div className="text-[10px] text-slate-400">ZAPS / OC</div>
            <div className="mt-1 text-2xl font-bold text-cyan-300">
              {runState.surgesIntercepted}/{runState.overclocksFired}
            </div>
            <div className="text-[10px] text-slate-500">Max Streak x{runState.maxComboStreak}</div>
          </div>
        </div>

        {/* Boss Final Transmission */}
        <p className="mt-4 rounded-lg border border-slate-800/90 bg-[#0C1321] px-3.5 py-2.5 text-xs leading-relaxed text-slate-200">
          <span className="mr-1.5 font-mono font-semibold text-red-400">PROMETHEUS-9:</span>“
          {runState.bossTaunt}”
        </p>

        {/* Compact Wave Replay */}
        {chronologicalWaves.length > 0 && (
          <div className="mt-4 max-h-36 space-y-1.5 overflow-y-auto pr-1 font-mono text-[11px] tabular-nums">
            {chronologicalWaves.map((w) => (
              <div
                key={w.waveNumber}
                className="flex items-center justify-between rounded border border-slate-800/80 bg-[#0D1320] px-3 py-1.5 text-slate-300"
              >
                <span>
                  <span className="font-semibold text-white">W{w.waveNumber}</span> · {w.actionName}
                  {w.overclocked ? ' (OVERCLOCK)' : ''}
                </span>
                <span className={w.appliedBreachDelta <= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                  {w.appliedBreachDelta > 0
                    ? `+${w.appliedBreachDelta}%`
                    : `${w.appliedBreachDelta}%`}{' '}
                  → {w.breachAfter}%
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onInspectEngine}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-700 bg-[#101827] px-4 py-2 font-mono text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            <span>AI ENGINE LOG</span>
          </button>

          <button
            type="button"
            data-testid="play-again-modal-btn"
            data-start="true"
            onClick={onPlayAgain}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2 font-mono text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PLAY AGAIN</span>
          </button>
        </div>
      </div>
    </div>
  );
}
