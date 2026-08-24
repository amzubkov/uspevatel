import { useMemo } from 'react';
import { create } from 'zustand';
import { Alert } from 'react-native';
import * as Crypto from 'expo-crypto';
import { File, Paths, Directory } from 'expo-file-system';
import { todayStr } from '../utils/date';
import { getDb, getImageBaseDir } from '../db/database';
import { deleteStoredFile, safeFileExtension } from './attachmentStore';
import {
  clampPoints,
  DEFAULT_PRIMARY_POINTS,
  DEFAULT_SECONDARY_POINTS,
  DEFAULT_PROFILE,
  MuscleCode,
} from '../db/muscleMap';

export interface Exercise {
  id: number;
  name: string;
  description: string | null;
  imageUri: string | null;
  imageBase64: string | null; // base64 encoded image from DB BLOB
  orderNum: number;
  tag: string | null;
  weightType: number; // 0=none, 10=dumbbells, 100=barbell
  caloriesPerRep: number; // kcal per rep (0 = not set)
  priority: number; // 1-10, higher = more valuable in a program
  // Занятие меряется временем, а не повторами (пилатес, растяжка, интервалка).
  durationBased?: boolean;
  met?: number; // MET для калорий по времени; 0 = не задан
  mediaType: string;
  isPreset: boolean;
  // Muscle marking from exercise_muscles. How much of a set each muscle banks
  // is the 1-5 value in musclePoints, not the role — see muscleMap.ts.
  primaryMuscle?: MuscleCode;
  secondaryMuscles?: MuscleCode[];
  // muscleCode -> 1..5. Missing entry falls back to the role default (5 / 3).
  musclePoints?: Partial<Record<MuscleCode, number>>;
}

// One editable row of the marking: which muscle, in what role, worth how much.
export interface MuscleMarking {
  code: MuscleCode;
  role: 'primary' | 'secondary';
  points: number; // 1..5
}

export interface Muscle {
  code: MuscleCode;
  name: string;
  short: string;
}

export interface TrainingProfile {
  code: string;
  name: string;
}

export interface WorkoutLog {
  id: number;
  exerciseId: number;
  weight: number;
  reps: number;
  setNum: number;
  minutes?: number; // >0 только у занятий по времени
  date: string;
  createdAt: string;
}

export interface Program {
  id: number;
  name: string;
}

export interface Day {
  id: number;
  programId: number;
  dayNumber: number;
  name: string | null;
  description: string | null;
}

export interface PlanItem {
  id: number;
  date: string; // YYYY-MM-DD
  exerciseId: number;
  orderNum: number;
  // AI/manual target for the day (optional)
  sets?: number;
  reps?: number;
  weight?: number;
}

export interface PlanTarget {
  sets?: number;
  reps?: number;
  weight?: number;
}

interface ExerciseState {
  exercises: Exercise[];
  logs: WorkoutLog[];
  programs: Program[];
  days: Day[];
  plan: PlanItem[];
  muscles: Muscle[];
  profiles: TrainingProfile[];
  // profileCode -> muscleCode -> 1..10
  profilePriorities: Record<string, Record<string, number>>;
  activeProfile: string;
  loaded: boolean;

  load: () => Promise<void>;
  setActiveProfile: (code: string) => Promise<void>;
  addExercise: (name: string, weightType: number, tag?: string, description?: string, imageUri?: string, caloriesPerRep?: number) => Promise<number>;
  updateExercise: (id: number, updates: Partial<Pick<Exercise, 'name' | 'imageUri' | 'weightType' | 'tag' | 'description' | 'caloriesPerRep' | 'priority' | 'durationBased' | 'met'>>) => Promise<void>;
  setExerciseMuscles: (id: number, markings: MuscleMarking[]) => Promise<void>;
  removeExercise: (id: number) => Promise<void>;
  addLog: (exerciseId: number, weight: number, reps: number, setNum: number, minutes?: number) => Promise<void>;
  updateLog: (id: number, fields: Partial<Pick<WorkoutLog, 'weight' | 'reps' | 'setNum'>>) => Promise<void>;
  removeLog: (id: number) => Promise<void>;
  getExercisesForDay: (dayId: number) => Exercise[];
  addPlanItem: (date: string, exerciseId: number, target?: PlanTarget) => Promise<boolean>;
  removePlanItem: (id: number) => Promise<void>;
  movePlanItem: (id: number, dir: -1 | 1) => Promise<void>;
  reschedulePlanItem: (id: number, toDate: string) => Promise<void>;
  copyPlanFromDate: (srcDate: string, destDate: string) => Promise<number>;
  addProgram: (name: string) => Promise<number>;
  removeProgram: (id: number) => Promise<void>;
  addDay: (programId: number, name: string) => Promise<number>;
  removeDay: (id: number) => Promise<void>;
  addExerciseToDay: (dayId: number, exerciseId: number) => Promise<void>;
  removeExerciseFromDay: (dayId: number, exerciseId: number) => Promise<void>;
}

function resolveImageUri(val: any): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    if (val.startsWith('file://') || val.startsWith('content://') || val.startsWith('data:')) return val;
    return getImageBaseDir() + '/' + val;
  }
  return null;
}

function rowToExercise(r: any): Exercise {
  const blobImage = r.image_data
    ? (typeof r.image_data === 'string'
        ? resolveImageUri(r.image_data)
        : (r.image_data instanceof Uint8Array || r.image_data instanceof ArrayBuffer)
          ? blobToBase64Uri(r.image_data, r.media_type)
          : null)
    : null;
  return {
    id: r.id,
    name: r.name,
    description: r.description || null,
    imageUri: r.image_uri || null,
    imageBase64: blobImage,
    orderNum: r.order_num || 0,
    tag: r.tag || null,
    weightType: r.weight_type ?? 10,
    caloriesPerRep: r.calories_per_rep || 0,
    priority: r.priority ?? 5,
    durationBased: !!r.duration_based,
    met: r.met || 0,
    mediaType: r.media_type || 'photo',
    isPreset: !!r.is_preset,
  };
}

function toUint8Array(data: Uint8Array | ArrayBuffer): Uint8Array {
  if (data instanceof Uint8Array) return data;
  return new Uint8Array(data);
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.length;
  for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
  if (typeof btoa === 'function') return btoa(binary);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < binary.length; i += 3) {
    const a = binary.charCodeAt(i);
    const b = i + 1 < binary.length ? binary.charCodeAt(i + 1) : 0;
    const c2 = i + 2 < binary.length ? binary.charCodeAt(i + 2) : 0;
    result += chars[a >> 2] + chars[((a & 3) << 4) | (b >> 4)];
    result += i + 1 < binary.length ? chars[((b & 15) << 2) | (c2 >> 6)] : '=';
    result += i + 2 < binary.length ? chars[c2 & 63] : '=';
  }
  return result;
}

function blobToBase64Uri(data: Uint8Array | ArrayBuffer, mediaType?: string): string {
  const bytes = toUint8Array(data);
  const base64 = uint8ArrayToBase64(bytes);
  const mime = mediaType === 'animation' ? 'image/gif' : 'image/jpeg';
  return `data:${mime};base64,${base64}`;
}

function rowToLog(r: any): WorkoutLog {
  return {
    id: r.id,
    exerciseId: r.exercise_id,
    weight: r.weight,
    reps: r.reps,
    setNum: r.set_num || 1,
    minutes: r.minutes || 0,
    date: r.date,
    createdAt: r.created_at || r.date,
  };
}


function nowTimestamp(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export const useExerciseStore = create<ExerciseState>()((set, get) => ({
  exercises: [],
  logs: [],
  programs: [],
  days: [],
  plan: [],
  muscles: [],
  profiles: [],
  profilePriorities: {},
  activeProfile: DEFAULT_PROFILE,
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    const db = await getDb();
    // Все десять выборок независимы. По одной с await на каждой они выстраивались
    // в цепочку из десяти круговых вызовов через мост — на старте это заметно,
    // а порядок здесь никому не нужен.
    const [
      exRows, logRows, progRows, dayRows, planRows,
      muscleRows, profileRows, priorityRows, markingRows, activeRow,
    ] = await Promise.all([
      db.getAllAsync('SELECT * FROM exercises ORDER BY tag, name'),
      db.getAllAsync('SELECT * FROM workout_logs ORDER BY date DESC, created_at DESC'),
      db.getAllAsync<{ id: number; name: string }>('SELECT * FROM programs'),
      db.getAllAsync<{ id: number; program_id: number; day_number: number; name: string | null; description: string | null }>(
        'SELECT * FROM days ORDER BY program_id, day_number'
      ),
      db.getAllAsync<{ id: number; date: string; exercise_id: number; order_num: number; sets: number | null; reps: number | null; weight: number | null }>(
        'SELECT * FROM workout_plan ORDER BY date, order_num, id'
      ),
      db.getAllAsync<{ code: MuscleCode; name: string; short_name: string }>(
        'SELECT code, name, short_name FROM muscles ORDER BY order_num, code'
      ),
      db.getAllAsync<{ code: string; name: string }>(
        'SELECT code, name FROM training_profiles ORDER BY order_num, code'
      ),
      db.getAllAsync<{ profile_code: string; muscle_code: string; priority: number }>(
        'SELECT profile_code, muscle_code, priority FROM profile_priorities'
      ),
      db.getAllAsync<{ exercise_id: number; muscle_code: MuscleCode; role: string; points: number | null }>(
        'SELECT exercise_id, muscle_code, role, points FROM exercise_muscles'
      ),
      db.getFirstAsync<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'trainingProfile'"
      ),
    ]);

    const priorities: Record<string, Record<string, number>> = {};
    for (const row of priorityRows) {
      (priorities[row.profile_code] ||= {})[row.muscle_code] = row.priority;
    }
    const markings = new Map<number, {
      primary?: MuscleCode;
      secondary: MuscleCode[];
      points: Partial<Record<MuscleCode, number>>;
    }>();
    for (const row of markingRows) {
      const entry = markings.get(row.exercise_id) || { secondary: [], points: {} };
      const isPrimary = row.role === 'primary';
      if (isPrimary) entry.primary = row.muscle_code;
      else entry.secondary.push(row.muscle_code);
      entry.points[row.muscle_code] = clampPoints(
        row.points,
        isPrimary ? DEFAULT_PRIMARY_POINTS : DEFAULT_SECONDARY_POINTS,
      );
      markings.set(row.exercise_id, entry);
    }

    const active = activeRow?.value && priorities[activeRow.value] ? activeRow.value : DEFAULT_PROFILE;

    set({
      exercises: exRows.map((row) => {
        const exercise = rowToExercise(row);
        const marking = markings.get(exercise.id);
        if (marking?.primary) exercise.primaryMuscle = marking.primary;
        if (marking?.secondary.length) exercise.secondaryMuscles = marking.secondary;
        if (marking) exercise.musclePoints = marking.points;
        return exercise;
      }),
      muscles: muscleRows.map((r) => ({ code: r.code, name: r.name, short: r.short_name })),
      profiles: profileRows.map((r) => ({ code: r.code, name: r.name })),
      profilePriorities: priorities,
      activeProfile: active,
      logs: logRows.map(rowToLog),
      programs: progRows.map((r) => ({ id: r.id, name: r.name })),
      days: dayRows.map((r) => ({ id: r.id, programId: r.program_id, dayNumber: r.day_number, name: r.name, description: r.description })),
      plan: planRows.map((r) => ({
        id: r.id, date: r.date, exerciseId: r.exercise_id, orderNum: r.order_num || 0,
        sets: r.sets ?? undefined, reps: r.reps ?? undefined, weight: r.weight ?? undefined,
      })),
      loaded: true,
    });
  },

  setActiveProfile: async (code) => {
    if (!get().profilePriorities[code]) return;
    set({ activeProfile: code });
    const db = await getDb();
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', ['trainingProfile', code]);
  },

  addExercise: async (name, weightType, tag, description, imageUri, caloriesPerRep) => {
    const db = await getDb();
    const cpr = caloriesPerRep || 0;
    if (imageUri) {
      let tmpDest: File | null = null;
      let finalDest: File | null = null;
      try {
        const dir = new Directory(getImageBaseDir(), 'exercise_images');
        if (!dir.exists) dir.create();
        const ext = safeFileExtension(imageUri, 'jpg');
        tmpDest = new File(dir, `tmp_${Crypto.randomUUID()}.${ext}`);
        const preparedFinal = new File(dir, `exercise-${Crypto.randomUUID()}.${ext}`);
        finalDest = preparedFinal;
        const src = new File(imageUri);
        if (!src.exists) throw new Error('Файл изображения не найден');
        src.move(tmpDest);
        if (!tmpDest.exists) throw new Error('Не удалось подготовить изображение');
        let id = 0;
        let relPath = '';
        await db.withExclusiveTransactionAsync(async (tx) => {
          const res = await tx.runAsync(
            'INSERT INTO exercises (name, weight_type, tag, description, image_data, calories_per_rep, is_preset) VALUES (?, ?, ?, ?, NULL, ?, 0)',
            [name, weightType, tag || null, description || null, cpr],
          );
          id = res.lastInsertRowId;
          tmpDest!.move(preparedFinal);
          if (!preparedFinal.exists) throw new Error('Не удалось сохранить изображение');
          relPath = `exercise_images/${preparedFinal.name}`;
          await tx.runAsync('UPDATE exercises SET image_data = ? WHERE id = ?', [relPath, id]);
        });
        const ex: Exercise = { id, name, weightType, caloriesPerRep: cpr, priority: 5, tag: tag || null, description: description || null, imageUri: null, imageBase64: preparedFinal.uri, orderNum: 0, mediaType: 'photo', isPreset: false };
        set((s) => ({ exercises: [...s.exercises, ex] }));
        return id;
      } catch (e: any) {
        if (tmpDest?.exists) tmpDest.delete();
        if (finalDest?.exists) finalDest.delete();
        Alert.alert('Ошибка картинки', String(e?.message || e));
      }
    }
    const res = await db.runAsync(
      'INSERT INTO exercises (name, weight_type, tag, description, image_data, calories_per_rep, is_preset) VALUES (?, ?, ?, ?, ?, ?, 0)',
      [name, weightType, tag || null, description || null, null, cpr]
    );
    const id = res.lastInsertRowId;
    const ex: Exercise = { id, name, weightType, caloriesPerRep: cpr, priority: 5, tag: tag || null, description: description || null, imageUri: null, imageBase64: null, orderNum: 0, mediaType: 'photo', isPreset: false };
    set((s) => ({ exercises: [...s.exercises, ex] }));
    return id;
  },

  updateExercise: async (id, updates) => {
    const prev = get().exercises.find((e) => e.id === id);
    if (!prev) return;
    const db = await getDb();
    const merged = { ...prev, ...updates, imageUri: prev.imageUri };
    const oldImage = await db.getFirstAsync<{ image_data: string | null }>('SELECT image_data FROM exercises WHERE id = ?', [id]);
    let newRelativePath: string | null | undefined;
    let newFile: File | null = null;
    try {
      if (updates.imageUri !== undefined) {
        if (updates.imageUri) {
          const dir = new Directory(getImageBaseDir(), 'exercise_images');
          if (!dir.exists) dir.create();
          const ext = safeFileExtension(updates.imageUri, 'jpg');
          newFile = new File(dir, `${id}-${Crypto.randomUUID()}.${ext}`);
          const src = new File(updates.imageUri);
          if (!src.exists) throw new Error('Файл изображения не найден');
          src.move(newFile);
          if (!newFile.exists) throw new Error('Не удалось сохранить изображение');
          newRelativePath = `exercise_images/${newFile.name}`;
          merged.imageBase64 = newFile.uri;
          merged.imageUri = null;
        } else {
          newRelativePath = null;
          merged.imageBase64 = null;
          merged.imageUri = null;
        }
      }
      await db.runAsync(
        `UPDATE exercises SET name=?, weight_type=?, tag=?, description=?, calories_per_rep=?, priority=?, duration_based=?, met=?
          ${newRelativePath !== undefined ? ', image_data=?' : ''} WHERE id=?`,
        [merged.name, merged.weightType, merged.tag, merged.description, merged.caloriesPerRep, merged.priority ?? 5,
         merged.durationBased ? 1 : 0, merged.met ?? 0,
         ...(newRelativePath !== undefined ? [newRelativePath] : []), id],
      );
    } catch (error) {
      if (newFile?.exists) newFile.delete();
      throw error;
    }
    set((s) => ({ exercises: s.exercises.map((e) => (e.id === id ? merged : e)) }));
    if (newRelativePath !== undefined) deleteStoredFile(oldImage?.image_data);
  },

  // Replaces the whole marking for one exercise: at most one primary, any
  // number of secondaries, each with its own 1-5 points. Written DB-first in a
  // transaction — a half-applied marking would silently skew weekly volume.
  setExerciseMuscles: async (id, markings) => {
    const seen = new Set<MuscleCode>();
    const rows: MuscleMarking[] = [];
    let primaryTaken = false;
    for (const marking of markings) {
      if (seen.has(marking.code)) continue;
      const isPrimary = marking.role === 'primary' && !primaryTaken;
      if (isPrimary) primaryTaken = true;
      seen.add(marking.code);
      rows.push({
        code: marking.code,
        role: isPrimary ? 'primary' : 'secondary',
        points: clampPoints(marking.points, isPrimary ? DEFAULT_PRIMARY_POINTS : DEFAULT_SECONDARY_POINTS),
      });
    }

    const db = await getDb();
    await db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('DELETE FROM exercise_muscles WHERE exercise_id = ?', [id]);
      for (const row of rows) {
        await tx.runAsync(
          'INSERT INTO exercise_muscles (exercise_id, muscle_code, role, points) VALUES (?, ?, ?, ?)',
          [id, row.code, row.role, row.points],
        );
      }
    });

    const primary = rows.find((r) => r.role === 'primary')?.code;
    const secondary = rows.filter((r) => r.role === 'secondary').map((r) => r.code);
    const points: Partial<Record<MuscleCode, number>> = {};
    for (const row of rows) points[row.code] = row.points;
    set((s) => ({
      exercises: s.exercises.map((e) =>
        e.id === id
          ? {
              ...e,
              primaryMuscle: primary,
              secondaryMuscles: secondary.length ? secondary : undefined,
              musclePoints: points,
            }
          : e,
      ),
    }));
  },

  removeExercise: async (id) => {
    const db = await getDb();
    let imagePath: string | null = null;
    await db.withExclusiveTransactionAsync(async (tx) => {
      const row = await tx.getFirstAsync<{ image_data: string | null }>('SELECT image_data FROM exercises WHERE id = ?', [id]);
      imagePath = typeof row?.image_data === 'string' ? row.image_data : null;
      await tx.runAsync('DELETE FROM exercises WHERE id = ?', [id]);
    });
    set((s) => ({
      exercises: s.exercises.filter((e) => e.id !== id),
      logs: s.logs.filter((l) => l.exerciseId !== id),
      plan: s.plan.filter((item) => item.exerciseId !== id),
    }));
    deleteStoredFile(imagePath);
  },

  addLog: async (exerciseId, weight, reps, setNum, minutes = 0) => {
    const db = await getDb();
    const date = todayStr();
    const createdAt = nowTimestamp();
    const res = await db.runAsync(
      'INSERT INTO workout_logs (exercise_id, weight, reps, set_num, minutes, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [exerciseId, weight, reps, setNum, minutes, date, createdAt]
    );
    const log: WorkoutLog = { id: res.lastInsertRowId, exerciseId, weight, reps, setNum, minutes, date, createdAt };
    set((s) => ({ logs: [log, ...s.logs] }));
  },

  updateLog: async (id, fields) => {
    set((s) => ({ logs: s.logs.map((l) => (l.id === id ? { ...l, ...fields } : l)) }));
    const db = await getDb();
    const setParts: string[] = [];
    const vals: any[] = [];
    if (fields.weight !== undefined) { setParts.push('weight = ?'); vals.push(fields.weight); }
    if (fields.reps !== undefined) { setParts.push('reps = ?'); vals.push(fields.reps); }
    if (fields.setNum !== undefined) { setParts.push('set_num = ?'); vals.push(fields.setNum); }
    if (setParts.length === 0) return;
    vals.push(id);
    await db.runAsync(`UPDATE workout_logs SET ${setParts.join(', ')} WHERE id = ?`, vals);
  },

  removeLog: async (id) => {
    set((s) => ({ logs: s.logs.filter((l) => l.id !== id) }));
    const db = await getDb();
    await db.runAsync('DELETE FROM workout_logs WHERE id = ?', [id]);
  },

  getExercisesForDay: (dayId) => {
    // This needs day_exercises table — load on demand
    return []; // Will be loaded via direct query in UI
  },

  addPlanItem: async (date, exerciseId, target) => {
    if (get().plan.some((p) => p.date === date && p.exerciseId === exerciseId)) return false;
    const orderNum = get().plan.filter((p) => p.date === date).length;
    const db = await getDb();
    const res = await db.runAsync(
      'INSERT OR IGNORE INTO workout_plan (date, exercise_id, order_num, sets, reps, weight) VALUES (?, ?, ?, ?, ?, ?)',
      [date, exerciseId, orderNum, target?.sets ?? null, target?.reps ?? null, target?.weight ?? null]
    );
    // INSERT OR IGNORE keeps the previous lastInsertRowId on conflict — trust changes only
    if (res.changes === 0) return false;
    set((s) => ({ plan: [...s.plan, { id: res.lastInsertRowId, date, exerciseId, orderNum, ...target }] }));
    return true;
  },

  removePlanItem: async (id) => {
    set((s) => ({ plan: s.plan.filter((p) => p.id !== id) }));
    const db = await getDb();
    await db.runAsync('DELETE FROM workout_plan WHERE id = ?', [id]);
  },

  reschedulePlanItem: async (id, toDate) => {
    const item = get().plan.find((p) => p.id === id);
    if (!item || item.date === toDate) return;
    const db = await getDb();
    // Target date already has this exercise -> drop the moved one (UNIQUE date,exercise).
    if (get().plan.some((p) => p.date === toDate && p.exerciseId === item.exerciseId)) {
      set((s) => ({ plan: s.plan.filter((p) => p.id !== id) }));
      await db.runAsync('DELETE FROM workout_plan WHERE id = ?', [id]);
      return;
    }
    const orderNum = get().plan.filter((p) => p.date === toDate).length;
    set((s) => ({ plan: s.plan.map((p) => (p.id === id ? { ...p, date: toDate, orderNum } : p)) }));
    await db.runAsync('UPDATE workout_plan SET date = ?, order_num = ? WHERE id = ?', [toDate, orderNum, id]);
  },

  movePlanItem: async (id, dir) => {
    const item = get().plan.find((p) => p.id === id);
    if (!item) return;
    const dayItems = get().plan
      .filter((p) => p.date === item.date)
      .sort((a, b) => a.orderNum - b.orderNum || a.id - b.id);
    const idx = dayItems.findIndex((p) => p.id === id);
    const j = idx + dir;
    if (j < 0 || j >= dayItems.length) return;
    [dayItems[idx], dayItems[j]] = [dayItems[j], dayItems[idx]];
    const orderById = new Map(dayItems.map((p, i) => [p.id, i]));
    set((s) => ({
      plan: s.plan.map((p) => (orderById.has(p.id) ? { ...p, orderNum: orderById.get(p.id)! } : p)),
    }));
    const db = await getDb();
    // One transaction: a partial reindex would leave state and DB out of sync.
    await db.withExclusiveTransactionAsync(async (tx) => {
      for (const [pid, orderNum] of orderById) {
        await tx.runAsync('UPDATE workout_plan SET order_num = ? WHERE id = ?', [orderNum, pid]);
      }
    });
  },

  addProgram: async (name) => {
    const db = await getDb();
    const res = await db.runAsync('INSERT INTO programs (name) VALUES (?)', [name]);
    const id = res.lastInsertRowId;
    set((s) => ({ programs: [...s.programs, { id, name }] }));
    return id;
  },

  removeProgram: async (id) => {
    set((s) => ({
      programs: s.programs.filter((p) => p.id !== id),
      days: s.days.filter((d) => d.programId !== id),
    }));
    const db = await getDb();
    await db.runAsync('DELETE FROM programs WHERE id = ?', [id]);
  },

  addDay: async (programId, name) => {
    const nums = get().days.filter((d) => d.programId === programId).map((d) => d.dayNumber);
    const dayNumber = nums.length ? Math.max(...nums) + 1 : 1;
    const db = await getDb();
    const res = await db.runAsync(
      'INSERT INTO days (program_id, day_number, name) VALUES (?, ?, ?)',
      [programId, dayNumber, name || null]
    );
    const id = res.lastInsertRowId;
    set((s) => ({ days: [...s.days, { id, programId, dayNumber, name: name || null, description: null }] }));
    return id;
  },

  removeDay: async (id) => {
    set((s) => ({ days: s.days.filter((d) => d.id !== id) }));
    const db = await getDb();
    await db.runAsync('DELETE FROM days WHERE id = ?', [id]);
  },

  addExerciseToDay: async (dayId, exerciseId) => {
    const db = await getDb();
    const row = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(order_num) m FROM day_exercises WHERE day_id = ?', [dayId]);
    await db.runAsync(
      'INSERT OR IGNORE INTO day_exercises (day_id, exercise_id, order_num) VALUES (?, ?, ?)',
      [dayId, exerciseId, (row?.m ?? -1) + 1]
    );
  },

  removeExerciseFromDay: async (dayId, exerciseId) => {
    const db = await getDb();
    await db.runAsync('DELETE FROM day_exercises WHERE day_id = ? AND exercise_id = ?', [dayId, exerciseId]);
  },

  copyPlanFromDate: async (srcDate, destDate) => {
    // srcDate items come from the plan if it exists, otherwise from actually logged exercises
    const planned = get().plan.filter((p) => p.date === srcDate).map((p) => p.exerciseId);
    const logged = Array.from(new Set(get().logs.filter((l) => l.date === srcDate).map((l) => l.exerciseId)));
    const src = planned.length > 0 ? planned : logged;
    let added = 0;
    for (const exId of src) {
      if (await get().addPlanItem(destDate, exId)) added++;
    }
    return added;
  },
}));

// Helper to load exercises for a specific day (used in UI)
export async function loadDayExercises(dayId: number): Promise<Exercise[]> {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT e.* FROM exercises e
     JOIN day_exercises de ON de.exercise_id = e.id
     WHERE de.day_id = ?
     ORDER BY de.order_num, e.name`,
    [dayId]
  );
  return rows.map(rowToExercise);
}

/**
 * Каталог упражнений по id. Экраны сводят логи с упражнениями в циклах, и
 * `exercises.find()` внутри такого цикла — это O(n²): 470 логов × 118
 * упражнений на каждый пересчёт. Хук отдаёт готовую Map и пересобирает её
 * только при смене каталога.
 */
export function useExerciseById(): Map<number, Exercise> {
  const exercises = useExerciseStore((s) => s.exercises);
  return useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
}

/** То же для кода вне компонентов (сервисы, парсеры). */
export function exerciseMapOf(exercises: Exercise[]): Map<number, Exercise> {
  return new Map(exercises.map((e) => [e.id, e]));
}
