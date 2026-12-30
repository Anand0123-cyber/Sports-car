import { TrackId } from './types';

export interface CareerLevelSpec {
  id: number;
  title: string;
  goalSummary: string;
  difficultyLabel: 'Easy' | 'Medium' | 'Hard' | 'Pro' | 'Legend';
  trackId: TrackId;
  laps: number;
  rewardCoins: number;
  awardsTrophy?: boolean;
  // Objective criteria
  maxPosition?: number; // e.g. 4 = Top 4, 1 = 1st Place
  nitroUsesRequired?: number;
  minPeakSpeedKmh?: number;
  timeLimitSec?: number;
  maxCollisions?: number; // e.g. 2 = fewer than 3, 0 = zero collisions
  hyperSpeedTargetSec?: number; // seconds at >= 350 km/h
  // Progressive AI tuning (matched to 340–350 KM/H normal hypercar range)
  aiBaseSpeed: number;
  aiMinSpeed: number;
  aiMaxSpeed: number;
  aiAggressive?: boolean;
}

export interface CareerRunMetrics {
  position: number;
  completedLaps: boolean;
  timedOut: boolean;
  raceTimeMs: number;
  nitroUses: number;
  peakSpeedKmh: number;
  collisions: number;
  hyperSpeedSec: number;
}

export interface CareerEvalResult {
  passed: boolean;
  reason: string | null;
}

export interface CareerHudState {
  title: string;
  goalLabel: string;
  progress: string;
  status: 'active' | 'done' | 'failed';
  timeLeftSec: number | null;
}

export const CAREER_LEVELS: CareerLevelSpec[] = [
  {
    id: 1,
    title: 'Rookie Debut',
    goalSummary: 'Finish 2 laps in Top 4',
    difficultyLabel: 'Easy',
    trackId: 'amalfi',
    laps: 2,
    rewardCoins: 200,
    maxPosition: 4,
    aiBaseSpeed: 232,
    aiMinSpeed: 192,
    aiMaxSpeed: 262,
  },
  {
    id: 2,
    title: 'Nitro Rush',
    goalSummary: 'Win 1st & use Nitro 3×',
    difficultyLabel: 'Easy',
    trackId: 'amalfi',
    laps: 2,
    rewardCoins: 250,
    maxPosition: 1,
    nitroUsesRequired: 3,
    aiBaseSpeed: 258,
    aiMinSpeed: 212,
    aiMaxSpeed: 294,
  },
  {
    id: 3,
    title: 'Speed Demon',
    goalSummary: 'Hit 480+ KM/H & Top 3',
    difficultyLabel: 'Medium',
    trackId: 'alpine',
    laps: 2,
    rewardCoins: 300,
    maxPosition: 3,
    minPeakSpeedKmh: 480,
    aiBaseSpeed: 274,
    aiMinSpeed: 222,
    aiMaxSpeed: 308,
  },
  {
    id: 4,
    title: 'Time Attack',
    goalSummary: 'Finish 2 laps in 75s',
    difficultyLabel: 'Medium',
    trackId: 'amalfi',
    laps: 2,
    rewardCoins: 350,
    timeLimitSec: 75,
    aiBaseSpeed: 280,
    aiMinSpeed: 228,
    aiMaxSpeed: 314,
  },
  {
    id: 5,
    title: 'Clean Driver',
    goalSummary: 'Top 3 with <3 collisions',
    difficultyLabel: 'Medium',
    trackId: 'alpine',
    laps: 2,
    rewardCoins: 400,
    maxPosition: 3,
    maxCollisions: 2,
    aiBaseSpeed: 286,
    aiMinSpeed: 234,
    aiMaxSpeed: 320,
  },
  {
    id: 6,
    title: 'Mid-Season Showdown',
    goalSummary: 'Finish 3 laps in Top 2',
    difficultyLabel: 'Hard',
    trackId: 'tokyo',
    laps: 3,
    rewardCoins: 450,
    maxPosition: 2,
    aiBaseSpeed: 302,
    aiMinSpeed: 248,
    aiMaxSpeed: 334,
  },
  {
    id: 7,
    title: 'Hyper-Speed Blitz',
    goalSummary: '8s at 350+ KM/H & Top 3',
    difficultyLabel: 'Hard',
    trackId: 'alpine',
    laps: 3,
    rewardCoins: 500,
    maxPosition: 3,
    hyperSpeedTargetSec: 8,
    aiBaseSpeed: 308,
    aiMinSpeed: 254,
    aiMaxSpeed: 338,
  },
  {
    id: 8,
    title: 'Precision Time Trial',
    goalSummary: 'Finish 3 laps under 105s',
    difficultyLabel: 'Pro',
    trackId: 'tokyo',
    laps: 3,
    rewardCoins: 600,
    timeLimitSec: 105,
    aiBaseSpeed: 318,
    aiMinSpeed: 262,
    aiMaxSpeed: 344,
    aiAggressive: true,
  },
  {
    id: 9,
    title: 'Untouchable',
    goalSummary: 'Win 1st with 0 collisions',
    difficultyLabel: 'Pro',
    trackId: 'alpine',
    laps: 3,
    rewardCoins: 750,
    maxPosition: 1,
    maxCollisions: 0,
    aiBaseSpeed: 326,
    aiMinSpeed: 270,
    aiMaxSpeed: 350,
    aiAggressive: true,
  },
  {
    id: 10,
    title: 'Apex Grand Finale',
    goalSummary: 'Win 1st (3-lap Finale)',
    difficultyLabel: 'Legend',
    trackId: 'tokyo',
    laps: 3,
    rewardCoins: 1000,
    maxPosition: 1,
    awardsTrophy: true,
    aiBaseSpeed: 336,
    aiMinSpeed: 280,
    aiMaxSpeed: 356,
    aiAggressive: true,
  },
];

export function getCareerLevel(levelId: number | null | undefined): CareerLevelSpec | null {
  if (!levelId) return null;
  return CAREER_LEVELS.find((lvl) => lvl.id === levelId) ?? null;
}

export function evaluateCareerObjective(
  level: CareerLevelSpec,
  metrics: CareerRunMetrics
): CareerEvalResult {
  if (metrics.timedOut || (level.timeLimitSec && metrics.raceTimeMs / 1000 > level.timeLimitSec)) {
    return { passed: false, reason: `Time expired (${level.timeLimitSec}s limit).` };
  }
  if (!metrics.completedLaps) {
    return { passed: false, reason: 'Finish all required laps.' };
  }
  if (level.maxPosition !== undefined && metrics.position > level.maxPosition) {
    return {
      passed: false,
      reason:
        level.maxPosition === 1
          ? `Finished P${metrics.position} — 1st Place required.`
          : `Finished P${metrics.position} — Top ${level.maxPosition} required.`,
    };
  }
  if (level.nitroUsesRequired !== undefined && metrics.nitroUses < level.nitroUsesRequired) {
    return {
      passed: false,
      reason: `Used Nitro ${metrics.nitroUses}/${level.nitroUsesRequired} times.`,
    };
  }
  if (level.minPeakSpeedKmh !== undefined && metrics.peakSpeedKmh < level.minPeakSpeedKmh) {
    return {
      passed: false,
      reason: `Top speed ${Math.round(metrics.peakSpeedKmh)} KM/H — reach ${level.minPeakSpeedKmh}+ KM/H.`,
    };
  }
  if (level.maxCollisions !== undefined && metrics.collisions > level.maxCollisions) {
    return {
      passed: false,
      reason:
        level.maxCollisions === 0
          ? `${metrics.collisions} collision${metrics.collisions === 1 ? '' : 's'} — 0 required.`
          : `${metrics.collisions} collisions — keep under ${level.maxCollisions + 1}.`,
    };
  }
  if (level.hyperSpeedTargetSec !== undefined && metrics.hyperSpeedSec < level.hyperSpeedTargetSec) {
    return {
      passed: false,
      reason: `Held 350+ KM/H for ${metrics.hyperSpeedSec.toFixed(1)}s — need ${level.hyperSpeedTargetSec}s.`,
    };
  }
  return { passed: true, reason: null };
}

export function buildCareerHudState(
  level: CareerLevelSpec,
  live: {
    position: number;
    raceTimeMs: number;
    nitroUses: number;
    peakSpeedKmh: number;
    collisions: number;
    hyperSpeedSec: number;
  }
): CareerHudState {
  const timeLeftSec = level.timeLimitSec
    ? Math.max(0, level.timeLimitSec - live.raceTimeMs / 1000)
    : null;

  if (level.timeLimitSec) {
    return {
      title: `LVL ${level.id} · ${level.title}`,
      goalLabel: level.goalSummary,
      progress: `Time Left: ${Math.ceil(timeLeftSec ?? 0)}s`,
      status: (timeLeftSec ?? 0) <= 0 ? 'failed' : (timeLeftSec ?? 0) < 12 ? 'failed' : 'active',
      timeLeftSec,
    };
  }

  if (level.nitroUsesRequired !== undefined) {
    const nitroDone = live.nitroUses >= level.nitroUsesRequired;
    const posDone = level.maxPosition ? live.position <= level.maxPosition : true;
    return {
      title: `LVL ${level.id} · ${level.title}`,
      goalLabel: `1st & Nitro (${live.nitroUses}/${level.nitroUsesRequired})`,
      progress: `P${live.position} · Nitro ${Math.min(live.nitroUses, level.nitroUsesRequired)}/${level.nitroUsesRequired}`,
      status: nitroDone && posDone ? 'done' : 'active',
      timeLeftSec: null,
    };
  }

  if (level.minPeakSpeedKmh !== undefined) {
    const speedDone = live.peakSpeedKmh >= level.minPeakSpeedKmh;
    const posDone = level.maxPosition ? live.position <= level.maxPosition : true;
    return {
      title: `LVL ${level.id} · ${level.title}`,
      goalLabel: `Goal: ${level.minPeakSpeedKmh}+ KM/H & Top ${level.maxPosition}`,
      progress: speedDone
        ? `Peak ${Math.round(live.peakSpeedKmh)} KM/H ✓ · P${live.position}`
        : `Peak ${Math.round(live.peakSpeedKmh)}/${level.minPeakSpeedKmh} · P${live.position}`,
      status: speedDone && posDone ? 'done' : 'active',
      timeLeftSec: null,
    };
  }

  if (level.maxCollisions !== undefined) {
    const failed = live.collisions > level.maxCollisions;
    const posDone = level.maxPosition ? live.position <= level.maxPosition : true;
    const limitText = level.maxCollisions === 0 ? '0' : `<${level.maxCollisions + 1}`;
    return {
      title: `LVL ${level.id} · ${level.title}`,
      goalLabel: `Goal: ${level.maxPosition === 1 ? '1st' : `Top ${level.maxPosition}`} · Hits ${limitText}`,
      progress: `Hits: ${live.collisions}${level.maxCollisions > 0 ? `/${level.maxCollisions}` : ''} · P${live.position}`,
      status: failed ? 'failed' : posDone ? 'done' : 'active',
      timeLeftSec: null,
    };
  }

  if (level.hyperSpeedTargetSec !== undefined) {
    const speedDone = live.hyperSpeedSec >= level.hyperSpeedTargetSec;
    const posDone = level.maxPosition ? live.position <= level.maxPosition : true;
    return {
      title: `LVL ${level.id} · ${level.title}`,
      goalLabel: `Goal: 350+ KM/H for ${level.hyperSpeedTargetSec}s`,
      progress: `${Math.min(level.hyperSpeedTargetSec, live.hyperSpeedSec).toFixed(1)}/${level.hyperSpeedTargetSec}s · P${live.position}`,
      status: speedDone && posDone ? 'done' : 'active',
      timeLeftSec: null,
    };
  }

  const posDone = level.maxPosition ? live.position <= level.maxPosition : true;
  return {
    title: `LVL ${level.id} · ${level.title}`,
    goalLabel: level.maxPosition === 1 ? 'Goal: Win 1st Place' : `Goal: Finish Top ${level.maxPosition}`,
    progress: `Now P${live.position}`,
    status: posDone ? 'done' : 'active',
    timeLeftSec: null,
  };
}
