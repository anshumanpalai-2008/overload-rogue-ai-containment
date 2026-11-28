/**
 * Feature Summary: Server-Side Gemini Boss Brain for VAULT BREACH
 *
 * Executes real server-side `@google/genai` calls with zero mocked turns:
 * 1. `gemini-decision-1` (`v1beta` via `decisionsAi.decisions.create`) judges move
 *    credibility (`score`) and surge/backfire risk (`noul`) with explicit confidence checks.
 * 2. Dynamic Gemini 4 Router via `interactionsAi.interactions.create`:
 *    - Normal waves -> `gemini-4-hydrogen` (`thinking_level: "low"` or `"medium"`)
 *    - High-breach (`>= 65%`), high-risk (`>= 0.65`), or low-confidence waves
 *      -> escalates to `gemini-4-neon` (`thinking_level: "medium"` or `"high"`).
 *    Strictly omits `"minimal"` thinking_level, `temperature`, `top_p`, `top_k`, and `thinking_budget`.
 */

import { GoogleGenAI, Type } from '@google/genai';
import {
  DEFENSE_ACTION_MAP,
  FACILITY_ARENA_MAP,
  GEMINI_CONFIG,
  MOVE_CREDIBILITY_RUBRIC,
  REACTOR_NODE_MAP,
} from '../config/gameConfig.ts';
import {
  interpretDecisionAnswers,
  sanitizePrometheusWaveResponse,
} from '../game/decisionEvaluator.ts';
import type {
  DecisionEvaluation,
  PrometheusWaveResponse,
  WaveApiResponse,
  WaveRequestPayload,
} from '../types/game.ts';
import { logFunctionCall, logGenAICall, redactSecretsInString } from '../utils/logger.ts';

export class GeminiPipelineError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'GEMINI_UPSTREAM_ERROR') {
    super(message);
    this.name = 'GeminiPipelineError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

let cachedDecisionsClient: GoogleGenAI | null = null;
let cachedInteractionsClient: GoogleGenAI | null = null;

function getClients(): { decisionsAi: GoogleGenAI; interactionsAi: GoogleGenAI } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiPipelineError(
      'Server GEMINI_API_KEY is missing. Configure GEMINI_API_KEY in Settings > Secrets.',
      503,
      'API_KEY_MISSING',
    );
  }

  if (!cachedDecisionsClient) {
    cachedDecisionsClient = new GoogleGenAI({
      apiKey,
      apiVersion: GEMINI_CONFIG.DECISION_API_VERSION,
      httpOptions: {
        headers: { 'User-Agent': GEMINI_CONFIG.USER_AGENT },
      },
    });
  }

  if (!cachedInteractionsClient) {
    cachedInteractionsClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': GEMINI_CONFIG.USER_AGENT },
      },
    });
  }

  return {
    decisionsAi: cachedDecisionsClient,
    interactionsAi: cachedInteractionsClient,
  };
}

function mapUpstreamError(err: unknown, stageLabel: string): {
  retryable: boolean;
  mapped: GeminiPipelineError;
} {
  if (err instanceof GeminiPipelineError) {
    return { retryable: false, mapped: err };
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const status =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: number })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : undefined;

  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
    return {
      retryable: false,
      mapped: new GeminiPipelineError(
        `${stageLabel} authentication failed. Verify GEMINI_API_KEY in Settings > Secrets.`,
        403,
        'API_KEY_INVALID',
      ),
    };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit/i.test(rawMessage)) {
    return {
      retryable: true,
      mapped: new GeminiPipelineError(
        `${stageLabel} hit rate limits (429). Click Retry Wave in a moment.`,
        429,
        'RESOURCE_EXHAUSTED',
      ),
    };
  }

  const isTransient =
    (status !== undefined && status >= 500) ||
    /ECONNRESET|ETIMEDOUT|fetch failed|network|unavailable|503|500/i.test(rawMessage);

  const safeMessage = redactSecretsInString(rawMessage);

  return {
    retryable: isTransient,
    mapped: new GeminiPipelineError(
      `${stageLabel} failed: ${safeMessage}`,
      status && status >= 400 && status < 600 ? status : 502,
      'UPSTREAM_FAILURE',
    ),
  };
}

async function withTransientRetry<T>(
  stageLabel: string,
  operation: () => Promise<T>,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      const { retryable, mapped } = mapUpstreamError(err, stageLabel);
      if (!retryable || attempt >= GEMINI_CONFIG.MAX_RETRIES) {
        throw mapped;
      }
      const delayMs = GEMINI_CONFIG.RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/**
 * Stage 1: Calls `gemini-decision-1` (`v1beta`) to score player action credibility
 * and backfire/surge risk with calibrated confidence.
 */
export async function evaluateWaveWithDecisionsApi(
  payload: WaveRequestPayload,
): Promise<{ decision: DecisionEvaluation; latencyMs: number }> {
  logFunctionCall('evaluateWaveWithDecisionsApi', {
    facilityId: payload.facilityId,
    waveNumber: payload.waveNumber,
    actionId: payload.actionId,
    lockedTargetNode: payload.lockedTargetNode,
    selectedNodeId: payload.selectedNodeId,
    breach: payload.breach,
  });

  const { decisionsAi } = getClients();
  const arena = FACILITY_ARENA_MAP[payload.facilityId];
  const lockedNode = REACTOR_NODE_MAP[payload.lockedTargetNode];
  const selectedNode = REACTOR_NODE_MAP[payload.selectedNodeId];
  const action = DEFENSE_ACTION_MAP[payload.actionId];

  const decisionInput = {
    facility: arena.name,
    wave: `${payload.waveNumber}/5`,
    current_breach_percent: payload.breach,
    boss_red_laser_target_node: lockedNode.label,
    player_action: action.name,
    player_targeted_node: selectedNode.label,
    matched_laser_node: payload.selectedNodeId === payload.lockedTargetNode,
    recent_waves: payload.recentHistory.slice(0, 3).map((h) => ({
      wave: h.waveNumber,
      action: h.actionId,
      breach_delta: h.breachDelta,
    })),
  };

  const questions = {
    move_credibility: {
      type: 'score' as const,
      instructions:
        payload.actionId === 'emp-hack'
          ? 'Rate the tactical precision of this high-risk EMP HACK counter-strike given current_breach_percent, boss_red_laser_target_node, and recent_waves.'
          : 'Rate how strongly player_action defends the vault given matched_laser_node and current_breach_percent. A SHIELD NODE matching the boss_red_laser_target_node or CRYO VENT at moderate/high breach is a strong 4/5 tactical counter.',
      criteria: [...MOVE_CREDIBILITY_RUBRIC],
    },
    surge_risk: {
      type: 'noul' as const,
      instructions:
        'Will this player_action backfire or trigger a dangerous PROMETHEUS-9 breach surge on this wave?',
      criteria: {
        true_description:
          'Risky EMP HACK attempted while breach is critical or after repeated EMPs, OR shielding the wrong reactor node while the laser target is left exposed.',
        false_description:
          'SHIELD NODE blocking the exact locked red-laser node, CRYO VENT venting heat safely, or well-timed opportunistic EMP HACK.',
      },
    },
  };

  const startedAt = Date.now();
  try {
    const response = await withTransientRetry('Decisions API (gemini-decision-1)', () =>
      decisionsAi.decisions.create({
        model: GEMINI_CONFIG.DECISION_MODEL,
        input: [{ type: 'text', text: JSON.stringify(decisionInput) }],
        questions,
      }),
    );

    const credibilityAnswer = response.answers?.move_credibility;
    const riskAnswer = response.answers?.surge_risk;

    if (
      !credibilityAnswer ||
      credibilityAnswer.type !== 'score' ||
      !riskAnswer ||
      riskAnswer.type !== 'noul'
    ) {
      throw new GeminiPipelineError(
        'Decisions API returned an incomplete evaluation payload.',
        502,
        'DECISIONS_INCOMPLETE',
      );
    }

    const decision = interpretDecisionAnswers({
      credibilityAnswer: {
        type: 'score',
        score: credibilityAnswer.score,
        confidence: credibilityAnswer.confidence,
        probabilities: credibilityAnswer.probabilities,
        legend: credibilityAnswer.legend,
      },
      riskAnswer: {
        type: 'noul',
        noul: riskAnswer.noul,
        confidence: riskAnswer.confidence,
      },
      actionId: payload.actionId,
      currentBreach: payload.breach,
      waveNumber: payload.waveNumber,
    });

    const latencyMs = Date.now() - startedAt;

    logGenAICall({
      stage: 'DECISIONS_API',
      model: GEMINI_CONFIG.DECISION_MODEL,
      apiVersion: GEMINI_CONFIG.DECISION_API_VERSION,
      prompt: decisionInput,
      config: { questions: Object.keys(questions) },
      output: decision,
      durationMs: latencyMs,
    });

    return { decision, latencyMs };
  } catch (err) {
    logGenAICall({
      stage: 'DECISIONS_API',
      model: GEMINI_CONFIG.DECISION_MODEL,
      apiVersion: GEMINI_CONFIG.DECISION_API_VERSION,
      prompt: decisionInput,
      config: { questions: Object.keys(questions) },
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - startedAt,
    });
    throw err;
  }
}

function extractJsonTextFromInteraction(interaction: {
  output_text?: string | null;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): string {
  const steps = interaction.steps ?? [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      const textPart = step.content.find(
        (part) => part?.type === 'text' && typeof part.text === 'string',
      );
      if (textPart?.text?.trim()) {
        return textPart.text.trim();
      }
    }
  }
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  throw new GeminiPipelineError(
    'PROMETHEUS-9 returned an empty wave output.',
    502,
    'EMPTY_MODEL_OUTPUT',
  );
}

/**
 * Stage 2: Routes fast boss waves to `gemini-4-hydrogen` (`low`/`medium`) and escalates
 * high-breach (`>= 65%`), high-risk, or low-confidence waves to `gemini-4-neon` (`medium`/`high`).
 */
export async function generatePrometheusWave(
  payload: WaveRequestPayload,
  decision: DecisionEvaluation,
): Promise<{ prometheus: PrometheusWaveResponse; latencyMs: number }> {
  const targetModel = decision.selectedResponseModel;
  const targetThinkingLevel = decision.selectedThinkingLevel;

  logFunctionCall('generatePrometheusWave', {
    facilityId: payload.facilityId,
    waveNumber: payload.waveNumber,
    actionId: payload.actionId,
    targetModel,
    thinkingLevel: targetThinkingLevel,
  });

  const { interactionsAi } = getClients();
  const arena = FACILITY_ARENA_MAP[payload.facilityId];
  const lockedNode = REACTOR_NODE_MAP[payload.lockedTargetNode];
  const selectedNode = REACTOR_NODE_MAP[payload.selectedNodeId];
  const action = DEFENSE_ACTION_MAP[payload.actionId];
  const matchedNode = payload.selectedNodeId === payload.lockedTargetNode;

  const systemInstruction = [
    'You are PROMETHEUS-9, a razor-sharp rogue AI boss battling an operator inside a high-security sci-fi reactor vault over 5 waves.',
    'Respond strictly as valid JSON matching the schema.',
    'Keep `boss_taunt` to ONE punchy, dramatic boss-fight sentence (<= 22 words) referencing the facility or reactor node. Never write paragraphs.',
    'Select `next_target_node` from ["power", "cooling", "firewall"] to keep the player adapting (prefer switching nodes when shielded or stunned).',
    'Arcade balance rules for `breach_delta` (integer change to Core Breach %):',
    '- SHIELD NODE on the locked red-laser node: Deflects your beam cleanly! Keep breach_delta small (+2..+7; or +8..+12 if player spammed SHIELD NODE 3+ waves straight).',
    '- SHIELD NODE on the WRONG node (exposed target): Your beam burns through! breach_delta +12..+18.',
    '- CRYO VENT: Blasts coolant across the reactor core! breach_delta MUST be between -18 and -12.',
    '- EMP HACK (governed strictly by `decisions_api_signal.emp_verdict`):',
    '  * EMP_STUN: Direct hit that stuns your AI Core! breach_delta between -26 and -16.',
    '  * GLANCING: Partial feedback arc! breach_delta between -6 and +8.',
    '  * BACKFIRE: You hijack the EMP pulse and surge the breach! breach_delta between +16 and +28.',
    'Keep `adaptation_note` to 1 crisp tactical line (<= 16 words) and `reasoning_trace` concise (<= 45 words).',
  ].join('\n');

  const promptPayload = {
    facility: {
      name: arena.name,
      code: arena.code,
      hazards: arena.environmentHazards,
    },
    wave_state: {
      wave_number: payload.waveNumber,
      waves_remaining_before_this_wave: payload.wavesRemaining,
      current_breach_percent: payload.breach,
      boss_laser_locked_node: lockedNode.id,
      player_action: action.id,
      player_selected_node: selectedNode.id,
      player_matched_locked_node: matchedNode,
      player_overclocked_super_counter: Boolean(payload.overclocked),
    },
    decisions_api_signal: {
      credibility_percent: decision.credibilityNormalized,
      credibility_confidence: decision.credibilityConfidence,
      emp_verdict: decision.empVerdict,
      risk_percent: decision.riskPercent,
      risk_band: decision.riskBand,
      overall_confidence: decision.overallConfidence,
      routed_model: targetModel,
      thinking_level: targetThinkingLevel,
    },
    recent_history: payload.recentHistory.slice(0, 4),
  };

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      boss_taunt: {
        type: Type.STRING,
        description: 'Punchy 1-sentence boss voice taunt from PROMETHEUS-9 (<= 22 words).',
      },
      next_target_node: {
        type: Type.STRING,
        enum: ['power', 'cooling', 'firewall'],
        description: 'Which Reactor Node PROMETHEUS-9 locks its red laser onto next wave.',
      },
      breach_delta: {
        type: Type.INTEGER,
        description: 'Integer change to Core Breach % for this wave.',
      },
      adaptation_note: {
        type: Type.STRING,
        description: 'Short 1-line tactical note on how PROMETHEUS-9 is adapting next.',
      },
      reasoning_trace: {
        type: Type.STRING,
        description: 'Concise analytical explanation of the boss AI counter-strategy.',
      },
    },
    required: [
      'boss_taunt',
      'next_target_node',
      'breach_delta',
      'adaptation_note',
      'reasoning_trace',
    ],
  };

  // Strictly pass ONLY thinking_level ("low" | "medium" | "high") — never "minimal", temperature, top_p, top_k, or thinking_budget
  const generationConfig = {
    thinking_level: targetThinkingLevel,
  };

  const startedAt = Date.now();
  try {
    const interaction = await withTransientRetry(`Gemini 4 (${targetModel})`, () =>
      interactionsAi.interactions.create({
        model: targetModel,
        system_instruction: systemInstruction,
        input: JSON.stringify(promptPayload),
        generation_config: generationConfig,
        response_format: responseSchema,
      }),
    );

    const rawText = extractJsonTextFromInteraction(
      interaction as {
        output_text?: string | null;
        steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      },
    );

    const fenceMatch = rawText.match(/```json\s*([\s\S]*?)\s*```/i);
    const jsonCandidate = fenceMatch ? fenceMatch[1].trim() : rawText;

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonCandidate);
    } catch (parseErr) {
      throw new GeminiPipelineError(
        `PROMETHEUS-9 returned malformed JSON: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
        502,
        'MALFORMED_JSON',
      );
    }

    const prometheus = sanitizePrometheusWaveResponse(
      parsed,
      payload.actionId,
      decision.empVerdict,
    );
    const latencyMs = Date.now() - startedAt;

    logGenAICall({
      stage: 'PROMETHEUS_WAVE',
      model: targetModel,
      prompt: promptPayload,
      config: {
        thinking_level: targetThinkingLevel,
        structured_output: true,
        escalated: decision.escalatedToNeon,
      },
      output: prometheus,
      durationMs: latencyMs,
    });

    return { prometheus, latencyMs };
  } catch (err) {
    logGenAICall({
      stage: 'PROMETHEUS_WAVE',
      model: targetModel,
      prompt: promptPayload,
      config: {
        thinking_level: targetThinkingLevel,
        structured_output: true,
        escalated: decision.escalatedToNeon,
      },
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - startedAt,
    });
    throw err;
  }
}

/**
 * Orchestrates a complete server-side boss wave (`gemini-decision-1` ->
 * `gemini-4-hydrogen` / `gemini-4-neon`) and returns structured payload + latencies.
 */
export async function executeVaultBreachWave(
  payload: WaveRequestPayload,
): Promise<WaveApiResponse> {
  logFunctionCall('executeVaultBreachWave', {
    facilityId: payload.facilityId,
    waveNumber: payload.waveNumber,
    actionId: payload.actionId,
    lockedTargetNode: payload.lockedTargetNode,
    selectedNodeId: payload.selectedNodeId,
  });

  const startedAt = Date.now();
  const { decision, latencyMs: decisionLatencyMs } = await evaluateWaveWithDecisionsApi(payload);
  const { prometheus, latencyMs: responseLatencyMs } = await generatePrometheusWave(
    payload,
    decision,
  );
  const totalLatencyMs = Date.now() - startedAt;

  return {
    decision,
    prometheus,
    modelMetadata: {
      decisionModel: GEMINI_CONFIG.DECISION_MODEL,
      responseModel: decision.selectedResponseModel,
      thinkingLevel: decision.selectedThinkingLevel,
      escalated: decision.escalatedToNeon,
      routingReason: decision.routingReason,
      decisionLatencyMs,
      responseLatencyMs,
      totalLatencyMs,
      decisionConfidence: decision.overallConfidence,
    },
  };
}
