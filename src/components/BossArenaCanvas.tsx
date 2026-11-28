/**
 * Feature Summary: Interactive HTML5 Canvas + SVG Boss-Fight Arena for VAULT BREACH
 *
 * Full-bleed tactical arcade stage pitting the operator directly against PROMETHEUS-9:
 * - Sleek 1-sentence holographic boss speech banner above the AI Core (never text walls)
 * - Sculpted SVG PROMETHEUS-9 AI Eye/Core whose glowing pupil physically tracks the targeted node
 * - Animated crimson targeting laser beam locking onto 1 of 3 clickable Reactor Nodes
 *   (`POWER`, `COOLING`, `FIREWALL`)
 * - Real HTML5 `<canvas>` VFX engine for continuous laser-impact sparks, emerald shield
 *   shockwaves, icy cryo mist bursts, jagged EMP lightning arcs, and crimson overload surges
 * - Screen-shake (`animate-arena-shake`) on impacts, honoring `prefers-reduced-motion`
 */

import { useEffect, useRef, useState } from 'react';
import { Crosshair, Shield, Snowflake, Zap } from 'lucide-react';
import {
  FACILITY_ARENA_MAP,
  GAME_RULES,
  REACTOR_NODES,
} from '../config/gameConfig';
import type { ArenaVfxType, BossRunState, ReactorNodeId } from '../types/game';

interface BossArenaCanvasProps {
  runState: BossRunState;
  isSubmitting: boolean;
  onClickNode: (nodeId: ReactorNodeId) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  color: string;
}

const NODE_X_RATIO: Record<ReactorNodeId, number> = {
  power: 0.193,
  cooling: 0.5,
  firewall: 0.807,
};

const NODE_SVG_X: Record<ReactorNodeId, number> = {
  power: 185,
  cooling: 480,
  firewall: 775,
};

const EYE_PUPIL_SHIFT: Record<ReactorNodeId, { dx: number; dy: number }> = {
  power: { dx: -11, dy: 5 },
  cooling: { dx: 0, dy: 7 },
  firewall: { dx: 11, dy: 5 },
};

function renderNodeIcon(nodeId: ReactorNodeId, className: string) {
  switch (nodeId) {
    case 'power':
      return <Zap className={className} aria-hidden="true" />;
    case 'cooling':
      return <Snowflake className={className} aria-hidden="true" />;
    case 'firewall':
      return <Shield className={className} aria-hidden="true" />;
  }
}

export function BossArenaCanvas({
  runState,
  isSubmitting,
  onClickNode,
}: BossArenaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const boltsRef = useRef<LightningBolt[]>([]);
  const lockedNodeRef = useRef<ReactorNodeId>(runState.lockedTargetNode);
  const outcomeRef = useRef(runState.outcome);

  const [shakeKey, setShakeKey] = useState(0);
  const [burstVfx, setBurstVfx] = useState<{
    type: ArenaVfxType;
    nodeId: ReactorNodeId;
  } | null>(null);

  lockedNodeRef.current = runState.lockedTargetNode;
  outcomeRef.current = runState.outcome;

  // Trigger dramatic Canvas particle bursts, shockwaves, lightning & screen-shake on wave resolve
  useEffect(() => {
    if (runState.lastVfxNonce === 0 || runState.lastVfx === 'idle') return;

    const vfx = runState.lastVfx;
    const nodeId = runState.lastVfxTargetNode;
    setBurstVfx({ type: vfx, nodeId });

    if (
      vfx === 'emp-backfire' ||
      vfx === 'laser-hit' ||
      vfx === 'emp-stun' ||
      vfx === 'shield-deflect'
    ) {
      setShakeKey((k) => k + 1);
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const w = canvas.width || 960;
      const h = canvas.height || 440;
      const nodeX = w * NODE_X_RATIO[nodeId];
      const nodeY = h * 0.74;
      const eyeX = w * 0.5;
      const eyeY = h * 0.25;

      if (vfx === 'shield-deflect') {
        wavesRef.current.push({
          x: nodeX,
          y: nodeY,
          radius: 18,
          maxRadius: 120,
          life: 28,
          maxLife: 28,
          color: '#10B981',
        });
        for (let i = 0; i < 34; i++) {
          const angle = -Math.PI * Math.random();
          const speed = 2.4 + Math.random() * 5.2;
          particlesRef.current.push({
            x: nodeX,
            y: nodeY - 12,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 28 + Math.random() * 18,
            maxLife: 46,
            size: 2 + Math.random() * 2.5,
            color: i % 3 === 0 ? '#A7F3D0' : '#10B981',
          });
        }
      } else if (vfx === 'cryo-blast') {
        wavesRef.current.push({
          x: eyeX,
          y: h * 0.56,
          radius: 26,
          maxRadius: 210,
          life: 36,
          maxLife: 36,
          color: '#22D3EE',
        });
        for (let i = 0; i < 48; i++) {
          particlesRef.current.push({
            x: w * 0.14 + Math.random() * (w * 0.72),
            y: h * 0.85,
            vx: (Math.random() - 0.5) * 1.6,
            vy: -(2.5 + Math.random() * 4.5),
            life: 34 + Math.random() * 22,
            maxLife: 56,
            size: 2.2 + Math.random() * 3,
            color: i % 2 === 0 ? '#67E8F9' : '#E0F2FE',
          });
        }
      } else if (vfx === 'emp-stun') {
        wavesRef.current.push({
          x: eyeX,
          y: eyeY,
          radius: 20,
          maxRadius: 170,
          life: 34,
          maxLife: 34,
          color: '#F59E0B',
        });
        // Build 3 jagged lightning bolts from reactor floor straight into PROMETHEUS-9's Eye
        const origins = [w * 0.22, w * 0.5, w * 0.78];
        origins.forEach((ox) => {
          const pts: Array<{ x: number; y: number }> = [{ x: ox, y: nodeY }];
          const segments = 6;
          for (let s = 1; s < segments; s++) {
            const t = s / segments;
            pts.push({
              x: ox + (eyeX - ox) * t + (Math.random() - 0.5) * 34,
              y: nodeY + (eyeY - nodeY) * t + (Math.random() - 0.5) * 16,
            });
          }
          pts.push({ x: eyeX, y: eyeY });
          boltsRef.current.push({
            points: pts,
            life: 24,
            maxLife: 24,
            color: '#FBBF24',
          });
        });
        for (let i = 0; i < 42; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2.2 + Math.random() * 5.8;
          particlesRef.current.push({
            x: eyeX,
            y: eyeY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 26 + Math.random() * 18,
            maxLife: 44,
            size: 2 + Math.random() * 2.5,
            color: i % 2 === 0 ? '#FCD34D' : '#38BDF8',
          });
        }
      } else {
        // emp-backfire or laser-hit
        wavesRef.current.push({
          x: nodeX,
          y: nodeY,
          radius: 16,
          maxRadius: 145,
          life: 30,
          maxLife: 30,
          color: '#EF4444',
        });
        for (let i = 0; i < 40; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2 + Math.random() * 5.4;
          particlesRef.current.push({
            x: nodeX,
            y: nodeY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 26 + Math.random() * 20,
            maxLife: 46,
            size: 2.2 + Math.random() * 2.8,
            color: i % 3 === 0 ? '#FDBA74' : '#EF4444',
          });
        }
      }
    }

    const timer = setTimeout(() => setBurstVfx(null), 950);
    return () => clearTimeout(timer);
  }, [runState.lastVfx, runState.lastVfxNonce, runState.lastVfxTargetNode]);

  // Lightweight HTML5 Canvas particle & shockwave renderer (capped ~30fps, honors reduced-motion)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastFrameTime = 0;

    const renderFrame = (timestamp: number) => {
      rafId = window.requestAnimationFrame(renderFrame);
      if (timestamp - lastFrameTime < 32) return; // ~30fps cap keeps CPU cool
      lastFrameTime = timestamp;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Ambient laser-contact sparks around locked reactor node during active fight
      if (!prefersReduced && outcomeRef.current === 'ongoing' && Math.random() < 0.65) {
        const lx = w * NODE_X_RATIO[lockedNodeRef.current];
        const ly = h * 0.72;
        particlesRef.current.push({
          x: lx + (Math.random() - 0.5) * 18,
          y: ly + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 3.1,
          vy: -(1.1 + Math.random() * 2.6),
          life: 16 + Math.random() * 14,
          maxLife: 30,
          size: 1.5 + Math.random() * 1.8,
          color: Math.random() < 0.35 ? '#FDE68A' : '#EF4444',
        });
      }

      // Update & draw shockwaves
      const nextWaves: Shockwave[] = [];
      for (const sw of wavesRef.current) {
        sw.life -= 1;
        if (sw.life <= 0) continue;
        const progress = 1 - sw.life / sw.maxLife;
        sw.radius = 16 + (sw.maxRadius - 16) * progress;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - progress) * 0.85);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3 * (1 - progress) + 1;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        nextWaves.push(sw);
      }
      wavesRef.current = nextWaves;

      // Update & draw EMP lightning bolts
      const nextBolts: LightningBolt[] = [];
      for (const bolt of boltsRef.current) {
        bolt.life -= 1;
        if (bolt.life <= 0) continue;
        ctx.save();
        ctx.globalAlpha = bolt.life / bolt.maxLife;
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        bolt.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
        nextBolts.push(bolt);
      }
      boltsRef.current = nextBolts;

      // Update & draw particles
      const nextParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.life -= 1;
        if (p.life <= 0) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        nextParticles.push(p);
      }
      particlesRef.current = nextParticles.slice(-140);
    };

    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const arena = FACILITY_ARENA_MAP[runState.facilityId];
  const lockedX = NODE_SVG_X[runState.lockedTargetNode];
  const pupil = EYE_PUPIL_SHIFT[runState.lockedTargetNode];
  const isCritical = runState.breach >= GAME_RULES.BREACH_ESCALATION_THRESHOLD;
  const isOngoing = runState.outcome === 'ongoing';

  const eyePrimary = runState.bossStunned
    ? '#38BDF8'
    : isCritical
      ? '#EF4444'
      : '#F43F5E';

  return (
    <section
      key={shakeKey}
      aria-label="Vault Breach Interactive Boss Arena"
      className={`relative mx-auto flex w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#080D17]/82 shadow-2xl ${
        shakeKey > 0 ? 'animate-arena-shake' : ''
      }`}
    >
      {/* Top Bar Inside Stage: Facility Label + Holographic Boss Speech Banner */}
      <div className="relative z-20 flex flex-col items-center gap-1.5 border-b border-slate-800/70 bg-[#070B13]/85 px-4 py-3 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-slate-400">
          <span className="font-semibold text-slate-200">{arena.name}</span>
          <span aria-hidden="true">·</span>
          <span>{arena.tagline}</span>
          <span aria-hidden="true">·</span>
          <span className={runState.bossStunned ? 'font-semibold text-cyan-400' : 'font-semibold text-red-400'}>
            {runState.bossStunned ? 'BOSS STUNNED' : `LASER LOCKED ON ${runState.lockedTargetNode.toUpperCase()}`}
          </span>
        </div>

        {/* Sleek 1-Sentence Holographic Boss Speech Banner */}
        <p
          data-testid="boss-speech-banner"
          className="max-w-2xl text-sm font-medium leading-snug text-slate-100 sm:text-[15px]"
        >
          <span className="mr-2 font-mono text-xs font-bold tracking-wider text-red-400">
            PROMETHEUS-9:
          </span>
          “{runState.bossTaunt}”
        </p>
      </div>

      {/* Main Layered Tactical Stage: SVG Boss + Laser + HTML5 Canvas VFX + 3 Clickable Nodes */}
      <div className="relative h-[375px] w-full select-none sm:h-[410px]">
        {/* Interactive SVG Stage (Grid, PROMETHEUS-9 AI Core, Crimson Targeting Beam) */}
        <svg
          viewBox="0 0 960 410"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="bossAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={eyePrimary} stopOpacity="0.45" />
              <stop offset="60%" stopColor={eyePrimary} stopOpacity="0.1" />
              <stop offset="100%" stopColor={eyePrimary} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="laserGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FCA5A5" />
              <stop offset="50%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>

          {/* Subtle Sci-Fi Chamber Floor Perspective Grid */}
          <g stroke="#1E293B" strokeWidth="1" opacity="0.5">
            <line x1="0" y1="295" x2="960" y2="295" />
            <line x1="0" y1="345" x2="960" y2="345" />
            <line x1="0" y1="395" x2="960" y2="395" />
            <line x1="480" y1="240" x2="80" y2="410" />
            <line x1="480" y1="240" x2="310" y2="410" />
            <line x1="480" y1="240" x2="650" y2="410" />
            <line x1="480" y1="240" x2="880" y2="410" />
          </g>

          {/* Floor Conduit Rails Connecting the 3 Reactor Nodes */}
          <path
            d="M 185 335 L 480 335 L 775 335"
            fill="none"
            stroke="#1E2B3E"
            strokeWidth="4"
          />

          {/* Glowing Boss Core Energy Aura */}
          <circle cx="480" cy="96" r="108" fill="url(#bossAura)" />

          {/* Active Crimson Targeting Laser Beam (PROMETHEUS-9 Eye -> Locked Node) */}
          {isOngoing && (
            <g>
              {/* Soft outer crimson beam */}
              <line
                x1="480"
                y1="138"
                x2={lockedX}
                y2="294"
                stroke="#EF4444"
                strokeWidth={isSubmitting ? '18' : '12'}
                strokeLinecap="round"
                opacity="0.22"
              />
              {/* Main red laser core */}
              <line
                x1="480"
                y1="138"
                x2={lockedX}
                y2="294"
                stroke="url(#laserGrad)"
                strokeWidth={isSubmitting ? '6' : '4'}
                strokeLinecap="round"
              />
              {/* Animated high-energy flux pulses */}
              <line
                x1="480"
                y1="138"
                x2={lockedX}
                y2="294"
                stroke="#FEE2E2"
                strokeWidth="2"
                strokeDasharray="10 14"
                className="animate-laser-flow"
              />
              {/* Laser contact flare at node crown */}
              <circle cx={lockedX} cy="294" r="10" fill="#EF4444" opacity="0.45" />
              <circle cx={lockedX} cy="294" r="4" fill="#FFF1F2" />
            </g>
          )}

          {/* Transient Emerald Shield Dome & Deflection Ricochet */}
          {burstVfx?.type === 'shield-deflect' && (
            <g>
              <path
                d={`M ${NODE_SVG_X[burstVfx.nodeId] - 66} 312 A 66 56 0 0 1 ${NODE_SVG_X[burstVfx.nodeId] + 66} 312`}
                fill="rgba(16, 185, 129, 0.22)"
                stroke="#34D399"
                strokeWidth="3.5"
              />
              <line
                x1={NODE_SVG_X[burstVfx.nodeId]}
                y1="262"
                x2={
                  burstVfx.nodeId === 'power'
                    ? 40
                    : burstVfx.nodeId === 'firewall'
                      ? 920
                      : 660
                }
                y2="120"
                stroke="#34D399"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
          )}

          {/* PROMETHEUS-9 Animated Glowing AI Eye / Core */}
          <g className="animate-eye-hover">
            {/* Outer armored containment brackets */}
            <g className="animate-ring-slow">
              <circle
                cx="480"
                cy="96"
                r="62"
                fill="none"
                stroke={eyePrimary}
                strokeWidth="2"
                strokeDasharray="14 10"
                opacity="0.7"
              />
            </g>

            {/* Counter-rotating optical iris ring */}
            <g className="animate-ring-reverse">
              <circle
                cx="480"
                cy="96"
                r="49"
                fill="#0A0F1A"
                stroke={isCritical ? '#F87171' : '#334155'}
                strokeWidth="3"
                strokeDasharray="24 8"
              />
            </g>

            {/* Inner dark optic housing */}
            <circle
              cx="480"
              cy="96"
              r="38"
              fill="#0D111C"
              stroke={eyePrimary}
              strokeWidth="2.5"
            />

            {/* Dynamic Tracking Pupil (physically aims at POWER / COOLING / FIREWALL) */}
            <g
              style={{
                transform: `translate(${pupil.dx}px, ${pupil.dy}px)`,
                transition: 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <circle cx="480" cy="96" r="19" fill={eyePrimary} opacity="0.28" />
              <circle
                cx="480"
                cy="96"
                r="13"
                fill={eyePrimary}
              />
              <circle cx="480" cy="96" r="5" fill="#FFF1F2" />
            </g>

            {/* Emitter Nozzle */}
            <polygon
              points="470,136 490,136 485,146 475,146"
              fill="#1E293B"
              stroke={eyePrimary}
              strokeWidth="1.5"
            />
          </g>
        </svg>

        {/* HTML5 Canvas Particle Sparks, Shockwaves & EMP Lightning Layer */}
        <canvas
          ref={canvasRef}
          width={960}
          height={410}
          data-testid="arena-vfx-canvas"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          aria-hidden="true"
        />

        {/* Floating Combat Impact Callout Banner (Between Boss Eye and Nodes) */}
        <div className="pointer-events-none absolute top-[192px] right-0 left-0 z-20 flex justify-center px-4">
          {runState.lastCallout && runState.lastBreachDelta !== null ? (
            <div
              key={runState.lastVfxNonce}
              data-testid="arena-combat-callout"
              className={`animate-callout-pop flex items-center gap-2.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-bold tracking-wider tabular-nums shadow-lg ${
                runState.lastBreachDelta <= 0
                  ? 'border-emerald-400/70 bg-[#081F1B]/95 text-emerald-300'
                  : runState.lastBreachDelta >= 14
                    ? 'border-red-500/80 bg-[#260D14]/95 text-red-300'
                    : 'border-amber-400/70 bg-[#22190B]/95 text-amber-300'
              }`}
            >
              <span>{runState.lastCallout}</span>
              <span aria-hidden="true">·</span>
              <span>
                BREACH{' '}
                {runState.lastBreachDelta > 0
                  ? `+${runState.lastBreachDelta}%`
                  : `${runState.lastBreachDelta}%`}
              </span>
            </div>
          ) : (
            <div className="rounded-md border border-slate-800/90 bg-[#070B14]/92 px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-slate-300 shadow-md">
              {isSubmitting
                ? 'PROMETHEUS-9 ADAPTING...'
                : 'CLICK THE RED-TARGETED NODE TO SHIELD IT OR USE CONTROLS BELOW'}
            </div>
          )}
        </div>

        {/* Bottom Interactive Floor: 3 Clickable Reactor Nodes (`POWER`, `COOLING`, `FIREWALL`) */}
        <div
          aria-label="Clickable Reactor Nodes"
          className="absolute right-0 bottom-4 left-0 z-20 grid grid-cols-3 gap-3 px-4 sm:gap-6 sm:px-10"
        >
          {REACTOR_NODES.map((node) => {
            const isLocked = isOngoing && runState.lockedTargetNode === node.id;
            const isShieldBurst =
              burstVfx?.type === 'shield-deflect' && burstVfx.nodeId === node.id;
            const disabled = isSubmitting || !isOngoing;

            const nodeClasses = isShieldBurst
              ? 'border-emerald-400 bg-[#0A251F]/95 shadow-[0_0_26px_rgba(16,185,129,0.35)]'
              : isLocked
                ? 'border-red-500 bg-[#230E16]/95 shadow-[0_0_28px_rgba(239,68,68,0.32)] hover:-translate-y-0.5 hover:border-emerald-400'
                : 'border-slate-700/90 bg-[#0D1422]/90 hover:-translate-y-0.5 hover:border-slate-500';

            return (
              <button
                key={node.id}
                type="button"
                data-testid={`reactor-node-${node.id}`}
                data-locked={isLocked ? 'true' : 'false'}
                disabled={disabled}
                onClick={() => onClickNode(node.id)}
                className={`group relative flex min-h-[104px] flex-col items-center justify-between rounded-xl border px-3 py-3 text-center transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-60 ${nodeClasses}`}
              >
                {/* Top Icon + Target Reticle */}
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-400">
                    NODE
                  </span>
                  {isLocked ? (
                    <Crosshair className="h-4 w-4 text-red-400" aria-hidden="true" />
                  ) : (
                    <span className="font-mono text-[10px] text-emerald-400">SAFE</span>
                  )}
                </div>

                {/* Core Node Identity */}
                <div className="my-1 flex items-center gap-2">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                      isLocked
                        ? 'border-red-500/70 bg-red-500/15 text-red-300 group-hover:border-emerald-400 group-hover:text-emerald-300'
                        : 'border-slate-700 bg-[#070B14] text-emerald-400'
                    }`}
                  >
                    {renderNodeIcon(node.id, 'h-4 w-4')}
                  </span>
                  <div className="text-left">
                    <div className="font-display text-xl font-bold leading-none tracking-wider text-white">
                      {node.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{node.subtitle}</div>
                  </div>
                </div>

                {/* Interactive Tactical Prompt */}
                <div
                  className={`w-full border-t border-white/10 pt-1.5 font-mono text-[10px] font-semibold tracking-wider ${
                    isLocked
                      ? 'text-red-300 group-hover:text-emerald-300'
                      : 'text-slate-400'
                  }`}
                >
                  {isLocked ? 'LASER LOCKED · CLICK TO SHIELD' : 'ONLINE · STANDBY'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
