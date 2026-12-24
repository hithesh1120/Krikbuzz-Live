import type { Pool } from 'pg';
import type { AppEnv } from '../config/env.js';
import { DEMO_MATCH_ID } from '../matches/seedData.js';
import type { RealtimeBus } from '../realtime/redis.js';
import { bowlDelivery, type DeliveryHooks } from './deliveryService.js';
import { createLeaderLease, type LeaderLease } from './leaderLock.js';

export interface SimulatorController {
  start(): void;
  stop(): Promise<void>;
  pause(): void;
  resume(): void;
  isPaused(): boolean;
  isLeader(): boolean;
}

const LEASE_TTL_MS = 10_000;
const RENEW_INTERVAL_MS = 3_000;

export function createSimulatorRunner(
  pool: Pool,
  bus: RealtimeBus,
  env: AppEnv,
  hooks: DeliveryHooks = {},
): SimulatorController {
  const lease: LeaderLease = createLeaderLease(
    bus.getCommandClient(),
    `krikbuzz:sim:leader:${DEMO_MATCH_ID}`,
    LEASE_TTL_MS,
  );

  let stopped = false;
  let paused = false;
  let currentlyLeader = false;
  let ticking = false;
  let tickTimer: NodeJS.Timeout | null = null;
  let leaseTimer: NodeJS.Timeout | null = null;

  const log = (event: string, extra: Record<string, unknown> = {}) => {
    if (env.NODE_ENV === 'test') return;
    console.log(JSON.stringify({ event, instanceId: env.INSTANCE_ID, ...extra }));
  };

  const stopTicking = () => {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const startTicking = () => {
    if (tickTimer) return;
    const intervalMs = Math.max(500, Math.min(2800, env.BALL_INTERVAL_MS));

    const runOneBall = async () => {
      if (stopped || paused || !currentlyLeader || ticking) return;
      ticking = true;
      try {
        const res = await bowlDelivery(pool, bus, DEMO_MATCH_ID, { hooks });
        log('sim_ball', {
          seq: res.ball.seq,
          cycle: res.ball.cycleNumber,
          innings: res.ball.innings,
          over: res.ball.overNumber,
          runs: res.ball.totalRuns,
          wicket: res.ball.isWicket,
        });
      } catch (err) {
        log('sim_ball_error', {
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        ticking = false;
      }
    };

    void runOneBall();
    tickTimer = setInterval(() => void runOneBall(), intervalMs);
  };

  const manageLease = async () => {
    if (stopped) return;
    try {
      if (!currentlyLeader) {
        const acquired = await lease.acquire();
        if (acquired) {
          currentlyLeader = true;
          log('sim_leader_acquired', { localFallback: lease.isLocalFallback });
          startTicking();
        }
      } else {
        const renewed = await lease.renew();
        if (!renewed) {
          currentlyLeader = false;
          stopTicking();
          log('sim_leader_lost');
        }
      }
    } catch (err) {
      if (currentlyLeader) {
        currentlyLeader = false;
        stopTicking();
      }
      log('sim_lease_error', {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return {
    start() {
      if (!env.SIMULATOR_ENABLED) {
        log('sim_disabled');
        return;
      }
      void manageLease();
      leaseTimer = setInterval(() => void manageLease(), RENEW_INTERVAL_MS);
    },
    async stop() {
      stopped = true;
      stopTicking();
      if (leaseTimer) {
        clearInterval(leaseTimer);
        leaseTimer = null;
      }
      if (currentlyLeader) {
        currentlyLeader = false;
        await lease.release().catch(() => undefined);
        log('sim_leader_released');
      }
    },
    pause() {
      paused = true;
      log('sim_paused');
    },
    resume() {
      paused = false;
      log('sim_resumed');
    },
    isPaused() {
      return paused;
    },
    isLeader() {
      return currentlyLeader;
    },
  };
}
