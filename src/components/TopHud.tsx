/**
 * Feature Summary: World-Matched Arcade Command HUD for VAULT BREACH
 *
 * Compact perimeter command strip with zero generic SaaS chrome:
 * - Custom inline SVG Vault Core mark + 3 Facility Arena selectors
 * - Wave progress pips (`1/5`–`5/5`), big Core Breach Gauge (`0%–100%`) with delayed
 *   trailing ghost bar & 65% Overdrive threshold notch, plus live Score & Streak
 * - Square tactile icon buttons (`?`, Pause `[P]`, Sound `[M]`, Restart `[R]`, `AI ENGINE`)
 */

import { useEffect, useState } from 'react';
import { Cpu, HelpCircle, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { FACILITY_ARENAS, GAME_RULES } from '../config/gameConfig';
import type { BossRunState, FacilityId } from '../types/game';

interface TopHudProps {
  runState: BossRunState;
  isSubmitting: boolean;
  isMuted: boolean;
  isEngineOpen: boolean;
  onSelectFacility: (facilityId: FacilityId) => void;
  onOpenTutorial: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onToggleEngine: () => void;
}

export function TopHud({
  runState,
  isSubmitting,
  isMuted,
  isEngineOpen,
  onSelectFacility,
  onOpenTutorial,
  onTogglePause,
  onToggleMute,
  onRestart,
  onToggleEngine,
}: TopHudProps) {
  const [ghostBreach, setGhostBreach] = useState(runState.breach);

  // Delayed trailing ghost bar on Core Breach Gauge so surges and cryo drops pop visually
  useEffect(() => {
    const timer = setTimeout(() => {
      setGhostBreach(runState.breach);
    }, 460);
    return () => clearTimeout(timer);
  }, [runState.breach]);

  const currentWave =
    runState.outcome === 'ongoing'
      ? Math.min(GAME_RULES.MAX_WAVES, GAME_RULES.MAX_WAVES - runState.wavesRemaining + 1)
      : GAME_RULES.MAX_WAVES - runState.wavesRemaining;

  const isCritical = runState.breach >= GAME_RULES.BREACH_ESCALATION_THRESHOLD;
  const isWarning = runState.breach >= GAME_RULES.BREACH_WARNING_THRESHOLD;
  const phaseLabel = isCritical ? 'OVERDRIVE' : isWarning ? 'WARN' : 'SAFE';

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
      className="relative z-20 border-b border-slate-800/90 bg-[#060A13]/96"
    >
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2.5 px-4 py-2 sm:px-6 xl:flex-nowrap xl:gap-3">
        {/* Zone 1: Custom SVG Brand Lockup + Facility Selector */}
        <div className="flex flex-wrap items-center gap-2.5 xl:flex-nowrap">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <svg viewBox="0 0 28 28" className="h-6 w-6 shrink-0" aria-hidden="true">
              <polygon
                points="14,2 25,8 25,20 14,26 3,20 3,8"
                fill="#0C1728"
                stroke="#10B981"
                strokeWidth="2"
              />
              <circle cx="14" cy="14" r="5" fill={isCritical ? '#EF4444' : '#10B981'} />
              <circle cx="14" cy="14" r="2" fill="#F8FAFC" />
            </svg>
            <span className="font-display text-xl font-bold tracking-wider text-white xl:text-2xl">
              VAULT BREACH
            </span>
          </div>

          <div
            role="group"
            aria-label="Select Facility Arena"
            className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-[#0B111E] p-0.5"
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
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectFacility(arena.id);
                  }}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 disabled:opacity-50 xl:px-2.5 xl:text-xs ${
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

        {/* Zone 2: Wave Pips + Big Animated Core Breach Gauge (with Ghost Trail) + Score */}
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums xl:flex-nowrap">
          {/* Wave Readout */}
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400">WAVE</span>
            <span data-testid="hud-wave-counter" className="text-sm font-bold text-white">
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
                    className={`h-2.5 w-2.5 rounded-[2px] border transition-colors ${
                      completed
                        ? 'border-emerald-300 bg-emerald-400'
                        : active
                          ? 'border-amber-300 bg-amber-400'
                          : 'border-slate-700 bg-transparent'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <span className="hidden text-slate-700 sm:inline" aria-hidden="true">
            |
          </span>

          {/* Big Core Breach Progress Gauge with Delayed Trailing Ghost Bar */}
          <div
            className="flex items-center gap-2 whitespace-nowrap"
            role="meter"
            aria-label="Core Breach Progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={runState.breach}
          >
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400">
                BREACH
              </span>
              <span className={`mt-0.5 text-[9px] font-bold tracking-widest ${breachTextClass}`}>
                {phaseLabel}
              </span>
            </div>

            <div className="relative h-4 w-32 overflow-hidden rounded-sm border border-slate-700/90 bg-[#0A101C] sm:w-36 xl:w-40">
              {/* Delayed Ghost Bar */}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-white/30 transition-all duration-500 ease-out"
                style={{ width: `${Math.max(ghostBreach, runState.breach)}%` }}
              />
              {/* Active Breach Fill */}
              <div
                className={`relative h-full transition-all duration-300 ease-out ${gaugeFillClass}`}
                style={{ width: `${runState.breach}%` }}
              />
              {/* 65% Overdrive Escalation Notch */}
              <div
                aria-hidden="true"
                title="65% Overdrive Escalation Threshold"
                className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-red-300/75"
                style={{ left: `${GAME_RULES.BREACH_ESCALATION_THRESHOLD}%` }}
              />
            </div>

            <span
              data-testid="hud-breach-value"
              className={`min-w-[42px] text-right text-lg font-bold leading-none ${breachTextClass}`}
            >
              {runState.breach}%
            </span>
          </div>

          <span className="hidden text-slate-700 lg:inline" aria-hidden="true">
            |
          </span>

          {/* Live Score & Streak */}
          <div className="hidden items-center gap-1.5 whitespace-nowrap lg:flex">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400">SCORE</span>
            <span
              data-testid="hud-score-value"
              className="min-w-[44px] text-sm font-bold text-cyan-300"
            >
              {runState.score.toLocaleString()}
            </span>
            {runState.comboStreak > 1 && (
              <span className="text-xs font-bold text-amber-300">x{runState.comboStreak}</span>
            )}
          </div>
        </div>

        {/* Zone 3: Utility Controls (?, Pause, Sound, Restart, AI ENGINE) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="open-tutorial-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenTutorial();
            }}
            aria-label="How to Play"
            title="How to Play"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700/80 bg-[#0C121F] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="pause-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pause Game (P)"
            title="Pause (P)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700/80 bg-[#0C121F] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="audio-mute-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Unmute sound effects (M)' : 'Mute sound effects (M)'}
            title={isMuted ? 'Unmute SFX (M)' : 'Mute SFX (M)'}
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
            tabIndex={-1}
            data-testid="restart-btn"
            disabled={isSubmitting}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="Restart Match (R)"
            title="Restart Match (R)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700/80 bg-[#0C121F] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="ai-engine-toggle"
            aria-expanded={isEngineOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleEngine();
            }}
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
