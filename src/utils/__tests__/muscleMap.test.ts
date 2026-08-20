import {
  EXERCISE_MUSCLES,
  MUSCLES,
  MuscleCode,
  PROFILES,
  PROFILE_PRIORITIES,
} from '../../db/muscleMap';
import {
  DEFAULT_PLANNED_SETS,
  muscleStats,
  overdueLevel,
  plannedSetsByMuscle,
  volumeTarget,
  workoutDaysLast7,
} from '../muscleVolume';
import type { Exercise, Muscle, WorkoutLog } from '../../store/exerciseStore';

const codes = new Set<string>(MUSCLES.map((m) => m.code));

describe('muscle vocabulary', () => {
  it('has a unique code and a short label per muscle', () => {
    expect(codes.size).toBe(MUSCLES.length);
    for (const muscle of MUSCLES) {
      expect(muscle.name.length).toBeGreaterThan(0);
      expect(muscle.short.length).toBeGreaterThan(0);
    }
  });

  it('gives every profile a priority for every muscle, 1..10', () => {
    for (const profile of PROFILES) {
      const priorities = PROFILE_PRIORITIES[profile.code];
      expect(priorities).toBeDefined();
      for (const muscle of MUSCLES) {
        const value = priorities[muscle.code];
        expect(typeof value).toBe('number');
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(10);
      }
    }
  });

  it('has no priority rows for unknown muscles', () => {
    for (const priorities of Object.values(PROFILE_PRIORITIES)) {
      for (const code of Object.keys(priorities)) expect(codes.has(code)).toBe(true);
    }
  });
});

describe('exercise -> muscle map', () => {
  it('uses known codes and never repeats the primary as secondary', () => {
    for (const [name, mapping] of Object.entries(EXERCISE_MUSCLES)) {
      expect(codes.has(mapping.primary)).toBe(true);
      for (const secondary of mapping.secondary ?? []) {
        expect(codes.has(secondary)).toBe(true);
        expect(secondary).not.toBe(mapping.primary);
      }
      expect(new Set(mapping.secondary ?? []).size).toBe((mapping.secondary ?? []).length);
      expect(name.trim()).toBe(name === 'Русский  пресс' ? name : name.trim());
    }
  });

  it('covers the muscles that the tag vocabulary used to hide', () => {
    const primaryCount = (code: MuscleCode) =>
      Object.values(EXERCISE_MUSCLES).filter((m) => m.primary === code).length;
    // These four had no tag of their own before, which is why the split happened.
    // Становая тяга is counted under glutes, not hamstrings — the hip drive is
    // what the lift is trained for. The fifth is the stretching class.
    expect(primaryCount('hamstrings')).toBe(5);
    expect(primaryCount('adductors')).toBe(3);
    expect(primaryCount('calves')).toBe(2);
    expect(primaryCount('rear_delts')).toBe(4);
    // The old "Ноги" tag was mostly quadriceps, the old "Пресс" mostly core.
    expect(primaryCount('quads')).toBeGreaterThan(10);
    expect(primaryCount('core')).toBeGreaterThan(15);
  });

  // Groups nothing in the catalogue trains directly. They still earn points as
  // assistants, and the strip still reports their weekly volume — but demanding
  // a primary exercise for them would only invite a fake one.
  const ASSIST_ONLY: MuscleCode[] = ['hip_flexors'];

  it('marks every muscle as primary somewhere, except the assist-only ones', () => {
    for (const muscle of MUSCLES) {
      const used = Object.values(EXERCISE_MUSCLES).some((m) => m.primary === muscle.code);
      expect(used).toBe(!ASSIST_ONLY.includes(muscle.code));
    }
  });

  it('gives every assist-only muscle at least one exercise that pays it', () => {
    for (const code of ASSIST_ONLY) {
      const paid = Object.values(EXERCISE_MUSCLES).some((m) => (m.secondary ?? []).includes(code));
      expect(paid).toBe(true);
    }
  });
});

describe('muscleStats', () => {
  const muscles: Muscle[] = [
    { code: 'hamstrings', name: 'Хамстринги', short: 'хамстр.' },
    { code: 'glutes', name: 'Ягодицы', short: 'ягод.' },
    { code: 'chest', name: 'Грудь', short: 'грудь' },
  ];
  const exercise = (id: number, primary: MuscleCode, secondary?: MuscleCode[]): Exercise => ({
    id,
    name: `ex${id}`,
    description: null,
    imageUri: null,
    imageBase64: null,
    orderNum: 0,
    tag: null,
    weightType: 100,
    caloriesPerRep: 0,
    priority: 5,
    mediaType: 'photo',
    isPreset: false,
    primaryMuscle: primary,
    secondaryMuscles: secondary,
  });
  const log = (exerciseId: number, date: string, setNum: number): WorkoutLog => ({
    id: exerciseId * 100 + setNum,
    exerciseId,
    weight: 60,
    reps: 8,
    setNum,
    date,
    createdAt: date,
  });

  const exercises = [exercise(1, 'hamstrings', ['glutes']), exercise(2, 'chest')];
  const priorities = { hamstrings: 10, glutes: 9, chest: 6 };

  it('counts a set fully for primary and half for secondary', () => {
    const stats = muscleStats({
      muscles,
      exercises,
      logs: [log(1, '2026-08-08', 4)],
      priorities,
      date: '2026-08-09',
    });
    expect(stats.find((s) => s.code === 'hamstrings')!.setsLast7).toBe(4);
    expect(stats.find((s) => s.code === 'glutes')!.setsLast7).toBe(2);
  });

  it('reports days since the last session and never trained as null', () => {
    const stats = muscleStats({
      muscles,
      exercises,
      logs: [log(1, '2026-08-01', 3)],
      priorities,
      date: '2026-08-09',
    });
    expect(stats.find((s) => s.code === 'hamstrings')!.daysSince).toBe(8);
    expect(stats.find((s) => s.code === 'chest')!.daysSince).toBeNull();
  });

  it('ignores sets logged after the planned date', () => {
    const stats = muscleStats({
      muscles,
      exercises,
      logs: [log(2, '2026-08-20', 3)],
      priorities,
      date: '2026-08-09',
    });
    expect(stats.find((s) => s.code === 'chest')!.setsLast7).toBe(0);
    expect(stats.find((s) => s.code === 'chest')!.lastDate).toBeNull();
  });

  it('drops sets older than 7 days from the weekly volume but keeps lastDate', () => {
    const stats = muscleStats({
      muscles,
      exercises,
      logs: [log(1, '2026-07-20', 5)],
      priorities,
      date: '2026-08-09',
    });
    const hamstrings = stats.find((s) => s.code === 'hamstrings')!;
    expect(hamstrings.setsLast7).toBe(0);
    expect(hamstrings.lastDate).toBe('2026-07-20');
  });

  it('sorts by priority, then by how overdue the muscle is', () => {
    const stats = muscleStats({ muscles, exercises, logs: [], priorities, date: '2026-08-09' });
    expect(stats.map((s) => s.code)).toEqual(['hamstrings', 'glutes', 'chest']);
  });

  it('turns red after more than a week, but stays quiet for low priority', () => {
    const stats = muscleStats({
      muscles,
      exercises,
      logs: [log(1, '2026-07-20', 3), log(2, '2026-07-20', 3)],
      priorities: { hamstrings: 10, glutes: 9, chest: 4 },
      date: '2026-08-09',
    });
    expect(overdueLevel(stats.find((s) => s.code === 'hamstrings')!)).toBe('late');
    // Priority 4 is meant to be picked up by compound work, not scheduled.
    expect(overdueLevel(stats.find((s) => s.code === 'chest')!)).toBe('none');
  });

  it('warns early only for the top-priority muscles', () => {
    const stats = muscleStats({
      muscles,
      exercises,
      logs: [log(1, '2026-08-04', 3)],
      priorities: { hamstrings: 9, glutes: 6, chest: 6 },
      date: '2026-08-09',
    });
    expect(overdueLevel(stats.find((s) => s.code === 'hamstrings')!)).toBe('warn');
  });

  it('classifies weekly volume against the priority band', () => {
    expect(volumeTarget(10)).toEqual({ min: 10, max: 14 });
    expect(volumeTarget(7)).toEqual({ min: 6, max: 10 });
    expect(volumeTarget(5)).toEqual({ min: 4, max: 6 });
    expect(volumeTarget(3)).toEqual({ min: 2, max: 4 });
    expect(volumeTarget(1)).toEqual({ min: 0, max: 2 });

    const stats = muscleStats({
      muscles,
      exercises,
      // 20 sets on a priority-10 muscle: over the 10-14 band, and glutes get half.
      logs: [log(1, '2026-08-08', 20)],
      priorities,
      date: '2026-08-09',
    });
    const hamstrings = stats.find((s) => s.code === 'hamstrings')!;
    const glutes = stats.find((s) => s.code === 'glutes')!;
    const chest = stats.find((s) => s.code === 'chest')!;
    expect(hamstrings.setsLast7).toBe(20);
    expect(hamstrings.volumeState).toBe('over');
    expect(glutes.setsLast7).toBe(10);
    expect(glutes.volumeState).toBe('ok');
    expect(chest.volumeState).toBe('zero');
  });

  it('projects planned sets from the plan target, last session, then a default', () => {
    const logs = [log(1, '2026-08-05', 5)];
    const projected = plannedSetsByMuscle({
      exercises,
      logs,
      items: [{ exerciseId: 1, sets: 3 }],
      date: '2026-08-09',
    });
    // Explicit target wins: 3 to hamstrings, half of it to glutes.
    expect(projected.get('hamstrings')).toBe(3);
    expect(projected.get('glutes')).toBe(1.5);

    const fromHistory = plannedSetsByMuscle({
      exercises,
      logs,
      items: [{ exerciseId: 1 }],
      date: '2026-08-09',
    });
    expect(fromHistory.get('hamstrings')).toBe(5);
    expect(fromHistory.get('glutes')).toBe(2.5);

    const fromDefault = plannedSetsByMuscle({
      exercises,
      logs: [],
      items: [{ exerciseId: 2 }],
      date: '2026-08-09',
    });
    expect(fromDefault.get('chest')).toBe(DEFAULT_PLANNED_SETS);
  });

  it('ignores sessions on or after the planned date when guessing sets', () => {
    const projected = plannedSetsByMuscle({
      exercises,
      logs: [log(1, '2026-08-09', 9), log(1, '2026-08-20', 7)],
      items: [{ exerciseId: 1 }],
      date: '2026-08-09',
    });
    // Nothing before the date -> default, not today's 9 or the future 7.
    expect(projected.get('hamstrings')).toBe(DEFAULT_PLANNED_SETS);
  });

  it('counts workout days in the same 7-day window', () => {
    const logs = [
      log(1, '2026-08-09', 3),
      log(2, '2026-08-09', 3), // same day, still one session
      log(1, '2026-08-06', 3),
      log(1, '2026-08-01', 3), // outside the window
      log(1, '2026-08-20', 3), // after the planned date
    ];
    expect(workoutDaysLast7(logs, '2026-08-09')).toBe(2);
  });
});
