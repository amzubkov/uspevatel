// Training points: how much work a session actually banked, per muscle.
//
// Every (exercise, muscle) pair carries 1-5 points — see muscleMap.ts. A logged
// set pays those points to every muscle the exercise marks, so one squat set
// pays 5 to the quads and 4 to the glutes at once. Pure: called from useMemo,
// never stored.

import { Exercise, WorkoutLog } from '../store/exerciseStore';
import {
  clampPoints,
  DAILY_COUNTER_MUSCLES,
  DEFAULT_PRIMARY_POINTS,
  DEFAULT_SECONDARY_POINTS,
  MuscleCode,
  MuscleMapping,
  POINTS_WEIGHT,
} from '../db/muscleMap';

// Per set is the default because 5 and 30 reps grow a muscle about equally when
// both are taken close to failure — per rep, a 30-rep plank set would outscore
// a heavy 5-rep squat set. Kept switchable: it is the user's call.
export type PointsUnit = 'set' | 'rep';
export const DEFAULT_POINTS_UNIT: PointsUnit = 'set';

// In rep mode a 10-rep set is worth the same as one set in set mode, so the two
// modes stay on a comparable scale and history does not jump by 10x.
export const REPS_PER_SET_EQUIVALENT = 10;

// Duration exercises (a 45-minute class) are logged in minutes. Same number as
// the rep rate by coincidence, named apart because they measure different
// things: 45 minutes buys 4.5 sets' worth of work.
export const MINUTES_PER_SET_EQUIVALENT = 10;

export interface MuscleContribution {
  code: MuscleCode;
  role: 'primary' | 'secondary';
  points: number; // 1..5
  weight: number; // share of a set, for weekly volume
}

// Muscles an exercise pays, with the points each is worth. Unmarked exercises
// (warm-up, stretching, football) pay nothing — they have no rows at all.
function buildContributions(
  primary: MuscleCode | undefined,
  secondary: readonly MuscleCode[],
  pointsFor: (code: MuscleCode) => number | undefined,
): MuscleContribution[] {
  const rows: MuscleContribution[] = [];
  const seen = new Set<MuscleCode>();
  const push = (code: MuscleCode, role: 'primary' | 'secondary') => {
    if (seen.has(code)) return;
    seen.add(code);
    const points = clampPoints(
      pointsFor(code),
      role === 'primary' ? DEFAULT_PRIMARY_POINTS : DEFAULT_SECONDARY_POINTS,
    );
    rows.push({ code, role, points, weight: POINTS_WEIGHT[points] });
  };
  if (primary) push(primary, 'primary');
  for (const code of secondary) push(code, 'secondary');
  return rows;
}

export function muscleContributions(exercise: Exercise): MuscleContribution[] {
  return buildContributions(
    exercise.primaryMuscle,
    exercise.secondaryMuscles ?? [],
    (code) => exercise.musclePoints?.[code],
  );
}

// Daily counters have no exercise row, so their marking is the static one from
// muscleMap. Unknown / cardio types return nothing and earn no points.
export function counterContributions(type: string): MuscleContribution[] {
  const mapping: MuscleMapping | undefined = DAILY_COUNTER_MUSCLES[type];
  if (!mapping) return [];
  return buildContributions(mapping.primary, mapping.secondary ?? [], (code) => mapping.points?.[code]);
}

// How many "set equivalents" one log line is worth before the muscle split.
function logVolume(log: WorkoutLog, unit: PointsUnit, durationBased: boolean): number {
  // A class has no sets to count, so its minutes are the volume — otherwise a
  // 15-minute stretch and a 60-minute class would score identically.
  if (durationBased) return Math.max(0, log.minutes ?? 0) / MINUTES_PER_SET_EQUIVALENT;
  const sets = log.setNum > 0 ? log.setNum : 1;
  if (unit === 'rep') return (sets * Math.max(0, log.reps)) / REPS_PER_SET_EQUIVALENT;
  return sets;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

// One daily-counter row: the type and how many reps were tapped in that day.
export interface CounterEntry {
  type: string;
  count: number;
  date: string;
}

export interface PointsSummary {
  total: number;
  byMuscle: Map<MuscleCode, number>;
  byExercise: Map<number, number>;
  // Counters have no exercise id, so they get their own bucket keyed by type.
  byCounter: Map<string, number>;
  byDate: Map<string, number>;
}

const emptySummary = (): PointsSummary => ({
  total: 0,
  byMuscle: new Map(),
  byExercise: new Map(),
  byCounter: new Map(),
  byDate: new Map(),
});

// Points earned over a date range, inclusive on both ends. `from` omitted means
// "everything up to `to`".
export function pointsSummary(params: {
  exercises: Exercise[];
  logs: WorkoutLog[];
  counters?: CounterEntry[];
  from?: string;
  to: string;
  unit?: PointsUnit;
}): PointsSummary {
  const { exercises, logs, counters, from, to, unit = DEFAULT_POINTS_UNIT } = params;
  const result = emptySummary();
  const inRange = (date: string) => date <= to && (!from || date >= from);

  const contributionsById = new Map<number, MuscleContribution[]>();
  const durationById = new Set<number>();
  for (const exercise of exercises) {
    const rows = muscleContributions(exercise);
    if (rows.length) contributionsById.set(exercise.id, rows);
    if (exercise.durationBased) durationById.add(exercise.id);
  }

  const bank = (rows: MuscleContribution[], volume: number, date: string): number => {
    let earned = 0;
    for (const row of rows) {
      const value = volume * row.points;
      result.byMuscle.set(row.code, (result.byMuscle.get(row.code) ?? 0) + value);
      earned += value;
    }
    result.byDate.set(date, (result.byDate.get(date) ?? 0) + earned);
    result.total += earned;
    return earned;
  };

  for (const log of logs) {
    if (!inRange(log.date)) continue;
    const rows = contributionsById.get(log.exerciseId);
    if (!rows) continue;
    const volume = logVolume(log, unit, durationById.has(log.exerciseId));
    if (!(volume > 0)) continue;
    const earned = bank(rows, volume, log.date);
    result.byExercise.set(log.exerciseId, (result.byExercise.get(log.exerciseId) ?? 0) + earned);
  }

  // Counters record a day's total — reps for the tapped movements, minutes for
  // the group classes — never sets, so both units convert the same way. An
  // estimate, but 50 tapped pull-ups are real training and used to score zero.
  for (const entry of counters ?? []) {
    if (!inRange(entry.date)) continue;
    const rows = counterContributions(entry.type);
    if (!rows.length) continue;
    const volume = Math.max(0, entry.count) / REPS_PER_SET_EQUIVALENT;
    if (!(volume > 0)) continue;
    const earned = bank(rows, volume, entry.date);
    result.byCounter.set(entry.type, (result.byCounter.get(entry.type) ?? 0) + earned);
  }

  result.total = round1(result.total);
  const maps: Map<any, number>[] = [result.byMuscle, result.byExercise, result.byCounter, result.byDate];
  for (const map of maps) {
    for (const [key, value] of map) map.set(key, round1(value));
  }
  return result;
}

// Points a single day banked — the number the day card and the diary show.
export function dayPoints(params: {
  exercises: Exercise[];
  logs: WorkoutLog[];
  counters?: CounterEntry[];
  date: string;
  unit?: PointsUnit;
}): number {
  return pointsSummary({ ...params, from: params.date, to: params.date }).total;
}

// What one exercise is worth per set (or per 10 reps), summed over its muscles.
// This is the "стоимость" shown next to the exercise in pickers and cards.
export function exercisePointValue(exercise: Exercise): number {
  return muscleContributions(exercise).reduce((sum, row) => sum + row.points, 0);
}
