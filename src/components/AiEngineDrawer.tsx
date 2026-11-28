/**
 * Feature Summary: Collapsible Gemini 4 AI Engine Inspector Drawer for VAULT BREACH
 *
 * Hidden behind the Top HUD `AI ENGINE` toggle so the boss arena stays clean and tactile.
 * Displays live server-side Gemini telemetry:
 * - `gemini-decision-1` (`v1beta`) credibility & surge-risk confidence scores
 * - Active Gemini 4 response model (`gemini-4-hydrogen` low/medium -> `gemini-4-neon` medium/high)
 * - Total latency breakdown (`ms`), escalation reason, `adaptation_note`, and `reasoning_trace`
 */

import { Activity, Cpu, ShieldAlert, X } from 'lucide-react';
import { GEMINI_CONFIG, REACTOR_NODE_MAP } from '../config/gameConfig';
import type { BossRunState } from '../types/game';

interface AiEngineDrawerProps {
  isOpen: boolean;
  runState: BossRunState;
  onClose: () => void;
}

export function AiEngineDrawer({ isOpen, runState, onClose }: AiEngineDrawerProps) {
  if (!isOpen) return null;

  const latest = runState.waveHistory[0] ?? null;
  const meta = runState.lastModelMetadata;
  const confidencePct = meta ? Math.round(meta.decisionConfidence * 100) : null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Gemini AI Engine Telemetry"
      onClick={onClose}
    >
      <aside
        data-testid="ai-engine-drawer"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#090E18] text-slate-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wider text-white">
                GEMINI AI ENGINE
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                Live server-side boss brain telemetry
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-engine-drawer-btn"
            onClick={onClose}
            aria-label="Close AI Engine drawer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#0F1726] text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Active Model Router Summary */}
          <section aria-label="Active Model Routing" className="space-y-3">
            <div className="flex items-center justify-between font-mono text-[11px] font-semibold tracking-wider text-slate-400">
              <span>ACTIVE MODEL PIPELINE</span>
              {meta?.escalated ? (
                <span className="text-amber-400">NEON ESCALATED</span>
              ) : (
                <span className="text-emerald-400">HYDROGEN FAST</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3">
                <div className="text-[11px] text-slate-400">GATEKEEPER</div>
                <div className="mt-1 font-semibold text-white">
                  {meta?.decisionModel ?? GEMINI_CONFIG.DECISION_MODEL}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  API {GEMINI_CONFIG.DECISION_API_VERSION}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3">
                <div className="text-[11px] text-slate-400">BOSS MODEL</div>
                <div
                  data-testid="engine-active-model"
                  className={`mt-1 font-semibold ${
                    meta?.escalated ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {meta?.responseModel ?? GEMINI_CONFIG.STANDARD_RESPONSE_MODEL}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  thinking: {meta?.thinkingLevel ?? GEMINI_CONFIG.HYDROGEN_FAST_THINKING}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3">
                <div className="text-[11px] text-slate-400">TOTAL LATENCY</div>
                <div
                  data-testid="engine-latency-ms"
                  className="mt-1 text-base font-bold text-white"
                >
                  {meta ? `${meta.totalLatencyMs} ms` : 'Standby'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {meta
                    ? `Dec ${meta.decisionLatencyMs}ms · Gen ${meta.responseLatencyMs}ms`
                    : 'Play Wave 1 to measure'}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3">
                <div className="text-[11px] text-slate-400">DECISION CONFIDENCE</div>
                <div className="mt-1 text-base font-bold text-white">
                  {confidencePct !== null ? `${confidencePct}%` : '—'}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-xs bg-slate-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      confidencePct !== null && confidencePct < 60
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${confidencePct ?? 0}%` }}
                  />
                </div>
              </div>
            </div>

            {meta && (
              <div className="rounded-lg border border-slate-800/90 bg-[#0D1422] px-3.5 py-2.5 text-xs text-slate-300">
                <span className="font-mono text-[11px] font-semibold text-slate-400">
                  ROUTING:{' '}
                </span>
                {meta.routingReason}
              </div>
            )}
          </section>

          {/* Latest Wave Decision Breakdown */}
          {latest && (
            <section aria-label="Latest Wave Evaluation" className="space-y-2.5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider text-slate-400">
                <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>WAVE {latest.waveNumber} EVALUATION</span>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 font-mono text-xs tabular-nums">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Action</span>
                  <span className="font-semibold text-white">
                    {latest.actionName} ({REACTOR_NODE_MAP[latest.selectedNode].label})
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-slate-300">
                  <span>Credibility Rating</span>
                  <span className="text-emerald-300">
                    {latest.decision.credibilityNormalized}% ({Math.round(latest.decision.credibilityConfidence * 100)}% conf)
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-slate-300">
                  <span>Surge Risk</span>
                  <span
                    className={
                      latest.decision.riskBand === 'HIGH'
                        ? 'text-red-400'
                        : latest.decision.riskBand === 'MODERATE'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }
                  >
                    {latest.decision.riskPercent}% ({latest.decision.riskBand})
                  </span>
                </div>
                {latest.actionId === 'emp-hack' && (
                  <div className="mt-1.5 flex items-center justify-between border-t border-slate-800 pt-2 text-slate-300">
                    <span>EMP Hack Verdict</span>
                    <span
                      className={
                        latest.decision.empVerdict === 'EMP_STUN'
                          ? 'font-semibold text-emerald-400'
                          : latest.decision.empVerdict === 'BACKFIRE'
                            ? 'font-semibold text-red-400'
                            : 'font-semibold text-amber-300'
                      }
                    >
                      {latest.decision.empVerdict}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Wave-by-Wave Boss Adaptation & Reasoning Trace */}
          <section aria-label="Boss Adaptation Trace" className="space-y-2.5">
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>PROMETHEUS-9 ADAPTATION LOG</span>
            </div>

            {runState.waveHistory.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 bg-[#0D1422]/60 p-4 text-xs text-slate-400">
                Defend Wave 1 to inspect live Gemini model routing, decision confidence, boss
                adaptation notes, and reasoning traces.
              </div>
            ) : (
              <div className="space-y-2.5">
                {runState.waveHistory.map((entry) => (
                  <article
                    key={entry.waveNumber}
                    data-testid={`trace-wave-${entry.waveNumber}`}
                    className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                      <span className="font-semibold text-white">
                        W{entry.waveNumber} · {entry.actionName}
                        {entry.overclocked ? (
                          <span className="ml-1.5 text-amber-300">[OVERCLOCK -6%]</span>
                        ) : null}
                      </span>
                      <span
                        className={
                          entry.modelMetadata.escalated
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }
                      >
                        {entry.modelMetadata.responseModel} ({entry.modelMetadata.thinkingLevel})
                      </span>
                    </div>

                    <div className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                      Laser: {REACTOR_NODE_MAP[entry.targetNode].label} · Breach{' '}
                      {entry.breachBefore}% → {entry.breachAfter}% ·{' '}
                      {entry.modelMetadata.totalLatencyMs}ms
                    </div>

                    <p className="mt-2 text-xs font-medium text-amber-200/90">
                      Adaptation: {entry.prometheus.adaptation_note}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {entry.prometheus.reasoning_trace}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
