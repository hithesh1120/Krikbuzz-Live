import type { Pool } from 'pg';
import { z } from 'zod';
import type { InningsSummaryRecord } from '@krikbuzz/shared';
import type { RealtimeBus } from '../realtime/redis.js';
import { matchChannel } from '../simulator/deliveryService.js';
import type { AiAdapter } from './provider.js';

const summaryOutputSchema = z.object({
  summaryText: z.string().trim().min(10).max(280),
  highlights: z.tuple([
    z.string().trim().min(5).max(180),
    z.string().trim().min(5).max(180),
    z.string().trim().min(5).max(180),
  ]),
});

const SUMMARY_SYSTEM_PROMPT = `Rewrite the supplied cricket innings summary and exactly 3 highlights for crisp broadcast readability.
Rules:
- Do NOT change, add, or invent ANY number, score, wicket, over, or player name.
- Every number you write MUST appear in the supplied facts.
- Return ONLY JSON: {"summaryText": string, "highlights": [string, string, string]}.`;

function extractNumbers(text: string): Set<string> {
  return new Set(text.match(/\d+(?:\.\d+)?/g) ?? []);
}

export async function enhanceAndBroadcastInningsSummary(
  pool: Pool,
  bus: RealtimeBus,
  ai: AiAdapter | null,
  info: {
    matchId: string;
    cycleNumber: number;
    innings: 1 | 2;
    summary: InningsSummaryRecord;
  },
): Promise<InningsSummaryRecord> {
  let finalSummary = info.summary;

  if (ai && ai.isAvailable()) {
    try {
      const factsText = `${info.summary.summaryText} ${info.summary.highlights.join(' ')} ${JSON.stringify(info.summary.stats)}`;
      const allowedNumbers = extractNumbers(factsText);

      const res = await ai.generate({
        systemPrompt: SUMMARY_SYSTEM_PROMPT,
        userPrompt: `<innings>${JSON.stringify({
          summaryText: info.summary.summaryText,
          highlights: info.summary.highlights,
        })}</innings>`,
        jsonMode: true,
        temperature: 0.2,
        maxOutputTokens: 250,
        timeoutMs: 3000,
      });

      const parsed = summaryOutputSchema.safeParse(JSON.parse(res.text));
      if (parsed.success) {
        const outNumbers = extractNumbers(
          `${parsed.data.summaryText} ${parsed.data.highlights.join(' ')}`,
        );
        const allNumbersVerified = [...outNumbers].every((n) => allowedNumbers.has(n));

        if (allNumbersVerified) {
          await pool.query(
            `UPDATE innings_summaries
             SET summary_text = $4, highlights = $5::jsonb, source = 'ai'
             WHERE match_id = $1 AND cycle_number = $2 AND innings = $3`,
            [
              info.matchId,
              info.cycleNumber,
              info.innings,
              parsed.data.summaryText,
              JSON.stringify(parsed.data.highlights),
            ],
          );
          finalSummary = {
            ...info.summary,
            summaryText: parsed.data.summaryText,
            highlights: parsed.data.highlights,
            source: 'ai',
          };
        }
      }
    } catch {
      // Keep deterministic template summary untouched
    }
  }

  await bus
    .publish(
      matchChannel(info.matchId),
      JSON.stringify({
        type: 'innings_summary',
        matchId: info.matchId,
        summary: finalSummary,
      }),
    )
    .catch(() => undefined);

  return finalSummary;
}
