// Muscle-group vocabulary, training profiles and the exercise -> muscle map.
//
// Two independent numbers drive planning:
//   - exercises.priority (★1-10) — how good THIS exercise is for its own muscle
//   - profile priority (1-10)    — how much weekly volume the muscle deserves
// The planner ranks by their product, so switching a goal never means retagging.
//
// The map is keyed by exercise NAME, not id: the app runs on two phones whose
// autoincrement ids diverged, while the names are identical.

export type MuscleCode =
  | 'glutes' | 'hamstrings' | 'quads' | 'adductors' | 'calves'
  | 'lats' | 'back' | 'rear_delts'
  | 'chest' | 'delts' | 'biceps' | 'triceps' | 'forearms'
  | 'core' | 'hip_flexors';

export interface MuscleDef {
  code: MuscleCode;
  name: string;
  short: string; // for the one-line priority strip
}

export const MUSCLES: MuscleDef[] = [
  { code: 'glutes', name: 'Ягодицы', short: 'ягод.' },
  { code: 'hamstrings', name: 'Хамстринги', short: 'хамстр.' },
  { code: 'quads', name: 'Квадрицепс', short: 'квадр.' },
  { code: 'adductors', name: 'Приводящие', short: 'привод.' },
  { code: 'calves', name: 'Икры', short: 'икры' },
  { code: 'lats', name: 'Широчайшие', short: 'широч.' },
  // Deliberately one bucket: mid-back, traps and erectors were split out once
  // and folded back — at this catalogue's size the extra groups only made the
  // strip longer without changing a single planning decision.
  { code: 'back', name: 'Спина', short: 'спина' },
  { code: 'rear_delts', name: 'Задняя дельта', short: 'задн. дельта' },
  { code: 'chest', name: 'Грудь', short: 'грудь' },
  { code: 'delts', name: 'Плечи', short: 'плечи' },
  { code: 'biceps', name: 'Бицепс', short: 'бицепс' },
  { code: 'triceps', name: 'Трицепс', short: 'трицепс' },
  { code: 'forearms', name: 'Предплечья', short: 'предпл.' },
  { code: 'core', name: 'Кор', short: 'кор' },
  // Added after v51: knee raises and leg raises were being counted as pure core
  // work, which hid how much of the load the hip flexors actually take.
  { code: 'hip_flexors', name: 'Сгибатели бедра', short: 'сгиб. бедра' },
];

export interface ProfileDef {
  code: string;
  name: string;
}

export const PROFILES: ProfileDef[] = [
  { code: 'maintain', name: 'Поддержание' },
  { code: 'weightloss', name: 'Похудение' },
  { code: 'mass', name: 'Масса' },
  { code: 'sport', name: 'Футбол/теннис' },
  { code: 'knees', name: 'Колени' },
  { code: 'posture', name: 'Осанка' },
  { code: 'tone', name: 'Женский тонус' },
];

export const DEFAULT_PROFILE = 'maintain';

// Muscle priority per profile, 1-10. "Колени" and "Осанка" are add-on profiles:
// the rest of the body is deliberately zeroed out, so their column sums are low.
export const PROFILE_PRIORITIES: Record<string, Record<MuscleCode, number>> = {
  maintain:   { glutes: 9, hamstrings: 9, quads: 9, adductors: 4, calves: 5, lats: 9, back: 8, rear_delts: 6, chest: 7, delts: 5, biceps: 3, triceps: 3, forearms: 3, core: 7, hip_flexors: 3 },
  weightloss: { glutes: 9, hamstrings: 9, quads: 9, adductors: 4, calves: 5, lats: 9, back: 7, rear_delts: 5, chest: 6, delts: 5, biceps: 3, triceps: 3, forearms: 3, core: 7, hip_flexors: 3 },
  mass:       { glutes: 8, hamstrings: 8, quads: 9, adductors: 4, calves: 4, lats: 9, back: 7, rear_delts: 6, chest: 10, delts: 8, biceps: 8, triceps: 8, forearms: 5, core: 5, hip_flexors: 2 },
  sport:      { glutes: 10, hamstrings: 10, quads: 8, adductors: 8, calves: 8, lats: 7, back: 6, rear_delts: 6, chest: 5, delts: 6, biceps: 3, triceps: 4, forearms: 4, core: 9, hip_flexors: 6 },
  knees:      { glutes: 10, hamstrings: 10, quads: 9, adductors: 6, calves: 9, lats: 3, back: 4, rear_delts: 2, chest: 2, delts: 2, biceps: 1, triceps: 1, forearms: 1, core: 6, hip_flexors: 5 },
  posture:    { glutes: 7, hamstrings: 7, quads: 4, adductors: 3, calves: 3, lats: 7, back: 10, rear_delts: 10, chest: 3, delts: 4, biceps: 2, triceps: 2, forearms: 2, core: 8, hip_flexors: 2 },
  tone:       { glutes: 10, hamstrings: 8, quads: 7, adductors: 6, calves: 5, lats: 6, back: 8, rear_delts: 6, chest: 4, delts: 6, biceps: 4, triceps: 5, forearms: 3, core: 8, hip_flexors: 3 },
};

// ── Points ────────────────────────────────────────────────────────────────
// Every (exercise, muscle) pair carries 1-5 points: how much that muscle
// actually banks from one working set. This is the stimulus-to-fatigue idea —
// 5 is a direct working set for the muscle, 1 is "it was involved, barely".
// The set stays the accounting unit: 5 and 30 reps grow a muscle about the same
// when both are taken close to failure, so counting per rep would just reward
// long plank sets over heavy squats.
export type MusclePoints = 1 | 2 | 3 | 4 | 5;

export const POINTS_MIN = 1;
export const POINTS_MAX = 5;

// Defaults reproduce the previous hard-coded 1.0 / 0.5 exactly, so switching to
// points moves no existing number until a pair is edited by hand.
export const DEFAULT_PRIMARY_POINTS: MusclePoints = 5;
export const DEFAULT_SECONDARY_POINTS: MusclePoints = 3;

// Points -> share of a set. Non-linear on purpose: 4 is "nearly direct", while
// 1-2 are token involvement that must not accumulate into fake weekly volume.
export const POINTS_WEIGHT: Record<MusclePoints, number> = {
  1: 0.15,
  2: 0.3,
  3: 0.5,
  4: 0.75,
  5: 1,
};

export function clampPoints(value: number | null | undefined, fallback: MusclePoints): MusclePoints {
  if (value == null || !Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(POINTS_MAX, Math.max(POINTS_MIN, Math.round(value))) as MusclePoints;
}

export function pointsWeight(points: number | null | undefined, role: 'primary' | 'secondary'): number {
  const fallback = role === 'primary' ? DEFAULT_PRIMARY_POINTS : DEFAULT_SECONDARY_POINTS;
  return POINTS_WEIGHT[clampPoints(points, fallback)];
}

// Kept for callers that still think in roles rather than points.
export const PRIMARY_WEIGHT = POINTS_WEIGHT[DEFAULT_PRIMARY_POINTS];
export const SECONDARY_WEIGHT = POINTS_WEIGHT[DEFAULT_SECONDARY_POINTS];

export interface MuscleMapping {
  primary: MuscleCode;
  secondary?: MuscleCode[];
  // Per-muscle override of the 5 / 3 default. Only listed where the default is
  // plainly wrong — a token synergist (shoulder-tap plank: delts) or a
  // near-direct one (close-grip push-up: chest).
  points?: Partial<Record<MuscleCode, MusclePoints>>;
}

// Exercises absent from this map (warm-up, stretching, football, pure mobility
// drills) intentionally get no muscle rows — their kind stays in exercises.tag.
export const EXERCISE_MUSCLES: Record<string, MuscleMapping> = {
  'Тяга сидя на блочном тренажёре.': { primary: 'lats', secondary: ['back'], points: { back: 4 } },
  'Тяга сверху широким хватом.': { primary: 'lats', secondary: ['biceps'] },
  'Пуловер с гантелью.': { primary: 'lats', secondary: ['chest'] },
  'СС1.Французский жим с гантелями лёжа': { primary: 'triceps' },
  'Суперсерия:2.Отжимания за спиной': { primary: 'triceps' },
  'СС2: Разгибания рук из-за головы с верёвкой стоя.': { primary: 'triceps' },
  'СС1.Пресс/поясница.': { primary: 'core', secondary: ['back'] },
  'Гиперэкстензия': { primary: 'back', secondary: ['glutes'], points: { glutes: 4 } },
  'Жим лёжа средним хватом': { primary: 'chest', secondary: ['triceps', 'delts'], points: { triceps: 4 } },
  'СС1: Жим гантелей на скамье': { primary: 'chest', secondary: ['triceps', 'delts'] },
  'СС2:Разведение гантелей': { primary: 'chest' },
  'СС1.Молотки на бицепс стоя, поочерёдные': { primary: 'biceps', secondary: ['forearms'], points: { forearms: 4 } },
  'СС2.Бицепс сидя': { primary: 'biceps' },
  'бицепс, на наклонной': { primary: 'biceps' },
  'Подъём гантели перед собой': { primary: 'delts' },
  'СС1. Перекрёстные скручивания': { primary: 'core' },
  'СС2.Подъём коленей с упором локтями': { primary: 'core' },
  'Шаги с выпадами': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Отжимания за спиной': { primary: 'triceps' },
  'планка на локтях': { primary: 'core' },
  'Ягодичный мост': { primary: 'glutes', secondary: ['hamstrings'] },
  'Классические скручивания': { primary: 'core' },
  'Тяговое движение вариант А': { primary: 'lats', secondary: ['biceps'], points: { biceps: 4 } },
  'Тяговое движение вариант Б': { primary: 'lats', secondary: ['biceps'], points: { biceps: 4 } },
  'Выпады в полуприседе': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Отжимания классические': { primary: 'chest', secondary: ['triceps', 'delts'], points: { triceps: 4 } },
  'Присед сумо': { primary: 'quads', secondary: ['glutes', 'adductors'], points: { glutes: 4, adductors: 4 } },
  'Вынесение колена в упоре лёжа': { primary: 'core', secondary: ['hip_flexors'], points: { hip_flexors: 4 } },
  'Боковая планка': { primary: 'core' },
  'Тяговое движение.Вариант А.🟢тяга к опоре': { primary: 'lats', secondary: ['back'], points: { back: 4 } },
  'Тяговое движение.Вариант Б.🟡австралийские подтягивания': { primary: 'back', secondary: ['lats'], points: { lats: 4 } },
  'Тяговое движение.Вариант В.🔴подтягивания': { primary: 'lats', secondary: ['biceps'], points: { biceps: 4 } },
  'Планка с разворотом': { primary: 'core' },
  'Присед + подъём на носки': { primary: 'quads', secondary: ['glutes', 'calves'], points: { calves: 4 } },
  'Отжимания узким хватом': { primary: 'triceps', secondary: ['chest'], points: { chest: 4 } },
  'Выпады назад': { primary: 'glutes', secondary: ['quads'], points: { quads: 4 } },
  'Диагональные выпады': { primary: 'glutes', secondary: ['quads', 'adductors'], points: { quads: 4 } },
  'Планка с касанием плеч': { primary: 'core', secondary: ['delts'] },
  'Отжимания плечевом акцент': { primary: 'delts', secondary: ['triceps'], points: { triceps: 4 } },
  'Приседания': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Приседания с выпрыгиванием (Explosive Squats)': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Отжимания «Человек-паук»': { primary: 'chest', secondary: ['core', 'triceps'], points: { core: 4 } },
  'Альпинист': { primary: 'core', secondary: ['hip_flexors'], points: { core: 4, hip_flexors: 4 } },
  'Выпады назад с подъемом колена': { primary: 'quads', secondary: ['glutes', 'core'], points: { glutes: 4, core: 2 } },
  'Лодочка': { primary: 'back', secondary: ['glutes'] },
  'Ноги сидя тренажер': { primary: 'quads' },
  'СС1: Станок веревка обоими руками вниз': { primary: 'triceps' },
  'Становая тяга': { primary: 'glutes', secondary: ['hamstrings'], points: { hamstrings: 4 } },
  'Горб убрать': { primary: 'back' },
  'Жим лежа': { primary: 'chest', secondary: ['triceps', 'delts'], points: { triceps: 4 } },
  'Гантели разводка': { primary: 'chest' },
  'Присед классический': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Плечи Смит': { primary: 'delts', secondary: ['triceps'] },
  'Штанга к подбородку': { primary: 'delts', secondary: ['back'], points: { delts: 4, back: 4 } },
  'Бицепс бедра': { primary: 'hamstrings' },
  'Флаинг сидя плечи': { primary: 'rear_delts', secondary: ['back'] },
  'Разведение ног': { primary: 'glutes' },
  'Сведение ног': { primary: 'adductors' },
  'плечи тренажер': { primary: 'delts', secondary: ['triceps'] },
  'Махи гантелями в стороны': { primary: 'delts' },
  'Румынская тяга (RDL)': { primary: 'hamstrings', secondary: ['glutes'], points: { glutes: 4 } },
  'Тяга гантели одной рукой в наклоне': { primary: 'lats', secondary: ['back'], points: { back: 4 } },
  'Подтягивания с весом': { primary: 'lats', secondary: ['biceps'], points: { biceps: 4 } },
  'Скручивания на блоке с верёвкой': { primary: 'core' },
  'Подъёмы ног в висе': { primary: 'core', secondary: ['hip_flexors'], points: { hip_flexors: 4 } },
  'Грудь тренажёр ( incline chest)': { primary: 'chest', secondary: ['delts'] },
  'Тяга штанги в наклоне': { primary: 'back', secondary: ['lats'], points: { lats: 4 } },
  'Жим штанги стоя (армейский)': { primary: 'delts', secondary: ['triceps'], points: { triceps: 4 } },
  'Жим гантелей лёжа': { primary: 'chest', secondary: ['triceps'] },
  'Жим штанги на наклонной': { primary: 'chest', secondary: ['delts', 'triceps'], points: { delts: 4 } },
  'Сведение в тренажёре (бабочка)': { primary: 'chest' },
  'Кроссовер на блоках': { primary: 'chest' },
  'Жим гантелей сидя': { primary: 'delts', secondary: ['triceps'], points: { triceps: 4 } },
  'Задняя дельта на блоке в наклоне': { primary: 'rear_delts', secondary: ['back'] },
  'Жим штанги сидя': { primary: 'delts', secondary: ['triceps'], points: { triceps: 4 } },
  'Ягодичный мост со штангой (Hip Thrust)': { primary: 'glutes', secondary: ['hamstrings'] },
  'Болгарский сплит-присед': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Отведение ноги на блоке': { primary: 'glutes' },
  'Сгибания запястий сидя': { primary: 'forearms' },
  'Разгибания запястий сидя': { primary: 'forearms' },
  'Прогулка фермера': { primary: 'forearms', secondary: ['core'], points: { core: 4 } },
  'Скручивания на фитболе': { primary: 'core' },
  'Обратные скручивания': { primary: 'core' },
  'Наклоны с гантелью в сторону': { primary: 'core' },
  'Жим ногами (платформа)': { primary: 'quads', secondary: ['glutes'] },
  'Обратная гиперэкстензия': { primary: 'glutes', secondary: ['hamstrings', 'back'], points: { hamstrings: 4 } },
  'Жим лёжа узким хватом': { primary: 'triceps', secondary: ['chest'], points: { chest: 4 } },
  'Французский жим с гантелью из-за головы': { primary: 'triceps' },
  'Тяга Т-грифа': { primary: 'back', secondary: ['lats'], points: { lats: 4 } },
  'Сгибания на скамье Скотта': { primary: 'biceps' },
  'Подъём штанги на бицепс': { primary: 'biceps', secondary: ['forearms'] },
  'приседание тренажёр Смит': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Русский  пресс': { primary: 'core' },
  'Дворники': { primary: 'core' },
  'Prone leg сurl': { primary: 'hamstrings' },
  'Боковой выпад': { primary: 'adductors', secondary: ['quads'], points: { quads: 4 } },
  'Step-down с платформы': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
  'Присед на одной ноге': { primary: 'quads', secondary: ['glutes', 'core'], points: { glutes: 4 } },
  'Одноногая румынская тяга': { primary: 'hamstrings', secondary: ['glutes'], points: { glutes: 4 } },
  'Боковые прыжки на одной ноге': { primary: 'quads', secondary: ['glutes', 'calves'], points: { calves: 4 } },
  'Подъём на носок одной ногой': { primary: 'calves' },
  'Spanish squat': { primary: 'quads' },
  'Копенгагенская планка': { primary: 'adductors', secondary: ['core'], points: { core: 4 } },
  'Разведение резины перед собой': { primary: 'rear_delts', secondary: ['back'], points: { back: 2 } },
  'Face pull на блоке': { primary: 'rear_delts', secondary: ['back'], points: { back: 4 } },
  'Y-T-W на наклонной': { primary: 'back', secondary: ['rear_delts'], points: { rear_delts: 4 } },
  'Скольжение по стене': { primary: 'back', secondary: ['delts'], points: { back: 4, delts: 4 } },
  'Птица-собака': { primary: 'core', secondary: ['glutes'] },
  'Мёртвый жук': { primary: 'core' },

  // Name variants from the second phone: the same exercises were typed there with
  // "Суперсерия." spelled out instead of "СС", so the map missed them and left
  // whole muscles (calves!) unmarked on that device.
  'Суперсерия:1.Французский жим с гантелями лёжа': { primary: 'triceps' },
  'Суперсерия. 1.Пресс/поясница.': { primary: 'core', secondary: ['back'] },
  'Суперсерия. 2.Гиперэкстензия': { primary: 'back', secondary: ['glutes'], points: { glutes: 4 } },
  'Суперсерия. 2.Подъём коленей с упором локтями': { primary: 'core' },
  'СС1: Жим гантелей на наклонной скамье': { primary: 'chest', secondary: ['triceps', 'delts'], points: { delts: 4 } },
  'Подъёмы на носки': { primary: 'calves' },
  'Приседания с гантелью': { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },

  // Групповые занятия. Растяжка размечена по единице: мышцы показать надо, но
  // растить их она не растит — на очках 2 час растяжки весил бы почти половину
  // силового занятия, а на 1 это 0.15 подхода, то есть шум.
  'Пилатес': { primary: 'core', secondary: ['glutes', 'adductors'], points: { core: 4 } },
  'Растяжка (занятие)': { primary: 'hamstrings', secondary: ['adductors', 'back'], points: { hamstrings: 1, adductors: 1, back: 1 } },
  'Интервальная тренировка': { primary: 'quads', secondary: ['core', 'glutes'], points: { quads: 4 } },
  'Ягодичная тренировка': { primary: 'glutes', secondary: ['quads', 'hamstrings'], points: { quads: 4, hamstrings: 4 } },
};

// Daily counters (Спорт → 🔥) are real strength work, but they live in
// `sport_entries`, which stores a type string and a rep count — no exercise_id,
// so nothing to join `exercise_muscles` to. Rather than guess a catalogue
// exercise by name (the two phones spell them differently), the four strength
// counters carry their own marking here, mirroring the catalogue equivalents.
// Cardio counters are absent on purpose: a bike ride has no muscle to bank.
export const DAILY_COUNTER_MUSCLES: Record<string, MuscleMapping> = {
  pullups: { primary: 'lats', secondary: ['biceps'], points: { biceps: 4 } },
  abs: { primary: 'core' },
  triceps: { primary: 'triceps' },
  squats: { primary: 'quads', secondary: ['glutes'], points: { glutes: 4 } },
};

export const DAILY_COUNTER_LABELS: Record<string, string> = {
  pullups: 'Подтягивания',
  abs: 'Пресс',
  triceps: 'Трицепс',
  squats: 'Приседания',
};

// Групповые занятия в зале. Они не считаются в повторах — только во времени,
// поэтому в каталоге живут с флагом duration_based и своим MET для калорий.
// v53 заводит их в существующих базах; syncExerciseMuscles размечает по карте.
export const GROUP_CLASSES: { name: string; met: number; tag: string }[] = [
  { name: 'Пилатес', met: 3, tag: 'Групповые' },
  { name: 'Растяжка (занятие)', met: 2.3, tag: 'Групповые' },
  { name: 'Интервальная тренировка', met: 8, tag: 'Групповые' },
  { name: 'Ягодичная тренировка', met: 5, tag: 'Групповые' },
];

// Exercises whose marking changed after v51 had already written rows to both
// phones. Points alone cannot fix these — the roles moved too (Лодочка went
// from core to back, Становая тяга from hamstrings to glutes), and some
// muscles were dropped outright. The v52 migration deletes their rows so
// syncExerciseMuscles rewrites them from the map above; every other exercise
// keeps whatever it has, including hand edits.
export const REMARK_ON_V52: readonly string[] = [
  'Приседания',
  'Приседания с выпрыгиванием (Explosive Squats)',
  'Шаги с выпадами',
  'Альпинист',
  'Вынесение колена в упоре лёжа',
  'Лодочка',
  'Планка с касанием плеч',
  'Подъёмы ног в висе',
  'Птица-собака',
  'Жим штанги стоя (армейский)',
  'Штанга к подбородку',
  'Прогулка фермера',
  'Боковой выпад',
  'Гиперэкстензия',
  'Суперсерия. 2.Гиперэкстензия',
  'Скольжение по стене',
  'Одноногая румынская тяга',
  'Румынская тяга (RDL)',
  'Становая тяга',
  'Тяга гантели одной рукой в наклоне',
  'Тяга сидя на блочном тренажёре.',
  'Тяга Т-грифа',
  'Тяга штанги в наклоне',
  'Тяговое движение вариант А',
  'Тяговое движение.Вариант А.🟢тяга к опоре',
  'Тяговое движение.Вариант Б.🟡австралийские подтягивания',
  'Тяговое движение.Вариант В.🔴подтягивания',
  'СС1.Пресс/поясница.',
  'Суперсерия. 1.Пресс/поясница.',
];
