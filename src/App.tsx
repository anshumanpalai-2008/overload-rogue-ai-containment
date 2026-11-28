/**
 * Feature Summary: Main Application Orchestrator for VAULT BREACH
 *
 * Interactive 5-wave sci-fi arcade-strategy boss fight against rogue AI PROMETHEUS-9:
 * - Pre-game 3-step illustrated "HOW TO PLAY" briefing (`ENTER ARENA`, reopenable via `?`)
 * - Full-viewport Facility backdrop + Canvas/SVG Boss Arena (`BossArenaCanvas`) with direct
 *   clickable Reactor Nodes (`POWER`, `COOLING`, `FIREWALL`) and 3 bottom defense controls
 * - Real server-side `/api/turn` orchestration (`gemini-decision-1` -> `gemini-4-hydrogen` /
 *   `gemini-4-neon`) with deterministic state updates, retry handling, Web Audio SFX, and
 *   collapsible `AI ENGINE` telemetry drawer.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionDeck } from './components/ActionDeck';
import { AiEngineDrawer } from './components/AiEngineDrawer';
import { BossArenaCanvas } from './components/BossArenaCanvas';
import { HowToPlayModal } from './components/HowToPlayModal';
import { OutcomeModal } from './components/OutcomeModal';
import { TopHud } from './components/TopHud';
import { DEFENSE_ACTIONS, FACILITY_ARENA_MAP, GAME_RULES } from './config/gameConfig';
import {
  applyWaveOutcome,
  createInitialBossState,
  validateDefenseAction,
} from './game/stateEngine';
import type {
  BossRunState,
  DefenseActionId,
  FacilityId,
  ReactorNodeId,
  WaveApiResponse,
  WaveRequestPayload,
} from './types/game';
import { logFunctionCall, logFunctionError } from './utils/logger';
import { soundFx } from './utils/soundFx';

const ARENA_FALLBACK_GRADIENTS: Record<FacilityId, string> = {
  'orbital-reactor':
    'radial-gradient(circle at 50% 25%, rgba(16, 185, 129, 0.2), rgba(6, 9, 17, 0.96) 72%)',
  'bengaluru-vault':
    'radial-gradient(circle at 50% 25%, rgba(245, 158, 11, 0.18), rgba(6, 9, 17, 0.96) 72%)',
  'deep-sea-lab':
    'radial-gradient(circle at 50% 25%, rgba(6, 182, 212, 0.2), rgba(6, 9, 17, 0.96) 72%)',
};

export function App() {
  const [runState, setRunState] = useState<BossRunState>(() =>
    createInitialBossState('orbital-reactor'),
  );
  const [isTutorialOpen, setIsTutorialOpen] = useState(true);
  const [hasEnteredArena, setHasEnteredArena] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingActionId, setSubmittingActionId] = useState<DefenseActionId | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastAttempt, setLastAttempt] = useState<{
    actionId: DefenseActionId;
    selectedNodeId: ReactorNodeId;
  } | null>(null);
  const [isEngineOpen, setIsEngineOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [failedBackdrops, setFailedBackdrops] = useState<Record<string, boolean>>({});

  const abortRef = useRef<AbortController | null>(null);

  const activeArena = FACILITY_ARENA_MAP[runState.facilityId];
  const showBackdropImage = !failedBackdrops[activeArena.id];

  // Critical alarm heartbeat when Core Breach >= 75% during active play
  useEffect(() => {
    const critical =
      hasEnteredArena &&
      !isTutorialOpen &&
      runState.outcome === 'ongoing' &&
      runState.breach >= 75;
    soundFx.setCriticalAlarm(critical);
    return () => {
      soundFx.setCriticalAlarm(false);
    };
  }, [hasEnteredArena, isTutorialOpen, runState.breach, runState.outcome]);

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
    setErrorMessage(null);
    setLastAttempt(null);
    setRunState(createInitialBossState(facilityId));
  }, []);

  const handleEnterArena = useCallback(() => {
    soundFx.playClick();
    setHasEnteredArena(true);
    setIsTutorialOpen(false);
  }, []);

  const handleOpenTutorial = useCallback(() => {
    soundFx.playClick();
    setIsTutorialOpen(true);
  }, []);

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

  const executeWaveAction = useCallback(
    async (actionId: DefenseActionId, explicitNodeId?: ReactorNodeId) => {
      if (isSubmitting) return;

      const validation = validateDefenseAction(runState, actionId);
      if (!validation.valid) {
        setErrorMessage(validation.reason ?? 'Action unavailable on this wave.');
        return;
      }

      const selectedNodeId = explicitNodeId ?? runState.lockedTargetNode;

      logFunctionCall('App.executeWaveAction', {
        facilityId: runState.facilityId,
        actionId,
        selectedNodeId,
        lockedTargetNode: runState.lockedTargetNode,
        wavesRemaining: runState.wavesRemaining,
      });

      soundFx.playAction(actionId);
      setIsSubmitting(true);
      setSubmittingActionId(actionId);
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
            breachDelta: item.prometheus.breach_delta,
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
          decision: data.decision,
          prometheus: data.prometheus,
          modelMetadata: data.modelMetadata,
        });

        setRunState(nextState);
        setLastAttempt(null);

        if (nextState.outcome === 'win' || nextState.outcome === 'loss') {
          soundFx.playOutcome(nextState.outcome);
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
    [isSubmitting, runState],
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

  // Arcade keyboard shortcuts: [1]-[3] for actions, [Escape] to close overlays
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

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
      }

      if (isTutorialOpen || isEngineOpen || isSubmitting || runState.outcome !== 'ongoing') {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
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
    hasEnteredArena,
    isEngineOpen,
    isSubmitting,
    isTutorialOpen,
    runState.cooldowns,
    runState.outcome,
  ]);

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#060911] text-slate-100">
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
            className="h-full w-full object-cover opacity-30 transition-opacity duration-500"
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
              'radial-gradient(circle at 50% 30%, rgba(6, 9, 17, 0.45) 0%, rgba(6, 9, 17, 0.86) 65%, rgba(6, 9, 17, 0.97) 100%)',
          }}
        />
      </div>

      {/* Minimal Top HUD */}
      <TopHud
        runState={runState}
        isSubmitting={isSubmitting}
        isMuted={isMuted}
        isEngineOpen={isEngineOpen}
        onSelectFacility={handleSelectFacility}
        onOpenTutorial={handleOpenTutorial}
        onToggleMute={handleToggleMute}
        onToggleEngine={handleToggleEngine}
      />

      {/* Full-Viewport Interactive Boss Arena + 3 Bottom Defense Controls */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-center gap-4 px-4 py-4 sm:px-6">
        <BossArenaCanvas
          runState={runState}
          isSubmitting={isSubmitting}
          onClickNode={handleClickReactorNode}
        />

        <ActionDeck
          runState={runState}
          isSubmitting={isSubmitting}
          submittingActionId={submittingActionId}
          errorMessage={errorMessage}
          canRetry={Boolean(lastAttempt)}
          onTriggerAction={(actionId) => void executeWaveAction(actionId)}
          onRetry={handleRetry}
        />
      </main>

      {/* Pre-Game 3-Step Illustrated "HOW TO PLAY" Briefing */}
      <HowToPlayModal
        isOpen={isTutorialOpen}
        hasStarted={hasEnteredArena}
        onStart={handleEnterArena}
      />

      {/* Collapsible Gemini 4 AI Engine Telemetry Drawer */}
      <AiEngineDrawer
        isOpen={isEngineOpen}
        runState={runState}
        onClose={() => setIsEngineOpen(false)}
      />

      {/* Victory / Defeat Match Overlay */}
      <OutcomeModal
        runState={runState}
        onPlayAgain={handlePlayAgain}
        onInspectEngine={() => setIsEngineOpen(true)}
      />
    </div>
  );
}

export default App;
