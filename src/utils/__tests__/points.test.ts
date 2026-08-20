import {
  DEFAULT_PRIMARY_POINTS,
  DEFAULT_SECONDARY_POINTS,
  MuscleCode,
} from '../../db/muscleMap';
import {
  counterContributions,
  dayPoints,
  exercisePointValue,
  muscleContributions,
  pointsSummary,
  REPS_PER_SET_EQUIVALENT,
} from '../points';
import { muscleStats } from '../muscleVolume';
import { exerciseMinutesKcal, logKcal } from '../calories';
import type { Exercise, Muscle, WorkoutLog } from '../../store/exerciseStore';

const exercise = (
  id: number,
  primary: MuscleCode,
  secondary?: MuscleCode[],
  musclePoints?: Partial<Record<MuscleCode, number>>,
): Exercise => ({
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
  musclePoints,
});

const log = (exerciseId: number, date: string, setNum: number, reps = 8): WorkoutLog => ({
  id: exerciseId * 1000 + setNum,
  exerciseId,
  weight: 60,
  reps,
  setNum,
  date,
  createdAt: date,
});

describe('muscleContributions', () => {
  it('falls back to 5 for the primary and 3 for a secondary', () => {
    const rows = muscleContributions(exercise(1, 'quads', ['glutes']));
    expect(rows).toEqual([
      { code: 'quads', role: 'primary', points: DEFAULT_PRIMARY_POINTS, weight: 1 },
      { code: 'glutes', role: 'secondary', points: DEFAULT_SECONDARY_POINTS, weight: 0.5 },
    ]);
  });

  it('uses the stored points and their non-linear set share', () => {
    const rows = muscleContributions(exercise(1, 'quads', ['glutes', 'calves'], { glutes: 4, calves: 1 }));
    expect(rows.map((r) => [r.code, r.points, r.weight])).toEqual([
      ['quads', 5, 1],
      ['glutes', 4, 0.75],
      ['calves', 1, 0.15],
    ]);
  });

  it('clamps a broken value instead of trusting it', () => {
    const rows = muscleContributions(exercise(1, 'quads', ['glutes'], { quads: 99, glutes: 0 }));
    expect(rows[0].points).toBe(5);
    // 0 means "never set" — the row falls back to the secondary default.
    expect(rows[1].points).toBe(DEFAULT_SECONDARY_POINTS);
  });

  it('pays nothing for an unmarked exercise', () => {
    const warmUp: Exercise = { ...exercise(9, 'core'), primaryMuscle: undefined, secondaryMuscles: undefined };
    expect(muscleContributions(warmUp)).toEqual([]);
    expect(exercisePointValue(warmUp)).toBe(0);
  });

  it('never lists the same muscle twice, even if it is primary and secondary', () => {
    const rows = muscleContributions(exercise(1, 'quads', ['quads', 'glutes']));
    expect(rows.map((r) => r.code)).toEqual(['quads', 'glutes']);
  });
});

describe('pointsSummary', () => {
  const exercises = [
    exercise(1, 'quads', ['glutes'], { glutes: 4 }), // 5 + 4 = 9 per set
    exercise(2, 'chest'),                            // 5 per set
  ];

  it('pays every marked muscle from the same set', () => {
    const summary = pointsSummary({
      exercises,
      logs: [log(1, '2026-08-09', 4)],
      from: '2026-08-09',
      to: '2026-08-09',
    });
    expect(summary.byMuscle.get('quads')).toBe(20);
    expect(summary.byMuscle.get('glutes')).toBe(16);
    expect(summary.byExercise.get(1)).toBe(36);
    expect(summary.total).toBe(36);
  });

  it('counts a 10-rep set the same in both units', () => {
    const asSets = pointsSummary({
      exercises,
      logs: [log(1, '2026-08-09', 3, REPS_PER_SET_EQUIVALENT)],
      to: '2026-08-09',
      unit: 'set',
    });
    const asReps = pointsSummary({
      exercises,
      logs: [log(1, '2026-08-09', 3, REPS_PER_SET_EQUIVALENT)],
      to: '2026-08-09',
      unit: 'rep',
    });
    expect(asReps.total).toBe(asSets.total);
  });

  it('rewards a long set only in rep mode', () => {
    const logs = [log(2, '2026-08-09', 1, 30)];
    expect(pointsSummary({ exercises, logs, to: '2026-08-09', unit: 'set' }).total).toBe(5);
    expect(pointsSummary({ exercises, logs, to: '2026-08-09', unit: 'rep' }).total).toBe(15);
  });

  it('stays inside the date range and ignores unmarked exercises', () => {
    const summary = pointsSummary({
      exercises,
      logs: [
        log(1, '2026-08-01', 4), // before the window
        log(2, '2026-08-09', 2),
        log(2, '2026-08-20', 9), // after `to`
        log(7, '2026-08-09', 5), // no such exercise
      ],
      from: '2026-08-05',
      to: '2026-08-09',
    });
    expect(summary.total).toBe(10);
    expect(summary.byDate.get('2026-08-09')).toBe(10);
    expect(summary.byDate.has('2026-08-01')).toBe(false);
  });

  it('sums a single day through dayPoints', () => {
    expect(dayPoints({
      exercises,
      logs: [log(1, '2026-08-09', 2), log(2, '2026-08-08', 2)],
      date: '2026-08-09',
    })).toBe(18);
  });

  it('rates one set of a compound above one set of an isolation', () => {
    expect(exercisePointValue(exercises[0])).toBe(9);
    expect(exercisePointValue(exercises[1])).toBe(5);
  });
});

describe('daily counters', () => {
  const exercises = [exercise(1, 'chest')];
  const counter = (type: string, count: number, date = '2026-08-09') => ({ type, count, date });

  it('marks the four strength counters and ignores cardio', () => {
    expect(counterContributions('pullups').map((r) => [r.code, r.points])).toEqual([
      ['lats', 5],
      ['biceps', 4],
    ]);
    expect(counterContributions('squats').map((r) => [r.code, r.points])).toEqual([
      ['quads', 5],
      ['glutes', 4],
    ]);
    for (const cardio of ['run', 'bike', 'walk', 'swim', 'football', 'weight', 'water']) {
      expect(counterContributions(cardio)).toEqual([]);
    }
  });

  it('buys one set of points per 10 reps', () => {
    const summary = pointsSummary({
      exercises,
      logs: [],
      counters: [counter('pullups', 50)],
      to: '2026-08-09',
    });
    // 50 reps = 5 sets → lats 5×5 = 25, biceps 5×4 = 20
    expect(summary.byMuscle.get('lats')).toBe(25);
    expect(summary.byMuscle.get('biceps')).toBe(20);
    expect(summary.byCounter.get('pullups')).toBe(45);
    expect(summary.total).toBe(45);
  });

  it('converts the same way in both units — counters have no sets to multiply', () => {
    const args = { exercises, logs: [], counters: [counter('abs', 30)], to: '2026-08-09' };
    expect(pointsSummary({ ...args, unit: 'set' }).total)
      .toBe(pointsSummary({ ...args, unit: 'rep' }).total);
  });

  it('adds counters on top of gym work for the same day', () => {
    const summary = pointsSummary({
      exercises,
      logs: [log(1, '2026-08-09', 3)], // chest 5 × 3 sets = 15
      counters: [counter('triceps', 20)], // 2 sets × 5 = 10
      to: '2026-08-09',
    });
    expect(summary.total).toBe(25);
    expect(summary.byDate.get('2026-08-09')).toBe(25);
    expect(summary.byExercise.get(1)).toBe(15);
    expect(summary.byCounter.get('triceps')).toBe(10);
  });

  it('respects the date range and skips empty or negative counts', () => {
    const summary = pointsSummary({
      exercises,
      logs: [],
      counters: [
        counter('abs', 30, '2026-08-01'), // before the window
        counter('abs', 0),
        counter('abs', -5),
        counter('abs', 20),
      ],
      from: '2026-08-05',
      to: '2026-08-09',
    });
    expect(summary.total).toBe(10);
  });

  it('counts nothing when no counters are passed at all', () => {
    expect(pointsSummary({ exercises, logs: [], to: '2026-08-09' }).byCounter.size).toBe(0);
  });

});

describe('duration exercises', () => {
  const cls = (id: number, primary: MuscleCode, secondary?: MuscleCode[], musclePoints?: Partial<Record<MuscleCode, number>>): Exercise => ({
    ...exercise(id, primary, secondary, musclePoints),
    durationBased: true,
    met: 5,
    weightType: 0,
  });
  const minuteLog = (exerciseId: number, date: string, minutes: number): WorkoutLog => ({
    id: exerciseId * 7,
    exerciseId,
    weight: 0,
    reps: 0,
    setNum: 1,
    minutes,
    date,
    createdAt: date,
  });

  it('buys a set of points per 10 minutes, not per logged set', () => {
    const summary = pointsSummary({
      exercises: [cls(1, 'glutes', ['quads'], { quads: 4 })],
      logs: [minuteLog(1, '2026-08-09', 45)],
      to: '2026-08-09',
    });
    // 45 мин = 4.5 подхода → ягодицы 4.5×5, квадрицепс 4.5×4
    expect(summary.byMuscle.get('glutes')).toBe(22.5);
    expect(summary.byMuscle.get('quads')).toBe(18);
    expect(summary.total).toBe(40.5);
  });

  it('scores a longer class higher — the whole point of the minutes field', () => {
    const short = pointsSummary({ exercises: [cls(1, 'core')], logs: [minuteLog(1, '2026-08-09', 15)], to: '2026-08-09' });
    const long = pointsSummary({ exercises: [cls(1, 'core')], logs: [minuteLog(1, '2026-08-09', 60)], to: '2026-08-09' });
    expect(long.total).toBe(short.total * 4);
  });

  it('ignores reps and sets, and pays nothing without minutes', () => {
    const noMinutes: WorkoutLog = { ...minuteLog(1, '2026-08-09', 0), reps: 30, setNum: 5 };
    expect(pointsSummary({ exercises: [cls(1, 'core')], logs: [noMinutes], to: '2026-08-09' }).total).toBe(0);
  });

  it('converts the same way in both units — a class has no sets to multiply', () => {
    const args = { exercises: [cls(1, 'core')], logs: [minuteLog(1, '2026-08-09', 30)], to: '2026-08-09' };
    expect(pointsSummary({ ...args, unit: 'set' }).total)
      .toBe(pointsSummary({ ...args, unit: 'rep' }).total);
  });

  it('prices a class by MET and minutes, not by lifted weight', () => {
    // 60 мин × MET 5 × 80 кг / 60 = 400 ккал
    expect(exerciseMinutesKcal({ met: 5 }, 60, 80)).toBe(400);
    expect(exerciseMinutesKcal({ met: 0 }, 60, 80)).toBeGreaterThan(0); // падает на дефолтный MET
    expect(exerciseMinutesKcal({ met: 5 }, 0, 80)).toBe(0);
  });

  it('routes a duration log through the MET model and a normal log through the physics one', () => {
    const klass = cls(1, 'core');
    const barbell = exercise(2, 'chest');
    expect(logKcal(klass, { weight: 0, reps: 0, setNum: 1, minutes: 60 }, 80)).toBe(400);
    // Штанга: минуты не заданы, работает старая формула по поднятому весу.
    expect(logKcal(barbell, { weight: 60, reps: 10, setNum: 3 }, 80)).toBeGreaterThan(0);
  });
});

describe('points feed the weekly volume', () => {
  const muscles: Muscle[] = [
    { code: 'quads', name: 'Квадрицепс', short: 'квадр.' },
    { code: 'glutes', name: 'Ягодицы', short: 'ягод.' },
  ];

  it('turns a 4-point secondary into 0.75 of a set instead of half', () => {
    const stats = muscleStats({
      muscles,
      exercises: [exercise(1, 'quads', ['glutes'], { glutes: 4 })],
      logs: [log(1, '2026-08-08', 4)],
      priorities: { quads: 9, glutes: 9 },
      date: '2026-08-09',
    });
    expect(stats.find((s) => s.code === 'quads')!.setsLast7).toBe(4);
    expect(stats.find((s) => s.code === 'glutes')!.setsLast7).toBe(3);
  });

  it('keeps a 1-point token muscle from faking volume', () => {
    const stats = muscleStats({
      muscles,
      exercises: [exercise(1, 'quads', ['glutes'], { glutes: 1 })],
      logs: [log(1, '2026-08-08', 10)],
      priorities: { quads: 9, glutes: 9 },
      date: '2026-08-09',
    });
    expect(stats.find((s) => s.code === 'glutes')!.setsLast7).toBe(1.5);
    expect(stats.find((s) => s.code === 'glutes')!.volumeState).toBe('under');
  });
});
