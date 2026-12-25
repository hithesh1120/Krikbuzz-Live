import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  applyDelivery,
  buildDeterministicInningsSummary,
  pickRandomDelivery,
  type BallRecord,
  type DeliveryInput,
  type InningsState,
  type InningsSummaryRecord,
  type MatchStateJson,
  type ScoreSnapshot,
  type SquadPlayerRef,
} from '@krikbuzz/shared';
import { withTransaction } from '../database/tx.js';
import { createInitialInningsState, createInitialMatchState } from '../matches/seedData.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { RealtimeBus } from '../realtime/redis.js';

export interface BowlDeliveryResult {
  ball: BallRecord;
  scoreSnapshot: ScoreSnapshot;
  overCompleted: boolean;
  completedOverNumber: number | null;
  completedOverRuns: number | null;
  completedInnings: 1 | 2 | null;
  cycleRolledOver: boolean;
  inningsSummary: InningsSummaryRecord | null;
  outboxEventId: string;
}

export interface DeliveryHooks {
  onOverCompleted?: (info: {
    matchId: string;
    cycleNumber: number;
    innings: 1 | 2;
    overNumber: number;
    actualRuns: number;
  }) => Promise<void>;
  onInningsCompleted?: (info: {
    matchId: string;
    cycleNumber: number;
    innings: 1 | 2;
    summary: InningsSummaryRecord;
  }) => Promise<void>;
  onBallCommitted?: (result: BowlDeliveryResult) => void;
}

interface MatchLockRow {
  id: string;
  home_team_id: string;
  home_team_name: string;
  away_team_id: string;
  away_team_name: string;
  max_overs: number;
  current_cycle: number;
  current_innings: 1 | 2;
  next_seq: string;
  state_json: MatchStateJson;
}

interface PlayerRow {
  id: string;
  team_id: string;
  display_name: string;
  role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';
  batting_order: number;
  is_captain: boolean;
}

export function matchChannel(matchId: string): string {
  return `krikbuzz:match:${matchId}`;
}

function buildSnapshotFromInnings(
  cycleNumber: number,
  inn: InningsState,
): ScoreSnapshot {
  return {
    cycleNumber,
    innings: inn.innings,
    battingTeamId: inn.battingTeamId,
    battingTeamName: inn.battingTeamName,
    bowlingTeamId: inn.bowlingTeamId,
    bowlingTeamName: inn.bowlingTeamName,
    runs: inn.runs,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: inn.overs,
    runRate: inn.runRate,
    requiredRunRate: inn.requiredRunRate,
    target: inn.target,
    isFreeHit: inn.isFreeHit,
    extras: inn.extras,
    strikerId: inn.strikerId,
    strikerName: inn.batters[inn.strikerId]?.name ?? inn.strikerId,
    nonStrikerId: inn.nonStrikerId,
    nonStrikerName: inn.batters[inn.nonStrikerId]?.name ?? inn.nonStrikerId,
    bowlerId: inn.bowlerId,
    bowlerName: inn.bowlers[inn.bowlerId]?.name ?? inn.bowlerId,
  };
}

/**
 * Single authoritative code path for both automatic simulator and admin simulate endpoint.
 * Persists the ball, updated match state, optional innings summary, and outbox event in one
 * PostgreSQL transaction before publishing to Redis/WebSockets.
 */
export async function bowlDelivery(
  pool: Pool,
  bus: RealtimeBus,
  matchId: string,
  options: {
    delivery?: DeliveryInput;
    rng?: () => number;
    hooks?: DeliveryHooks;
  } = {},
): Promise<BowlDeliveryResult> {
  const result = await withTransaction(pool, async (client: PoolClient) => {
    const matchRes = await client.query<MatchLockRow>(
      `SELECT id, home_team_id, home_team_name, away_team_id, away_team_name,
              max_overs, current_cycle, current_innings, next_seq, state_json
       FROM matches
       WHERE id = $1
       FOR UPDATE`,
      [matchId],
    );

    const match = matchRes.rows[0];
    if (!match) {
      throw new HttpError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const playersRes = await client.query<PlayerRow>(
      `SELECT id, team_id, display_name, role, batting_order, is_captain
       FROM players
       WHERE match_id = $1
       ORDER BY team_id ASC, batting_order ASC`,
      [matchId],
    );

    const state = match.state_json;
    const currentInningsNum = match.current_innings;
    const currentInningsState =
      currentInningsNum === 2 && state.innings2 ? state.innings2 : state.innings1;

    const battingSquad: SquadPlayerRef[] = playersRes.rows
      .filter((p) => p.team_id === currentInningsState.battingTeamId)
      .map((p) => ({
        id: p.id,
        displayName: p.display_name,
        role: p.role,
        battingOrder: p.batting_order,
      }));
    const bowlingSquad: SquadPlayerRef[] = playersRes.rows
      .filter((p) => p.team_id === currentInningsState.bowlingTeamId)
      .map((p) => ({
        id: p.id,
        displayName: p.display_name,
        role: p.role,
        battingOrder: p.batting_order,
      }));

    const deliveryInput = options.delivery ?? pickRandomDelivery(options.rng ?? Math.random);
    const applied = applyDelivery(currentInningsState, deliveryInput, {
      maxOvers: match.max_overs,
      battingSquad,
      bowlingSquad,
    });

    const seq = Number(match.next_seq);
    const cycleNumber = match.current_cycle;
    const scoreSnapshot = buildSnapshotFromInnings(cycleNumber, applied.innings);

    const insertedBallRes = await client.query<{ id: string; created_at: Date }>(
      `INSERT INTO balls (
         match_id, seq, cycle_number, innings, over_number, ball_in_over,
         striker_id, non_striker_id, bowler_id,
         runs_off_bat, runs_extras, total_runs, extra_type,
         is_legal, is_free_hit, is_wicket, wicket_type, dismissed_player_id,
         score_snapshot, commentary_text, commentary_source
       )
       VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9,
         $10, $11, $12, $13,
         $14, $15, $16, $17, $18,
         $19::jsonb, $20, 'template'
       )
       RETURNING id, created_at`,
      [
        matchId,
        seq,
        cycleNumber,
        currentInningsNum,
        applied.overNumber,
        applied.ballInOver,
        applied.strikerId,
        applied.nonStrikerId,
        applied.bowlerId,
        applied.runsOffBat,
        applied.runsExtras,
        applied.totalRuns,
        applied.extraType,
        applied.isLegal,
        applied.wasFreeHit,
        applied.isWicket,
        applied.wicketType,
        applied.dismissedPlayerId,
        JSON.stringify(scoreSnapshot),
        applied.commentaryText,
      ],
    );

    const insertedBall = insertedBallRes.rows[0]!;
    const ball: BallRecord = {
      id: insertedBall.id,
      matchId,
      seq,
      cycleNumber,
      innings: currentInningsNum,
      overNumber: applied.overNumber,
      ballInOver: applied.ballInOver,
      strikerId: applied.strikerId,
      strikerName: applied.strikerName,
      nonStrikerId: applied.nonStrikerId,
      nonStrikerName: applied.nonStrikerName,
      bowlerId: applied.bowlerId,
      bowlerName: applied.bowlerName,
      runsOffBat: applied.runsOffBat,
      runsExtras: applied.runsExtras,
      totalRuns: applied.totalRuns,
      extraType: applied.extraType,
      isLegal: applied.isLegal,
      isFreeHit: applied.wasFreeHit,
      isWicket: applied.isWicket,
      wicketType: applied.wicketType,
      dismissedPlayerId: applied.dismissedPlayerId,
      dismissedPlayerName: applied.dismissedPlayerName,
      scoreSnapshot,
      commentaryText: applied.commentaryText,
      commentarySource: 'template',
      createdAt: insertedBall.created_at.toISOString(),
    };

    // Update match state & handle zero-gap innings/cycle transitions
    let nextCycle = cycleNumber;
    let nextInnings: 1 | 2 = currentInningsNum;
    let nextState: MatchStateJson =
      currentInningsNum === 1
        ? { ...state, innings1: applied.innings }
        : { ...state, innings2: applied.innings };

    let completedInnings: 1 | 2 | null = null;
    let cycleRolledOver = false;
    let inningsSummary: InningsSummaryRecord | null = null;

    if (applied.inningsCompleted) {
      completedInnings = currentInningsNum;
      const computed = buildDeterministicInningsSummary(applied.innings);
      const summaryInsert = await client.query<{ created_at: Date }>(
        `INSERT INTO innings_summaries (
           match_id, cycle_number, innings, summary_text, highlights, stats, source
         )
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'template')
         ON CONFLICT (match_id, cycle_number, innings) DO UPDATE
           SET summary_text = EXCLUDED.summary_text
         RETURNING created_at`,
        [
          matchId,
          cycleNumber,
          currentInningsNum,
          computed.summaryText,
          JSON.stringify(computed.highlights),
          JSON.stringify(computed.stats),
        ],
      );
      inningsSummary = {
        cycleNumber,
        innings: currentInningsNum,
        summaryText: computed.summaryText,
        highlights: computed.highlights,
        stats: computed.stats,
        source: 'template',
        createdAt: summaryInsert.rows[0]!.created_at.toISOString(),
      };

      const seedPlayers = playersRes.rows.map((p) => ({
        id: p.id,
        teamId: p.team_id,
        displayName: p.display_name,
        role: p.role,
        battingOrder: p.batting_order,
        isCaptain: p.is_captain,
      }));

      if (currentInningsNum === 1) {
        nextInnings = 2;
        nextState = {
          ...nextState,
          innings2: createInitialInningsState(
            2,
            applied.innings.bowlingTeamId,
            applied.innings.bowlingTeamName,
            applied.innings.battingTeamId,
            applied.innings.battingTeamName,
            seedPlayers,
            applied.innings.runs + 1,
          ),
        };
      } else {
        // Match complete → start new cycle seamlessly while keeping global next_seq increasing!
        nextCycle = cycleNumber + 1;
        nextInnings = 1;
        cycleRolledOver = true;
        const nextBatFirst: 'DCB' | 'MRM' =
          nextCycle % 2 === 1 ? 'DCB' : 'MRM';
        const freshState = createInitialMatchState(seedPlayers, nextBatFirst);
        freshState.lastResult = applied.innings.resultText;
        nextState = freshState;
      }
    }

    await client.query(
      `UPDATE matches
       SET current_cycle = $2,
           current_innings = $3,
           next_seq = $4,
           state_json = $5::jsonb,
           updated_at = NOW()
       WHERE id = $1`,
      [matchId, nextCycle, nextInnings, seq + 1, JSON.stringify(nextState)],
    );

    const outboxEventId = randomUUID();
    const channel = matchChannel(matchId);
    const eventPayload = {
      type: 'ball' as const,
      seq,
      eventId: outboxEventId,
      matchId,
      cycleNumber,
      ball,
      scoreSnapshot,
      cycleRolledOver,
      nextCycle,
      nextInnings,
    };

    await client.query(
      `INSERT INTO outbox_events (event_id, match_id, channel, event_type, seq, payload)
       VALUES ($1, $2, $3, 'ball', $4, $5::jsonb)`,
      [outboxEventId, matchId, channel, seq, JSON.stringify(eventPayload)],
    );

    return {
      ball,
      scoreSnapshot,
      overCompleted: applied.overCompleted,
      completedOverNumber: applied.completedOverNumber,
      completedOverRuns: applied.completedOverRuns,
      completedInnings,
      cycleRolledOver,
      inningsSummary,
      outboxEventId,
      channel,
      eventPayload,
    };
  });

  // Publish AFTER transaction commit — never block on AI calls or slow subscribers
  try {
    await bus.publish(result.channel, JSON.stringify(result.eventPayload));
    await pool.query(
      `UPDATE outbox_events SET published_at = NOW(), attempts = attempts + 1 WHERE event_id = $1`,
      [result.outboxEventId],
    );
  } catch (err) {
    await pool
      .query(
        `UPDATE outbox_events SET attempts = attempts + 1, last_error = $2 WHERE event_id = $1`,
        [result.outboxEventId, err instanceof Error ? err.message : 'publish_failed'],
      )
      .catch(() => undefined);
  }

  const returnValue: BowlDeliveryResult = {
    ball: result.ball,
    scoreSnapshot: result.scoreSnapshot,
    overCompleted: result.overCompleted,
    completedOverNumber: result.completedOverNumber,
    completedOverRuns: result.completedOverRuns,
    completedInnings: result.completedInnings,
    cycleRolledOver: result.cycleRolledOver,
    inningsSummary: result.inningsSummary,
    outboxEventId: result.outboxEventId,
  };

  if (options.hooks?.onBallCommitted) {
    options.hooks.onBallCommitted(returnValue);
  }

  if (
    result.overCompleted &&
    result.completedOverNumber !== null &&
    result.completedOverRuns !== null &&
    options.hooks?.onOverCompleted
  ) {
    void options.hooks
      .onOverCompleted({
        matchId,
        cycleNumber: result.ball.cycleNumber,
        innings: result.ball.innings,
        overNumber: result.completedOverNumber,
        actualRuns: result.completedOverRuns,
      })
      .catch(() => undefined);
  }

  if (result.inningsSummary && result.completedInnings !== null && options.hooks?.onInningsCompleted) {
    void options.hooks
      .onInningsCompleted({
        matchId,
        cycleNumber: result.inningsSummary.cycleNumber,
        innings: result.completedInnings,
        summary: result.inningsSummary,
      })
      .catch(() => undefined);
  }

  return returnValue;
}
