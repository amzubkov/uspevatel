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
  | 'core';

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
  { code: 'back', name: 'Спина', short: 'спина' },
  { code: 'rear_delts', name: 'Задняя дельта', short: 'задн. дельта' },
  { code: 'chest', name: 'Грудь', short: 'грудь' },
  { code: 'delts', name: 'Плечи', short: 'плечи' },
  { code: 'biceps', name: 'Бицепс', short: 'бицепс' },
  { code: 'triceps', name: 'Трицепс', short: 'трицепс' },
  { code: 'forearms', name: 'Предплечья', short: 'предпл.' },
  { code: 'core', name: 'Кор', short: 'кор' },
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
  maintain:   { glutes: 9, hamstrings: 9, quads: 9, adductors: 4, calves: 5, lats: 9, back: 8, rear_delts: 6, chest: 7, delts: 5, biceps: 3, triceps: 3, forearms: 3, core: 7 },
  weightloss: { glutes: 9, hamstrings: 9, quads: 9, adductors: 4, calves: 5, lats: 9, back: 7, rear_delts: 5, chest: 6, delts: 5, biceps: 3, triceps: 3, forearms: 3, core: 7 },
  mass:       { glutes: 8, hamstrings: 8, quads: 9, adductors: 4, calves: 4, lats: 9, back: 7, rear_delts: 6, chest: 10, delts: 8, biceps: 8, triceps: 8, forearms: 5, core: 5 },
  sport:      { glutes: 10, hamstrings: 10, quads: 8, adductors: 8, calves: 8, lats: 7, back: 6, rear_delts: 6, chest: 5, delts: 6, biceps: 3, triceps: 4, forearms: 4, core: 9 },
  knees:      { glutes: 10, hamstrings: 10, quads: 9, adductors: 6, calves: 9, lats: 3, back: 4, rear_delts: 2, chest: 2, delts: 2, biceps: 1, triceps: 1, forearms: 1, core: 6 },
  posture:    { glutes: 7, hamstrings: 7, quads: 4, adductors: 3, calves: 3, lats: 7, back: 10, rear_delts: 10, chest: 3, delts: 4, biceps: 2, triceps: 2, forearms: 2, core: 8 },
  tone:       { glutes: 10, hamstrings: 8, quads: 7, adductors: 6, calves: 5, lats: 6, back: 8, rear_delts: 6, chest: 4, delts: 6, biceps: 4, triceps: 5, forearms: 3, core: 8 },
};

// A set counts fully towards the primary muscle and half towards each secondary.
// Counting it fully everywhere would let ten sets of squats "cover" the glutes,
// which barely work in a squat.
export const PRIMARY_WEIGHT = 1;
export const SECONDARY_WEIGHT = 0.5;

export interface MuscleMapping {
  primary: MuscleCode;
  secondary?: MuscleCode[];
}

// Exercises absent from this map (warm-up, stretching, football, pure mobility
// drills) intentionally get no muscle rows — their kind stays in exercises.tag.
export const EXERCISE_MUSCLES: Record<string, MuscleMapping> = {
  'Тяга сидя на блочном тренажёре.': { primary: 'lats', secondary: ['back', 'biceps'] },
  'Тяга сверху широким хватом.': { primary: 'lats', secondary: ['biceps'] },
  'Пуловер с гантелью.': { primary: 'lats', secondary: ['chest'] },
  'СС1.Французский жим с гантелями лёжа': { primary: 'triceps' },
  'Суперсерия:2.Отжимания за спиной': { primary: 'triceps' },
  'СС2: Разгибания рук из-за головы с верёвкой стоя.': { primary: 'triceps' },
  'СС1.Пресс/поясница.': { primary: 'core', secondary: ['back'] },
  'Гиперэкстензия': { primary: 'back', secondary: ['glutes', 'hamstrings'] },
  'Жим лёжа средним хватом': { primary: 'chest', secondary: ['triceps', 'delts'] },
  'СС1: Жим гантелей на скамье': { primary: 'chest', secondary: ['triceps', 'delts'] },
  'СС2:Разведение гантелей': { primary: 'chest' },
  'СС1.Молотки на бицепс стоя, поочерёдные': { primary: 'biceps', secondary: ['forearms'] },
  'СС2.Бицепс сидя': { primary: 'biceps' },
  'бицепс, на наклонной': { primary: 'biceps' },
  'Подъём гантели перед собой': { primary: 'delts' },
  'СС1. Перекрёстные скручивания': { primary: 'core' },
  'СС2.Подъём коленей с упором локтями': { primary: 'core' },
  'Шаги с выпадами': { primary: 'quads', secondary: ['glutes', 'hamstrings'] },
  'Отжимания за спиной': { primary: 'triceps' },
  'планка на локтях': { primary: 'core' },
  'Ягодичный мост': { primary: 'glutes', secondary: ['hamstrings'] },
  'Классические скручивания': { primary: 'core' },
  'Тяговое движение вариант А': { primary: 'lats', secondary: ['delts', 'biceps'] },
  'Тяговое движение вариант Б': { primary: 'lats', secondary: ['biceps'] },
  'Выпады в полуприседе': { primary: 'quads', secondary: ['glutes'] },
  'Отжимания классические': { primary: 'chest', secondary: ['triceps', 'delts'] },
  'Присед сумо': { primary: 'quads', secondary: ['glutes', 'adductors'] },
  'Вынесение колена в упоре лёжа': { primary: 'core' },
  'Боковая планка': { primary: 'core' },
  'Тяговое движение.Вариант А.🟢тяга к опоре': { primary: 'lats', secondary: ['back', 'biceps'] },
  'Тяговое движение.Вариант Б.🟡австралийские подтягивания': { primary: 'lats', secondary: ['back', 'biceps'] },
  'Тяговое движение.Вариант В.🔴подтягивания': { primary: 'lats', secondary: ['biceps', 'back'] },
  'Планка с разворотом': { primary: 'core' },
  'Присед + подъём на носки': { primary: 'quads', secondary: ['glutes', 'calves'] },
  'Отжимания узким хватом': { primary: 'triceps', secondary: ['chest'] },
  'Выпады назад': { primary: 'glutes', secondary: ['quads'] },
  'Диагональные выпады': { primary: 'glutes', secondary: ['quads', 'adductors'] },
  'Планка с касанием плеч': { primary: 'core', secondary: ['delts'] },
  'Отжимания плечевом акцент': { primary: 'delts', secondary: ['triceps'] },
  'Приседания': { primary: 'quads', secondary: ['glutes'] },
  'Приседания с выпрыгиванием (Explosive Squats)': { primary: 'quads', secondary: ['glutes', 'calves'] },
  'Отжимания «Человек-паук»': { primary: 'chest', secondary: ['core', 'triceps'] },
  'Альпинист': { primary: 'core', secondary: ['quads'] },
  'Выпады назад с подъемом колена': { primary: 'quads', secondary: ['glutes', 'core'] },
  'Лодочка': { primary: 'core', secondary: ['back'] },
  'Ноги сидя тренажер': { primary: 'quads' },
  'СС1: Станок веревка обоими руками вниз': { primary: 'triceps' },
  'Становая тяга': { primary: 'hamstrings', secondary: ['glutes', 'back'] },
  'Горб убрать': { primary: 'back' },
  'Жим лежа': { primary: 'chest', secondary: ['triceps', 'delts'] },
  'Гантели разводка': { primary: 'chest' },
  'Присед классический': { primary: 'quads', secondary: ['glutes'] },
  'Плечи Смит': { primary: 'delts', secondary: ['triceps'] },
  'Штанга к подбородку': { primary: 'delts', secondary: ['back'] },
  'Бицепс бедра': { primary: 'hamstrings' },
  'Флаинг сидя плечи': { primary: 'rear_delts', secondary: ['back'] },
  'Разведение ног': { primary: 'glutes' },
  'Сведение ног': { primary: 'adductors' },
  'плечи тренажер': { primary: 'delts', secondary: ['triceps'] },
  'Махи гантелями в стороны': { primary: 'delts' },
  'Румынская тяга (RDL)': { primary: 'hamstrings', secondary: ['glutes', 'back'] },
  'Тяга гантели одной рукой в наклоне': { primary: 'lats', secondary: ['back', 'biceps'] },
  'Подтягивания с весом': { primary: 'lats', secondary: ['biceps'] },
  'Скручивания на блоке с верёвкой': { primary: 'core' },
  'Подъёмы ног в висе': { primary: 'core', secondary: ['forearms'] },
  'Грудь тренажёр ( incline chest)': { primary: 'chest', secondary: ['delts'] },
  'Тяга штанги в наклоне': { primary: 'lats', secondary: ['back', 'biceps'] },
  'Жим штанги стоя (армейский)': { primary: 'delts', secondary: ['triceps', 'core'] },
  'Жим гантелей лёжа': { primary: 'chest', secondary: ['triceps'] },
  'Жим штанги на наклонной': { primary: 'chest', secondary: ['delts', 'triceps'] },
  'Сведение в тренажёре (бабочка)': { primary: 'chest' },
  'Кроссовер на блоках': { primary: 'chest' },
  'Жим гантелей сидя': { primary: 'delts', secondary: ['triceps'] },
  'Задняя дельта на блоке в наклоне': { primary: 'rear_delts', secondary: ['back'] },
  'Жим штанги сидя': { primary: 'delts', secondary: ['triceps'] },
  'Ягодичный мост со штангой (Hip Thrust)': { primary: 'glutes', secondary: ['hamstrings'] },
  'Болгарский сплит-присед': { primary: 'quads', secondary: ['glutes'] },
  'Отведение ноги на блоке': { primary: 'glutes' },
  'Сгибания запястий сидя': { primary: 'forearms' },
  'Разгибания запястий сидя': { primary: 'forearms' },
  'Прогулка фермера': { primary: 'forearms', secondary: ['core', 'back'] },
  'Скручивания на фитболе': { primary: 'core' },
  'Обратные скручивания': { primary: 'core' },
  'Наклоны с гантелью в сторону': { primary: 'core' },
  'Жим ногами (платформа)': { primary: 'quads', secondary: ['glutes'] },
  'Обратная гиперэкстензия': { primary: 'glutes', secondary: ['hamstrings', 'back'] },
  'Жим лёжа узким хватом': { primary: 'triceps', secondary: ['chest'] },
  'Французский жим с гантелью из-за головы': { primary: 'triceps' },
  'Тяга Т-грифа': { primary: 'lats', secondary: ['back', 'biceps'] },
  'Сгибания на скамье Скотта': { primary: 'biceps' },
  'Подъём штанги на бицепс': { primary: 'biceps', secondary: ['forearms'] },
  'приседание тренажёр Смит': { primary: 'quads', secondary: ['glutes'] },
  'Русский  пресс': { primary: 'core' },
  'Дворники': { primary: 'core' },
  'Prone leg сurl': { primary: 'hamstrings' },
  'Боковой выпад': { primary: 'adductors', secondary: ['glutes', 'quads'] },
  'Step-down с платформы': { primary: 'quads', secondary: ['glutes'] },
  'Присед на одной ноге': { primary: 'quads', secondary: ['glutes', 'core'] },
  'Одноногая румынская тяга': { primary: 'hamstrings', secondary: ['glutes', 'core'] },
  'Боковые прыжки на одной ноге': { primary: 'quads', secondary: ['glutes', 'calves'] },
  'Подъём на носок одной ногой': { primary: 'calves' },
  'Spanish squat': { primary: 'quads' },
  'Копенгагенская планка': { primary: 'adductors', secondary: ['core'] },
  'Разведение резины перед собой': { primary: 'rear_delts', secondary: ['back'] },
  'Face pull на блоке': { primary: 'rear_delts', secondary: ['back'] },
  'Y-T-W на наклонной': { primary: 'back', secondary: ['rear_delts'] },
  'Скольжение по стене': { primary: 'back', secondary: ['rear_delts'] },
  'Птица-собака': { primary: 'core', secondary: ['back', 'glutes'] },
  'Мёртвый жук': { primary: 'core' },

  // Name variants from the second phone: the same exercises were typed there with
  // "Суперсерия." spelled out instead of "СС", so the map missed them and left
  // whole muscles (calves!) unmarked on that device.
  'Суперсерия:1.Французский жим с гантелями лёжа': { primary: 'triceps' },
  'Суперсерия. 1.Пресс/поясница.': { primary: 'core', secondary: ['back'] },
  'Суперсерия. 2.Гиперэкстензия': { primary: 'back', secondary: ['glutes', 'hamstrings'] },
  'Суперсерия. 2.Подъём коленей с упором локтями': { primary: 'core' },
  'СС1: Жим гантелей на наклонной скамье': { primary: 'chest', secondary: ['triceps', 'delts'] },
  'Подъёмы на носки': { primary: 'calves' },
  'Приседания с гантелью': { primary: 'quads', secondary: ['glutes'] },
};
