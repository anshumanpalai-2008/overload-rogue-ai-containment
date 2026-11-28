/**
 * Feature Summary: 3-Button Arcade Defense Control Deck for VAULT BREACH
 *
 * Provides three unmistakable, tactile combat controls below the interactive boss arena
 * (complementing direct Reactor Node clicking inside the stage):
 * - `SHIELD NODE` `[1]` — deploys energy barrier on the red-laser targeted node
 * - `CRYO VENT` `[2]` — blasts coolant across the core to drop Breach % by 12–18%
 * - `EMP HACK` `[3]` — high-risk counter-hack judged by `gemini-decision-1` (`v1beta`)
 * Includes clean inline Retry Wave error handling with zero mocked fallbacks.
 */

import { RotateCcw, Shield, Snowflake, Zap } from 'lucide-react';
import { DEFENSE_ACTIONS, REACTOR_NODE_MAP } from '../config/gameConfig';
import type { BossRunState, DefenseActionId } from '../types/game';

interface ActionDeckProps {
  runState: BossRunState;
  isSubmitting: boolean;
  submittingActionId: DefenseActionId | null;
  errorMessage: string | null;
  canRetry: boolean;
  onTriggerAction: (actionId: DefenseActionId) => void;
  onRetry: () => void;
}

function renderActionIcon(actionId: DefenseActionId) {
  switch (actionId) {
    case 'shield-node':
      return <Shield className="h-5 w-5" aria-hidden="true" />;
    case 'cryo-vent':
      return <Snowflake className="h-5 w-5" aria-hidden="true" />;
    case 'emp-hack':
      return <Zap className="h-5 w-5" aria-hidden="true" />;
  }
}

function getToneClasses(
  tone: 'emerald' | 'cyan' | 'amber',
  disabled: boolean,
  isFiring: boolean,
): { button: string; icon: string; status: string } {
  if (disabled && !isFiring) {
    return {
      button: 'cursor-not-allowed border-slate-800/90 bg-[#0B101C]/80 opacity-50',
      icon: 'text-slate-500',
      status: 'text-slate-500',
    };
  }

  switch (tone) {
    case 'emerald':
      return {
        button: isFiring
          ? 'border-emerald-400 bg-emerald-950/75'
          : 'border-emerald-500/60 bg-[#0B1E1B]/95 hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-[#102B25]',
        icon: 'text-emerald-400',
        status: 'text-emerald-300',
      };
    case 'cyan':
      return {
        button: isFiring
          ? 'border-cyan-400 bg-cyan-950/75'
          : 'border-cyan-500/55 bg-[#0B1926]/95 hover:-translate-y-0.5 hover:border-cyan-400 hover:bg-[#102334]',
        icon: 'text-cyan-400',
        status: 'text-cyan-300',
      };
    case 'amber':
      return {
        button: isFiring
          ? 'border-amber-400 bg-amber-950/75'
          : 'border-amber-500/60 bg-[#21180E]/95 hover:-translate-y-0.5 hover:border-amber-400 hover:bg-[#2C2012]',
        icon: 'text-amber-400',
        status: 'text-amber-300',
      };
  }
}

export function ActionDeck({
  runState,
  isSubmitting,
  submittingActionId,
  errorMessage,
  canRetry,
  onTriggerAction,
  onRetry,
}: ActionDeckProps) {
  const isEnded = runState.outcome !== 'ongoing';
  const targetLabel = REACTOR_NODE_MAP[runState.lockedTargetNode].label;

  return (
    <section
      aria-label="Boss Defense Controls"
      className="mx-auto flex w-full max-w-4xl flex-col gap-2.5"
    >
      {errorMessage && (
        <div
          data-testid="wave-error-banner"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/60 bg-red-950/80 px-4 py-2 text-xs text-red-100"
        >
          <span>{errorMessage}</span>
          {canRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded bg-red-500 px-3 py-1 font-semibold text-white transition-colors hover:bg-red-400 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Wave</span>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {DEFENSE_ACTIONS.map((action) => {
          const cd = runState.cooldowns[action.id];
          const isCooling = cd > 0;
          const isFiring = isSubmitting && submittingActionId === action.id;
          const disabled = isSubmitting || isEnded || isCooling;
          const tone = getToneClasses(action.accentTone, disabled, isFiring);

          const subtitle =
            action.id === 'shield-node'
              ? `Deflects red laser on ${targetLabel} node`
              : action.shortEffect;

          return (
            <button
              key={action.id}
              type="button"
              data-testid={`action-${action.id}`}
              disabled={disabled}
              onClick={() => onTriggerAction(action.id)}
              className={`flex min-h-[84px] flex-col justify-between rounded-xl border px-4 py-3 text-left transition-all duration-150 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${tone.button}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={tone.icon}>{renderActionIcon(action.id)}</span>
                    <span className="font-display text-xl font-bold tracking-wide text-white whitespace-nowrap">
                      {action.name}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    [{action.hotkey}]
                  </span>
                </div>
                <p className="mt-1 text-xs leading-snug text-slate-300">{subtitle}</p>
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[11px] tabular-nums">
                {isFiring ? (
                  <span className="font-semibold text-amber-300">EXECUTING...</span>
                ) : isCooling ? (
                  <span className="font-semibold text-amber-400">RECHARGING {cd}W</span>
                ) : (
                  <span className={`font-semibold ${tone.status}`}>READY</span>
                )}
                <span className="text-slate-500">
                  {action.cooldownWaves === 0 ? 'ALWAYS READY' : `CD ${action.cooldownWaves}W`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
