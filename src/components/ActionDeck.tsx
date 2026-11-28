/**
 * Feature Summary: Interactive 3-Button Arcade Defense Control Deck for VAULT BREACH
 *
 * Tactile combat deck below the interactive boss arena featuring:
 * - Live Projected Impact ranges on every button (automatically boosted when Overclock is ARMED)
 * - Hover/Focus synchronization with `BossArenaCanvas` so players preview Shield domes, Cryo
 *   jets, or EMP Tesla arcs directly inside the live arena before firing
 * - Clean inline Retry Wave error handling with zero mocked fallbacks
 */

import { Flame, RotateCcw, Shield, Snowflake, Zap } from 'lucide-react';
import { DEFENSE_ACTIONS, GAME_RULES, REACTOR_NODE_MAP } from '../config/gameConfig';
import type { BossRunState, DefenseActionId } from '../types/game';

interface ActionDeckProps {
  runState: BossRunState;
  isSubmitting: boolean;
  submittingActionId: DefenseActionId | null;
  errorMessage: string | null;
  canRetry: boolean;
  onHoverAction: (actionId: DefenseActionId | null) => void;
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
  overclockReady: boolean,
): { button: string; icon: string; status: string; impact: string } {
  if (disabled && !isFiring) {
    return {
      button: 'cursor-not-allowed border-slate-800/90 bg-[#0A0F1B]/85 opacity-50',
      icon: 'text-slate-500',
      status: 'text-slate-500',
      impact: 'text-slate-500',
    };
  }

  if (overclockReady && !isFiring) {
    return {
      button:
        'border-amber-400/85 bg-[#1B180E]/95 shadow-[0_0_24px_rgba(245,158,11,0.2)] hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-[#17232E]',
      icon: 'text-amber-300',
      status: 'text-amber-300',
      impact: 'text-cyan-300',
    };
  }

  switch (tone) {
    case 'emerald':
      return {
        button: isFiring
          ? 'border-emerald-400 bg-emerald-950/80'
          : 'border-emerald-500/65 bg-[#0A1E1A]/95 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-[#0F2C25]',
        icon: 'text-emerald-400',
        status: 'text-emerald-300',
        impact: 'text-emerald-200',
      };
    case 'cyan':
      return {
        button: isFiring
          ? 'border-cyan-400 bg-cyan-950/80'
          : 'border-cyan-500/60 bg-[#0A1826]/95 hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-[#0F2436]',
        icon: 'text-cyan-400',
        status: 'text-cyan-300',
        impact: 'text-cyan-200',
      };
    case 'amber':
      return {
        button: isFiring
          ? 'border-amber-400 bg-amber-950/80'
          : 'border-amber-500/60 bg-[#21170C]/95 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-[#2C1F10]',
        icon: 'text-amber-400',
        status: 'text-amber-300',
        impact: 'text-amber-200',
      };
  }
}

export function ActionDeck({
  runState,
  isSubmitting,
  submittingActionId,
  errorMessage,
  canRetry,
  onHoverAction,
  onTriggerAction,
  onRetry,
}: ActionDeckProps) {
  const isEnded = runState.outcome !== 'ongoing';
  const targetLabel = REACTOR_NODE_MAP[runState.lockedTargetNode].label;
  const overclockReady = runState.overclockCharge >= GAME_RULES.OVERCLOCK_MAX_CHARGE;

  return (
    <section
      aria-label="Boss Defense Controls"
      className="mx-auto flex w-full max-w-[1160px] flex-col gap-2"
    >
      {errorMessage && (
        <div
          data-testid="wave-error-banner"
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/60 bg-red-950/85 px-4 py-2 text-xs text-red-100"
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

      {overclockReady && !isEnded && (
        <div
          data-testid="overclock-armed-banner"
          className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/70 bg-[#1B170C]/95 px-4 py-1.5 font-mono text-xs font-bold text-amber-300"
        >
          <span className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>OVERCLOCK SUPER-COUNTER ARMED</span>
          </span>
          <span className="text-cyan-300">NEXT DEFENSE ADDS -6% BONUS BREACH REDUCTION</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {DEFENSE_ACTIONS.map((action) => {
          const cd = runState.cooldowns[action.id];
          const isCooling = cd > 0;
          const isFiring = isSubmitting && submittingActionId === action.id;
          const disabled = isSubmitting || isEnded || isCooling;
          const tone = getToneClasses(action.accentTone, disabled, isFiring, overclockReady);

          const subtitle =
            action.id === 'shield-node'
              ? `Blocks laser directly on ${targetLabel} node`
              : action.shortEffect;

          const projectedImpact = overclockReady
            ? action.overclockImpactRange
            : action.impactRange;

          return (
            <button
              key={action.id}
              type="button"
              data-testid={`action-${action.id}`}
              disabled={disabled}
              onMouseEnter={() => !disabled && onHoverAction(action.id)}
              onMouseLeave={() => onHoverAction(null)}
              onFocus={() => !disabled && onHoverAction(action.id)}
              onBlur={() => onHoverAction(null)}
              onClick={(e) => {
                e.currentTarget.blur();
                onHoverAction(null);
                onTriggerAction(action.id);
              }}
              className={`group flex min-h-[92px] flex-col justify-between rounded-xl border px-4 py-3 text-left transition-all duration-150 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${tone.button}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={tone.icon}>{renderActionIcon(action.id)}</span>
                    <span className="font-display text-xl font-bold tracking-wide text-white whitespace-nowrap">
                      {action.name}
                    </span>
                  </div>
                  <span className="rounded border border-white/15 bg-black/30 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                    {action.hotkey}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-snug text-slate-300">{subtitle}</p>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 font-mono text-[11px] tabular-nums">
                {isFiring ? (
                  <span className="font-semibold text-amber-300">EXECUTING...</span>
                ) : isCooling ? (
                  <span className="font-semibold text-amber-400">RECHARGING ({cd}W)</span>
                ) : (
                  <span className={`font-semibold ${tone.impact}`}>{projectedImpact}</span>
                )}
                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                  {overclockReady && !disabled
                    ? 'OVERCLOCK'
                    : action.cooldownWaves === 0
                      ? 'NO CD'
                      : `CD ${action.cooldownWaves}W`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
