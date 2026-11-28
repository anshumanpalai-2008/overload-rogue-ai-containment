/**
 * Feature Summary: Visual 3-Step "HOW TO PLAY" Pre-Game Briefing for VAULT BREACH
 *
 * Teaches the entire boss-fight loop in 5 seconds using 3 custom mini tactical SVG
 * illustrations before Wave 1 starts (and reopens anytime via the HUD `?` button):
 * - Step 1: Track PROMETHEUS-9's red laser across POWER, COOLING, and FIREWALL nodes.
 * - Step 2: Click the targeted node (or action button) to Shield, Cryo Vent, or EMP Hack.
 * - Step 3: Keep Core Breach below 100% for 5 waves to lock PROMETHEUS-9 out and win.
 */

import { Play, Shield, X } from 'lucide-react';

interface HowToPlayModalProps {
  isOpen: boolean;
  hasStarted: boolean;
  onStart: () => void;
}

export function HowToPlayModal({ isOpen, hasStarted, onStart }: HowToPlayModalProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="how-to-play-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070E]/88 p-4"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-700/90 bg-[#0A101C] p-6 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs font-semibold tracking-widest text-emerald-400">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>VAULT BREACH · BOSS BRIEFING</span>
            </div>
            <h1
              id="how-to-play-title"
              className="mt-1 font-display text-3xl font-bold tracking-wide text-white sm:text-4xl"
            >
              HOW TO STOP PROMETHEUS-9
            </h1>
          </div>

          {hasStarted && (
            <button
              type="button"
              data-testid="close-tutorial-btn"
              onClick={onStart}
              aria-label="Close How to Play"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#0F1726] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 3 Visual Illustrated Tactical Steps */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Step 1: Track Red Laser */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1524] p-4">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-slate-800/80 bg-[#070B14]">
              <svg
                viewBox="0 0 200 100"
                className="h-full w-full"
                role="img"
                aria-label="Illustration of PROMETHEUS-9 aiming a red targeting laser at the Power reactor node"
              >
                {/* Boss Eye */}
                <circle cx="100" cy="22" r="14" fill="#1E1019" stroke="#EF4444" strokeWidth="2" />
                <circle cx="100" cy="22" r="5" fill="#EF4444" />
                {/* Red Targeting Beam */}
                <line
                  x1="100"
                  y1="34"
                  x2="42"
                  y2="74"
                  stroke="#EF4444"
                  strokeWidth="3"
                  strokeDasharray="5 3"
                />
                {/* 3 Reactor Nodes */}
                <circle cx="42" cy="78" r="13" fill="#2A1118" stroke="#EF4444" strokeWidth="2" />
                <text x="42" y="81" textAnchor="middle" fill="#FCA5A5" fontSize="7" fontFamily="monospace">
                  PWR
                </text>
                <circle cx="100" cy="78" r="12" fill="#0E1726" stroke="#334155" strokeWidth="1.5" />
                <text x="100" y="81" textAnchor="middle" fill="#94A3B8" fontSize="7" fontFamily="monospace">
                  COOL
                </text>
                <circle cx="158" cy="78" r="12" fill="#0E1726" stroke="#334155" strokeWidth="1.5" />
                <text x="158" y="81" textAnchor="middle" fill="#94A3B8" fontSize="7" fontFamily="monospace">
                  WALL
                </text>
              </svg>
            </div>
            <div className="font-mono text-[11px] font-semibold text-red-400">01. WATCH THE LASER</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Each wave, PROMETHEUS-9 locks its crimson beam onto <strong className="text-white">POWER</strong>,{' '}
              <strong className="text-white">COOLING</strong>, or{' '}
              <strong className="text-white">FIREWALL</strong>.
            </p>
          </div>

          {/* Step 2: Counter or Strike */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1524] p-4">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-slate-800/80 bg-[#070B14]">
              <svg
                viewBox="0 0 200 100"
                className="h-full w-full"
                role="img"
                aria-label="Illustration of emerald shield barrier deflecting laser, cryo vent cooling, and EMP bolt striking back"
              >
                {/* Shield Dome */}
                <path
                  d="M24 72 A26 26 0 0 1 76 72"
                  fill="rgba(16,185,129,0.16)"
                  stroke="#10B981"
                  strokeWidth="2.5"
                />
                <text x="50" y="86" textAnchor="middle" fill="#6EE7B7" fontSize="8" fontFamily="monospace">
                  SHIELD
                </text>
                {/* Cryo Wave */}
                <circle cx="104" cy="52" r="14" fill="rgba(6,182,212,0.16)" stroke="#22D3EE" strokeWidth="2" />
                <text x="104" y="55" textAnchor="middle" fill="#67E8F9" fontSize="8" fontFamily="monospace">
                  -15%
                </text>
                <text x="104" y="86" textAnchor="middle" fill="#67E8F9" fontSize="8" fontFamily="monospace">
                  CRYO
                </text>
                {/* EMP Bolt */}
                <polyline
                  points="150,74 162,54 152,52 166,26"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <text x="158" y="86" textAnchor="middle" fill="#FCD34D" fontSize="8" fontFamily="monospace">
                  EMP
                </text>
              </svg>
            </div>
            <div className="font-mono text-[11px] font-semibold text-emerald-400">02. BLOCK OR STRIKE</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Click the targeted node to <strong className="text-white">SHIELD</strong> it, blast{' '}
              <strong className="text-white">CRYO VENT</strong> to drop breach, or gamble an{' '}
              <strong className="text-white">EMP HACK</strong> to stun the AI.
            </p>
          </div>

          {/* Step 3: Survive 5 Waves */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1524] p-4">
            <div className="mb-3 flex h-28 items-center justify-center rounded-lg border border-slate-800/80 bg-[#070B14]">
              <svg
                viewBox="0 0 200 100"
                className="h-full w-full"
                role="img"
                aria-label="Illustration of 5 wave bars and Core Breach meter remaining under 100 percent"
              >
                {/* 5 Wave Pips */}
                <rect x="26" y="24" width="24" height="12" rx="2" fill="#10B981" />
                <rect x="56" y="24" width="24" height="12" rx="2" fill="#10B981" />
                <rect x="86" y="24" width="24" height="12" rx="2" fill="#10B981" />
                <rect x="116" y="24" width="24" height="12" rx="2" fill="#10B981" />
                <rect x="146" y="24" width="24" height="12" rx="2" fill="#F59E0B" />
                <text x="100" y="54" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                  5 WAVES · BREACH &lt; 100%
                </text>
                {/* Safe Breach Bar */}
                <rect x="26" y="66" width="148" height="14" rx="3" fill="#111A2B" stroke="#334155" strokeWidth="1.5" />
                <rect x="28" y="68" width="84" height="10" rx="2" fill="#10B981" />
                <line x1="170" y1="62" x2="170" y2="84" stroke="#EF4444" strokeWidth="2" />
              </svg>
            </div>
            <div className="font-mono text-[11px] font-semibold text-amber-400">03. HOLD 5 WAVES</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Keep <strong className="text-white">Core Breach below 100%</strong> for 5 waves to lock
              PROMETHEUS-9 out and seal the vault.
            </p>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
          <div className="font-mono text-xs text-slate-400">
            Keys: <span className="text-slate-200">[1]</span> Shield ·{' '}
            <span className="text-slate-200">[2]</span> Cryo ·{' '}
            <span className="text-slate-200">[3]</span> EMP · or click any Node
          </div>

          <button
            type="button"
            data-testid="enter-arena-btn"
            onClick={onStart}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 font-display text-lg font-bold tracking-wider text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{hasStarted ? 'RESUME BATTLE' : 'ENTER ARENA'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
