export interface ValidWorkoutItem {
  exerciseId: number;
  sets: number;
  reps: number;
  weight: number;
  reason: string;
}

export interface ValidWorkoutPlan {
  summary: string;
  items: ValidWorkoutItem[];
}

/** Reject malformed/out-of-range model output before it reaches the stores. */
export function normalizeWorkoutPlan(raw: unknown, validExerciseIds: ReadonlySet<number>): ValidWorkoutPlan {
  if (!raw || typeof raw !== 'object') throw new Error('Модель вернула некорректный план');
  const value = raw as Record<string, unknown>;
  if (!Array.isArray(value.items)) throw new Error('Модель вернула план без упражнений');
  const seen = new Set<number>();
  const items: ValidWorkoutItem[] = [];
  for (const candidate of value.items) {
    if (!candidate || typeof candidate !== 'object') continue;
    const item = candidate as Record<string, unknown>;
    const exerciseId = Number(item.exerciseId);
    const sets = Number(item.sets);
    const reps = Number(item.reps);
    const weight = Number(item.weight);
    const reason = typeof item.reason === 'string' ? item.reason.trim() : '';
    if (!Number.isInteger(exerciseId) || !validExerciseIds.has(exerciseId) || seen.has(exerciseId)) continue;
    if (!Number.isInteger(sets) || sets < 1 || sets > 20) continue;
    if (!Number.isInteger(reps) || reps < 1 || reps > 100) continue;
    if (!Number.isFinite(weight) || weight < 0 || weight > 1000) continue;
    if (!reason || reason.length > 500) continue;
    seen.add(exerciseId);
    items.push({ exerciseId, sets, reps, weight, reason });
  }
  const summary = typeof value.summary === 'string' ? value.summary.trim().slice(0, 2000) : '';
  return { summary, items };
}

export interface ValidKcalItem {
  name: string;
  kcal: number;
}

export interface ValidKcalEstimate {
  total: number;
  items: ValidKcalItem[];
  note: string;
}

/** A number the model may have sent as "около 420", "420,7" or 420.7. */
function toKcal(value: unknown): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(Math.min(20000, parsed));
}

/**
 * Normalize a day-calorie estimate. Models answer with Russian keys about as
 * often as the schema ones, and routinely give a per-item breakdown whose sum
 * contradicts their own total — when the two disagree materially, the
 * breakdown wins, because that is the part they actually reasoned through.
 */
export function normalizeKcalEstimate(raw: unknown): ValidKcalEstimate {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const rawItems = value.items || value['упражнения'] || value['позиции'] || [];
  const items: ValidKcalItem[] = (Array.isArray(rawItems) ? rawItems : [])
    .map((it: any) => ({
      name: String(it?.name || it?.['название'] || it?.['упражнение'] || '').trim().slice(0, 120),
      kcal: toKcal(it?.kcal ?? it?.['ккал'] ?? it?.['калории']),
    }))
    .filter((it) => it.name)
    .slice(0, 40);

  const itemsSum = items.reduce((sum, it) => sum + it.kcal, 0);
  const stated = toKcal(value.total ?? value['итого'] ?? value['всего']);
  const disagrees = itemsSum > 0 && Math.abs(itemsSum - stated) > Math.max(50, stated * 0.2);
  const total = disagrees ? itemsSum : stated || itemsSum;

  const note = String(value.note || value['примечание'] || value['комментарий'] || '').trim().slice(0, 1000);
  return { total, items, note };
}
