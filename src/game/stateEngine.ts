/**
 * Feature Summary: Deterministic 5-Wave Arcade State Engine for VAULT BREACH
 *
 * Guarantees strict, rock-solid arcade boss-fight rules:
 * - Clamps Core Breach % strictly to integer [0, 100].
 * - Decrements Waves Remaining from 5 down to 0 each wave.
 * - Tracks per-action cooldowns (`SHIELD NODE`: always ready, `CRYO VENT`: 1W CD, `EMP HACK`: 1W CD).
 * - Resolves VFX type (`shield-deflect`, `cryo-blast`, `emp-stun`, `emp-backfire`, `laser-hit`)
 *   and punchy combat callouts cleanly.
 * - Triggers Loss immediately if `breach >= 100`, Win if `wavesRemaining === 0 && breach < 100`.
 */

import {
  DEFENSE_ACTION_MAP,
  FACILITY_ARENA_MAP,
  GAME_RULES,
  REACTOR_NODE_MAP,
} from '../config/gameConfig';
import type {
  ArenaVfxType,
  BossRunState,
  DecisionEvaluation,
  DefenseActionId,
  FacilityId,
  GameOutcome,
  PrometheusWaveResponse,
  ReactorNodeId,
  WaveLogEntry,
  WaveModelMetadata,
} from '../types/game';
import { logFunctionCall } from '../utils/logger';

/** Clamps Core Breach % strictly to an integer within [0, 100]. */
export function clampBreach(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(GAME_RULES.MIN_BREACH, Math.min(GAME_RULES.MAX_BREACH, Math.round(value)));
}

/**
 * Evaluates Win/Loss survival conditions:
 * - Loss: Core Breach >= 100%
 * - Win: Survived all 5 waves with Core Breach < 100%
 */
export function evaluateBossOutcome(
  wavesRemaining: number,
  breach: number,
): { outcome: GameOutcome; reason: string | null } {
  if (breach >= GAME_RULES.MAX_BREACH) {
    return {
      outcome: 'loss',
      reason: 'Core Breach hit 100%. PROMETHEUS-9 shattered the vault containment seal.',
    };
  }
  if (wavesRemaining <= 0) {
    return {
      outcome: 'win',
      reason: `Locked PROMETHEUS-9 out across all ${GAME_RULES.MAX_WAVES} waves (${breach}% final breach).`,
    };
  }
  return { outcome: 'ongoing', reason: null };
}

/** Creates a fresh 5-wave boss fight state for the selected facility arena. */
export function createInitialBossState(facilityId: FacilityId): BossRunState {
  logFunctionCall('createInitialBossState', { facilityId });
  const arena = FACILITY_ARENA_MAP[facilityId];

  return {
    facilityId,
    wavesRemaining: GAME_RULES.MAX_WAVES,
    breach: clampBreach(arena.startingBreach),
    lockedTargetNode: arena.initialTargetNode,
    cooldowns: {
      'shield-node': 0,
      'cryo-vent': 0,
      'emp-hack': 0,
    },
    outcome: 'ongoing',
    outcomeReason: null,
    bossTaunt: arena.openingTaunt,
    bossStunned: false,
    lastCallout: null,
    lastBreachDelta: null,
    lastVfx: 'idle',
    lastVfxTargetNode: arena.initialTargetNode,
    lastVfxNonce: 0,
    lastModelMetadata: null,
    waveHistory: [],
  };
}

/** Decrements active cooldowns by 1 wave and assigns cooldown of the action just fired. */
export function tickActionCooldowns(
  current: Record<DefenseActionId, number>,
  usedActionId: DefenseActionId,
): Record<DefenseActionId, number> {
  const next: Record<DefenseActionId, number> = {
    'shield-node': Math.max(0, current['shield-node'] - 1),
    'cryo-vent': Math.max(0, current['cryo-vent'] - 1),
    'emp-hack': Math.max(0, current['emp-hack'] - 1),
  };

  next[usedActionId] = DEFENSE_ACTION_MAP[usedActionId].cooldownWaves;
  return next;
}

/** Validates whether a player defense action can be executed on the current wave. */
export function validateDefenseAction(
  state: BossRunState,
  actionId: DefenseActionId,
): { valid: boolean; reason?: string } {
  if (state.outcome !== 'ongoing' || state.wavesRemaining <= 0) {
    return { valid: false, reason: 'This match has ended. Click PLAY AGAIN to fight again.' };
  }

  const cd = state.cooldowns[actionId];
  if (cd > 0) {
    return {
      valid: false,
      reason: `${DEFENSE_ACTION_MAP[actionId].name} is recharging (${cd} wave left).`,
    };
  }

  return { valid: true };
}

/** Derives the kinetic VFX effect and short combat callout for the resolved wave. */
export function resolveWaveFeedback(params: {
  actionId: DefenseActionId;
  selectedNodeId: ReactorNodeId;
  lockedTargetNode: ReactorNodeId;
  breachDelta: number;
  empVerdict: DecisionEvaluation['empVerdict'];
}): { vfxType: ArenaVfxType; calloutLabel: string; stunned: boolean } {
  const { actionId, selectedNodeId, lockedTargetNode, breachDelta, empVerdict } = params;

  if (actionId === 'shield-node') {
    const matched = selectedNodeId === lockedTargetNode;
    if (matched) {
      return {
        vfxType: 'shield-deflect',
        calloutLabel: `SHIELD DEFLECTED · ${REACTOR_NODE_MAP[lockedTargetNode].label}`,
        stunned: false,
      };
    }
    return {
      vfxType: 'laser-hit',
      calloutLabel: `NODE EXPOSED · ${REACTOR_NODE_MAP[lockedTargetNode].label} HIT`,
      stunned: false,
    };
  }

  if (actionId === 'cryo-vent') {
    return {
      vfxType: 'cryo-blast',
      calloutLabel: 'CRYO VENT SURGE',
      stunned: false,
    };
  }

  // EMP HACK
  if (empVerdict === 'EMP_STUN' || breachDelta <= -10) {
    return {
      vfxType: 'emp-stun',
      calloutLabel: 'EMP DIRECT HIT · AI STUNNED',
      stunned: true,
    };
  }
  if (empVerdict === 'BACKFIRE' || breachDelta >= 12) {
    return {
      vfxType: 'emp-backfire',
      calloutLabel: 'EMP BACKFIRE · BREACH SURGE',
      stunned: false,
    };
  }
  return {
    vfxType: 'laser-hit',
    calloutLabel: 'EMP GLANCING PULSE',
    stunned: false,
  };
}

/**
 * Deterministically applies a verified server-side Gemini boss wave response to state.
 */
export function applyWaveOutcome(
  state: BossRunState,
  params: {
    actionId: DefenseActionId;
    selectedNodeId: ReactorNodeId;
    decision: DecisionEvaluation;
    prometheus: PrometheusWaveResponse;
    modelMetadata: WaveModelMetadata;
  },
): BossRunState {
  const { actionId, selectedNodeId, decision, prometheus, modelMetadata } = params;

  logFunctionCall('applyWaveOutcome', {
    facilityId: state.facilityId,
    wavesRemaining: state.wavesRemaining,
    actionId,
    selectedNodeId,
    lockedTargetNode: state.lockedTargetNode,
    responseModel: modelMetadata.responseModel,
    thinkingLevel: modelMetadata.thinkingLevel,
    breachDelta: prometheus.breach_delta,
    nextTargetNode: prometheus.next_target_node,
  });

  const waveNumber = GAME_RULES.MAX_WAVES - state.wavesRemaining + 1;
  const nextWavesRemaining = Math.max(0, state.wavesRemaining - 1);
  const nextBreach = clampBreach(state.breach + prometheus.breach_delta);
  const nextCooldowns = tickActionCooldowns(state.cooldowns, actionId);
  const { outcome, reason } = evaluateBossOutcome(nextWavesRemaining, nextBreach);

  const feedback = resolveWaveFeedback({
    actionId,
    selectedNodeId,
    lockedTargetNode: state.lockedTargetNode,
    breachDelta: prometheus.breach_delta,
    empVerdict: decision.empVerdict,
  });

  const entry: WaveLogEntry = {
    waveNumber,
    actionId,
    actionName: DEFENSE_ACTION_MAP[actionId].name,
    targetNode: state.lockedTargetNode,
    selectedNode: selectedNodeId,
    breachBefore: state.breach,
    breachAfter: nextBreach,
    calloutLabel: feedback.calloutLabel,
    vfxType: feedback.vfxType,
    decision,
    prometheus,
    modelMetadata,
  };

  return {
    ...state,
    wavesRemaining: nextWavesRemaining,
    breach: nextBreach,
    lockedTargetNode: prometheus.next_target_node,
    cooldowns: nextCooldowns,
    outcome,
    outcomeReason: reason,
    bossTaunt: prometheus.boss_taunt,
    bossStunned: feedback.stunned,
    lastCallout: feedback.calloutLabel,
    lastBreachDelta: prometheus.breach_delta,
    lastVfx: feedback.vfxType,
    lastVfxTargetNode: state.lockedTargetNode,
    lastVfxNonce: state.lastVfxNonce + 1,
    lastModelMetadata: modelMetadata,
    waveHistory: [entry, ...state.waveHistory],
  };
}
