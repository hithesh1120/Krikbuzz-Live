import type { Pool } from 'pg';
import type { BallRecord } from '@krikbuzz/shared';
import type { RealtimeBus } from '../realtime/redis.js';
import { matchChannel } from '../simulator/deliveryService.js';
import type { AiAdapter } from './provider.js';

export function buildCommentarySignature(ball: {
  extraType: string | null;
  runsOffBat: number;
  runsExtras: number;
  isWicket: boolean;
  wicketType: string | null;
  isFreeHit: boolean;
}): string {
  const kind = ball.extraType ?? 'LEGAL';
  const wkt = ball.isWicket ? (ball.wicketType ?? 'out') : '0';
  return `${kind}|r${ball.runsOffBat}|e${ball.runsExtras}|w${wkt}|fh${ball.isFreeHit ? 1 : 0}`;
}

export function validateCommentaryLine(
  line: string,
  allowedNumbers: Set<number>,
): { valid: boolean; reason?: string } {
  const trimmed = line.replace(/\s+/g, ' ').trim();
  if (!trimmed) return { valid: false, reason: 'Empty commentary' };

  const words = trimmed.split(' ').filter(Boolean);
  if (words.length > 24) {
    return { valid: false, reason: `Exceeded 24 words (${words.length})` };
  }

  // Reject any numerical claims not present in the supplied delivery facts
  const numMatches = trimmed.match(/\d+/g) ?? [];
  for (const raw of numMatches) {
    const n = Number(raw);
    if (!allowedNumbers.has(n)) {
      return { valid: false, reason: `Unverified number in commentary: ${raw}` };
    }
  }

  return { valid: true };
}

const COMMENTARY_SYSTEM_PROMPT = `Write one vivid, concise cricket commentary line for a single delivery.
Rules:
- Maximum 24 words.
- Use ONLY the facts provided inside <delivery>.
- Do NOT mention career records, match history, stadium names, weather, or external stats.
- Do NOT invent any numbers or player names.
- Return plain text only (no quotes, no JSON, no markdown).`;

export interface CommentaryWorker {
  enqueue(ball: BallRecord): void;
  processNow(ball: BallRecord): Promise<'cached' | 'generated' | 'skipped'>;
}

export function createCommentaryWorker(
  pool: Pool,
  bus: RealtimeBus,
  ai: AiAdapter | null,
): CommentaryWorker {
  const inFlightSignatures = new Set<string>();

  const applyAndBroadcast = async (
    ball: BallRecord,
    text: string,
    provider: string,
    model: string,
  ) => {
    await pool.query(
      `UPDATE balls
       SET commentary_text = $3, commentary_source = 'ai'
       WHERE match_id = $1 AND seq = $2`,
      [ball.matchId, ball.seq, text],
    );
    await bus
      .publish(
        matchChannel(ball.matchId),
        JSON.stringify({
          type: 'commentary',
          matchId: ball.matchId,
          seq: ball.seq,
          text,
          source: 'ai',
          provider,
          model,
        }),
      )
      .catch(() => undefined);
  };

  const processNow = async (ball: BallRecord): Promise<'cached' | 'generated' | 'skipped'> => {
    const signature = buildCommentarySignature(ball);

    // 1. Reuse DB cache first — zero paid LLM calls!
    const cacheRes = await pool.query<{
      variants: string[];
      provider: string;
      model: string;
    }>(
      `SELECT variants, provider, model FROM commentary_cache WHERE signature = $1`,
      [signature],
    );
    const cachedRow = cacheRes.rows[0];
    if (cachedRow && Array.isArray(cachedRow.variants) && cachedRow.variants.length > 0) {
      const idx = ball.seq % cachedRow.variants.length;
      const line = cachedRow.variants[idx]!;
      await applyAndBroadcast(ball, line, cachedRow.provider, cachedRow.model);
      return 'cached';
    }

    // 2. Skip if AI provider unavailable/quota hit or same signature already generating
    if (!ai || !ai.isAvailable() || inFlightSignatures.has(signature)) {
      return 'skipped';
    }

    inFlightSignatures.add(signature);
    try {
      const facts = {
        outcome: ball.isWicket ? `wicket (${ball.wicketType})` : ball.extraType ?? 'legal delivery',
        runsOffBat: ball.runsOffBat,
        extras: ball.runsExtras,
        totalRuns: ball.totalRuns,
        freeHit: ball.isFreeHit,
      };
      const result = await ai.generate({
        systemPrompt: COMMENTARY_SYSTEM_PROMPT,
        userPrompt: `<delivery>${JSON.stringify(facts)}</delivery>`,
        temperature: 0.5,
        maxOutputTokens: 80,
        timeoutMs: 2500,
      });

      const candidate = result.text.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
      const allowedNumbers = new Set([ball.runsOffBat, ball.runsExtras, ball.totalRuns]);
      const check = validateCommentaryLine(candidate, allowedNumbers);
      if (!check.valid) {
        return 'skipped';
      }

      await pool.query(
        `INSERT INTO commentary_cache (signature, variants, provider, model)
         VALUES ($1, $2::jsonb, $3, $4)
         ON CONFLICT (signature) DO UPDATE
           SET variants = (
             SELECT jsonb_agg(DISTINCT elem)
             FROM jsonb_array_elements(commentary_cache.variants || EXCLUDED.variants) AS elem
           ),
           updated_at = NOW()`,
        [signature, JSON.stringify([candidate]), result.provider, result.model],
      );

      await applyAndBroadcast(ball, candidate, result.provider, result.model);
      return 'generated';
    } catch {
      return 'skipped';
    } finally {
      inFlightSignatures.delete(signature);
    }
  };

  return {
    enqueue(ball: BallRecord) {
      // Strictly asynchronous & non-blocking — ball event is already committed and published
      void processNow(ball).catch(() => undefined);
    },
    processNow,
  };
}
