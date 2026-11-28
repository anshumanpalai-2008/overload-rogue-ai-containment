/**
 * Feature Summary: Express + Vite Full-Stack Server for VAULT BREACH
 *
 * Serves the interactive arcade boss-fight arena on port 3000 with validated server-side routes:
 * - `GET /api/health` — confirms server availability (`vault-breach-arena`).
 * - `POST /api/turn` — validates wave payloads and executes `gemini-decision-1` (`v1beta`)
 *   -> `gemini-4-hydrogen` / `gemini-4-neon` strictly on the server.
 */

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createHttpServer } from 'node:http';
import {
  DEFENSE_ACTION_MAP,
  FACILITY_ARENA_MAP,
  GAME_RULES,
  REACTOR_NODE_MAP,
} from './src/config/gameConfig.ts';
import { executeVaultBreachWave, GeminiPipelineError } from './src/server/geminiService.ts';
import type {
  DefenseActionId,
  FacilityId,
  ReactorNodeId,
  WaveRequestPayload,
} from './src/types/game.ts';
import { logFunctionCall, redactSecretsInString } from './src/utils/logger.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);

function parseAndValidateWaveBody(body: unknown): WaveRequestPayload {
  if (!body || typeof body !== 'object') {
    throw new GeminiPipelineError('Request body must be a JSON object.', 400, 'INVALID_BODY');
  }

  const raw = body as Record<string, unknown>;
  const facilityId = raw.facilityId as FacilityId;
  if (!facilityId || !(facilityId in FACILITY_ARENA_MAP)) {
    throw new GeminiPipelineError('Invalid or missing facilityId.', 400, 'INVALID_FACILITY');
  }

  const actionId = raw.actionId as DefenseActionId;
  if (!actionId || !(actionId in DEFENSE_ACTION_MAP)) {
    throw new GeminiPipelineError('Invalid actionId.', 400, 'INVALID_ACTION');
  }

  const lockedTargetNode = raw.lockedTargetNode as ReactorNodeId;
  if (!lockedTargetNode || !(lockedTargetNode in REACTOR_NODE_MAP)) {
    throw new GeminiPipelineError('Invalid lockedTargetNode.', 400, 'INVALID_TARGET_NODE');
  }

  const selectedNodeId = (raw.selectedNodeId as ReactorNodeId) || lockedTargetNode;
  if (!(selectedNodeId in REACTOR_NODE_MAP)) {
    throw new GeminiPipelineError('Invalid selectedNodeId.', 400, 'INVALID_SELECTED_NODE');
  }

  const waveNumber = Number(raw.waveNumber);
  const wavesRemaining = Number(raw.wavesRemaining);
  const breach = Number(raw.breach);

  if (
    !Number.isInteger(waveNumber) ||
    waveNumber < 1 ||
    waveNumber > GAME_RULES.MAX_WAVES ||
    !Number.isInteger(wavesRemaining) ||
    wavesRemaining < 1 ||
    wavesRemaining > GAME_RULES.MAX_WAVES
  ) {
    throw new GeminiPipelineError('Invalid waveNumber or wavesRemaining.', 400, 'INVALID_WAVE');
  }

  if (!Number.isFinite(breach) || breach < 0 || breach > 100) {
    throw new GeminiPipelineError('Breach must be between 0 and 100.', 400, 'INVALID_BREACH');
  }

  const rawCooldowns =
    raw.cooldowns && typeof raw.cooldowns === 'object'
      ? (raw.cooldowns as Record<string, unknown>)
      : {};
  const cooldowns: Record<DefenseActionId, number> = {
    'shield-node': Math.max(0, Math.min(5, Math.round(Number(rawCooldowns['shield-node']) || 0))),
    'cryo-vent': Math.max(0, Math.min(5, Math.round(Number(rawCooldowns['cryo-vent']) || 0))),
    'emp-hack': Math.max(0, Math.min(5, Math.round(Number(rawCooldowns['emp-hack']) || 0))),
  };

  if (cooldowns[actionId] > 0) {
    throw new GeminiPipelineError(
      `${DEFENSE_ACTION_MAP[actionId].name} is currently recharging.`,
      400,
      'ACTION_ON_COOLDOWN',
    );
  }

  const rawHistory = Array.isArray(raw.recentHistory) ? raw.recentHistory : [];
  const recentHistory = rawHistory.slice(0, 5).map((item) => {
    const rec = (item ?? {}) as Record<string, unknown>;
    const histAction =
      typeof rec.actionId === 'string' && rec.actionId in DEFENSE_ACTION_MAP
        ? (rec.actionId as DefenseActionId)
        : 'shield-node';
    const histTarget =
      typeof rec.targetNode === 'string' && rec.targetNode in REACTOR_NODE_MAP
        ? (rec.targetNode as ReactorNodeId)
        : 'power';
    const histNext =
      typeof rec.nextTargetNode === 'string' && rec.nextTargetNode in REACTOR_NODE_MAP
        ? (rec.nextTargetNode as ReactorNodeId)
        : 'power';
    return {
      waveNumber: Number(rec.waveNumber) || 1,
      actionId: histAction,
      targetNode: histTarget,
      bossTaunt: typeof rec.bossTaunt === 'string' ? rec.bossTaunt.slice(0, 210) : '',
      nextTargetNode: histNext,
      breachDelta: Number.isFinite(Number(rec.breachDelta)) ? Math.round(Number(rec.breachDelta)) : 0,
      adaptationNote: typeof rec.adaptationNote === 'string' ? rec.adaptationNote.slice(0, 180) : '',
    };
  });

  const overclocked = raw.overclocked === true;

  return {
    facilityId,
    waveNumber,
    wavesRemaining,
    breach: Math.round(breach),
    lockedTargetNode,
    selectedNodeId,
    actionId,
    overclocked,
    cooldowns,
    recentHistory,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'vault-breach-arena' });
  });

  app.post('/api/turn', async (req, res) => {
    logFunctionCall('POST /api/turn', {
      facilityId: req.body?.facilityId,
      waveNumber: req.body?.waveNumber,
      actionId: req.body?.actionId,
      selectedNodeId: req.body?.selectedNodeId,
    });

    try {
      const validated = parseAndValidateWaveBody(req.body);
      const waveResponse = await executeVaultBreachWave(validated);
      res.status(200).json(waveResponse);
    } catch (err) {
      if (err instanceof GeminiPipelineError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const message =
        err instanceof Error ? redactSecretsInString(err.message) : 'Unexpected server error.';
      res.status(500).json({ error: message, code: 'INTERNAL_SERVER_ERROR' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = createHttpServer(app);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.info(`[VAULT_BREACH:SERVER] Boss arena live at http://0.0.0.0:${PORT}`);
  });
}

void startServer();
