import {
  DEFAULT_PRIMARY_POINTS,
  DEFAULT_SECONDARY_POINTS,
  EXERCISE_MUSCLES,
  REMARK_ON_V52,
} from '../muscleMap';
import { alterIgnoringDuplicate, MigrationDb } from './types';

/**
 * v52 — очки 1-5 на пару (упражнение, мышца).
 *
 * Роль умела сказать только «полный подход или половина», но ягодичный мост и
 * присед оба перечисляют ягодицы, а получают они очень разное. Значения по
 * умолчанию (первая 5, вторая 3) повторяют старые PRIMARY_WEIGHT/SECONDARY_WEIGHT
 * один в один — после апгрейда ни одна цифра недельного объёма не сдвигается.
 */
export async function migrateToV52(db: MigrationDb): Promise<void> {
  await alterIgnoringDuplicate(
    db,
    'ALTER TABLE exercise_muscles ADD COLUMN points INTEGER NOT NULL DEFAULT 0;',
  );
  await db.runAsync(
    `UPDATE exercise_muscles
     SET points = CASE WHEN role = 'primary' THEN ? ELSE ? END
     WHERE points IS NULL OR points <= 0`,
    [DEFAULT_PRIMARY_POINTS, DEFAULT_SECONDARY_POINTS],
  );

  // Упражнения, у которых с v51 поменялись роли или сам список мышц: сносим их
  // строки, чтобы syncExerciseMuscles переписал разметку с карты. Очками этого
  // не выразить — «главная была кор, стала спина» это не про очки.
  for (const name of REMARK_ON_V52) {
    await db.runAsync(
      'DELETE FROM exercise_muscles WHERE exercise_id IN (SELECT id FROM exercises WHERE name = ? OR TRIM(name) = ?)',
      [name, name],
    );
  }

  // Курированные значения из карты. Применять их оптом можно только здесь:
  // колонка только что создана, ручных правок в ней ещё физически нет.
  const exercises = await db.getAllAsync<{ id: number; name: string }>(
    'SELECT id, name FROM exercises', [],
  );
  for (const exercise of exercises) {
    const mapping = EXERCISE_MUSCLES[exercise.name] || EXERCISE_MUSCLES[exercise.name.trim()];
    if (!mapping?.points) continue;
    for (const [code, points] of Object.entries(mapping.points)) {
      await db.runAsync(
        'UPDATE exercise_muscles SET points = ? WHERE exercise_id = ? AND muscle_code = ?',
        [points, exercise.id, code],
      );
    }
  }
}
