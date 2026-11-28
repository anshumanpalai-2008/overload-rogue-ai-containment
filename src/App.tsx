/**
 * Feature Summary: Main Application Orchestrator for VAULT BREACH
 *
 * Interactive 5-wave sci-fi arcade-strategy boss fight against rogue AI PROMETHEUS-9:
 * - Complete Game Shell State Machine (`document.body.dataset.state`: `'title' | 'playing' | 'paused' | 'gameover'`)
 * - Supports `?autostart=1`, `Enter`/`Space` title start, `[Space]` live Surge Orb zap,
 *   `[1]-[3]` defense actions, `[P]`/`[Esc]` pause, `[M]` mute, and `[R]` restart
 * - Real server-side `/api/turn` orchestration (`gemini-decision-1` -> `gemini-4-hydrogen` /
 *   `gemini-4-neon`) with deterministic Overclock Super-Counter bonus, combo scoring, best score
 *   persistence per facility, and collapsible `AI ENGINE` telemetry drawer
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionDeck } from './components/ActionDeck';
import { AiEngineDrawer } from './components/AiEngineDrawer';
import { BossArenaCanvas, type BossArenaHandle } from './components/BossArenaCanvas';
import { HowToPlayModal } from './components/HowToPlayModal';
import { OutcomeModal } from './components/OutcomeModal';
import { PauseModal } from './components/PauseModal';
import { TopHud } from './components/TopHud';
import { DEFENSE_ACTIONS, FACILITY_ARENA_MAP, GAME_RULES } from './config/gameConfig';
import {
  applySurgeIntercept,
  applyWaveOutcome,
  createInitialBossState,
  validateDefenseAction,
} from './game/stateEngine';
import type {
  BossRunState,
  DefenseActionId,
  FacilityId,
  GameShellState,
  ReactorNodeId,
  WaveApiResponse,
  WaveRequestPayload,
} from './types/game';
import { logFunctionCall, logFunctionError } from './utils/logger';
import { soundFx } from './utils/soundFx';

const BEST_SCORE_STORAGE_KEY = 'vault-breach-best-scores-v1';

const ARENA_FALLBACK_GRADIENTS: Record<FacilityId, string> = {
  'orbital-reactor':
    'radial-gradient(circle at 50% 25%, rgba(16, 185, 129, 0.22), rgba(5, 8, 16, 0.97) 72%)',
  'bengaluru-vault':
    'radial-gradient(circle at 50% 25%, rgba(245, 158, 11, 0.2), rgba(5, 8, 16, 0.97) 72%)',
  'deep-sea-lab':
    'radial-gradient(circle at 50% 25%, rgba(6, 182, 212, 0.22), rgba(5, 8, 16, 0.97) 72%)',
};

function readBestScores(): Record<FacilityId, number> {
  const defaults: Record<FacilityId, number> = {
    'orbital-reactor': 0,
    'bengaluru-vault': 0,
    'deep-sea-lab': 0,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<FacilityId, unknown>>;
    return {
      'orbital-reactor': Number(parsed['orbital-reactor']) || 0,
      'bengaluru-vault': Number(parsed['bengaluru-vault']) || 0,
      'deep-sea-lab': Number(parsed['deep-sea-lab']) || 0,
    };
  } catch {
    return defaults;
  }
}

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export function App() {
  const autoStart = shouldAutostart();
  const [runState, setRunState] = useState<BossRunState>(() =>
    createInitialBossState('orbital-reactor'),
  );
  const [isTutorialOpen, setIsTutorialOpen] = useState(!autoStart);
  const [hasEnteredArena, setHasEnteredArena] = useState(autoStart);
  const [isPaused, setIsPaused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingActionId, setSubmittingActionId] = useState<DefenseActionId | null>(null);
  const [hoveredAction, setHoveredAction] = useState<DefenseActionId | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastAttempt, setLastAttempt] = useState<{
    actionId: DefenseActionId;
    selectedNodeId: ReactorNodeId;
  } | null>(null);
  const [isEngineOpen, setIsEngineOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [failedBackdrops, setFailedBackdrops] = useState<Record<string, boolean>>({});
  const [bestScores, setBestScores] = useState<Record<FacilityId, number>>(readBestScores);
  const [isNewBest, setIsNewBest] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const arenaRef = useRef<BossArenaHandle | null>(null);

  const activeArena = FACILITY_ARENA_MAP[runState.facilityId];
  const showBackdropImage = !failedBackdrops[activeArena.id];

  const shellState: GameShellState = !hasEnteredArena
    ? 'title'
    : runState.outcome !== 'ongoing'
      ? 'gameover'
      : isPaused || isTutorialOpen
        ? 'paused'
        : 'playing';

  // Mirror game state machine onto document.body.dataset.state for clean verification & styling
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  // Critical alarm heartbeat when Core Breach >= 75% during active play
  useEffect(() => {
    const critical = shellState === 'playing' && runState.breach >= 75;
    soundFx.setCriticalAlarm(critical);
    return () => {
      soundFx.setCriticalAlarm(false);
    };
  }, [runState.breach, shellState]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      soundFx.setCriticalAlarm(false);
    };
  }, []);

  const resetMatch = useCallback((facilityId: FacilityId) => {
    logFunctionCall('App.resetMatch', { facilityId });
    abortRef.current?.abort();
    abortRef.current = null;
    soundFx.playClick();
    soundFx.setCriticalAlarm(false);
    setIsSubmitting(false);
    setSubmittingActionId(null);
    setHoveredAction(null);
    setIsPaused(false);
    setErrorMessage(null);
    setLastAttempt(null);
    setIsNewBest(false);
    setRunState(createInitialBossState(facilityId));
  }, []);

  const handleEnterArena = useCallback(() => {
    soundFx.playClick();
    setHasEnteredArena(true);
    setIsTutorialOpen(false);
    setIsPaused(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const handleOpenTutorial = useCallback(() => {
    soundFx.playClick();
    setIsPaused(false);
    setIsTutorialOpen(true);
  }, []);

  const handleTogglePause = useCallback(() => {
    if (!hasEnteredArena || runState.outcome !== 'ongoing') return;
    soundFx.playClick();
    setIsTutorialOpen(false);
    setIsPaused((prev) => !prev);
  }, [hasEnteredArena, runState.outcome]);

  const handleSelectFacility = useCallback(
    (facilityId: FacilityId) => {
      if (isSubmitting) return;
      resetMatch(facilityId);
    },
    [isSubmitting, resetMatch],
  );

  const handlePlayAgain = useCallback(() => {
    resetMatch(runState.facilityId);
  }, [resetMatch, runState.facilityId]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundFx.setMuted(next);
      if (!next) soundFx.playClick();
      return next;
    });
  }, []);

  const handleToggleEngine = useCallback(() => {
    soundFx.playClick();
    setIsEngineOpen((prev) => !prev);
  }, []);

  const handleInterceptSurge = useCallback(() => {
    setRunState((prev) => {
      const updated = applySurgeIntercept(prev);
      soundFx.playSurgeIntercept(updated.overclockCharge);
      return updated;
    });
  }, []);

  const executeWaveAction = useCallback(
    async (actionId: DefenseActionId, explicitNodeId?: ReactorNodeId) => {
      if (isSubmitting || shellState !== 'playing') return;

      const validation = validateDefenseAction(runState, actionId);
      if (!validation.valid) {
        setErrorMessage(validation.reason ?? 'Action unavailable on this wave.');
        return;
      }

      const selectedNodeId = explicitNodeId ?? runState.lockedTargetNode;
      const overclocked = runState.overclockCharge >= GAME_RULES.OVERCLOCK_MAX_CHARGE;

      logFunctionCall('App.executeWaveAction', {
        facilityId: runState.facilityId,
        actionId,
        selectedNodeId,
        lockedTargetNode: runState.lockedTargetNode,
        overclocked,
        wavesRemaining: runState.wavesRemaining,
      });

      soundFx.playAction(actionId);
      setIsSubmitting(true);
      setSubmittingActionId(actionId);
      setHoveredAction(null);
      setErrorMessage(null);
      setLastAttempt({ actionId, selectedNodeId });

      const controller = new AbortController();
      abortRef.current = controller;

      const waveNumber = GAME_RULES.MAX_WAVES - runState.wavesRemaining + 1;
      const payload: WaveRequestPayload = {
        facilityId: runState.facilityId,
        waveNumber,
        wavesRemaining: runState.wavesRemaining,
        breach: runState.breach,
        lockedTargetNode: runState.lockedTargetNode,
        selectedNodeId,
        actionId,
        overclocked,
        cooldowns: runState.cooldowns,
        recentHistory: runState.waveHistory
          .slice(0, 3)
          .reverse()
          .map((item) => ({
            waveNumber: item.waveNumber,
            actionId: item.actionId,
            targetNode: item.targetNode,
            bossTaunt: item.prometheus.boss_taunt,
            nextTargetNode: item.prometheus.next_target_node,
            breachDelta: item.appliedBreachDelta,
            adaptationNote: item.prometheus.adaptation_note,
          })),
      };

      try {
        const res = await fetch('/api/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const data = (await res.json().catch(() => null)) as
          | (WaveApiResponse & { error?: string })
          | { error?: string }
          | null;

        if (!res.ok || !data || !('prometheus' in data) || !('decision' in data)) {
          throw new Error(
            (data && 'error' in data && data.error) ||
              `Server error (${res.status}) while resolving wave.`,
          );
        }

        const nextState = applyWaveOutcome(runState, {
          actionId,
          selectedNodeId,
          overclocked,
          decision: data.decision,
          prometheus: data.prometheus,
          modelMetadata: data.modelMetadata,
        });

        setRunState(nextState);
        setLastAttempt(null);

        if (nextState.outcome === 'win' || nextState.outcome === 'loss') {
          soundFx.playOutcome(nextState.outcome);
          const prevBest = bestScores[nextState.facilityId] ?? 0;
          if (nextState.score > prevBest) {
            const updatedBest = { ...bestScores, [nextState.facilityId]: nextState.score };
            setBestScores(updatedBest);
            setIsNewBest(true);
            try {
              window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, JSON.stringify(updatedBest));
            } catch {
              // ignore storage quota failures
            }
          }
        } else {
          soundFx.playWaveImpact(nextState.lastVfx);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        logFunctionError('App.executeWaveAction', err, { actionId, selectedNodeId, waveNumber });
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Lost signal to PROMETHEUS-9. Click Retry Wave to try again.',
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsSubmitting(false);
        setSubmittingActionId(null);
      }
    },
    [bestScores, isSubmitting, runState, shellState],
  );

  // Direct clickable Reactor Node deploys SHIELD NODE directly on that exact node
  const handleClickReactorNode = useCallback(
    (nodeId: ReactorNodeId) => {
      void executeWaveAction('shield-node', nodeId);
    },
    [executeWaveAction],
  );

  const handleRetry = useCallback(() => {
    if (lastAttempt) {
      void executeWaveAction(lastAttempt.actionId, lastAttempt.selectedNodeId);
    }
  }, [executeWaveAction, lastAttempt]);

  // Unified Keyboard Shortcuts: Title Enter/Space, [1]-[3] Defense, [Space] Zap Orb, [P]/[Esc] Pause, [M] Mute, [R] Restart
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Title screen start handshake
      if (!hasEnteredArena && isTutorialOpen && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        handleEnterArena();
        return;
      }

      if (event.key === 'Escape') {
        if (isEngineOpen) {
          event.preventDefault();
          setIsEngineOpen(false);
          return;
        }
        if (isTutorialOpen && hasEnteredArena) {
          event.preventDefault();
          setIsTutorialOpen(false);
          return;
        }
        if (hasEnteredArena && runState.outcome === 'ongoing') {
          event.preventDefault();
          setIsPaused((prev) => !prev);
          return;
        }
      }

      const lower = event.key.toLowerCase();
      if (lower === 'm') {
        event.preventDefault();
        handleToggleMute();
        return;
      }

      if (lower === 'p' && hasEnteredArena && runState.outcome === 'ongoing' && !isEngineOpen) {
        event.preventDefault();
        setIsTutorialOpen(false);
        setIsPaused((prev) => !prev);
        return;
      }

      if (lower === 'r' && hasEnteredArena && !isSubmitting && !isEngineOpen) {
        event.preventDefault();
        resetMatch(runState.facilityId);
        return;
      }

      if (shellState !== 'playing' || isEngineOpen || isSubmitting) {
        return;
      }

      if (event.key === ' ') {
        event.preventDefault();
        arenaRef.current?.zapNearestOrb();
        return;
      }

      const matched = DEFENSE_ACTIONS.find((a) => a.hotkey === event.key);
      if (matched && runState.cooldowns[matched.id] === 0) {
        event.preventDefault();
        void executeWaveAction(matched.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    executeWaveAction,
    handleEnterArena,
    handleToggleMute,
    hasEnteredArena,
    isEngineOpen,
    isSubmitting,
    isTutorialOpen,
    resetMatch,
    runState.cooldowns,
    runState.facilityId,
    runState.outcome,
    shellState,
  ]);

  const isCriticalDanger = shellState === 'playing' && runState.breach >= GAME_RULES.BREACH_ESCALATION_THRESHOLD;

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#050810] text-slate-100">
      {/* Full-Bleed Visual Facility Backdrop + Measured Contrast Scrim */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {showBackdropImage ? (
          <img
            key={activeArena.id}
            src={activeArena.backdropImage}
            alt=""
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedBackdrops((prev) => ({ ...prev, [activeArena.id]: true }))
            }
            className="h-full w-full object-cover opacity-34 transition-opacity duration-500"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{ background: ARENA_FALLBACK_GRADIENTS[activeArena.id] }}
          />
        )}

        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 28%, rgba(5, 8, 16, 0.42) 0%, rgba(5, 8, 16, 0.85) 65%, rgba(5, 8, 16, 0.97) 100%)',
          }}
        />

        {/* Peripheral Crimson Danger Vignette at >= 65% Core Breach */}
        {isCriticalDanger && (
          <div
            className="animate-vignette-pulse absolute inset-0"
            style={{
              boxShadow: 'inset 0 0 110px rgba(239, 68, 68, 0.55)',
            }}
          />
        )}
      </div>

      {/* World-Matched Top Command HUD */}
      <TopHud
        runState={runState}
        isSubmitting={isSubmitting}
        isMuted={isMuted}
        isEngineOpen={isEngineOpen}
        onSelectFacility={handleSelectFacility}
        onOpenTutorial={handleOpenTutorial}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onRestart={handlePlayAgain}
        onToggleEngine={handleToggleEngine}
      />

      {/* Full-Viewport Interactive Boss Arena + 3 Bottom Defense Controls */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center gap-3.5 px-4 py-3.5 sm:px-6">
        <BossArenaCanvas
          ref={arenaRef}
          runState={runState}
          isSubmitting={isSubmitting}
          isInteractive={shellState === 'playing' && !isEngineOpen}
          hoveredAction={hoveredAction}
          onClickNode={handleClickReactorNode}
          onInterceptSurge={handleInterceptSurge}
        />

        <ActionDeck
          runState={runState}
          isSubmitting={isSubmitting}
          submittingActionId={submittingActionId}
          errorMessage={errorMessage}
          canRetry={Boolean(lastAttempt)}
          onHoverAction={setHoveredAction}
          onTriggerAction={(actionId) => void executeWaveAction(actionId)}
          onRetry={handleRetry}
        />
      </main>

      {/* Cinematic Pre-Game Title & 3-Step Visual Briefing */}
      <HowToPlayModal
        isOpen={isTutorialOpen}
        hasStarted={hasEnteredArena}
        selectedFacilityId={runState.facilityId}
        onSelectFacility={handleSelectFacility}
        onStart={handleEnterArena}
      />

      {/* Pause Modal ([P] or [Esc]) */}
      <PauseModal
        isOpen={isPaused && !isTutorialOpen && runState.outcome === 'ongoing'}
        runState={runState}
        isMuted={isMuted}
        onResume={() => setIsPaused(false)}
        onRestart={handlePlayAgain}
        onOpenTutorial={handleOpenTutorial}
        onToggleMute={handleToggleMute}
      />

      {/* Collapsible Gemini 4 AI Engine Telemetry Drawer */}
      <AiEngineDrawer
        isOpen={isEngineOpen}
        runState={runState}
        onClose={() => setIsEngineOpen(false)}
      />

      {/* Victory / Defeat Mastery Overlay */}
      <OutcomeModal
        runState={runState}
        bestScore={bestScores[runState.facilityId] ?? 0}
        isNewBest={isNewBest}
        onPlayAgain={handlePlayAgain}
        onInspectEngine={() => setIsEngineOpen(true)}
      />
    </div>
  );
}

export default App;
