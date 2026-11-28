/**
 * Feature Summary: Victory & Defeat Overlay for VAULT BREACH
 *
 * Displayed cleanly when the operator either seals the vault across all 5 waves
 * (< 100% Core Breach) or loses when Core Breach reaches 100%. Offers a compact
 * wave recap, an `AI ENGINE LOG` button, and a one-click `PLAY AGAIN` restart CTA.
 */

import { Cpu, RotateCcw, ShieldAlert, Trophy } from 'lucide-react';
import { FACILITY_ARENA_MAP, GAME_RULES } from '../config/gameConfig';
import type { BossRunState } from '../types/game';

interface OutcomeModalProps {
  runState: BossRunState;
  onPlayAgain: () => void;
  onInspectEngine: () => void;
}

export function OutcomeModal({
  runState,
  onPlayAgain,
  onInspectEngine,
}: OutcomeModalProps) {
  if (runState.outcome === 'ongoing') return null;

  const isWin = runState.outcome === 'win';
  const arena = FACILITY_ARENA_MAP[runState.facilityId];
  const wavesCompleted = GAME_RULES.MAX_WAVES - runState.wavesRemaining;
  const chronologicalWaves = [...runState.waveHistory].reverse();

  return (
    <div
      data-testid="outcome-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-modal-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#04070D]/86 p-4"
    >
      <div
        className={`w-full max-w-lg rounded-2xl border bg-[#0A101B] p-6 shadow-2xl ${
          isWin ? 'border-emerald-500/60' : 'border-red-500/60'
        }`}
      >
        {/* Header */}
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              isWin
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                : 'border-red-500/50 bg-red-500/15 text-red-400'
            }`}
          >
            {isWin ? (
              <Trophy className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0">
            <div className="font-mono text-[11px] font-semibold tracking-widest text-slate-400">
              {arena.name.toUpperCase()} · {arena.code}
            </div>
            <h2
              id="outcome-modal-title"
              className={`mt-0.5 font-display text-3xl font-bold tracking-wider ${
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

        {/* Final Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 font-mono tabular-nums">
          <div className="rounded-lg border border-slate-800 bg-[#0E1624] p-3 text-center">
            <div className="text-[11px] text-slate-400">FINAL BREACH</div>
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

          <div className="rounded-lg border border-slate-800 bg-[#0E1624] p-3 text-center">
            <div className="text-[11px] text-slate-400">WAVES SURVIVED</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {wavesCompleted}/{GAME_RULES.MAX_WAVES}
            </div>
          </div>
        </div>

        {/* Boss Final Transmission */}
        <p className="mt-4 rounded-lg border border-slate-800/90 bg-[#0D1421] px-3.5 py-2.5 text-xs leading-relaxed text-slate-200">
          <span className="mr-1.5 font-mono font-semibold text-red-400">
            PROMETHEUS-9:
          </span>
          “{runState.bossTaunt}”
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
                  <span className="font-semibold text-white">W{w.waveNumber}</span> ·{' '}
                  {w.actionName}
                </span>
                <span className="text-slate-400">
                  {w.prometheus.breach_delta > 0
                    ? `+${w.prometheus.breach_delta}%`
                    : `${w.prometheus.breach_delta}%`}{' '}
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
