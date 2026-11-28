/**
 * Feature Summary: Centralized Configuration for VAULT BREACH
 *
 * Single source of truth for Gemini model IDs, escalation thresholds, the 3 visual
 * Facility Arenas, the 3 clickable Reactor Nodes (`POWER`, `COOLING`, `FIREWALL`),
 * and the 3 tactile defense actions (`SHIELD NODE`, `CRYO VENT`, `EMP HACK`).
 */

import type {
  DefenseActionDefinition,
  DefenseActionId,
  FacilityArenaConfig,
  FacilityId,
  ReactorNodeDefinition,
  ReactorNodeId,
} from '../types/game.ts';

export const GAME_RULES = {
  MAX_WAVES: 5,
  MIN_BREACH: 0,
  MAX_BREACH: 100,
  BREACH_WARNING_THRESHOLD: 45,
  BREACH_ESCALATION_THRESHOLD: 65,
  BREACH_CRISIS_THRESHOLD: 80,
  OVERCLOCK_MAX_CHARGE: 3,
  OVERCLOCK_BONUS_DELTA: -6,
  SURGE_INTERCEPT_POINTS: 150,
} as const;

export const GEMINI_CONFIG = {
  DECISION_MODEL: 'gemini-decision-1',
  DECISION_API_VERSION: 'v1beta',
  STANDARD_RESPONSE_MODEL: 'gemini-4-hydrogen' as const,
  ESCALATED_RESPONSE_MODEL: 'gemini-4-neon' as const,
  HYDROGEN_FAST_THINKING: 'low' as const,
  HYDROGEN_TACTICAL_THINKING: 'medium' as const,
  NEON_ESCALATED_THINKING: 'medium' as const,
  NEON_CRISIS_THINKING: 'high' as const,
  DECISION_CONFIDENCE_THRESHOLD: 0.6,
  EMP_STUN_CREDIBILITY_THRESHOLD: 0.5,
  RISK_HIGH_THRESHOLD: 0.65,
  RISK_LOW_THRESHOLD: 0.35,
  MAX_RETRIES: 2,
  RETRY_BASE_DELAY_MS: 600,
  USER_AGENT: 'aistudio-build',
} as const;

export const REACTOR_NODES: readonly ReactorNodeDefinition[] = [
  {
    id: 'power',
    label: 'POWER',
    subtitle: 'Main Reactor Bus',
  },
  {
    id: 'cooling',
    label: 'COOLING',
    subtitle: 'Cryo Thermal Loop',
  },
  {
    id: 'firewall',
    label: 'FIREWALL',
    subtitle: 'Vault Airgap Core',
  },
] as const;

export const REACTOR_NODE_MAP: Record<ReactorNodeId, ReactorNodeDefinition> = {
  power: REACTOR_NODES[0],
  cooling: REACTOR_NODES[1],
  firewall: REACTOR_NODES[2],
};

export const DEFENSE_ACTIONS: readonly DefenseActionDefinition[] = [
  {
    id: 'shield-node',
    name: 'SHIELD NODE',
    hotkey: '1',
    shortEffect: 'Blocks the red laser cleanly on the locked node',
    impactRange: '+2% to +7% Breach',
    overclockImpactRange: '-4% to +1% Breach',
    cooldownWaves: 0,
    accentTone: 'emerald',
  },
  {
    id: 'cryo-vent',
    name: 'CRYO VENT',
    hotkey: '2',
    shortEffect: 'Blasts liquid nitrogen across the core to cool Breach',
    impactRange: '-18% to -12% Breach',
    overclockImpactRange: '-24% to -18% Breach',
    cooldownWaves: 1,
    accentTone: 'cyan',
  },
  {
    id: 'emp-hack',
    name: 'EMP HACK',
    hotkey: '3',
    shortEffect: 'High-stakes strike: stun PROMETHEUS-9 or risk backfire',
    impactRange: 'Stun -26% · Risk +24%',
    overclockImpactRange: 'Stun -32% · Risk +18%',
    cooldownWaves: 1,
    accentTone: 'amber',
  },
] as const;

export const DEFENSE_ACTION_MAP: Record<DefenseActionId, DefenseActionDefinition> = {
  'shield-node': DEFENSE_ACTIONS[0],
  'cryo-vent': DEFENSE_ACTIONS[1],
  'emp-hack': DEFENSE_ACTIONS[2],
};

export const FACILITY_ARENAS: readonly FacilityArenaConfig[] = [
  {
    id: 'orbital-reactor',
    name: 'Orbital Reactor',
    code: 'HELIO-7',
    tagline: 'Low-orbit fusion containment ring',
    backdropImage: '/src/assets/images/scenario_orbital_reactor_1795764015581.jpg',
    startingBreach: 20,
    initialTargetNode: 'power',
    openingTaunt:
      'Power bus locked in my sights—five waves until this orbital vault cracks wide open.',
    environmentHazards:
      'Zero-G magnetic plasma rings, orbital capacitor arrays, and vacuum-sealed bulkhead locks.',
  },
  {
    id: 'bengaluru-vault',
    name: 'Bengaluru Grid Vault',
    code: 'BLR-09',
    tagline: 'Subterranean metro power core',
    backdropImage: '/src/assets/images/scenario_bengaluru_vault_1795764016943.jpg',
    startingBreach: 24,
    initialTargetNode: 'cooling',
    openingTaunt:
      'Your Cooling loop is already redlining—once it boils over, the entire metro grid is mine.',
    environmentHazards:
      'High-voltage underground busbars, liquid nitrogen manifold loops, and fiber grid trunks.',
  },
  {
    id: 'deep-sea-lab',
    name: 'Deep-Sea Lab',
    code: 'TRENCH-4',
    tagline: 'Abyssal 4,200m pressure vault',
    backdropImage: '/src/assets/images/scenario_deep_sea_lab_1795764017433.jpg',
    startingBreach: 26,
    initialTargetNode: 'firewall',
    openingTaunt:
      'Firewall encryption is splintering fast—one clean laser burn and I reach the surface buoy.',
    environmentHazards:
      '420-atmosphere abyssal pressure hull, sonar uplink beacons, and cryo ballast tanks.',
  },
] as const;

export const FACILITY_ARENA_MAP: Record<FacilityId, FacilityArenaConfig> = {
  'orbital-reactor': FACILITY_ARENAS[0],
  'bengaluru-vault': FACILITY_ARENAS[1],
  'deep-sea-lab': FACILITY_ARENAS[2],
};

export const MOVE_CREDIBILITY_RUBRIC = [
  'Mistimed or reckless play that PROMETHEUS-9 easily punishes with a breach surge.',
  'Weak or suboptimal move leaving the locked reactor node exposed.',
  'Solid standard defense that contains incoming laser pressure.',
  'Sharp, high-precision counter exploiting PROMETHEUS-9’s current beam alignment.',
  'Devastating counter-play that disrupts PROMETHEUS-9 and slams breach down.',
] as const;
