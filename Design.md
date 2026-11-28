# VAULT BREACH — Interactive Rogue AI Boss-Fight Design Specification

## 1. Concept & Game Feel
**VAULT BREACH** is a hands-on, 5-wave sci-fi arcade-strategy boss fight against rogue AI **PROMETHEUS-9** built as a visual interactive arena rather than a text dashboard. Every wave executes real server-side Gemini API calls (`@google/genai`) with zero mocked turns.

- **Win Condition:** Keep **Core Breach < 100%** across all 5 waves to lock PROMETHEUS-9 out.
- **Loss Condition:** Core Breach reaches **100%**.
- **3 Selectable Facility Arenas** (clean run reset on switch):
  1. **Orbital Reactor** (`HELIO-7`) — Low-orbit fusion containment ring
  2. **Bengaluru Grid Vault** (`BLR-09`) — Subterranean metro power core
  3. **Deep-Sea Lab** (`TRENCH-4`) — Abyssal 4,200m pressure vault

## 2. Pre-Game 3-Step Briefing & Arena Experience
1. **Illustrated "HOW TO PLAY" Pre-Game Briefing (`src/components/HowToPlayModal.tsx`):**
   - Shown before Wave 1 begins (and reopenable anytime via `?` in the HUD).
   - 3 visual SVG-illustrated steps: (01) Watch PROMETHEUS-9's red laser lock onto **POWER**, **COOLING**, or **FIREWALL**; (02) Click the targeted node or bottom defense buttons (**SHIELD NODE**, **CRYO VENT**, **EMP HACK**); (03) Keep Core Breach below 100% for 5 waves.
   - Bold **`ENTER ARENA`** CTA launches gameplay immediately.
2. **Minimal Top HUD (`src/components/TopHud.tsx`):**
   - Single crisp bar: Brand mark, 3 Facility selectors, Wave counter (`1/5`–`5/5` with 5 pips), big animated **Breach Progress Gauge** (`0%–100%` with 65% escalation notch), `?` rules button, Sound toggle, and single `AI ENGINE` drawer button.
3. **Interactive Canvas + SVG Boss Arena (`src/components/BossArenaCanvas.tsx`):**
   - **Holographic Boss Speech Banner:** Crisp 1-sentence boss voice/taunt floating above PROMETHEUS-9's AI Core.
   - **PROMETHEUS-9 Animated AI Eye/Core:** Multi-ring glowing optical core whose pupil physically tracks the locked Reactor Node, firing an animated crimson targeting laser straight down to the target.
   - **HTML5 `<canvas>` VFX + Screen-Shake:** Live sparks at laser impact, emerald shield deflection shockwaves, icy cryo mist bursts, jagged EMP lightning bolts striking upward into the AI Eye, and hit screen-shake (`prefers-reduced-motion` compliant).
   - **3 Directly Clickable Reactor Nodes (`POWER`, `COOLING`, `FIREWALL`):** Clicking the red-locked node immediately deploys **`SHIELD NODE`** on it.
4. **3 Bottom Defense Controls (`src/components/ActionDeck.tsx`):**
   - **`SHIELD NODE` `[1]`** (Always Ready) — Deploys an energy barrier on the targeted node, deflecting the laser and limiting breach gain.
   - **`CRYO VENT` `[2]`** (CD 1W) — Blasts coolant across the core to drop Core Breach by `12%–18%`.
   - **`EMP HACK` `[3]`** (CD 1W) — High-risk counter-hack judged by `gemini-decision-1` (`v1beta`); stuns PROMETHEUS-9 and slashes Breach on hit, or surges Breach on backfire.

## 3. Live Gemini 4 Multi-Model Boss Brain
All model IDs and thresholds live in `src/config/gameConfig.ts` and run server-side in `src/server/geminiService.ts` via `POST /api/turn`.

1. **Decisions Gatekeeper (`gemini-decision-1`, `apiVersion: 'v1beta'`):**
   - Evaluates move credibility (`score`) and surge/backfire risk (`noul`) with explicit confidence inspection in `src/game/decisionEvaluator.ts`.
2. **Dynamic Gemini 4 Boss Router:**
   - Standard waves -> **`gemini-4-hydrogen`** (`thinking_level: "low"` or `"medium"`).
   - High-breach (`>= 65%`), high-risk (`>= 0.65`), or low-confidence (`< 0.60`) waves -> escalates to **`gemini-4-neon`** (`thinking_level: "medium"` or `"high"` on crisis waves).
   - Returns strictly validated JSON (`boss_taunt`, `next_target_node`, `breach_delta`, `adaptation_note`, `reasoning_trace`).
   - Strictly omits `"minimal"` `thinking_level`, custom `temperature`, `top_p`, `top_k`, and legacy `thinking_budget`.
3. **Hidden Telemetry Inspector (`src/components/AiEngineDrawer.tsx`):**
   - Collapsible drawer showing active Gemini models, `thinking_level`, latency (`ms`), confidence bar, `adaptation_note`, and `reasoning_trace`.

## 4. Deterministic Engine, Audio & Testing
- `src/game/stateEngine.ts` enforces deterministic `0–100` Breach clamping, wave progression, cooldown ticks, and Win/Loss outcomes, backed by 8 unit tests in `src/game/stateEngine.test.ts`.
- `src/utils/soundFx.ts` synthesizes punchy arcade SFX via Web Audio API with zero external audio files.
