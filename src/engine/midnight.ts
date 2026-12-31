export const REBIRTH_IMPACT_SEC = 69.2;
export const MIDNIGHT_ARRIVAL_WINDOW_MS = 90_000;

export type MidnightSyncStage = 'standby' | 'countdown-sync' | 'arrived' | 'post';

export interface MidnightStatus {
  targetYear: number;
  targetTimestampMs: number;
  remainingMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  milliseconds: number;
  formattedClock: string;
  isWithinFinalMinute: boolean;
  isWithinSequenceWindow: boolean;
  hasArrivedInWindow: boolean;
  isPost2027: boolean;
}

export interface MidnightSyncEvaluation {
  stage: MidnightSyncStage;
  /** Exact wall-clock synced cinematic timeline timestamp (seconds), or null while in standby/post */
  timelineSec: number | null;
  /** Milliseconds remaining until 00:00:00.000 rebirth impact (0 once reached) */
  remainingMs: number;
  /** Seconds remaining until the 69.2s pre-midnight cinematic launch begins */
  secUntilLaunch: number;
}

/**
 * Computes synchronized local New Year countdown state.
 * Targets 2027-01-01 00:00:00.000 local time while in 2026 or earlier;
 * after Jan 1, 2027 (once the arrival window completes), smoothly targets next Jan 1
 * so normal playback continues seamlessly after New Year's Eve.
 */
export function computeMidnightStatus(nowDate: Date): MidnightStatus {
  const nowMs = nowDate.getTime();
  const currentYear = nowDate.getFullYear();

  const jan1_2027 = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

  let targetYear = 2027;
  let targetMs = jan1_2027;
  let isPost2027 = false;

  if (nowMs > jan1_2027 + MIDNIGHT_ARRIVAL_WINDOW_MS) {
    isPost2027 = true;
    targetYear = currentYear + 1;
    targetMs = new Date(targetYear, 0, 1, 0, 0, 0, 0).getTime();
  }

  const diffMs = targetMs - nowMs;
  const hasArrivedInWindow = diffMs <= 0 && diffMs >= -MIDNIGHT_ARRIVAL_WINDOW_MS;
  const remainingMs = Math.max(0, diffMs);

  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const milliseconds = remainingMs % 1000;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const formattedClock =
    days > 0
      ? `${days}d ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
      : `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;

  return {
    targetYear,
    targetTimestampMs: targetMs,
    remainingMs,
    days,
    hours,
    minutes,
    seconds,
    milliseconds,
    formattedClock,
    isWithinFinalMinute: remainingMs > 0 && remainingMs <= 60_000,
    isWithinSequenceWindow: remainingMs > 0 && remainingMs <= REBIRTH_IMPACT_SEC * 1000,
    hasArrivedInWindow,
    isPost2027,
  };
}

/**
 * Wall-clock synchronization mapper for Midnight Mode and Midnight Preview Mode.
 * Locks Phase 6 Rebirth Impact (69.2s) to exact `targetTimestampMs` (00:00:00.000 local time):
 * - T - 69.2s -> timelineSec = 0.0s  (Phase I begins)
 * - T -  9.7s -> timelineSec = 59.5s (Phase IV: The Final Second)
 * - T -  0.7s -> timelineSec = 68.5s (Phase V: Absolute Silence)
 * - T -  0.0s -> timelineSec = 69.2s (Phase VI: Rebirth Impact!)
 * - T +  4.4s -> timelineSec = 73.6s (Monumental 2027 Sculpture crystallized)
 * - T + 11.3s -> timelineSec = 80.5s (Phase VII: Eternity)
 *
 * Because this derives directly from elapsed wall-clock time, temporary frame drops or
 * browser-tab throttling recover automatically to the exact millisecond without drift.
 */
export function computeMidnightSyncTimeline(
  nowMs: number,
  targetTimestampMs: number
): MidnightSyncEvaluation {
  const diffMs = targetTimestampMs - nowMs;
  const launchLeadMs = REBIRTH_IMPACT_SEC * 1000;

  if (diffMs > launchLeadMs) {
    return {
      stage: 'standby',
      timelineSec: null,
      remainingMs: diffMs,
      secUntilLaunch: (diffMs - launchLeadMs) / 1000,
    };
  }

  if (diffMs > 0) {
    const timelineSec = Math.max(0, REBIRTH_IMPACT_SEC - diffMs / 1000);
    return {
      stage: 'countdown-sync',
      timelineSec,
      remainingMs: diffMs,
      secUntilLaunch: 0,
    };
  }

  const afterMs = -diffMs;
  if (afterMs <= MIDNIGHT_ARRIVAL_WINDOW_MS) {
    return {
      stage: 'arrived',
      timelineSec: REBIRTH_IMPACT_SEC + afterMs / 1000,
      remainingMs: 0,
      secUntilLaunch: 0,
    };
  }

  return {
    stage: 'post',
    timelineSec: null,
    remainingMs: 0,
    secUntilLaunch: 0,
  };
}

/**
 * Creates a virtual midnight target timestamp `leadSeconds` ahead of `nowMs`
 * so users can preview the full synchronized countdown -> silence -> 00:00:00 rebirth -> 2027
 * experience through the exact same wall-clock sync engine.
 */
export function createMidnightPreviewTarget(nowMs: number, leadSeconds = 14): number {
  const clampedLead = Math.max(3, Math.min(REBIRTH_IMPACT_SEC, leadSeconds));
  return nowMs + Math.round(clampedLead * 1000);
}
