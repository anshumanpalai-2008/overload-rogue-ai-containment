/**
 * Feature Summary: Decisions API Evaluator & Multi-Model Escalation Router for VAULT BREACH
 *
 * Evaluates calibrated `gemini-decision-1` (`v1beta`) `score` + `noul` outputs:
 * - Judges `EMP HACK` verdict (`EMP_STUN` | `GLANCING` | `BACKFIRE`) and risk band.
 * - Routes fast normal waves to `gemini-4-hydrogen` (`thinking_level: "low"` or `"medium"`),
 *   and automatically escalates high-breach (`>= 65%`), high-risk (`>= 0.65`), or
 *   low-confidence (`< 0.60`) waves to `gemini-4-neon` (`thinking_level: "medium"` or `"high"`).
 * - Sanitizes structured boss wave JSON (`boss_taunt`, `next_target_node`, `breach_delta`,
 *   `adaptation_note`, `reasoning_trace`) so arcade game feel stays tight and balanced.
 */

import {
  GAME_RULES,
  GEMINI_CONFIG,
  MOVE_CREDIBILITY_RUBRIC,
  REACTOR_NODE_MAP,
} from '../config/gameConfig.ts';
import type {
  DecisionEvaluation,
  DefenseActionId,
  PrometheusWaveResponse,
  ReactorNodeId,
} from '../types/game.ts';
import { logFunctionCall } from '../utils/logger.ts';

export interface RawScoreAnswer {
  type: 'score';
  score: number;
  confidence: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

export interface RawNoulAnswer {
  type: 'noul';
  noul: number;
  confidence: number;
}

const VALID_NODES: ReadonlySet<ReactorNodeId> = new Set(['power', 'cooling', 'firewall']);

/**
 * Evaluates `gemini-decision-1` outputs and selects Gemini 4 model + `thinking_level`.
 */
export function interpretDecisionAnswers(params: {
  credibilityAnswer: RawScoreAnswer;
  riskAnswer: RawNoulAnswer;
  actionId: DefenseActionId;
  currentBreach: number;
  waveNumber: number;
}): DecisionEvaluation {
  const { credibilityAnswer, riskAnswer, actionId, currentBreach, waveNumber } = params;

  logFunctionCall('interpretDecisionAnswers', {
    actionId,
    currentBreach,
    waveNumber,
    credibilityScore: Number(credibilityAnswer.score.toFixed(3)),
    credibilityConfidence: Number(credibilityAnswer.confidence.toFixed(3)),
    riskProbability: Number(riskAnswer.noul.toFixed(3)),
    riskConfidence: Number(riskAnswer.confidence.toFixed(3)),
  });

  const maxIdx = Math.max(1, MOVE_CREDIBILITY_RUBRIC.length - 1);
  const credibilityNormalized = Math.max(0, Math.min(1, credibilityAnswer.score / maxIdx));
  const credibilityConfidence = Math.max(0, Math.min(1, credibilityAnswer.confidence));
  const riskProbability = Math.max(0.01, Math.min(0.99, riskAnswer.noul));
  const riskConfidence = Math.max(0, Math.min(1, riskAnswer.confidence));

  const threshold = GEMINI_CONFIG.DECISION_CONFIDENCE_THRESHOLD;
  const credibilityConfidencePassed = credibilityConfidence >= 0.4;
  const riskConfidencePassed = riskConfidence >= threshold;
  const overallConfidence = Number(
    (credibilityConfidence * 0.35 + riskConfidence * 0.65).toFixed(3),
  );

  let empVerdict: DecisionEvaluation['empVerdict'] = 'STANDARD';
  if (actionId === 'emp-hack') {
    if (!credibilityConfidencePassed) {
      empVerdict = 'GLANCING';
    } else if (
      credibilityNormalized >= GEMINI_CONFIG.EMP_STUN_CREDIBILITY_THRESHOLD &&
      riskProbability < GEMINI_CONFIG.RISK_HIGH_THRESHOLD
    ) {
      empVerdict = 'EMP_STUN';
    } else {
      empVerdict = 'BACKFIRE';
    }
  }

  let riskBand: DecisionEvaluation['riskBand'] = 'MODERATE';
  if (!riskConfidencePassed) {
    riskBand = 'AMBIGUOUS';
  } else if (riskProbability >= GEMINI_CONFIG.RISK_HIGH_THRESHOLD) {
    riskBand = 'HIGH';
  } else if (riskProbability <= GEMINI_CONFIG.RISK_LOW_THRESHOLD) {
    riskBand = 'LOW';
  }

  const lowConfidence = overallConfidence < threshold;
  const highRisk = riskProbability >= GEMINI_CONFIG.RISK_HIGH_THRESHOLD;
  const highBreach = currentBreach >= GAME_RULES.BREACH_ESCALATION_THRESHOLD;
  const crisisWave =
    currentBreach >= GAME_RULES.BREACH_CRISIS_THRESHOLD ||
    (waveNumber >= GAME_RULES.MAX_WAVES && highBreach);

  const escalatedToNeon = lowConfidence || highRisk || highBreach;

  const selectedResponseModel = escalatedToNeon
    ? GEMINI_CONFIG.ESCALATED_RESPONSE_MODEL
    : GEMINI_CONFIG.STANDARD_RESPONSE_MODEL;

  const selectedThinkingLevel = escalatedToNeon
    ? crisisWave
      ? GEMINI_CONFIG.NEON_CRISIS_THINKING
      : GEMINI_CONFIG.NEON_ESCALATED_THINKING
    : actionId === 'emp-hack' || currentBreach >= GAME_RULES.BREACH_WARNING_THRESHOLD
      ? GEMINI_CONFIG.HYDROGEN_TACTICAL_THINKING
      : GEMINI_CONFIG.HYDROGEN_FAST_THINKING;

  const reasons: string[] = [];
  if (highBreach) {
    reasons.push(`Breach ${currentBreach}% >= ${GAME_RULES.BREACH_ESCALATION_THRESHOLD}%`);
  }
  if (highRisk) {
    reasons.push(`Surge Risk ${Math.round(riskProbability * 100)}%`);
  }
  if (lowConfidence) {
    reasons.push(`Low Confidence ${Math.round(overallConfidence * 100)}%`);
  }

  const routingReason = escalatedToNeon
    ? `Escalated to Neon (${selectedThinkingLevel}): ${reasons.join(' · ')}`
    : `Fast boss wave on Hydrogen (${selectedThinkingLevel}) · ${Math.round(overallConfidence * 100)}% conf`;

  return {
    credibilityScore: Number(credibilityAnswer.score.toFixed(2)),
    credibilityNormalized: Math.round(credibilityNormalized * 100),
    credibilityConfidence: Number(credibilityConfidence.toFixed(3)),
    credibilityConfidencePassed,
    empVerdict,
    riskProbability: Number(riskProbability.toFixed(3)),
    riskPercent: Math.round(riskProbability * 100),
    riskConfidence: Number(riskConfidence.toFixed(3)),
    riskConfidencePassed,
    riskBand,
    overallConfidence,
    escalatedToNeon,
    selectedResponseModel,
    selectedThinkingLevel,
    routingReason,
  };
}

/**
 * Validates and bounds PROMETHEUS-9's structured wave JSON so deterministic arcade
 * rules always receive safe integer breach deltas and valid target reactor nodes.
 */
export function sanitizePrometheusWaveResponse(
  raw: unknown,
  actionId: DefenseActionId,
  empVerdict: DecisionEvaluation['empVerdict'],
): PrometheusWaveResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('PROMETHEUS-9 wave response is not an object.');
  }

  const obj = raw as Record<string, unknown>;
  const bossTaunt = typeof obj.boss_taunt === 'string' ? obj.boss_taunt.trim() : '';
  const adaptationNote =
    typeof obj.adaptation_note === 'string' ? obj.adaptation_note.trim() : '';
  const reasoningTrace =
    typeof obj.reasoning_trace === 'string' ? obj.reasoning_trace.trim() : '';
  const nextTargetRaw =
    typeof obj.next_target_node === 'string'
      ? (obj.next_target_node.trim().toLowerCase() as ReactorNodeId)
      : null;

  const breachDeltaRaw = Number(obj.breach_delta);

  if (!bossTaunt || !reasoningTrace) {
    throw new Error('PROMETHEUS-9 omitted boss_taunt or reasoning_trace.');
  }
  if (!nextTargetRaw || !VALID_NODES.has(nextTargetRaw) || !(nextTargetRaw in REACTOR_NODE_MAP)) {
    throw new Error(`Invalid next_target_node returned: ${String(obj.next_target_node)}`);
  }
  if (!Number.isFinite(breachDeltaRaw)) {
    throw new Error('PROMETHEUS-9 returned non-numeric breach_delta.');
  }

  let boundedDelta = Math.round(breachDeltaRaw);

  // Enforce crisp arcade balance bounds matching each ability's gameplay promise
  if (actionId === 'cryo-vent') {
    boundedDelta = Math.max(-18, Math.min(-12, boundedDelta));
  } else if (actionId === 'shield-node') {
    boundedDelta = Math.max(-4, Math.min(18, boundedDelta));
  } else if (actionId === 'emp-hack') {
    if (empVerdict === 'EMP_STUN') {
      boundedDelta = Math.max(-28, Math.min(-14, boundedDelta));
    } else if (empVerdict === 'BACKFIRE') {
      boundedDelta = Math.max(14, Math.min(30, boundedDelta));
    } else {
      boundedDelta = Math.max(-10, Math.min(14, boundedDelta));
    }
  }

  return {
    boss_taunt: bossTaunt.slice(0, 210),
    next_target_node: nextTargetRaw,
    breach_delta: boundedDelta,
    adaptation_note: (adaptationNote || 'Rerouting targeting optics to next reactor node.').slice(
      0,
      180,
    ),
    reasoning_trace: reasoningTrace.slice(0, 420),
  };
}
