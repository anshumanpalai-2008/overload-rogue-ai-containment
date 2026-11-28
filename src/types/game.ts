/**
 * Feature Summary: Core Domain Types for VAULT BREACH
 *
 * Defines the strict TypeScript contracts shared across the deterministic 5-wave
 * arcade boss-fight engine, server-side Gemini pipeline (`gemini-decision-1` ->
 * `gemini-4-hydrogen` / `gemini-4-neon`), and interactive Canvas/SVG arena UI.
 */

export type FacilityId = 'orbital-reactor' | 'bengaluru-vault' | 'deep-sea-lab';

export type ReactorNodeId = 'power' | 'cooling' | 'firewall';

export type DefenseActionId = 'shield-node' | 'cryo-vent' | 'emp-hack';

export type GameOutcome = 'ongoing' | 'win' | 'loss';

export type ResponseModelId = 'gemini-4-hydrogen' | 'gemini-4-neon';

export type ThinkingLevelSetting = 'low' | 'medium' | 'high';

export type ArenaVfxType =
  | 'idle'
  | 'shield-deflect'
  | 'cryo-blast'
  | 'emp-stun'
  | 'emp-backfire'
  | 'laser-hit';

export interface FacilityArenaConfig {
  id: FacilityId;
  name: string;
  code: string;
  tagline: string;
  backdropImage: string;
  startingBreach: number;
  initialTargetNode: ReactorNodeId;
  openingTaunt: string;
  environmentHazards: string;
}

export interface ReactorNodeDefinition {
  id: ReactorNodeId;
  label: string;
  subtitle: string;
}

export type MasteryRank = 'S' | 'A' | 'B' | 'C' | 'F';

export type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';

export interface DefenseActionDefinition {
  id: DefenseActionId;
  name: string;
  hotkey: '1' | '2' | '3';
  shortEffect: string;
  impactRange: string;
  overclockImpactRange: string;
  cooldownWaves: number;
  accentTone: 'emerald' | 'cyan' | 'amber';
}

export interface DecisionEvaluation {
  credibilityScore: number;
  credibilityNormalized: number;
  credibilityConfidence: number;
  credibilityConfidencePassed: boolean;
  empVerdict: 'EMP_STUN' | 'GLANCING' | 'BACKFIRE' | 'STANDARD';
  riskProbability: number;
  riskPercent: number;
  riskConfidence: number;
  riskConfidencePassed: boolean;
  riskBand: 'LOW' | 'MODERATE' | 'HIGH' | 'AMBIGUOUS';
  overallConfidence: number;
  escalatedToNeon: boolean;
  selectedResponseModel: ResponseModelId;
  selectedThinkingLevel: ThinkingLevelSetting;
  routingReason: string;
}

export interface PrometheusWaveResponse {
  boss_taunt: string;
  next_target_node: ReactorNodeId;
  breach_delta: number;
  adaptation_note: string;
  reasoning_trace: string;
}

export interface WaveModelMetadata {
  decisionModel: string;
  responseModel: ResponseModelId;
  thinkingLevel: ThinkingLevelSetting;
  escalated: boolean;
  routingReason: string;
  decisionLatencyMs: number;
  responseLatencyMs: number;
  totalLatencyMs: number;
  decisionConfidence: number;
}

export interface WaveHistorySummary {
  waveNumber: number;
  actionId: DefenseActionId;
  targetNode: ReactorNodeId;
  bossTaunt: string;
  nextTargetNode: ReactorNodeId;
  breachDelta: number;
  adaptationNote: string;
}

export interface WaveRequestPayload {
  facilityId: FacilityId;
  waveNumber: number;
  wavesRemaining: number;
  breach: number;
  lockedTargetNode: ReactorNodeId;
  selectedNodeId: ReactorNodeId;
  actionId: DefenseActionId;
  overclocked?: boolean;
  cooldowns: Record<DefenseActionId, number>;
  recentHistory: WaveHistorySummary[];
}

export interface WaveApiResponse {
  decision: DecisionEvaluation;
  prometheus: PrometheusWaveResponse;
  modelMetadata: WaveModelMetadata;
}

export interface WaveLogEntry {
  waveNumber: number;
  actionId: DefenseActionId;
  actionName: string;
  targetNode: ReactorNodeId;
  selectedNode: ReactorNodeId;
  overclocked: boolean;
  appliedBreachDelta: number;
  breachBefore: number;
  breachAfter: number;
  calloutLabel: string;
  vfxType: ArenaVfxType;
  decision: DecisionEvaluation;
  prometheus: PrometheusWaveResponse;
  modelMetadata: WaveModelMetadata;
}

export interface BossRunState {
  facilityId: FacilityId;
  wavesRemaining: number;
  breach: number;
  previousBreach: number;
  lockedTargetNode: ReactorNodeId;
  cooldowns: Record<DefenseActionId, number>;
  outcome: GameOutcome;
  outcomeReason: string | null;
  bossTaunt: string;
  bossStunned: boolean;
  overclockCharge: number;
  overclocksFired: number;
  surgesIntercepted: number;
  comboStreak: number;
  maxComboStreak: number;
  score: number;
  lastWasOverclocked: boolean;
  lastCallout: string | null;
  lastBreachDelta: number | null;
  lastVfx: ArenaVfxType;
  lastVfxTargetNode: ReactorNodeId;
  lastVfxNonce: number;
  lastModelMetadata: WaveModelMetadata | null;
  waveHistory: WaveLogEntry[];
}
