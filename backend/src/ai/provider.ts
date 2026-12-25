import { GoogleGenAI } from '@google/genai';
import type { AppEnv } from '../config/env.js';

export interface AiGenerateOptions {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface AiGenerateResult {
  text: string;
  provider: 'gemini' | 'groq';
  model: string;
}

export interface AiProviderStatus {
  enabled: boolean;
  provider: 'gemini' | 'groq' | 'none';
  model: string | null;
  callsToday: number;
  dailyLimit: number;
  circuitOpen: boolean;
}

export interface AiAdapter {
  isAvailable(): boolean;
  generate(options: AiGenerateOptions): Promise<AiGenerateResult>;
  getStatus(): AiProviderStatus;
}

function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`AI timeout after ${timeoutMs}ms`)), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function createAiAdapter(env: AppEnv): AiAdapter {
  const provider = env.AI_PROVIDER;
  const hasGemini = Boolean(env.GEMINI_API_KEY);
  const hasGroq = Boolean(env.GROQ_API_KEY);

  const activeProvider: 'gemini' | 'groq' | 'none' =
    provider === 'gemini' && hasGemini
      ? 'gemini'
      : provider === 'groq' && hasGroq
        ? 'groq'
        : provider !== 'none' && hasGemini
          ? 'gemini'
          : provider !== 'none' && hasGroq
            ? 'groq'
            : 'none';

  const activeModel =
    activeProvider === 'gemini'
      ? env.GEMINI_MODEL
      : activeProvider === 'groq'
        ? env.GROQ_MODEL
        : null;

  const geminiClient =
    activeProvider === 'gemini' && env.GEMINI_API_KEY
      ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
      : null;

  let currentDay = utcDayKey();
  let callsToday = 0;
  let consecutiveFailures = 0;
  let circuitOpenedAt: number | null = null;
  const CIRCUIT_THRESHOLD = 3;
  const CIRCUIT_COOLDOWN_MS = 30_000;

  const refreshDay = () => {
    const today = utcDayKey();
    if (today !== currentDay) {
      currentDay = today;
      callsToday = 0;
    }
  };

  const isCircuitOpen = (): boolean => {
    if (circuitOpenedAt === null) return false;
    if (Date.now() - circuitOpenedAt >= CIRCUIT_COOLDOWN_MS) {
      circuitOpenedAt = null;
      consecutiveFailures = 0;
      return false;
    }
    return true;
  };

  const recordSuccess = () => {
    consecutiveFailures = 0;
    circuitOpenedAt = null;
  };

  const recordFailure = () => {
    consecutiveFailures += 1;
    if (consecutiveFailures >= CIRCUIT_THRESHOLD) {
      circuitOpenedAt = Date.now();
    }
  };

  const callGemini = async (options: AiGenerateOptions): Promise<string> => {
    if (!geminiClient || !activeModel) throw new Error('Gemini client unavailable');
    const timeoutMs = options.timeoutMs ?? env.AI_TIMEOUT_MS;
    const response = await withTimeout(
      geminiClient.models.generateContent({
        model: activeModel,
        contents: options.userPrompt,
        config: {
          systemInstruction: options.systemPrompt,
          temperature: options.temperature ?? 0.2,
          maxOutputTokens: options.maxOutputTokens ?? 256,
          ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
      timeoutMs,
    );
    const text = response.text?.trim();
    if (!text) throw new Error('Empty AI response');
    return text;
  };

  const callGroq = async (options: AiGenerateOptions): Promise<string> => {
    if (!env.GROQ_API_KEY || !activeModel) throw new Error('Groq key unavailable');
    const timeoutMs = options.timeoutMs ?? env.AI_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: activeModel,
          messages: [
            { role: 'system', content: options.systemPrompt },
            { role: 'user', content: options.userPrompt },
          ],
          temperature: options.temperature ?? 0.2,
          max_tokens: options.maxOutputTokens ?? 256,
          ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const err = new Error(`Groq HTTP ${res.status}`);
        (err as Error & { status?: number; retryAfter?: string | null }).status = res.status;
        (err as Error & { retryAfter?: string | null }).retryAfter = res.headers.get('retry-after');
        throw err;
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('Empty Groq response');
      return text;
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    isAvailable() {
      refreshDay();
      return (
        activeProvider !== 'none' &&
        callsToday < env.AI_DAILY_CALL_LIMIT &&
        !isCircuitOpen()
      );
    },
    async generate(options: AiGenerateOptions): Promise<AiGenerateResult> {
      refreshDay();
      if (activeProvider === 'none' || !activeModel) {
        throw new Error('No AI provider configured');
      }
      if (callsToday >= env.AI_DAILY_CALL_LIMIT) {
        throw new Error('AI daily call limit reached');
      }
      if (isCircuitOpen()) {
        throw new Error('AI circuit breaker is open');
      }

      callsToday += 1;
      try {
        const text =
          activeProvider === 'gemini'
            ? await callGemini(options)
            : await callGroq(options);
        recordSuccess();
        return { text, provider: activeProvider, model: activeModel };
      } catch (err) {
        recordFailure();
        throw err;
      }
    },
    getStatus() {
      refreshDay();
      return {
        enabled: activeProvider !== 'none',
        provider: activeProvider,
        model: activeModel,
        callsToday,
        dailyLimit: env.AI_DAILY_CALL_LIMIT,
        circuitOpen: isCircuitOpen(),
      };
    },
  };
}
