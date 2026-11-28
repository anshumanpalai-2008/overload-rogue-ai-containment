# VAULT BREACH — Rogue AI Boss Fight

> **Live Demo:** [https://overload-rogue-ai-containment.ai.studio](https://overload-rogue-ai-containment.ai.studio)

**VAULT BREACH** is a 5-wave sci-fi arcade-strategy boss fight against rogue AI **PROMETHEUS-9**. Track its live targeting laser across three reactor nodes, deploy tactical defenses, and survive five escalating waves without letting Core Breach reach 100%. Every wave runs live server-side Gemini API calls (`@google/genai`) with zero mocked turns.

---

## Live Demo

Play directly in your browser:
**[https://overload-rogue-ai-containment.ai.studio](https://overload-rogue-ai-containment.ai.studio)**

---

## Key Features

- **Interactive Boss Arena (`HTML5 Canvas + SVG`)**: Animated PROMETHEUS-9 optical core that tracks its targeted Reactor Node, firing live beams with particle sparks, shield shockwaves, cryo bursts, EMP lightning arcs, and hit screen-shake.
- **5-Wave Tactical Core Loop**:
  - **Win**: Survive all 5 waves while keeping **Core Breach < 100%**.
  - **Lose**: Core Breach reaches **100%**.
- **3 Selectable Facility Arenas** (clean reset on switch):
  - **Orbital Reactor** (`HELIO-7`) — Low-orbit fusion containment ring
  - **Bengaluru Grid Vault** (`BLR-09`) — Subterranean metro power core
  - **Deep-Sea Lab** (`TRENCH-4`) — Abyssal 4,200m pressure vault
- **3 Clickable Reactor Nodes & Defense Controls**:
  - **SHIELD NODE (`[1]`)** *(Always Ready)* — Blocks PROMETHEUS-9's targeting laser on **POWER**, **COOLING**, or **FIREWALL** (or click the targeted node directly in the arena).
  - **CRYO VENT (`[2]`)** *(1-Wave Cooldown)* — Flushes coolant across the reactor to reduce Core Breach.
  - **EMP HACK (`[3]`)** *(1-Wave Cooldown)* — High-risk counter-hack evaluated by `gemini-decision-1` that can stun PROMETHEUS-9 and slash Breach, or backfire under pressure.
- **Pre-Game 3-Step Briefing & Arcade Audio**: Illustrated How-To-Play overlay (reopenable via `?` in the HUD) plus procedural Web Audio API sound effects with a quick mute toggle.
- **Collapsible AI Engine Telemetry Drawer**: Inspect the active Gemini model, thinking level, decision confidence, latency (`ms`), boss adaptation notes, and reasoning trace for every wave.

---

## Gemini Multi-Model Architecture

All AI calls execute strictly on the Express backend (`POST /api/turn`) via `@google/genai`:

1. **Decisions Gatekeeper (`gemini-decision-1`, `v1beta`)**: Evaluates tactical move credibility (`score`) and escalation/backfire risk (`noul`), checking model confidence in code before routing the wave.
2. **Dynamic Gemini 4 Boss Router**:
   - **Standard waves** route to **`gemini-4-hydrogen`** (`thinking_level: "low"` or `"medium"`).
   - **High-stakes waves** (Breach `>= 65%`, high risk `>= 0.65`, or low decision confidence `< 0.60`) escalate automatically to **`gemini-4-neon`** (`thinking_level: "medium"` or `"high"`).
   - Returns structured JSON (`boss_taunt`, `next_target_node`, `breach_delta`, `adaptation_note`, `reasoning_trace`) validated and clamped by a deterministic TypeScript state engine.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide Icons, HTML5 Canvas + SVG, Web Audio API
- **Backend**: Node.js 22+, Express, TypeScript, `@google/genai`
- **Testing**: Node.js native test runner (`node:test`) via `tsx`

---

## Project Structure

```text
├── server.ts                         # Express + Vite full-stack server (/api/health, /api/turn)
├── index.html                        # HTML entry point & typography
├── .env.example                      # Environment variable template (no secrets)
├── src/
│   ├── App.tsx                       # Main arena orchestration & keyboard shortcuts
│   ├── config/gameConfig.ts          # Facilities, nodes, defense actions, model routing config
│   ├── types/game.ts                 # Shared game & API TypeScript interfaces
│   ├── game/
│   │   ├── stateEngine.ts            # Deterministic breach clamping, cooldowns, Win/Loss logic
│   │   ├── stateEngine.test.ts       # Unit test suite (8 tests)
│   │   └── decisionEvaluator.ts      # Confidence-aware Gemini Decisions & router logic
│   ├── server/
│   │   └── geminiService.ts          # Server-side @google/genai Decisions + Gemini 4 pipeline
│   ├── components/
│   │   ├── TopHud.tsx                # Facility selector, wave counter, breach gauge, controls
│   │   ├── BossArenaCanvas.tsx       # Interactive Canvas + SVG PROMETHEUS-9 boss arena
│   │   ├── ActionDeck.tsx            # Bottom 3-button tactical deck
│   │   ├── AiEngineDrawer.tsx        # Collapsible live model telemetry inspector
│   │   ├── HowToPlayModal.tsx        # Illustrated 3-step pre-game briefing
│   │   └── OutcomeModal.tsx          # Victory / Breach end-screen & replay controls
│   └── utils/
│       ├── soundFx.ts                # Synthesized Web Audio API arcade SFX
│       └── logger.ts                 # Structured server/engine logging
```

---

## Getting Started Locally

### Prerequisites

- **Node.js v22+** (required for native TypeScript execution with `node server.ts` in production)
- A **Gemini API key**

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and add your Gemini API key:

```bash
cp .env.example .env
```

```env
GEMINI_API_KEY="your-gemini-api-key"
```

### 3. Run in development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Build & run in production

```bash
npm run build
NODE_ENV=production npm start
```

### 5. Type-check & run tests

```bash
npm run lint
npx tsx --test src/game/stateEngine.test.ts
```

---

## API Endpoints

- `GET /api/health` — Returns `{ "status": "ok", "service": "vault-breach-arena" }`.
- `POST /api/turn` — Validates wave state, runs the `gemini-decision-1` + `gemini-4-hydrogen` / `gemini-4-neon` pipeline on the server, and returns the structured boss wave outcome and telemetry.

---

## Security Notes

- `GEMINI_API_KEY` is read exclusively on the backend (`process.env.GEMINI_API_KEY`) and is never exposed to browser bundles or client environment variables.
- `.gitignore` excludes all `.env*` files (except `.env.example`) so local secrets are never committed to Git.
