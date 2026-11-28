/**
 * Feature Summary: Minimal & Crisp Top Arcade HUD for VAULT BREACH
 *
 * Single horizontal command strip containing:
 * - Brand mark (`VAULT BREACH`) + 3 Facility Arena selectors (resets match cleanly on switch)
 * - Wave counter (`WAVE 1/5` with 5 progress pips)
 * - Big animated Core Breach Progress Gauge (`0%–100%`)
 * - `?` (How to Play), Sound toggle, and single `AI ENGINE` inspector toggle
 */

import { Cpu, HelpCircle, Shield, Volume2, VolumeX } from 'lucide-react';
import { FACILITY_ARENAS, GAME_RULES } from '../config/gameConfig';
import type { BossRunState, FacilityId } from '../types/game';

interface TopHudProps {
  runState: BossRunState;
  isSubmitting: boolean;
  isMuted: boolean;
  isEngineOpen: boolean;
  onSelectFacility: (facilityId: FacilityId) => void;
  onOpenTutorial: () => void;
  onToggleMute: () => void;
  onToggleEngine: () => void;
}

export function TopHud({
  runState,
  isSubmitting,
  isMuted,
  isEngineOpen,
  onSelectFacility,
  onOpenTutorial,
  onToggleMute,
  onToggleEngine,
}: TopHudProps) {
  const currentWave =
    runState.outcome === 'ongoing'
      ? Math.min(GAME_RULES.MAX_WAVES, GAME_RULES.MAX_WAVES - runState.wavesRemaining + 1)
      : GAME_RULES.MAX_WAVES - runState.wavesRemaining;

  const isCritical = runState.breach >= GAME_RULES.BREACH_ESCALATION_THRESHOLD;
  const isWarning = runState.breach >= GAME_RULES.BREACH_WARNING_THRESHOLD;

  const gaugeFillClass = isCritical
    ? 'bg-gradient-to-r from-amber-500 via-red-500 to-rose-400'
    : isWarning
      ? 'bg-gradient-to-r from-emerald-500 via-amber-400 to-amber-300'
      : 'bg-gradient-to-r from-emerald-600 to-emerald-400';

  const breachTextClass = isCritical
    ? 'text-red-400'
    : isWarning
      ? 'text-amber-400'
      : 'text-emerald-400';

  return (
    <header
      aria-label="Vault Breach Command HUD"
      className="relative z-20 border-b border-slate-800/90 bg-[#070B14]/95"
    >
      <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Zone 1: Brand + Facility Selector */}
        <div className="flex flex-wrap items-center gap-3.5">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <Shield className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span className="font-display text-2xl font-bold tracking-wider text-white">
              VAULT BREACH
            </span>
          </div>

          <div
            role="group"
            aria-label="Select Facility Arena"
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0C121F] p-0.5"
          >
            {FACILITY_ARENAS.map((arena) => {
              const active = arena.id === runState.facilityId;
              return (
                <button
                  key={arena.id}
                  type="button"
                  data-testid={`facility-${arena.id}`}
                  disabled={isSubmitting}
                  aria-pressed={active}
                  onClick={() => onSelectFacility(arena.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 disabled:opacity-50 ${
                    active
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {arena.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Zone 2: Wave Counter + Big Animated Core Breach Gauge */}
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400">
              WAVE
            </span>
            <span
              data-testid="hud-wave-counter"
              className="text-sm font-bold text-white"
            >
              {currentWave}/{GAME_RULES.MAX_WAVES}
            </span>
            <div className="hidden items-center gap-1 sm:flex" aria-hidden="true">
              {Array.from({ length: GAME_RULES.MAX_WAVES }).map((_, idx) => {
                const completed = idx < GAME_RULES.MAX_WAVES - runState.wavesRemaining;
                const active =
                  runState.outcome === 'ongoing' &&
                  idx === GAME_RULES.MAX_WAVES - runState.wavesRemaining;
                return (
                  <span
                    key={idx}
                    className={`h-2.5 w-2 rounded-[1px] transition-colors ${
                      completed
                        ? 'bg-emerald-400'
                        : active
                          ? 'bg-amber-400'
                          : 'bg-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <span className="hidden text-slate-700 sm:inline" aria-hidden="true">
            |
          </span>

          {/* Big Animated Breach Progress Gauge */}
          <div
            className="flex items-center gap-2.5 whitespace-nowrap"
            role="meter"
            aria-label="Core Breach Progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={runState.breach}
          >
            <span className="text-[11px] font-semibold tracking-wider text-slate-400">
              BREACH
            </span>
            <div className="relative h-3.5 w-40 overflow-hidden rounded-sm border border-slate-700/80 bg-[#0B111E] sm:w-52">
              <div
                className={`h-full transition-all duration-500 ease-out ${gaugeFillClass}`}
                style={{ width: `${runState.breach}%` }}
              />
              {/* 65% Neon Escalation Threshold Notch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] bg-white/40"
                style={{ left: `${GAME_RULES.BREACH_ESCALATION_THRESHOLD}%` }}
              />
            </div>
            <span
              data-testid="hud-breach-value"
              className={`min-w-[44px] text-right text-base font-bold ${breachTextClass}`}
            >
              {runState.breach}%
            </span>
          </div>
        </div>

        {/* Zone 3: ? Rules, Sound Toggle, AI ENGINE Inspector */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="open-tutorial-btn"
            onClick={onOpenTutorial}
            aria-label="How to Play"
            title="How to Play"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700/80 bg-[#0C121F] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="audio-mute-btn"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={isMuted ? 'Unmute SFX' : 'Mute SFX'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700/80 bg-[#0C121F] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-testid="ai-engine-toggle"
            aria-expanded={isEngineOpen}
            onClick={onToggleEngine}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
              isEngineOpen
                ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700/80 bg-[#0C121F] text-slate-200 hover:border-slate-500 hover:text-white'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            <span>AI ENGINE</span>
          </button>
        </div>
      </div>
    </header>
  );
}
