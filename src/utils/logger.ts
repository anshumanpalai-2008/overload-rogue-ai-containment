/**
 * Feature Summary: Structured Function & GenAI Call Logger for VAULT BREACH
 *
 * Logs every key function call and server-side GenAI invocation (`gemini-decision-1`,
 * `gemini-4-hydrogen`, `gemini-4-neon`) while stripping inline/media binary bytes.
 */

const INLINE_MEDIA_KEYS = new Set([
  'data',
  'inlineData',
  'inline_data',
  'audioBytes',
  'imageBytes',
  'videoBytes',
]);

const SENSITIVE_KEYS = new Set([
  'apikey',
  'api_key',
  'authorization',
  'cookie',
  'password',
  'secret',
  'token',
  'x-goog-api-key',
]);

export function redactSecretsInString(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
}

export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.includes(';base64,')) {
      return `[StrippedDataUri len=${value.length}]`;
    }
    return redactSecretsInString(value);
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeForLog(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else if (INLINE_MEDIA_KEYS.has(k) && typeof v === 'string') {
      out[k] = `[StrippedMediaData len=${v.length}]`;
    } else if (INLINE_MEDIA_KEYS.has(k) && typeof v === 'object' && v !== null) {
      out[k] = '[StrippedInlineMediaObject]';
    } else {
      out[k] = sanitizeForLog(v, depth + 1);
    }
  }
  return out;
}

export function logFunctionCall(functionName: string, params: Record<string, unknown> = {}): void {
  console.info(
    '[VAULT_BREACH:FN]',
    JSON.stringify({
      event: 'FUNCTION_CALL',
      timestamp: new Date().toISOString(),
      function: functionName,
      params: sanitizeForLog(params),
    }),
  );
}

export function logFunctionError(
  functionName: string,
  error: unknown,
  context: Record<string, unknown> = {},
): void {
  console.error(
    '[VAULT_BREACH:FN_ERROR]',
    JSON.stringify({
      event: 'FUNCTION_ERROR',
      timestamp: new Date().toISOString(),
      function: functionName,
      error: error instanceof Error ? error.message : String(error),
      context: sanitizeForLog(context),
    }),
  );
}

export interface GenAILogPayload {
  stage: 'DECISIONS_API' | 'PROMETHEUS_WAVE';
  model: string;
  apiVersion?: string;
  prompt: unknown;
  config: Record<string, unknown>;
  output?: unknown;
  error?: string;
  durationMs?: number;
}

export function logGenAICall(payload: GenAILogPayload): void {
  const entry = {
    event: 'GENAI_CALL',
    timestamp: new Date().toISOString(),
    stage: payload.stage,
    model: payload.model,
    apiVersion: payload.apiVersion ?? 'default',
    durationMs: payload.durationMs,
    config: sanitizeForLog(payload.config),
    prompt: sanitizeForLog(payload.prompt),
    output: payload.output !== undefined ? sanitizeForLog(payload.output) : undefined,
    error: payload.error,
  };
  if (payload.error) {
    console.error('[VAULT_BREACH:GENAI]', JSON.stringify(entry));
  } else {
    console.info('[VAULT_BREACH:GENAI]', JSON.stringify(entry));
  }
}
