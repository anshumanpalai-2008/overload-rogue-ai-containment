/**
 * Feature Summary: Cinematic Pre-Game Title & 3-Step Visual Briefing for VAULT BREACH
 *
 * Interactive Start Stage showcasing a custom inline SVG Vault Emblem, facility quick-select,
 * 3 scannable visual tactic panels (Watch Laser, Zap Surge Orbs for Overclock, Survive 5 Waves),
 * and a bold `ENTER ARENA` CTA (`data-start="true"`, also triggered by `Enter` or `Space`).
 */

import { Play, X } from 'lucide-react';
import { FACILITY_ARENAS } from '../config/gameConfig';
import type { FacilityId } from '../types/game';

interface HowToPlayModalProps {
  isOpen: boolean;
  hasStarted: boolean;
  selectedFacilityId: FacilityId;
  onSelectFacility: (facilityId: FacilityId) => void;
  onStart: () => void;
}

export function HowToPlayModal({
  isOpen,
  hasStarted,
  selectedFacilityId,
  onSelectFacility,
  onStart,
}: HowToPlayModalProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="how-to-play-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#03060C]/86 p-4"
    >
      <div className="relative w-full max-w-4xl rounded-2xl border border-slate-700/90 bg-[#090F1B]/98 p-6 shadow-2xl sm:p-8">
        {/* Corner Accent Brackets */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path d="M 1 12 L 1 1 L 12 1" fill="none" stroke="#10B981" strokeWidth="0.6" opacity="0.65" />
          <path d="M 88 1 L 99 1 L 99 12" fill="none" stroke="#10B981" strokeWidth="0.6" opacity="0.65" />
          <path d="M 1 88 L 1 99 L 12 99" fill="none" stroke="#EF4444" strokeWidth="0.6" opacity="0.55" />
          <path d="M 88 99 L 99 99 L 99 88" fill="none" stroke="#EF4444" strokeWidth="0.6" opacity="0.55" />
        </svg>

        {/* Top Emblem + Title Lockup */}
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Custom Inline SVG Vault Core Crest */}
            <svg
              viewBox="0 0 64 64"
              className="h-14 w-14 shrink-0"
              aria-hidden="true"
            >
              <polygon
                points="32,4 58,18 58,46 32,60 6,46 6,18"
                fill="#0C1628"
                stroke="#10B981"
                strokeWidth="2.5"
              />
              <circle
                cx="32"
                cy="32"
                r="17"
                fill="#180C14"
                stroke="#EF4444"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <circle cx="32" cy="32" r="8" fill="#EF4444" />
              <circle cx="32" cy="32" r="3" fill="#FFF1F2" />
            </svg>

            <div>
              <h1
                id="how-to-play-title"
                className="font-display text-4xl font-bold leading-none tracking-wider text-white sm:text-5xl"
              >
                VAULT BREACH
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                Outsmart rogue AI <strong className="text-red-400">PROMETHEUS-9</strong> for 5 waves before Core Breach reaches 100%.
              </p>
            </div>
          </div>

          {hasStarted && (
            <button
              type="button"
              data-testid="close-tutorial-btn"
              onClick={onStart}
              aria-label="Close How to Play"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-[#0F1726] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 3 Visual Illustrated Tactical Steps */}
        <div className="relative mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Step 1: Track Red Laser */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1525] p-4">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-slate-800/80 bg-[#060A13]">
              <svg
                viewBox="0 0 210 104"
                className="h-full w-full"
                role="img"
                aria-label="Illustration of PROMETHEUS-9 locking its red targeting laser onto the Power node"
              >
                <circle cx="105" cy="22" r="15" fill="#1C0E16" stroke="#EF4444" strokeWidth="2.2" />
                <circle cx="105" cy="22" r="6" fill="#EF4444" />
                <circle cx="105" cy="22" r="2.2" fill="#FFF1F2" />
                <line
                  x1="105"
                  y1="35"
                  x2="44"
                  y2="74"
                  stroke="#EF4444"
                  strokeWidth="3.5"
                  strokeDasharray="6 4"
                />
                <circle cx="44" cy="80" r="14" fill="#2A1118" stroke="#EF4444" strokeWidth="2.2" />
                <text x="44" y="83" textAnchor="middle" fill="#FCA5A5" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                  PWR
                </text>
                <circle cx="105" cy="80" r="12" fill="#0E1726" stroke="#334155" strokeWidth="1.5" />
                <text x="105" y="83" textAnchor="middle" fill="#94A3B8" fontSize="7" fontFamily="monospace">
                  COOL
                </text>
                <circle cx="166" cy="80" r="12" fill="#0E1726" stroke="#334155" strokeWidth="1.5" />
                <text x="166" y="83" textAnchor="middle" fill="#94A3B8" fontSize="7" fontFamily="monospace">
                  WALL
                </text>
              </svg>
            </div>
            <div className="font-mono text-xs font-bold text-red-400">01. WATCH THE RED LASER</div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Each wave, PROMETHEUS-9 aims at <strong className="text-white">POWER</strong>,{' '}
              <strong className="text-white">COOLING</strong>, or{' '}
              <strong className="text-white">FIREWALL</strong>. Click the red node directly to shield it, or choose a deck move.
            </p>
          </div>

          {/* Step 2: Zap Orbs & Charge Overclock */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1525] p-4">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-slate-800/80 bg-[#060A13]">
              <svg
                viewBox="0 0 210 104"
                className="h-full w-full"
                role="img"
                aria-label="Illustration of zapping crimson surge orbs along the laser beam to fill the 3-segment Overclock meter"
              >
                <line x1="34" y1="22" x2="104" y2="74" stroke="#EF4444" strokeWidth="2.5" opacity="0.55" />
                {/* Targetable Surge Orb */}
                <circle cx="69" cy="48" r="15" fill="none" stroke="#FBBF24" strokeWidth="1.5" strokeDasharray="4 3" />
                <circle cx="69" cy="48" r="7" fill="#F59E0B" />
                <circle cx="69" cy="48" r="3" fill="#FFFBEB" />
                <text x="69" y="86" textAnchor="middle" fill="#FCD34D" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                  CLICK / SPACE
                </text>
                {/* Overclock 3/3 Meter */}
                <rect x="122" y="34" width="18" height="12" rx="2" fill="#F59E0B" />
                <rect x="144" y="34" width="18" height="12" rx="2" fill="#F59E0B" />
                <rect x="166" y="34" width="18" height="12" rx="2" fill="#22D3EE" />
                <text x="153" y="62" textAnchor="middle" fill="#67E8F9" fontSize="8" fontFamily="monospace" fontWeight="bold">
                  OVERCLOCK
                </text>
                <text x="153" y="74" textAnchor="middle" fill="#A7F3D0" fontSize="7.5" fontFamily="monospace">
                  -6% BONUS
                </text>
              </svg>
            </div>
            <div className="font-mono text-xs font-bold text-amber-400">02. ZAP ORBS TO OVERCLOCK</div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Click red <strong className="text-white">Surge Orbs</strong> traveling down the laser (or tap{' '}
              <strong className="text-white">Space</strong>). Zap 3 orbs to supercharge your next defense with a{' '}
              <strong className="text-emerald-300">-6% Breach</strong> bonus.
            </p>
          </div>

          {/* Step 3: Pick Your Counter & Hold 5 Waves */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1525] p-4">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-slate-800/80 bg-[#060A13]">
              <svg
                viewBox="0 0 210 104"
                className="h-full w-full"
                role="img"
                aria-label="Illustration of Shield, Cryo Vent, and EMP Hack defense options keeping Core Breach below 100 percent for 5 waves"
              >
                <path d="M26 56 A20 20 0 0 1 66 56" fill="rgba(16,185,129,0.2)" stroke="#10B981" strokeWidth="2.5" />
                <text x="46" y="70" textAnchor="middle" fill="#6EE7B7" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                  SHIELD
                </text>
                <circle cx="105" cy="44" r="13" fill="rgba(34,211,238,0.18)" stroke="#22D3EE" strokeWidth="2" />
                <text x="105" y="47" textAnchor="middle" fill="#67E8F9" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                  -15%
                </text>
                <text x="105" y="70" textAnchor="middle" fill="#67E8F9" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                  CRYO
                </text>
                <polyline points="154,58 166,42 157,40 170,22" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinejoin="round" />
                <text x="162" y="70" textAnchor="middle" fill="#FCD34D" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                  EMP
                </text>
                {/* Safe Breach Bar */}
                <rect x="26" y="82" width="158" height="10" rx="2" fill="#111A2B" stroke="#334155" strokeWidth="1.2" />
                <rect x="28" y="84" width="90" height="6" rx="1" fill="#10B981" />
                <line x1="178" y1="78" x2="178" y2="96" stroke="#EF4444" strokeWidth="2" />
              </svg>
            </div>
            <div className="font-mono text-xs font-bold text-emerald-400">03. SURVIVE 5 WAVES</div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Hover any button to <strong className="text-white">preview its effect</strong> live in the arena. Keep Core Breach under{' '}
              <strong className="text-white">100%</strong> for 5 waves to earn Rank S.
            </p>
          </div>
        </div>

        {/* Facility Battleground Quick-Select */}
        {!hasStarted && (
          <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#070C16] px-4 py-3">
            <span className="font-mono text-xs font-semibold text-slate-400">
              SELECT BATTLEGROUND
            </span>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose Starting Facility">
              {FACILITY_ARENAS.map((arena) => {
                const active = arena.id === selectedFacilityId;
                return (
                  <button
                    key={arena.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectFacility(arena.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                      active
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-[#0D1422] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {arena.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer CTA + Single-Line Control Hint */}
        <div className="relative mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-5">
          <p className="font-mono text-xs text-slate-400">
            1 Shield · 2 Cryo · 3 EMP · Space Zap Orb · P Pause
          </p>

          <button
            type="button"
            data-testid="enter-arena-btn"
            data-start="true"
            onClick={onStart}
            className="inline-flex min-h-[46px] items-center gap-2.5 rounded-lg bg-emerald-500 px-7 py-2.5 font-display text-xl font-bold tracking-wider text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{hasStarted ? 'RESUME BATTLE' : 'ENTER ARENA'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
