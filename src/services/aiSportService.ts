// AI recount of a day's calorie burn.
//
// utils/calories.ts is a physics/MET model: it knows the bar mass and the rep
// count, but not that the last set was a grinder, that the session ran 90
// minutes, or that a 30-rep set of lunges costs more than the amplitude
// formula says. This asks a model to re-read the same logs and give a second
// number. The formula stays the app's default — this is an opinion next to it,
// stored per date so it is computed once, not on every render.

import { useExerciseStore } from '../store/exerciseStore';
import { useSportStore, SportEntry } from '../store/sportStore';
import { ollamaChatJson, getSetting, setSetting } from './ollamaClient';
import { calcDailyEntriesKcal, getBodyWeightAt, logKcal } from '../utils/calories';
import { normalizeKcalEstimate } from '../utils/aiValidation';

export interface AiKcalItem {
  name: string;
  kcal: number;
}

export interface AiKcalEstimate {
  date: string;
  total: number;
  items: AiKcalItem[];
  note: string;
  // What the built-in formula said at the time, so the card can show both
  // without recomputing an old day with today's body weight.
  formulaTotal: number;
  model: string;
  at: string; // ISO, when the estimate was made
}

const SYSTEM_PROMPT = `Ты спортивный физиолог. Считаешь энергозатраты тренировки.

Правила:
- Считай ЗА ВСЮ СЕССИЮ, включая отдых между подходами и разминочные движения.
- Силовая работа: ориентир 5-7 METs для интенсивной, 3-4 для лёгкой. Учитывай поднятый тоннаж (вес × повторы × подходы), но не считай только механическую работу — она даёт заниженные цифры.
- Кардио считай отдельно по темпу и длительности.
- Не завышай. Час силовой для человека 90 кг — это обычно 350-550 ккал, а не 1500.
- Если данных мало, оценивай консервативно и скажи об этом в note.
- Отвечай ТОЛЬКО валидным JSON.`;

const SCHEMA = {
  type: 'object',
  properties: {
    total: { type: 'number' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, kcal: { type: 'number' } },
        required: ['name', 'kcal'],
      },
    },
    note: { type: 'string' },
  },
  required: ['total', 'items'],
};

const storageKey = (date: string) => `aiKcal:${date}`;

export async function getSavedKcalEstimate(date: string): Promise<AiKcalEstimate | null> {
  const raw = await getSetting(storageKey(date));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.total === 'number' ? (parsed as AiKcalEstimate) : null;
  } catch {
    return null; // corrupt row — treat as "never estimated"
  }
}

export async function clearKcalEstimate(date: string): Promise<void> {
  await setSetting(storageKey(date), '');
}

function describeEntry(entry: SportEntry): string {
  const unit: Record<string, string> = {
    run: 'км', bike: 'км', walk: 'шагов', swim: 'мин', football: 'мин',
    pullups: 'повт', abs: 'повт', triceps: 'повт', squats: 'повт',
  };
  return `${entry.type}: ${entry.count} ${unit[entry.type] || ''}`.trim();
}

export async function estimateDayKcal(date: string): Promise<AiKcalEstimate> {
  const exerciseState = useExerciseStore.getState();
  if (!exerciseState.loaded) await exerciseState.load();
  const sportState = useSportStore.getState();
  if (!sportState.loaded) await sportState.load();

  const { exercises, logs } = useExerciseStore.getState();
  const { entries } = useSportStore.getState();

  const bodyWeight = getBodyWeightAt(entries, date);
  const dayLogs = logs.filter((l) => l.date === date);
  const dayEntries = entries.filter((e) => e.date === date && e.type !== 'weight');
  if (dayLogs.length === 0 && dayEntries.length === 0) {
    throw new Error('За этот день нет ни одной записи');
  }

  // Group the raw set rows the way a human reads a session log.
  const grouped = new Map<number, { name: string; weightType: number; sets: string[]; kcal: number }>();
  for (const log of dayLogs) {
    const exercise = exercises.find((e) => e.id === log.exerciseId);
    if (!exercise) continue;
    const entry = grouped.get(log.exerciseId)
      || { name: exercise.name, weightType: exercise.weightType, sets: [], kcal: 0 };
    entry.sets.push(exercise.durationBased
      ? `${log.minutes ?? 0} мин`
      : log.weight > 0 ? `${log.weight}кг×${log.reps}×${log.setNum}` : `${log.reps}×${log.setNum}`);
    entry.kcal += logKcal(exercise, log, bodyWeight);
    grouped.set(log.exerciseId, entry);
  }
  const gymRows = [...grouped.values()];
  const gymFormula = Math.round(gymRows.reduce((sum, row) => sum + row.kcal, 0));
  const cardioFormula = Math.round(calcDailyEntriesKcal(dayEntries, bodyWeight));
  const formulaTotal = gymFormula + cardioFormula;

  const totalSets = dayLogs.reduce((sum, l) => sum + l.setNum, 0);
  const tonnage = Math.round(dayLogs.reduce((sum, l) => sum + l.weight * l.reps * l.setNum, 0));

  const sex = (await getSetting('aiSex')) || 'Мужской';
  const birthYear = Number(await getSetting('aiBirthYear'));
  const currentYear = new Date().getFullYear();
  const age = Number.isInteger(birthYear) && birthYear >= 1900 && birthYear <= currentYear
    ? currentYear - birthYear
    : null;

  const context = `Пол: ${sex}. Возраст: ${age ?? 'не указан'}. Вес тела: ${bodyWeight} кг. Дата: ${date}.

СИЛОВАЯ ТРЕНИРОВКА (упражнение — подходы в формате вес×повторы×подходы):
${gymRows.map((r) => `${r.name} — ${r.sets.join(', ')}`).join('\n') || 'силовой работы не было'}

Всего подходов: ${totalSets}. Поднятый тоннаж: ${tonnage} кг.

ДРУГАЯ АКТИВНОСТЬ ЗА ДЕНЬ:
${dayEntries.map(describeEntry).join('\n') || 'нет'}

Встроенная формула приложения даёт ${formulaTotal} ккал (силовая ${gymFormula}, остальное ${cardioFormula}).
Она считает механическую работу штанги и MET по типу движения, поэтому может занижать длинные сессии и завышать короткие тяжёлые.

Дай свою оценку: total (ккал за весь день), items (разбивка по упражнениям и активностям), note (1-2 предложения — почему разошлось с формулой, если разошлось).`;

  const raw = await ollamaChatJson({ system: SYSTEM_PROMPT, user: context, format: SCHEMA, retries: 1 });
  const model = await getSetting('ollamaModel');
  const estimate: AiKcalEstimate = {
    ...normalizeKcalEstimate(raw),
    date,
    formulaTotal,
    model: model || 'по умолчанию',
    at: new Date().toISOString(),
  };
  if (estimate.total <= 0) throw new Error('Модель не вернула оценку калорий');

  await setSetting(storageKey(date), JSON.stringify(estimate));
  return estimate;
}
