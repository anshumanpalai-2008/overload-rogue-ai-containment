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
  MasteryRank,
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

/** Computes a deterministic end-of-match Mastery Rank from outcome, final breach, and score. */
export function computeContainmentRank(
  outcome: GameOutcome,
  finalBreach: number,
  score: number,
): { rank: MasteryRank; title: string } {
  if (outcome !== 'win') {
    return { rank: 'F', title: 'Containment Lost' };
  }
  if (finalBreach <= 35 || score >= 3200) {
    return { rank: 'S', title: 'Apex Vault Warden' };
  }
  if (finalBreach <= 60) {
    return { rank: 'A', title: 'Elite Sentinel' };
  }
  if (finalBreach <= 85) {
    return { rank: 'B', title: 'Grid Defender' };
  }
  return { rank: 'C', title: 'Emergency Seal' };
}

/** Creates a fresh 5-wave boss fight state for the selected facility arena. */
export function createInitialBossState(facilityId: FacilityId): BossRunState {
  logFunctionCall('createInitialBossState', { facilityId });
  const arena = FACILITY_ARENA_MAP[facilityId];

  return {
    facilityId,
    wavesRemaining: GAME_RULES.MAX_WAVES,
    breach: clampBreach(arena.startingBreach),
    previousBreach: clampBreach(arena.startingBreach),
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
    overclockCharge: 0,
    overclocksFired: 0,
    surgesIntercepted: 0,
    comboStreak: 0,
    maxComboStreak: 0,
    score: 0,
    lastWasOverclocked: false,
    lastCallout: null,
    lastBreachDelta: null,
    lastVfx: 'idle',
    lastVfxTargetNode: arena.initialTargetNode,
    lastVfxNonce: 0,
    lastModelMetadata: null,
    waveHistory: [],
  };
}

/**
 * Applies a live Rogue Surge Orb interception inside the arena.
 * Builds Overclock charge up to 3 (READY) and awards deterministic tactical score.
 */
export function applySurgeIntercept(state: BossRunState): BossRunState {
  if (state.outcome !== 'ongoing') return state;
  const nextCharge = Math.min(GAME_RULES.OVERCLOCK_MAX_CHARGE, state.overclockCharge + 1);
  return {
    ...state,
    overclockCharge: nextCharge,
    surgesIntercepted: state.surgesIntercepted + 1,
    score: state.score + GAME_RULES.SURGE_INTERCEPT_POINTS,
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
  overclocked?: boolean;
}): { vfxType: ArenaVfxType; calloutLabel: string; stunned: boolean; cleanCounter: boolean } {
  const { actionId, selectedNodeId, lockedTargetNode, breachDelta, empVerdict, overclocked } =
    params;
  const prefix = overclocked ? 'OVERCLOCK ' : '';

  if (actionId === 'shield-node') {
    const matched = selectedNodeId === lockedTargetNode;
    if (matched) {
      return {
        vfxType: 'shield-deflect',
        calloutLabel: `${prefix}SHIELD DEFLECTED · ${REACTOR_NODE_MAP[lockedTargetNode].label}`,
        stunned: false,
        cleanCounter: true,
      };
    }
    return {
      vfxType: 'laser-hit',
      calloutLabel: `NODE EXPOSED · ${REACTOR_NODE_MAP[lockedTargetNode].label} HIT`,
      stunned: false,
      cleanCounter: false,
    };
  }

  if (actionId === 'cryo-vent') {
    return {
      vfxType: 'cryo-blast',
      calloutLabel: `${prefix}CRYO VENT SURGE`,
      stunned: false,
      cleanCounter: true,
    };
  }

  // EMP HACK
  if (empVerdict === 'EMP_STUN' || breachDelta <= -10) {
    return {
      vfxType: 'emp-stun',
      calloutLabel: `${prefix}EMP DIRECT HIT · AI STUNNED`,
      stunned: true,
      cleanCounter: true,
    };
  }
  if (empVerdict === 'BACKFIRE' || breachDelta >= 12) {
    return {
      vfxType: 'emp-backfire',
      calloutLabel: 'EMP BACKFIRE · BREACH SURGE',
      stunned: false,
      cleanCounter: false,
    };
  }
  return {
    vfxType: 'laser-hit',
    calloutLabel: `${prefix}EMP GLANCING PULSE`,
    stunned: false,
    cleanCounter: breachDelta <= 0,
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
    overclocked?: boolean;
  },
): BossRunState {
  const { actionId, selectedNodeId, decision, prometheus, modelMetadata } = params;
  const isOverclocked =
    params.overclocked ?? state.overclockCharge >= GAME_RULES.OVERCLOCK_MAX_CHARGE;

  logFunctionCall('applyWaveOutcome', {
    facilityId: state.facilityId,
    wavesRemaining: state.wavesRemaining,
    actionId,
    selectedNodeId,
    lockedTargetNode: state.lockedTargetNode,
    overclocked: isOverclocked,
    responseModel: modelMetadata.responseModel,
    thinkingLevel: modelMetadata.thinkingLevel,
    breachDelta: prometheus.breach_delta,
    nextTargetNode: prometheus.next_target_node,
  });

  const waveNumber = GAME_RULES.MAX_WAVES - state.wavesRemaining + 1;
  const nextWavesRemaining = Math.max(0, state.wavesRemaining - 1);
  const appliedDelta = isOverclocked
    ? prometheus.breach_delta + GAME_RULES.OVERCLOCK_BONUS_DELTA
    : prometheus.breach_delta;
  const nextBreach = clampBreach(state.breach + appliedDelta);
  const nextCooldowns = tickActionCooldowns(state.cooldowns, actionId);
  const { outcome, reason } = evaluateBossOutcome(nextWavesRemaining, nextBreach);

  const feedback = resolveWaveFeedback({
    actionId,
    selectedNodeId,
    lockedTargetNode: state.lockedTargetNode,
    breachDelta: appliedDelta,
    empVerdict: decision.empVerdict,
    overclocked: isOverclocked,
  });

  const nextCombo = feedback.cleanCounter ? state.comboStreak + 1 : 0;
  const nextMaxCombo = Math.max(state.maxComboStreak, nextCombo);
  const baseWaveScore = feedback.cleanCounter ? 350 : 100;
  const breachBonus = appliedDelta < 0 ? Math.abs(appliedDelta) * 18 : 0;
  const comboBonus = nextCombo > 1 ? (nextCombo - 1) * 120 : 0;
  const overclockBonus = isOverclocked ? 250 : 0;
  const winBonus = outcome === 'win' ? (100 - nextBreach) * 15 : 0;
  const nextScore = state.score + baseWaveScore + breachBonus + comboBonus + overclockBonus + winBonus;

  const entry: WaveLogEntry = {
    waveNumber,
    actionId,
    actionName: DEFENSE_ACTION_MAP[actionId].name,
    targetNode: state.lockedTargetNode,
    selectedNode: selectedNodeId,
    overclocked: isOverclocked,
    appliedBreachDelta: appliedDelta,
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
    previousBreach: state.breach,
    breach: nextBreach,
    lockedTargetNode: prometheus.next_target_node,
    cooldowns: nextCooldowns,
    outcome,
    outcomeReason: reason,
    bossTaunt: prometheus.boss_taunt,
    bossStunned: feedback.stunned,
    overclockCharge: isOverclocked ? 0 : state.overclockCharge,
    overclocksFired: isOverclocked ? state.overclocksFired + 1 : state.overclocksFired,
    comboStreak: nextCombo,
    maxComboStreak: nextMaxCombo,
    score: nextScore,
    lastWasOverclocked: isOverclocked,
    lastCallout: feedback.calloutLabel,
    lastBreachDelta: appliedDelta,
    lastVfx: feedback.vfxType,
    lastVfxTargetNode: state.lockedTargetNode,
    lastVfxNonce: state.lastVfxNonce + 1,
    lastModelMetadata: modelMetadata,
    waveHistory: [entry, ...state.waveHistory],
  };
}
