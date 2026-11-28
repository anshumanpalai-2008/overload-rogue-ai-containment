/**
 * Feature Summary: World-Matched Pause Modal for VAULT BREACH
 *
 * Triggered by `[P]`, `[Esc]`, or the HUD Pause button. Freezes Surge Orb spawning
 * and silences the critical alarm loop until resumed, restarted, or briefed.
 */

import { HelpCircle, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { FACILITY_ARENA_MAP, GAME_RULES } from '../config/gameConfig';
import type { BossRunState } from '../types/game';

interface PauseModalProps {
  isOpen: boolean;
  runState: BossRunState;
  isMuted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenTutorial: () => void;
  onToggleMute: () => void;
}

export function PauseModal({
  isOpen,
  runState,
  isMuted,
  onResume,
  onRestart,
  onOpenTutorial,
  onToggleMute,
}: PauseModalProps) {
  if (!isOpen) return null;

  const arena = FACILITY_ARENA_MAP[runState.facilityId];
  const currentWave = Math.min(
    GAME_RULES.MAX_WAVES,
    GAME_RULES.MAX_WAVES - runState.wavesRemaining + 1,
  );

  return (
    <div
      data-testid="pause-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070E]/90 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/90 bg-[#0A101D] p-6 shadow-2xl">
        <div className="font-mono text-xs font-semibold tracking-widest text-amber-400">
          {arena.name.toUpperCase()} · {arena.code}
        </div>
        <h2
          id="pause-modal-title"
          className="mt-1 font-display text-4xl font-bold tracking-wider text-white"
        >
          CONTAINMENT PAUSED
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Surge interception and alarm systems are suspended.
        </p>

        {/* Compact Status Snapshot */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 font-mono tabular-nums">
          <div className="rounded-lg border border-slate-800 bg-[#0D1525] p-2.5 text-center">
            <div className="text-[10px] text-slate-400">WAVE</div>
            <div className="mt-0.5 text-lg font-bold text-white">
              {currentWave}/{GAME_RULES.MAX_WAVES}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0D1525] p-2.5 text-center">
            <div className="text-[10px] text-slate-400">BREACH</div>
            <div
              className={`mt-0.5 text-lg font-bold ${
                runState.breach >= 65
                  ? 'text-red-400'
                  : runState.breach >= 45
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {runState.breach}%
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0D1525] p-2.5 text-center">
            <div className="text-[10px] text-slate-400">SCORE</div>
            <div className="mt-0.5 text-lg font-bold text-cyan-300">
              {runState.score.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="resume-battle-btn"
            onClick={onResume}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 font-display text-lg font-bold tracking-wider text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>RESUME BATTLE</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenTutorial}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0F1727] px-3 py-2 font-mono text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>HOW TO PLAY</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0F1727] px-3 py-2 font-mono text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              )}
              <span>{isMuted ? 'AUDIO OFF' : 'AUDIO ON'}</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="pause-restart-btn"
            onClick={onRestart}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-950/35 px-4 py-2 font-mono text-xs font-semibold text-red-200 transition-colors hover:border-red-400/70 hover:bg-red-950/60 focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>RESTART MATCH</span>
          </button>
        </div>
      </div>
    </div>
  );
}
