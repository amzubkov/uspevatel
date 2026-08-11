// Per-muscle training state for the selected date: how much the muscle matters
// in the active profile, how long since it was worked, and how many sets it got
// over the last 7 days. Pure — called from a useMemo, not stored in zustand.

import { Exercise, Muscle, WorkoutLog } from '../store/exerciseStore';
import { MuscleCode, PRIMARY_WEIGHT, SECONDARY_WEIGHT } from '../db/muscleMap';

export type VolumeState = 'zero' | 'under' | 'ok' | 'over';

export interface MuscleStat {
  code: MuscleCode;
  name: string;
  short: string;
  priority: number;
  lastDate: string | null;
  daysSince: number | null; // null = never trained
  setsLast7: number;        // weighted: primary 1.0, secondary 0.5
  targetMin: number;
  targetMax: number;
  volumeState: VolumeState;
}

// Weekly set targets per priority. Without a band, "18 sets" is just a number:
// nothing can tell an overworked muscle from a well-covered one, so planning
// only ever pushed volume up.
export function volumeTarget(priority: number): { min: number; max: number } {
  if (priority >= 9) return { min: 10, max: 14 };
  if (priority >= 7) return { min: 6, max: 10 };
  if (priority >= 5) return { min: 4, max: 6 };
  if (priority >= 3) return { min: 2, max: 4 };
  return { min: 0, max: 2 };
}

function volumeState(sets: number, target: { min: number; max: number }): VolumeState {
  if (sets <= 0) return 'zero';
  if (sets < target.min) return 'under';
  if (sets > target.max) return 'over';
  return 'ok';
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Local-midnight parsing keeps the diff in whole days regardless of timezone.
function dayDiff(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((new Date(ty, tm - 1, td).getTime() - new Date(fy, fm - 1, fd).getTime()) / DAY_MS);
}

function shift(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function muscleStats(params: {
  muscles: Muscle[];
  exercises: Exercise[];
  logs: WorkoutLog[];
  priorities: Record<string, number>;
  date: string;
}): MuscleStat[] {
  const { muscles, exercises, logs, priorities, date } = params;

  const roleByExercise = new Map<number, { primary?: MuscleCode; secondary: MuscleCode[] }>();
  for (const exercise of exercises) {
    if (!exercise.primaryMuscle && !exercise.secondaryMuscles?.length) continue;
    roleByExercise.set(exercise.id, {
      primary: exercise.primaryMuscle,
      secondary: exercise.secondaryMuscles ?? [],
    });
  }

  const lastDate = new Map<MuscleCode, string>();
  const sets7 = new Map<MuscleCode, number>();
  const weekStart = shift(date, -6);

  for (const log of logs) {
    // Only work up to the selected day — planning a past date must not see
    // sets logged after it.
    if (log.date > date) continue;
    const roles = roleByExercise.get(log.exerciseId);
    if (!roles) continue;
    const involved: [MuscleCode, number][] = [];
    if (roles.primary) involved.push([roles.primary, PRIMARY_WEIGHT]);
    for (const code of roles.secondary) involved.push([code, SECONDARY_WEIGHT]);

    for (const [code, weight] of involved) {
      const known = lastDate.get(code);
      if (!known || log.date > known) lastDate.set(code, log.date);
      if (log.date >= weekStart) sets7.set(code, (sets7.get(code) ?? 0) + log.setNum * weight);
    }
  }

  return muscles
    .map((muscle) => {
      const last = lastDate.get(muscle.code) ?? null;
      const priority = priorities[muscle.code] ?? 5;
      const sets = Math.round((sets7.get(muscle.code) ?? 0) * 10) / 10;
      const target = volumeTarget(priority);
      return {
        code: muscle.code,
        name: muscle.name,
        short: muscle.short,
        priority,
        lastDate: last,
        daysSince: last ? dayDiff(last, date) : null,
        setsLast7: sets,
        targetMin: target.min,
        targetMax: target.max,
        volumeState: volumeState(sets, target),
      };
    })
    .sort((a, b) => b.priority - a.priority || (b.daysSince ?? 999) - (a.daysSince ?? 999));
}

// Sets a planned exercise is expected to bring. Priority: the target the plan
// carries (AI or manual), then what was actually done last session, then a
// default working block.
export const DEFAULT_PLANNED_SETS = 4;

function lastSessionSets(logs: WorkoutLog[], exerciseId: number, date: string): number | null {
  let day: string | null = null;
  let sets = 0;
  for (const log of logs) {
    if (log.exerciseId !== exerciseId || log.date >= date) continue;
    if (day === null) day = log.date;          // logs arrive date-desc
    if (log.date !== day) continue;
    sets += log.setNum;
  }
  return day === null ? null : sets;
}

// What today's plan will add per muscle, using the same 1.0/0.5 role weights as
// the weekly count. Items already logged today must be excluded by the caller —
// their sets are in setsLast7 already.
export function plannedSetsByMuscle(params: {
  exercises: Exercise[];
  logs: WorkoutLog[];
  items: { exerciseId: number; sets?: number }[];
  date: string;
}): Map<MuscleCode, number> {
  const { exercises, logs, items, date } = params;
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const result = new Map<MuscleCode, number>();

  for (const item of items) {
    const exercise = byId.get(item.exerciseId);
    if (!exercise) continue;
    const sets = item.sets ?? lastSessionSets(logs, item.exerciseId, date) ?? DEFAULT_PLANNED_SETS;
    if (!(sets > 0)) continue;
    const involved: [MuscleCode, number][] = [];
    if (exercise.primaryMuscle) involved.push([exercise.primaryMuscle, PRIMARY_WEIGHT]);
    for (const code of exercise.secondaryMuscles ?? []) involved.push([code, SECONDARY_WEIGHT]);
    for (const [code, weight] of involved) {
      result.set(code, (result.get(code) ?? 0) + sets * weight);
    }
  }
  for (const [code, value] of result) result.set(code, Math.round(value * 10) / 10);
  return result;
}

// Distinct days with logged sets in the same 7-day window the volume uses, so
// the planner can tell "3 of 4 sessions already spent" from "week just started".
export function workoutDaysLast7(logs: WorkoutLog[], date: string): number {
  const weekStart = shift(date, -6);
  const days = new Set<string>();
  for (const log of logs) {
    if (log.date > date || log.date < weekStart) continue;
    days.add(log.date);
  }
  return days.size;
}

// Red once a muscle worth training has gone more than a week untouched; orange
// is the early warning for the top-priority ones. Priority 1-4 never shouts —
// those are meant to be picked up by compound work, not scheduled.
export function overdueLevel(stat: MuscleStat): 'none' | 'warn' | 'late' {
  if (stat.priority < 5) return 'none';
  const days = stat.daysSince ?? 999;
  if (days > 7) return 'late';
  if (days > 3 && stat.priority >= 9) return 'warn';
  return 'none';
}
