import type { Pool } from 'pg';
import type { AiAdapter } from '../ai/provider.js';
import { matchExists } from '../matches/repository.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { matchChannel } from '../simulator/deliveryService.js';
import { moderateChatMessage } from './moderation.js';
import type { ChatRateLimiter } from './rateLimiter.js';

export interface ChatMessageRecord {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  moderationSource: 'ai' | 'local' | 'fallback';
  createdAt: string;
}

interface ChatRow {
  id: string;
  match_id: string;
  user_id: string;
  user_name: string;
  text: string;
  moderation_source: 'ai' | 'local' | 'fallback';
  created_at: Date;
}

function mapChatRow(row: ChatRow): ChatMessageRecord {
  return {
    id: row.id,
    matchId: row.match_id,
    userId: row.user_id,
    userName: row.user_name,
    text: row.text,
    moderationSource: row.moderation_source,
    createdAt: row.created_at.toISOString(),
  };
}

export async function getRecentChatMessages(
  pool: Pool,
  matchId: string,
  limit: number = 50,
): Promise<ChatMessageRecord[]> {
  const exists = await matchExists(pool, matchId);
  if (!exists) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const safeLimit = Math.max(1, Math.min(100, limit));
  const { rows } = await pool.query<ChatRow>(
    `SELECT id, match_id, user_id, user_name, text, moderation_source, created_at
     FROM chat_messages
     WHERE match_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [matchId, safeLimit],
  );
  return rows.map(mapChatRow).reverse();
}

export async function postChatMessage(
  pool: Pool,
  bus: RealtimeBus,
  rateLimiter: ChatRateLimiter,
  ai: AiAdapter | null,
  input: {
    matchId: string;
    userId: string;
    userName: string;
    text: string;
  },
): Promise<{
  message: ChatMessageRecord;
  rateLimited?: never;
} | {
  rateLimited: true;
  retryAfterSeconds: number;
}> {
  const exists = await matchExists(pool, input.matchId);
  if (!exists) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  // 1. Atomic sliding-window rate limit (5 msgs / 10s per user across all instances)
  const limit = await rateLimiter.check(input.userId);
  if (!limit.allowed) {
    return {
      rateLimited: true,
      retryAfterSeconds: limit.retryAfterSeconds,
    };
  }

  // 2. Moderation BEFORE persistence & broadcast (rejected messages NEVER enter DB or WS)
  const moderation = await moderateChatMessage(input.text, ai);
  if (!moderation.allowed) {
    throw new HttpError(422, moderation.reason, 'MODERATION_REJECTED');
  }

  // 3. Persist accepted message BEFORE broadcasting
  const { rows } = await pool.query<ChatRow>(
    `INSERT INTO chat_messages (
       match_id, user_id, user_name, text, moderation_status, moderation_source
     )
     VALUES ($1, $2, $3, $4, 'accepted', $5)
     RETURNING id, match_id, user_id, user_name, text, moderation_source, created_at`,
    [input.matchId, input.userId, input.userName, input.text, moderation.source],
  );

  const message = mapChatRow(rows[0]!);

  // 4. Broadcast over Redis/bus to all connected clients
  await bus
    .publish(
      matchChannel(input.matchId),
      JSON.stringify({
        type: 'chat',
        matchId: input.matchId,
        message,
      }),
    )
    .catch(() => undefined);

  return { message };
}

export async function deleteChatMessage(
  pool: Pool,
  bus: RealtimeBus,
  matchId: string,
  messageId: string,
): Promise<{ messageId: string }> {
  const exists = await matchExists(pool, matchId);
  if (!exists) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const { rows } = await pool.query<{ id: string }>(
    `DELETE FROM chat_messages
     WHERE match_id = $1 AND id = $2
     RETURNING id`,
    [matchId, messageId],
  );
  const deleted = rows[0];
  if (!deleted) {
    throw new HttpError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
  }

  await bus
    .publish(
      matchChannel(matchId),
      JSON.stringify({
        type: 'chat_deleted',
        matchId,
        messageId: deleted.id,
      }),
    )
    .catch(() => undefined);

  return { messageId: deleted.id };
}

export async function clearMatchChat(
  pool: Pool,
  bus: RealtimeBus,
  matchId: string,
): Promise<{ deletedCount: number }> {
  const exists = await matchExists(pool, matchId);
  if (!exists) {
    throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
  }

  const result = await pool.query(`DELETE FROM chat_messages WHERE match_id = $1`, [matchId]);
  const deletedCount = result.rowCount ?? 0;

  await bus
    .publish(
      matchChannel(matchId),
      JSON.stringify({
        type: 'chat_cleared',
        matchId,
        deletedCount,
      }),
    )
    .catch(() => undefined);

  return { deletedCount };
}
