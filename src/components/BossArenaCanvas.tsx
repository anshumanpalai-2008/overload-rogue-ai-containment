/**
 * Feature Summary: Crazy-Looking Interactive Boss Arena & Live Surge-Orb Minigame for VAULT BREACH
 *
 * Full-bleed tactical cyber-vault stage pitting the operator directly against PROMETHEUS-9:
 * - Sculpted multi-ring mechanical PROMETHEUS-9 Sovereign Core with flank pylons, aperture
 *   blades, live iris gaze tracking, and dynamic Neon Overdrive evolution (>= 65% breach)
 * - Real-time interactive "Rogue Surge Orb" interception right on the crimson laser beam:
 *   click/tap glowing orbs or press [Space] to shatter them and charge the 3-cell OVERCLOCK meter
 * - Live Arena Defense Previews on hover (emerald hex shield dome, cyan cryo jets, gold EMP arcs)
 * - Zero-GC pooled Canvas2D particle ring buffer, shockwaves, floating combat numbers, hitstop
 *   freeze frames, impact flash, and decaying screen-shake (`prefers-reduced-motion` compliant)
 */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Crosshair, Flame, Shield, Snowflake, Zap } from 'lucide-react';
import {
  FACILITY_ARENA_MAP,
  GAME_RULES,
  REACTOR_NODE_MAP,
  REACTOR_NODES,
} from '../config/gameConfig';
import type { ArenaVfxType, BossRunState, DefenseActionId, ReactorNodeId } from '../types/game';

export interface BossArenaHandle {
  zapNearestOrb: () => boolean;
}

interface BossArenaCanvasProps {
  runState: BossRunState;
  isSubmitting: boolean;
  isInteractive: boolean;
  hoveredAction: DefenseActionId | null;
  onClickNode: (nodeId: ReactorNodeId) => void;
  onInterceptSurge: () => void;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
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

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface SurgeOrb {
  id: number;
  progress: number; // 0 (eye) -> 1 (node)
  speed: number;
  targetNode: ReactorNodeId;
  radius: number;
}

const CANVAS_W = 1040;
const CANVAS_H = 450;
const EYE_X = 520;
const EYE_Y = 106;
const BEAM_START_Y = 152;
const BEAM_END_Y = 316;

const NODE_SVG_X: Record<ReactorNodeId, number> = {
  power: 198,
  cooling: 520,
  firewall: 842,
};

const EYE_PUPIL_SHIFT: Record<ReactorNodeId, { dx: number; dy: number }> = {
  power: { dx: -13, dy: 6 },
  cooling: { dx: 0, dy: 8 },
  firewall: { dx: 13, dy: 6 },
};

const POOL_SIZE = 180;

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

function getOrbCoords(orb: SurgeOrb): { x: number; y: number } {
  const tx = NODE_SVG_X[orb.targetNode];
  return {
    x: EYE_X + (tx - EYE_X) * orb.progress,
    y: BEAM_START_Y + (BEAM_END_Y - BEAM_START_Y) * orb.progress,
  };
}

export const BossArenaCanvas = forwardRef<BossArenaHandle, BossArenaCanvasProps>(
  function BossArenaCanvas(
    { runState, isSubmitting, isInteractive, hoveredAction, onClickNode, onInterceptSurge },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const stageRef = useRef<HTMLDivElement | null>(null);

    // Zero-GC pooled particle ring buffer
    const poolRef = useRef<PooledParticle[]>(
      Array.from({ length: POOL_SIZE }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: '#EF4444',
        gravity: 0.05,
      })),
    );
    const poolCursorRef = useRef(0);
    const wavesRef = useRef<Shockwave[]>([]);
    const boltsRef = useRef<LightningBolt[]>([]);
    const textsRef = useRef<FloatingText[]>([]);
    const orbsRef = useRef<SurgeOrb[]>([]);
    const nextOrbIdRef = useRef(1);
    const orbSpawnTimerRef = useRef(0.75);
    const hitstopRef = useRef(0);

    // Refs synced with React props so RAF never resets on HUD state changes
    const lockedNodeRef = useRef<ReactorNodeId>(runState.lockedTargetNode);
    const outcomeRef = useRef(runState.outcome);
    const interactiveRef = useRef(isInteractive);
    const submittingRef = useRef(isSubmitting);
    const breachRef = useRef(runState.breach);
    const hoveredActionRef = useRef<DefenseActionId | null>(hoveredAction);
    const hoveredNodeRef = useRef<ReactorNodeId | null>(null);
    const onInterceptRef = useRef(onInterceptSurge);

    const [hoveredNode, setHoveredNode] = useState<ReactorNodeId | null>(null);
    const [activeOrbCount, setActiveOrbCount] = useState(0);
    const [shakeKey, setShakeKey] = useState(0);
    const [flashTone, setFlashTone] = useState<'emerald' | 'cyan' | 'amber' | 'red' | null>(null);
    const [burstVfx, setBurstVfx] = useState<{
      type: ArenaVfxType;
      nodeId: ReactorNodeId;
      overclocked: boolean;
    } | null>(null);

    lockedNodeRef.current = runState.lockedTargetNode;
    outcomeRef.current = runState.outcome;
    interactiveRef.current = isInteractive;
    submittingRef.current = isSubmitting;
    breachRef.current = runState.breach;
    hoveredActionRef.current = hoveredAction;
    hoveredNodeRef.current = hoveredNode;
    onInterceptRef.current = onInterceptSurge;

    const spawnParticle = useCallback(
      (
        x: number,
        y: number,
        vx: number,
        vy: number,
        maxLife: number,
        size: number,
        color: string,
        gravity = 0.06,
      ) => {
        const idx = poolCursorRef.current;
        poolCursorRef.current = (idx + 1) % POOL_SIZE;
        const p = poolRef.current[idx];
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.size = size;
        p.color = color;
        p.gravity = gravity;
      },
      [],
    );

    const shatterOrbAtIndex = useCallback(
      (orbIdx: number) => {
        const orb = orbsRef.current[orbIdx];
        if (!orb) return false;
        const { x, y } = getOrbCoords(orb);
        orbsRef.current.splice(orbIdx, 1);
        setActiveOrbCount(orbsRef.current.length);

        hitstopRef.current = 0.035;
        wavesRef.current.push({
          x,
          y,
          radius: 10,
          maxRadius: 84,
          life: 0.32,
          maxLife: 0.32,
          color: '#38BDF8',
        });
        for (let i = 0; i < 22; i++) {
          const angle = (Math.PI * 2 * i) / 22 + Math.random() * 0.25;
          const spd = 110 + Math.random() * 190;
          spawnParticle(
            x,
            y,
            Math.cos(angle) * spd,
            Math.sin(angle) * spd,
            0.35 + Math.random() * 0.25,
            2.2 + Math.random() * 2.2,
            i % 2 === 0 ? '#FCD34D' : '#38BDF8',
            45,
          );
        }
        textsRef.current.push({
          x,
          y: y - 14,
          text: '+150 · OVERCLOCK +1',
          color: '#FDE68A',
          life: 0.85,
          maxLife: 0.85,
        });

        onInterceptRef.current();
        return true;
      },
      [spawnParticle],
    );

    const zapNearestOrb = useCallback((): boolean => {
      if (!interactiveRef.current || outcomeRef.current !== 'ongoing') return false;
      if (orbsRef.current.length === 0) return false;
      // Target the orb furthest down the beam (closest to impacting the node)
      let bestIdx = 0;
      let bestProgress = -1;
      orbsRef.current.forEach((o, i) => {
        if (o.progress > bestProgress) {
          bestProgress = o.progress;
          bestIdx = i;
        }
      });
      return shatterOrbAtIndex(bestIdx);
    }, [shatterOrbAtIndex]);

    useImperativeHandle(ref, () => ({ zapNearestOrb }), [zapNearestOrb]);

    // Handle direct click/tap on the canvas stage to shatter Surge Orbs
    const handleStagePointerDown = useCallback(
      (event: React.MouseEvent<HTMLDivElement>) => {
        if (!interactiveRef.current || outcomeRef.current !== 'ongoing') return;
        const target = event.target as HTMLElement;
        if (target.closest('button')) return;

        const rect = stageRef.current?.getBoundingClientRect();
        if (!rect || rect.width === 0 || rect.height === 0) return;

        const cx = ((event.clientX - rect.left) / rect.width) * CANVAS_W;
        const cy = ((event.clientY - rect.top) / rect.height) * CANVAS_H;

        let hitIndex = -1;
        let minDist = 56; // Generous arcade hit radius
        orbsRef.current.forEach((orb, idx) => {
          const pos = getOrbCoords(orb);
          const dist = Math.hypot(pos.x - cx, pos.y - cy);
          if (dist < minDist) {
            minDist = dist;
            hitIndex = idx;
          }
        });

        if (hitIndex >= 0) {
          shatterOrbAtIndex(hitIndex);
        }
      },
      [shatterOrbAtIndex],
    );

    // Clear stale orbs when facility resets or match ends
    useEffect(() => {
      if (runState.outcome !== 'ongoing' || runState.waveHistory.length === 0) {
        orbsRef.current = [];
        setActiveOrbCount(0);
        orbSpawnTimerRef.current = 0.65;
      }
    }, [runState.facilityId, runState.outcome, runState.waveHistory.length]);

    // Trigger dramatic Canvas bursts, hitstop, impact flash & screen-shake on wave resolve
    useEffect(() => {
      if (runState.lastVfxNonce === 0 || runState.lastVfx === 'idle') return;

      const vfx = runState.lastVfx;
      const nodeId = runState.lastVfxTargetNode;
      const overclocked = runState.lastWasOverclocked;
      const delta = runState.lastBreachDelta ?? 0;

      setBurstVfx({ type: vfx, nodeId, overclocked });
      hitstopRef.current = overclocked || vfx === 'emp-stun' || vfx === 'emp-backfire' ? 0.065 : 0.04;

      if (
        vfx === 'emp-backfire' ||
        vfx === 'laser-hit' ||
        vfx === 'emp-stun' ||
        vfx === 'shield-deflect' ||
        overclocked
      ) {
        setShakeKey((k) => k + 1);
      }

      setFlashTone(
        overclocked
          ? 'amber'
          : vfx === 'shield-deflect'
            ? 'emerald'
            : vfx === 'cryo-blast'
              ? 'cyan'
              : vfx === 'emp-stun'
                ? 'amber'
                : 'red',
      );

      const nodeX = NODE_SVG_X[nodeId];
      const nodeY = BEAM_END_Y;

      textsRef.current.push({
        x: vfx === 'emp-stun' ? EYE_X : nodeX,
        y: vfx === 'emp-stun' ? EYE_Y + 20 : nodeY - 34,
        text: `${delta > 0 ? `+${delta}%` : `${delta}%`} BREACH`,
        color: delta <= 0 ? '#6EE7B7' : '#FCA5A5',
        life: 1.25,
        maxLife: 1.25,
      });

      if (overclocked) {
        wavesRef.current.push({
          x: EYE_X,
          y: EYE_Y,
          radius: 26,
          maxRadius: 270,
          life: 0.55,
          maxLife: 0.55,
          color: '#FBBF24',
        });
      }

      if (vfx === 'shield-deflect') {
        wavesRef.current.push({
          x: nodeX,
          y: nodeY,
          radius: 20,
          maxRadius: 155,
          life: 0.48,
          maxLife: 0.48,
          color: '#10B981',
        });
        for (let i = 0; i < 36; i++) {
          const angle = -Math.PI * Math.random();
          const spd = 95 + Math.random() * 210;
          spawnParticle(
            nodeX,
            nodeY - 12,
            Math.cos(angle) * spd,
            Math.sin(angle) * spd,
            0.45 + Math.random() * 0.35,
            2 + Math.random() * 2.8,
            i % 3 === 0 ? '#A7F3D0' : '#10B981',
            90,
          );
        }
      } else if (vfx === 'cryo-blast') {
        wavesRef.current.push({
          x: EYE_X,
          y: 250,
          radius: 30,
          maxRadius: 260,
          life: 0.62,
          maxLife: 0.62,
          color: '#22D3EE',
        });
        for (let i = 0; i < 52; i++) {
          spawnParticle(
            130 + Math.random() * 780,
            355,
            (Math.random() - 0.5) * 65,
            -(120 + Math.random() * 190),
            0.55 + Math.random() * 0.45,
            2.4 + Math.random() * 3.2,
            i % 2 === 0 ? '#67E8F9' : '#E0F2FE',
            -15,
          );
        }
      } else if (vfx === 'emp-stun') {
        wavesRef.current.push({
          x: EYE_X,
          y: EYE_Y,
          radius: 22,
          maxRadius: 210,
          life: 0.55,
          maxLife: 0.55,
          color: '#F59E0B',
        });
        [NODE_SVG_X.power, NODE_SVG_X.cooling, NODE_SVG_X.firewall].forEach((ox) => {
          const pts: Array<{ x: number; y: number }> = [{ x: ox, y: nodeY }];
          for (let s = 1; s < 7; s++) {
            const t = s / 7;
            pts.push({
              x: ox + (EYE_X - ox) * t + (Math.random() - 0.5) * 44,
              y: nodeY + (EYE_Y - nodeY) * t + (Math.random() - 0.5) * 20,
            });
          }
          pts.push({ x: EYE_X, y: EYE_Y });
          boltsRef.current.push({
            points: pts,
            life: 0.46,
            maxLife: 0.46,
            color: '#FBBF24',
          });
        });
        for (let i = 0; i < 46; i++) {
          const angle = Math.random() * Math.PI * 2;
          const spd = 90 + Math.random() * 240;
          spawnParticle(
            EYE_X,
            EYE_Y,
            Math.cos(angle) * spd,
            Math.sin(angle) * spd,
            0.4 + Math.random() * 0.35,
            2 + Math.random() * 2.8,
            i % 2 === 0 ? '#FCD34D' : '#38BDF8',
            40,
          );
        }
      } else {
        wavesRef.current.push({
          x: nodeX,
          y: nodeY,
          radius: 18,
          maxRadius: 175,
          life: 0.5,
          maxLife: 0.5,
          color: '#EF4444',
        });
        for (let i = 0; i < 42; i++) {
          const angle = Math.random() * Math.PI * 2;
          const spd = 80 + Math.random() * 220;
          spawnParticle(
            nodeX,
            nodeY,
            Math.cos(angle) * spd,
            Math.sin(angle) * spd,
            0.42 + Math.random() * 0.36,
            2.2 + Math.random() * 3,
            i % 3 === 0 ? '#FDBA74' : '#EF4444',
            100,
          );
        }
      }

      const timer = setTimeout(() => {
        setBurstVfx(null);
        setFlashTone(null);
      }, 950);
      return () => clearTimeout(timer);
    }, [
      runState.lastBreachDelta,
      runState.lastVfx,
      runState.lastVfxNonce,
      runState.lastVfxTargetNode,
      runState.lastWasOverclocked,
      spawnParticle,
    ]);

    // Decoupled 60fps-capable Canvas2D simulation & VFX loop (clamped dt <= 0.05, zero-GC pool)
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let rafId = 0;
      let prevTime = performance.now();
      let elapsed = 0;

      const frame = (now: number) => {
        rafId = window.requestAnimationFrame(frame);
        const rawDt = (now - prevTime) / 1000;
        prevTime = now;
        const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
        elapsed += dt;

        // Sim-level hitstop ticks in real dt while pausing orb/particle travel briefly
        let simDt = dt;
        if (hitstopRef.current > 0) {
          hitstopRef.current = Math.max(0, hitstopRef.current - dt);
          simDt = dt * 0.12;
        }

        ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

        // 1. Live Hover Defense Previews rendered directly inside the arena!
        const activePreview =
          hoveredActionRef.current ?? (hoveredNodeRef.current ? 'shield-node' : null);
        const previewNode = hoveredNodeRef.current ?? lockedNodeRef.current;

        if (activePreview && outcomeRef.current === 'ongoing' && !submittingRef.current) {
          const px = NODE_SVG_X[previewNode];
          ctx.save();
          if (activePreview === 'shield-node') {
            ctx.strokeStyle = '#34D399';
            ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([8, 5]);
            ctx.beginPath();
            ctx.arc(px, BEAM_END_Y + 6, 74, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (activePreview === 'cryo-vent') {
            const grad = ctx.createLinearGradient(0, 340, 0, 140);
            grad.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
            grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
            ctx.fillStyle = grad;
            [NODE_SVG_X.power, NODE_SVG_X.cooling, NODE_SVG_X.firewall].forEach((nx) => {
              ctx.beginPath();
              ctx.moveTo(nx - 36, 330);
              ctx.lineTo(nx + 36, 330);
              ctx.lineTo(nx + 72, 165);
              ctx.lineTo(nx - 72, 165);
              ctx.closePath();
              ctx.fill();
            });
          } else if (activePreview === 'emp-hack') {
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
            ctx.lineWidth = 2;
            ctx.setLineDash([7, 6]);
            [NODE_SVG_X.power, NODE_SVG_X.cooling, NODE_SVG_X.firewall].forEach((nx) => {
              ctx.beginPath();
              ctx.moveTo(nx, BEAM_END_Y);
              ctx.lineTo(EYE_X, EYE_Y + 34);
              ctx.stroke();
            });
          }
          ctx.restore();
        }

        // 2. Ambient Sparks at Laser Impact & Overdrive Embers
        if (!prefersReduced && outcomeRef.current === 'ongoing') {
          const lx = NODE_SVG_X[lockedNodeRef.current];
          if (Math.random() < 0.55) {
            spawnParticle(
              lx + (Math.random() - 0.5) * 20,
              BEAM_END_Y + (Math.random() - 0.5) * 8,
              (Math.random() - 0.5) * 120,
              -(45 + Math.random() * 115),
              0.35 + Math.random() * 0.28,
              1.6 + Math.random() * 2,
              Math.random() < 0.35 ? '#FDE68A' : '#EF4444',
              110,
            );
          }
          if (breachRef.current >= GAME_RULES.BREACH_ESCALATION_THRESHOLD && Math.random() < 0.35) {
            spawnParticle(
              80 + Math.random() * (CANVAS_W - 160),
              CANVAS_H - 10,
              (Math.random() - 0.5) * 28,
              -(30 + Math.random() * 65),
              0.9 + Math.random() * 0.6,
              1.6 + Math.random() * 2.2,
              Math.random() < 0.5 ? '#F43F5E' : '#F59E0B',
              -8,
            );
          }
        }

        // 3. Interactive Rogue Surge Orbs traveling down the laser beam!
        if (interactiveRef.current && outcomeRef.current === 'ongoing' && !submittingRef.current) {
          orbSpawnTimerRef.current -= simDt;
          if (orbSpawnTimerRef.current <= 0 && orbsRef.current.length < 2) {
            orbsRef.current.push({
              id: nextOrbIdRef.current++,
              progress: 0.06,
              speed: 0.22 + (breachRef.current / 100) * 0.12,
              targetNode: lockedNodeRef.current,
              radius: 15,
            });
            setActiveOrbCount(orbsRef.current.length);
            orbSpawnTimerRef.current = 1.65;
          }

          let removed = false;
          const surviving: SurgeOrb[] = [];
          for (const orb of orbsRef.current) {
            orb.targetNode = lockedNodeRef.current;
            orb.progress += orb.speed * simDt;
            if (orb.progress >= 0.96) {
              removed = true;
              const impactPos = getOrbCoords(orb);
              for (let i = 0; i < 8; i++) {
                spawnParticle(
                  impactPos.x,
                  impactPos.y,
                  (Math.random() - 0.5) * 110,
                  -(30 + Math.random() * 80),
                  0.3,
                  2,
                  '#EF4444',
                  90,
                );
              }
              continue;
            }
            surviving.push(orb);
          }
          if (removed) {
            orbsRef.current = surviving;
            setActiveOrbCount(surviving.length);
          }
        }

        // Draw active Rogue Surge Orbs with crisp golden target reticles
        for (const orb of orbsRef.current) {
          const pos = getOrbCoords(orb);
          const pulse = 1 + Math.sin(elapsed * 10 + orb.id) * 0.12;
          ctx.save();
          // Outer golden clickable reticle ring
          ctx.strokeStyle = '#FBBF24';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, (orb.radius + 7) * pulse, 0, Math.PI * 2);
          ctx.stroke();

          // Crosshair ticks
          const tickR = (orb.radius + 11) * pulse;
          ctx.beginPath();
          ctx.moveTo(pos.x - tickR, pos.y);
          ctx.lineTo(pos.x - orb.radius - 2, pos.y);
          ctx.moveTo(pos.x + orb.radius + 2, pos.y);
          ctx.lineTo(pos.x + tickR, pos.y);
          ctx.moveTo(pos.x, pos.y - tickR);
          ctx.lineTo(pos.x, pos.y - orb.radius - 2);
          ctx.moveTo(pos.x, pos.y + orb.radius + 2);
          ctx.lineTo(pos.x, pos.y + tickR);
          ctx.stroke();

          // Inner blazing orb core
          const orbGrad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, orb.radius);
          orbGrad.addColorStop(0, '#FFFBEB');
          orbGrad.addColorStop(0.45, '#F59E0B');
          orbGrad.addColorStop(1, 'rgba(239, 68, 68, 0.15)');
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, orb.radius, 0, Math.PI * 2);
          ctx.fill();

          // Tiny crisp prompt tag beside orb
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillStyle = '#FDE68A';
          ctx.textAlign = 'left';
          ctx.fillText('ZAP', pos.x + 24, pos.y + 4);
          ctx.restore();
        }

        // 4. Draw Shockwaves
        const nextWaves: Shockwave[] = [];
        for (const sw of wavesRef.current) {
          sw.life -= dt;
          if (sw.life <= 0) continue;
          const progress = 1 - sw.life / sw.maxLife;
          sw.radius = 18 + (sw.maxRadius - 18) * progress;
          ctx.save();
          ctx.globalAlpha = Math.max(0, (1 - progress) * 0.9);
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = 3.5 * (1 - progress) + 1;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          nextWaves.push(sw);
        }
        wavesRef.current = nextWaves;

        // 5. Draw EMP Lightning Bolts
        const nextBolts: LightningBolt[] = [];
        for (const bolt of boltsRef.current) {
          bolt.life -= dt;
          if (bolt.life <= 0) continue;
          ctx.save();
          ctx.globalAlpha = bolt.life / bolt.maxLife;
          ctx.strokeStyle = bolt.color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          bolt.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
          nextBolts.push(bolt);
        }
        boltsRef.current = nextBolts;

        // 6. Update & Draw Pooled Particles (Zero GC!)
        const pool = poolRef.current;
        for (let i = 0; i < POOL_SIZE; i++) {
          const p = pool[i];
          if (!p.active) continue;
          p.life -= simDt;
          if (p.life <= 0) {
            p.active = false;
            continue;
          }
          p.x += p.vx * simDt;
          p.y += p.vy * simDt;
          p.vy += p.gravity * simDt;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 7. Draw Floating Combat Numbers (+150 · OVERCLOCK +1 / -18% BREACH)
        const nextTexts: FloatingText[] = [];
        for (const ft of textsRef.current) {
          ft.life -= dt;
          if (ft.life <= 0) continue;
          ft.y -= 34 * dt;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#050810';
          ctx.lineWidth = 4;
          ctx.strokeText(ft.text, ft.x, ft.y);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, ft.x, ft.y);
          ctx.restore();
          nextTexts.push(ft);
        }
        textsRef.current = nextTexts;
      };

      rafId = window.requestAnimationFrame(frame);
      return () => window.cancelAnimationFrame(rafId);
    }, [spawnParticle]);

    const arena = FACILITY_ARENA_MAP[runState.facilityId];
    const lockedX = NODE_SVG_X[runState.lockedTargetNode];
    const gazeNode = hoveredNode ?? runState.lockedTargetNode;
    const pupil = EYE_PUPIL_SHIFT[gazeNode];
    const isCritical = runState.breach >= GAME_RULES.BREACH_ESCALATION_THRESHOLD;
    const isWarning = runState.breach >= GAME_RULES.BREACH_WARNING_THRESHOLD;
    const isOngoing = runState.outcome === 'ongoing';
    const overclockReady = runState.overclockCharge >= GAME_RULES.OVERCLOCK_MAX_CHARGE;

    const eyePrimary = runState.bossStunned
      ? '#38BDF8'
      : isCritical
        ? '#EF4444'
        : isWarning
          ? '#F97316'
          : '#F43F5E';

    const bossPhaseText = runState.bossStunned
      ? 'AI STUNNED'
      : isCritical
        ? 'NEON OVERDRIVE'
        : `LOCKED ON ${REACTOR_NODE_MAP[runState.lockedTargetNode].label}`;

    const lockedNodeLabel = REACTOR_NODE_MAP[runState.lockedTargetNode].label;

    const directiveText = isSubmitting
      ? 'PROMETHEUS-9 ANALYZING COUNTER-STRATEGY...'
      : overclockReady
        ? `OVERCLOCK READY! Click ${lockedNodeLabel} or any defense below for a -6% bonus.`
        : `${lockedNodeLabel} is under red laser fire — click ${lockedNodeLabel} to Shield, or zap glowing orbs [Space]!`;

    const flashColorClass =
      flashTone === 'emerald'
        ? 'bg-emerald-400'
        : flashTone === 'cyan'
          ? 'bg-cyan-400'
          : flashTone === 'amber'
            ? 'bg-amber-400'
            : 'bg-red-500';

    return (
      <section
        key={shakeKey}
        aria-label="Vault Breach Interactive Boss Arena"
        className={`relative mx-auto flex w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border bg-[#070C16]/88 shadow-2xl ${
          isCritical
            ? 'border-red-500/75 shadow-[0_0_40px_rgba(239,68,68,0.18)]'
            : 'border-slate-800/95'
        } ${shakeKey > 0 ? 'animate-arena-shake' : ''}`}
      >
        {/* Transient Impact Flash Overlay */}
        {flashTone && (
          <div
            aria-hidden="true"
            className={`animate-impact-flash pointer-events-none absolute inset-0 z-30 ${flashColorClass}`}
          />
        )}

        {/* Top Boss Speech & Overclock Strip */}
        <div className="relative z-20 flex flex-col gap-2 border-b border-slate-800/80 bg-[#060A13]/92 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
              <span className="font-semibold text-slate-200">{arena.name}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  runState.bossStunned
                    ? 'font-bold text-cyan-400'
                    : isCritical
                      ? 'font-bold text-red-400'
                      : 'font-semibold text-rose-400'
                }
              >
                {bossPhaseText}
              </span>
              {runState.comboStreak > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-amber-300">
                    STREAK x{runState.comboStreak}
                  </span>
                </>
              )}
            </div>

            <p
              data-testid="boss-speech-banner"
              className="mt-0.5 text-sm font-medium leading-snug text-slate-100 sm:text-[15px]"
            >
              <span className="mr-2 font-mono text-xs font-bold tracking-wider text-red-400">
                PROMETHEUS-9:
              </span>
              “{runState.bossTaunt}”
            </p>
          </div>

          {/* Interactive Overclock Charge Meter + Direct Zap Button */}
          <div className="flex shrink-0 items-center gap-2.5 self-start rounded-lg border border-slate-800 bg-[#0B1220] px-3 py-1.5 sm:self-center">
            <div className="flex flex-col">
              <span className="font-mono text-[10px] font-bold tracking-wider text-slate-400">
                OVERCLOCK
              </span>
              <div
                data-testid="overclock-meter"
                className="mt-1 flex items-center gap-1"
                aria-label={`Overclock charge ${runState.overclockCharge} of ${GAME_RULES.OVERCLOCK_MAX_CHARGE}`}
              >
                {Array.from({ length: GAME_RULES.OVERCLOCK_MAX_CHARGE }).map((_, idx) => {
                  const filled = idx < runState.overclockCharge;
                  return (
                    <span
                      key={idx}
                      className={`h-2.5 w-6 rounded-[2px] border transition-all duration-200 ${
                        filled
                          ? overclockReady
                            ? 'border-cyan-300 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                            : 'border-amber-300 bg-amber-400'
                          : 'border-slate-700 bg-[#060A13]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-testid="zap-surge-btn"
              disabled={!isOngoing || isSubmitting || activeOrbCount === 0}
              onClick={(e) => {
                e.currentTarget.blur();
                zapNearestOrb();
              }}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed disabled:opacity-40 ${
                activeOrbCount > 0
                  ? 'border-amber-400/90 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                  : overclockReady
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-[#080D18] text-slate-400'
              }`}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {overclockReady
                  ? 'ARMED!'
                  : activeOrbCount > 0
                    ? 'ZAP [SPACE]'
                    : 'SCANNING'}
              </span>
            </button>
          </div>
        </div>

        {/* Main Interactive Stage: Sculpted SVG Boss + Laser + Canvas2D Orbs/VFX + 3 Reactor Pylons */}
        <div
          ref={stageRef}
          onClick={handleStagePointerDown}
          className="relative h-[380px] w-full cursor-crosshair select-none sm:h-[420px]"
        >
          {/* Subtle Holographic Scanline Sweep */}
          <div
            aria-hidden="true"
            className="animate-scan-sweep pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-transparent via-cyan-400/10 to-transparent"
          />

          {/* Sculpted SVG Boss Construct + Volumetric Laser */}
          <svg
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="bossCoreAura" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={eyePrimary} stopOpacity={isCritical ? '0.55' : '0.4'} />
                <stop offset="55%" stopColor={eyePrimary} stopOpacity="0.12" />
                <stop offset="100%" stopColor={eyePrimary} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="volumetricLaser" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFF1F2" />
                <stop offset="40%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#B91C1C" />
              </linearGradient>
              <linearGradient id="overdriveHelix" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#EC4899" />
              </linearGradient>
            </defs>

            {/* Perspective Chamber Floor Grid */}
            <g stroke={isCritical ? '#3F1D2B' : '#1B283C'} strokeWidth="1" opacity="0.65">
              <line x1="0" y1="304" x2={CANVAS_W} y2="304" />
              <line x1="0" y1="354" x2={CANVAS_W} y2="354" />
              <line x1="0" y1="406" x2={CANVAS_W} y2="406" />
              <line x1={EYE_X} y1="240" x2="60" y2={CANVAS_H} />
              <line x1={EYE_X} y1="240" x2="290" y2={CANVAS_H} />
              <line x1={EYE_X} y1="240" x2="520" y2={CANVAS_H} />
              <line x1={EYE_X} y1="240" x2="750" y2={CANVAS_H} />
              <line x1={EYE_X} y1="240" x2="980" y2={CANVAS_H} />
            </g>

            {/* Power Conduit Rails between the 3 Reactor Pylons */}
            <path
              d={`M ${NODE_SVG_X.power} 360 L ${NODE_SVG_X.cooling} 360 L ${NODE_SVG_X.firewall} 360`}
              fill="none"
              stroke="#1E293B"
              strokeWidth="5"
            />
            <path
              d={`M ${NODE_SVG_X.power} 360 L ${NODE_SVG_X.cooling} 360 L ${NODE_SVG_X.firewall} 360`}
              fill="none"
              stroke={overclockReady ? '#F59E0B' : '#10B981'}
              strokeWidth="1.5"
              strokeDasharray="10 12"
              opacity="0.55"
              className="animate-laser-flow"
            />

            {/* Volumetric Crimson Targeting Laser Beam */}
            {isOngoing && (
              <g>
                {/* Wide atmospheric danger cone */}
                <polygon
                  points={`${EYE_X - 10},${BEAM_START_Y} ${EYE_X + 10},${BEAM_START_Y} ${lockedX + 34},${BEAM_END_Y} ${lockedX - 34},${BEAM_END_Y}`}
                  fill={eyePrimary}
                  opacity={isSubmitting ? '0.2' : '0.11'}
                />
                {/* Soft crimson outer beam */}
                <line
                  x1={EYE_X}
                  y1={BEAM_START_Y}
                  x2={lockedX}
                  y2={BEAM_END_Y}
                  stroke="#EF4444"
                  strokeWidth={isSubmitting ? '22' : isCritical ? '16' : '12'}
                  strokeLinecap="round"
                  opacity="0.26"
                />
                {/* Core beam */}
                <line
                  x1={EYE_X}
                  y1={BEAM_START_Y}
                  x2={lockedX}
                  y2={BEAM_END_Y}
                  stroke="url(#volumetricLaser)"
                  strokeWidth={isSubmitting ? '7' : '5'}
                  strokeLinecap="round"
                />
                {/* High-speed plasma pulse dashes */}
                <line
                  x1={EYE_X}
                  y1={BEAM_START_Y}
                  x2={lockedX}
                  y2={BEAM_END_Y}
                  stroke="#FFF1F2"
                  strokeWidth="2.2"
                  strokeDasharray="12 16"
                  className="animate-laser-flow"
                />
                {/* Overdrive double plasma sheath at >= 65% breach */}
                {isCritical && (
                  <line
                    x1={EYE_X}
                    y1={BEAM_START_Y}
                    x2={lockedX}
                    y2={BEAM_END_Y}
                    stroke="url(#overdriveHelix)"
                    strokeWidth="9"
                    strokeDasharray="6 18"
                    opacity="0.45"
                    className="animate-laser-flow"
                  />
                )}
                {/* Laser contact plasma flare */}
                <circle cx={lockedX} cy={BEAM_END_Y} r="14" fill="#EF4444" opacity="0.45" />
                <circle cx={lockedX} cy={BEAM_END_Y} r="5.5" fill="#FFF1F2" />
              </g>
            )}

            {/* Transient Emerald Shield Dome & Deflection Ricochet */}
            {burstVfx?.type === 'shield-deflect' && (
              <g>
                <path
                  d={`M ${NODE_SVG_X[burstVfx.nodeId] - 78} 336 A 78 66 0 0 1 ${NODE_SVG_X[burstVfx.nodeId] + 78} 336`}
                  fill={
                    burstVfx.overclocked
                      ? 'rgba(251, 191, 36, 0.22)'
                      : 'rgba(16, 185, 129, 0.24)'
                  }
                  stroke={burstVfx.overclocked ? '#FBBF24' : '#34D399'}
                  strokeWidth="4"
                />
                <line
                  x1={NODE_SVG_X[burstVfx.nodeId]}
                  y1="278"
                  x2={
                    burstVfx.nodeId === 'power'
                      ? 44
                      : burstVfx.nodeId === 'firewall'
                        ? 996
                        : 740
                  }
                  y2="112"
                  stroke={burstVfx.overclocked ? '#FCD34D' : '#34D399'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  opacity="0.9"
                />
              </g>
            )}
          </svg>

          {/* Aspect-Ratio-Locked PROMETHEUS-9 Sovereign Core (stays circular on mobile & desktop) */}
          <svg
            viewBox="330 20 380 165"
            preserveAspectRatio="xMidYMid meet"
            className="pointer-events-none absolute top-2 left-1/2 h-[155px] w-full max-w-[420px] -translate-x-1/2 sm:top-3 sm:h-[180px] sm:max-w-[460px]"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="bossCoreAuraPreserve" cx="50%" cy="50%" r="50%">
                <stop
                  offset="0%"
                  stopColor={eyePrimary}
                  stopOpacity={isCritical ? '0.55' : '0.4'}
                />
                <stop offset="55%" stopColor={eyePrimary} stopOpacity="0.12" />
                <stop offset="100%" stopColor={eyePrimary} stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Boss Energy Halo */}
            <circle
              cx={EYE_X}
              cy={EYE_Y}
              r={isCritical ? '118' : '98'}
              fill="url(#bossCoreAuraPreserve)"
            />

            {/* Twin Floating Boss Flank Pylons */}
            <g opacity="0.9">
              <line
                x1="396"
                y1="106"
                x2="444"
                y2="106"
                stroke={eyePrimary}
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <line
                x1="596"
                y1="106"
                x2="644"
                y2="106"
                stroke={eyePrimary}
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <polygon
                points="360,82 396,94 396,118 360,130 348,106"
                fill="#0D1422"
                stroke={eyePrimary}
                strokeWidth="2"
              />
              <polygon
                points="680,82 644,94 644,118 680,130 692,106"
                fill="#0D1422"
                stroke={eyePrimary}
                strokeWidth="2"
              />
              <circle cx="374" cy="106" r="4" fill={eyePrimary} />
              <circle cx="666" cy="106" r="4" fill={eyePrimary} />
            </g>

            {/* PROMETHEUS-9 Sculpted Mechanical AI Eye / Sovereign Core */}
            <g className="animate-eye-hover">
              {/* Outer segmented tactical armor ring */}
              <g className={isCritical ? 'animate-ring-fast' : 'animate-ring-slow'}>
                <circle
                  cx={EYE_X}
                  cy={EYE_Y}
                  r="74"
                  fill="none"
                  stroke={eyePrimary}
                  strokeWidth="2.5"
                  strokeDasharray="18 10 4 10"
                  opacity="0.82"
                />
              </g>

              {/* Counter-rotating optical chassis ring */}
              <g className="animate-ring-reverse">
                <circle
                  cx={EYE_X}
                  cy={EYE_Y}
                  r="59"
                  fill="#0A101C"
                  stroke={isCritical ? '#F87171' : '#334155'}
                  strokeWidth="3.5"
                  strokeDasharray="28 8"
                />
              </g>

              {/* Inner hexagonal optic collar */}
              <polygon
                points={`${EYE_X},${EYE_Y - 48} ${EYE_X + 42},${EYE_Y - 24} ${EYE_X + 42},${EYE_Y + 24} ${EYE_X},${EYE_Y + 48} ${EYE_X - 42},${EYE_Y + 24} ${EYE_X - 42},${EYE_Y - 24}`}
                fill="#0C1322"
                stroke={eyePrimary}
                strokeWidth="2.5"
              />

              {/* Dark optic aperture well */}
              <circle cx={EYE_X} cy={EYE_Y} r="36" fill="#060911" stroke="#1E293B" strokeWidth="2" />

              {/* Dynamic Gaze-Tracking Glowing Iris */}
              <g
                style={{
                  transform: `translate(${pupil.dx}px, ${pupil.dy}px)`,
                  transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <circle cx={EYE_X} cy={EYE_Y} r="22" fill={eyePrimary} opacity="0.28" />
                <circle cx={EYE_X} cy={EYE_Y} r="14" fill={eyePrimary} />
                <circle cx={EYE_X} cy={EYE_Y} r="6" fill="#FFF1F2" />
              </g>

              {/* Lower Laser Emitter Barrel */}
              <polygon
                points={`${EYE_X - 14},146 ${EYE_X + 14},146 ${EYE_X + 8},160 ${EYE_X - 8},160`}
                fill="#1E293B"
                stroke={eyePrimary}
                strokeWidth="2"
              />
            </g>
          </svg>

          {/* Live Canvas2D VFX & Interactive Surge Orb Layer */}
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            data-testid="arena-vfx-canvas"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            aria-hidden="true"
          />

          {/* Bottom Interactive Floor: 3 Tactile Clickable Reactor Pylons */}
          <div
            aria-label="Clickable Reactor Nodes"
            className="absolute right-0 bottom-3.5 left-0 z-20 grid grid-cols-3 gap-2 px-2.5 sm:gap-7 sm:px-10"
          >
            {REACTOR_NODES.map((node) => {
              const isLocked = isOngoing && runState.lockedTargetNode === node.id;
              const isShieldBurst =
                burstVfx?.type === 'shield-deflect' && burstVfx.nodeId === node.id;
              const disabled = isSubmitting || !isOngoing;

              const nodeClasses = isShieldBurst
                ? 'border-emerald-400 bg-[#0B2922]/96 shadow-[0_0_28px_rgba(16,185,129,0.4)]'
                : isLocked
                  ? 'border-red-500 bg-[#250E16]/96 shadow-[0_0_32px_rgba(239,68,68,0.36)] hover:-translate-y-1 hover:border-emerald-400 hover:bg-[#0D251F]/96'
                  : 'border-slate-700/90 bg-[#0B1220]/94 hover:-translate-y-0.5 hover:border-slate-500';

              return (
                <button
                  key={node.id}
                  type="button"
                  data-testid={`reactor-node-${node.id}`}
                  data-locked={isLocked ? 'true' : 'false'}
                  disabled={disabled}
                  onMouseEnter={() => !disabled && setHoveredNode(node.id)}
                  onMouseLeave={() => setHoveredNode(null)}
                  onFocus={() => !disabled && setHoveredNode(node.id)}
                  onBlur={() => setHoveredNode(null)}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setHoveredNode(null);
                    onClickNode(node.id);
                  }}
                  className={`group relative flex min-h-[104px] flex-col items-center justify-between overflow-hidden rounded-xl border px-2 py-2.5 text-center transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[112px] sm:px-3 sm:py-3 ${nodeClasses}`}
                >
                  {/* Top Row: Status + Lock Reticle */}
                  <div className="flex w-full items-center justify-center sm:justify-between">
                    <span className="hidden font-mono text-[10px] font-semibold tracking-wider text-slate-400 sm:inline">
                      PYLON
                    </span>
                    {isLocked ? (
                      <span className="flex items-center gap-1 font-mono text-[10px] font-bold text-red-400 group-hover:text-emerald-300">
                        <Crosshair className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        <span>TARGET</span>
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] font-semibold text-emerald-400">
                        STABLE
                      </span>
                    )}
                  </div>

                  {/* Pylon Icon & Label */}
                  <div className="my-1 flex flex-col items-center gap-1 sm:flex-row sm:gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors sm:h-9 sm:w-9 ${
                        isLocked
                          ? 'border-red-500/80 bg-red-500/15 text-red-300 group-hover:border-emerald-400 group-hover:bg-emerald-500/15 group-hover:text-emerald-300'
                          : 'border-slate-700 bg-[#060A13] text-emerald-400'
                      }`}
                    >
                      {renderNodeIcon(node.id, 'h-4 w-4')}
                    </span>
                    <div className="text-center sm:text-left">
                      <div className="font-display text-base font-bold leading-none tracking-wider text-white sm:text-2xl">
                        {node.label}
                      </div>
                      <div className="mt-0.5 hidden text-[11px] text-slate-400 sm:block">
                        {node.subtitle}
                      </div>
                    </div>
                  </div>

                  {/* Action Affordance Footer */}
                  <div
                    className={`w-full border-t border-white/10 pt-1 font-mono text-[9px] font-bold tracking-wider sm:pt-1.5 sm:text-[10px] ${
                      isLocked
                        ? 'text-red-300 group-hover:text-emerald-300'
                        : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    <span className="sm:hidden">{isLocked ? 'TAP SHIELD' : 'STANDBY'}</span>
                    <span className="hidden sm:inline">
                      {isLocked
                        ? overclockReady
                          ? 'CLICK · OVERCLOCK SHIELD'
                          : 'CLICK TO SHIELD NODE'
                        : 'STANDBY · CLICK TO SHIELD'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dedicated Bottom Telemetry & Directive Bar (Zero Laser/Orb Overlap) */}
        <div className="relative z-20 flex min-h-[38px] items-center justify-center border-t border-slate-800/85 bg-[#060A13]/94 px-4 py-1.5 text-center">
          {runState.lastCallout && runState.lastBreachDelta !== null && !isSubmitting ? (
            <div
              key={runState.lastVfxNonce}
              data-testid="arena-combat-callout"
              className={`animate-callout-pop flex flex-wrap items-center justify-center gap-2 font-mono text-xs font-bold tracking-wider tabular-nums ${
                runState.lastWasOverclocked
                  ? 'text-amber-300'
                  : runState.lastBreachDelta <= 0
                    ? 'text-emerald-300'
                    : runState.lastBreachDelta >= 14
                      ? 'text-red-300'
                      : 'text-amber-200'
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
            <div
              data-testid="arena-directive-banner"
              className={`font-mono text-[11px] font-semibold tracking-wide ${
                overclockReady ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              {directiveText}
            </div>
          )}
        </div>
      </section>
    );
  },
);
