/**
 * Feature Summary: Automated Unit Tests for VAULT BREACH Deterministic Boss Engine & Router
 *
 * Verifies:
 * 1. Strict 0–100 clamping for Core Breach %.
 * 2. Win/Loss boundary rules (survive 5 waves < 100% to win; >= 100% loses immediately).
 * 3. Action cooldown transitions (`SHIELD NODE`: 0W, `CRYO VENT`: 1W, `EMP HACK`: 1W).
 * 4. Multi-wave deterministic progression via `applyWaveOutcome`.
 * 5. Dynamic Gemini 4 routing (`gemini-4-hydrogen` low/medium -> `gemini-4-neon` medium/high)
 *    and `EMP HACK` verdict classification (`EMP_STUN`, `GLANCING`, `BACKFIRE`).
 * 6. Structured boss wave sanitization & balance enforcement (`CRYO VENT` -18..-12, etc.).
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  interpretDecisionAnswers,
  sanitizePrometheusWaveResponse,
} from './decisionEvaluator';
import {
  applyWaveOutcome,
  clampBreach,
  createInitialBossState,
  evaluateBossOutcome,
  resolveWaveFeedback,
  tickActionCooldowns,
  validateDefenseAction,
} from './stateEngine';
import type { DecisionEvaluation, PrometheusWaveResponse, WaveModelMetadata } from '../types/game';

const MOCK_DECISION: DecisionEvaluation = {
  credibilityScore: 3.4,
  credibilityNormalized: 85,
  credibilityConfidence: 0.88,
  credibilityConfidencePassed: true,
  empVerdict: 'STANDARD',
  riskProbability: 0.18,
  riskPercent: 18,
  riskConfidence: 0.9,
  riskConfidencePassed: true,
  riskBand: 'LOW',
  overallConfidence: 0.88,
  escalatedToNeon: false,
  selectedResponseModel: 'gemini-4-hydrogen',
  selectedThinkingLevel: 'low',
  routingReason: 'Fast boss wave on Hydrogen (low)',
};

const MOCK_META: WaveModelMetadata = {
  decisionModel: 'gemini-decision-1',
  responseModel: 'gemini-4-hydrogen',
  thinkingLevel: 'low',
  escalated: false,
  routingReason: 'Fast boss wave on Hydrogen (low)',
  decisionLatencyMs: 260,
  responseLatencyMs: 1120,
  totalLatencyMs: 1380,
  decisionConfidence: 0.88,
};

test('clampBreach strictly bounds Core Breach % to integer [0, 100]', () => {
  assert.equal(clampBreach(-25), 0);
  assert.equal(clampBreach(142), 100);
  assert.equal(clampBreach(46.7), 47);
  assert.equal(clampBreach(Number.NaN), 0);
});

test('evaluateBossOutcome enforces 5-wave Win (< 100%) and Loss (>= 100%) rules', () => {
  assert.equal(evaluateBossOutcome(0, 99).outcome, 'win');
  assert.equal(evaluateBossOutcome(0, 100).outcome, 'loss');
  assert.equal(evaluateBossOutcome(3, 100).outcome, 'loss');
  assert.equal(evaluateBossOutcome(2, 62).outcome, 'ongoing');
});

test('tickActionCooldowns keeps SHIELD NODE ready and cools CRYO VENT & EMP HACK for 1 wave', () => {
  const afterCryo = tickActionCooldowns(
    { 'shield-node': 0, 'cryo-vent': 0, 'emp-hack': 0 },
    'cryo-vent',
  );
  assert.deepEqual(afterCryo, { 'shield-node': 0, 'cryo-vent': 1, 'emp-hack': 0 });

  const afterShield = tickActionCooldowns(afterCryo, 'shield-node');
  assert.deepEqual(afterShield, { 'shield-node': 0, 'cryo-vent': 0, 'emp-hack': 0 });
});

test('applyWaveOutcome advances 5 waves cleanly and triggers Win below 100% breach', () => {
  let state = createInitialBossState('orbital-reactor');
  assert.equal(state.wavesRemaining, 5);
  assert.equal(state.breach, 20);

  const response: PrometheusWaveResponse = {
    boss_taunt: 'Your barrier barely absorbed the arc—shifting laser to Cooling!',
    next_target_node: 'cooling',
    breach_delta: 5,
    adaptation_note: 'Switching beam vector to Cooling loop.',
    reasoning_trace: 'Operator blocked Power cleanly; redirecting laser pressure to Cooling.',
  };

  for (let i = 0; i < 5; i++) {
    state = applyWaveOutcome(state, {
      actionId: 'shield-node',
      selectedNodeId: state.lockedTargetNode,
      decision: MOCK_DECISION,
      prometheus: response,
      modelMetadata: MOCK_META,
    });
  }

  assert.equal(state.wavesRemaining, 0);
  assert.equal(state.breach, 45);
  assert.equal(state.outcome, 'win');
  assert.equal(state.waveHistory.length, 5);
});

test('validateDefenseAction rejects actions currently on cooldown', () => {
  let state = createInitialBossState('bengaluru-vault');
  state = applyWaveOutcome(state, {
    actionId: 'cryo-vent',
    selectedNodeId: 'cooling',
    decision: MOCK_DECISION,
    prometheus: {
      boss_taunt: 'Liquid nitrogen slows nothing—rerouting to Firewall!',
      next_target_node: 'firewall',
      breach_delta: -15,
      adaptation_note: 'Shifting laser to Firewall.',
      reasoning_trace: 'Cryo flush cooled core; shifting attack vector.',
    },
    modelMetadata: MOCK_META,
  });

  assert.equal(validateDefenseAction(state, 'cryo-vent').valid, false);
  assert.equal(validateDefenseAction(state, 'shield-node').valid, true);
  assert.equal(validateDefenseAction(state, 'emp-hack').valid, true);
});

test('interpretDecisionAnswers routes Hydrogen (low/medium) normally and escalates to Neon (medium/high) on high breach, high risk, or low confidence', () => {
  const fastWave = interpretDecisionAnswers({
    credibilityAnswer: { type: 'score', score: 3.4, confidence: 0.86 },
    riskAnswer: { type: 'noul', noul: 0.2, confidence: 0.84 },
    actionId: 'shield-node',
    currentBreach: 25,
    waveNumber: 1,
  });
  assert.equal(fastWave.selectedResponseModel, 'gemini-4-hydrogen');
  assert.equal(fastWave.selectedThinkingLevel, 'low');
  assert.equal(fastWave.escalatedToNeon, false);

  const empHit = interpretDecisionAnswers({
    credibilityAnswer: { type: 'score', score: 3.3, confidence: 0.82 },
    riskAnswer: { type: 'noul', noul: 0.4, confidence: 0.8 },
    actionId: 'emp-hack',
    currentBreach: 40,
    waveNumber: 2,
  });
  assert.equal(empHit.empVerdict, 'EMP_STUN');
  assert.equal(empHit.selectedResponseModel, 'gemini-4-hydrogen');
  assert.equal(empHit.selectedThinkingLevel, 'medium');

  const empBackfire = interpretDecisionAnswers({
    credibilityAnswer: { type: 'score', score: 1.1, confidence: 0.84 },
    riskAnswer: { type: 'noul', noul: 0.78, confidence: 0.88 },
    actionId: 'emp-hack',
    currentBreach: 50,
    waveNumber: 3,
  });
  assert.equal(empBackfire.empVerdict, 'BACKFIRE');
  assert.equal(empBackfire.selectedResponseModel, 'gemini-4-neon');
  assert.equal(empBackfire.selectedThinkingLevel, 'medium');
  assert.equal(empBackfire.escalatedToNeon, true);

  const crisisWave = interpretDecisionAnswers({
    credibilityAnswer: { type: 'score', score: 3.0, confidence: 0.9 },
    riskAnswer: { type: 'noul', noul: 0.3, confidence: 0.9 },
    actionId: 'cryo-vent',
    currentBreach: 82,
    waveNumber: 4,
  });
  assert.equal(crisisWave.selectedResponseModel, 'gemini-4-neon');
  assert.equal(crisisWave.selectedThinkingLevel, 'high');
});

test('resolveWaveFeedback maps actions & outcomes to crisp VFX and stun flags', () => {
  const shielded = resolveWaveFeedback({
    actionId: 'shield-node',
    selectedNodeId: 'power',
    lockedTargetNode: 'power',
    breachDelta: 4,
    empVerdict: 'STANDARD',
  });
  assert.equal(shielded.vfxType, 'shield-deflect');
  assert.equal(shielded.stunned, false);

  const stunned = resolveWaveFeedback({
    actionId: 'emp-hack',
    selectedNodeId: 'cooling',
    lockedTargetNode: 'cooling',
    breachDelta: -20,
    empVerdict: 'EMP_STUN',
  });
  assert.equal(stunned.vfxType, 'emp-stun');
  assert.equal(stunned.stunned, true);
});

test('sanitizePrometheusWaveResponse enforces per-action breach bounds and valid node targets', () => {
  const cryo = sanitizePrometheusWaveResponse(
    {
      boss_taunt: 'Coolant surge detected!',
      next_target_node: 'FIREWALL',
      breach_delta: -50,
      adaptation_note: 'Shifting optics to Firewall.',
      reasoning_trace: 'Operator vented coolant heavily.',
    },
    'cryo-vent',
    'STANDARD',
  );
  assert.equal(cryo.next_target_node, 'firewall');
  assert.equal(cryo.breach_delta, -18);

  const backfire = sanitizePrometheusWaveResponse(
    {
      boss_taunt: 'Your EMP feeds my core!',
      next_target_node: 'power',
      breach_delta: 80,
      adaptation_note: 'Overdriving Power bus.',
      reasoning_trace: 'Hijacked poorly timed EMP pulse.',
    },
    'emp-hack',
    'BACKFIRE',
  );
  assert.equal(backfire.breach_delta, 30);
});
