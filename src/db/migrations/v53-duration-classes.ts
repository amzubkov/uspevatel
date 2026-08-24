import { GROUP_CLASSES } from '../muscleMap';
import { alterIgnoringDuplicate, MigrationDb } from './types';

/**
 * v53 — упражнения по времени.
 *
 * Занятия (пилатес, растяжка, интервалка) меряются минутами, а не повторами.
 * Флаг на упражнении, минуты в логе и MET: физическая формула калорий считает
 * поднятый вес, которого у занятия попросту нет.
 */
export async function migrateToV53(db: MigrationDb): Promise<void> {
  await alterIgnoringDuplicate(db, 'ALTER TABLE exercises ADD COLUMN duration_based INTEGER NOT NULL DEFAULT 0;');
  await alterIgnoringDuplicate(db, 'ALTER TABLE exercises ADD COLUMN met REAL NOT NULL DEFAULT 0;');
  await alterIgnoringDuplicate(db, 'ALTER TABLE workout_logs ADD COLUMN minutes REAL NOT NULL DEFAULT 0;');

  // Заводим сами занятия. Вставка по имени с NOT EXISTS: повторный прогон
  // ничего не удвоит, а уже созданное вручную упражнение с тем же именем не
  // потеряется — ему лишь проставится флаг и MET.
  for (const cls of GROUP_CLASSES) {
    await db.runAsync(
      `INSERT INTO exercises (name, weight_type, tag, duration_based, met, is_preset)
       SELECT ?, 0, ?, 1, ?, 0
       WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = ?)`,
      [cls.name, cls.tag, cls.met, cls.name],
    );
    await db.runAsync(
      'UPDATE exercises SET duration_based = 1, met = ? WHERE name = ? AND duration_based = 0',
      [cls.met, cls.name],
    );
  }
}
