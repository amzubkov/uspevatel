import Database from 'better-sqlite3';
import { migrateToV52 } from '../migrations/v52-muscle-points';
import { migrateToV53 } from '../migrations/v53-duration-classes';
import { MigrationDb } from '../migrations/types';
import { DEFAULT_PRIMARY_POINTS, DEFAULT_SECONDARY_POINTS, GROUP_CLASSES } from '../muscleMap';

/**
 * Обёртка better-sqlite3 под интерфейс MigrationDb. Тест гоняет ровно тот код,
 * что уедет на телефон, а не его копию — в этом весь смысл: миграция портит
 * данные молча, и поймать это руками на живой базе можно уже только постфактум.
 */
function wrap(db: Database.Database): MigrationDb {
  return {
    async execAsync(sql) { db.exec(sql); },
    async runAsync(sql, params) { return db.prepare(sql).run(...params); },
    async getAllAsync(sql, params) { return db.prepare(sql).all(...params) as any[]; },
    async getFirstAsync(sql, params) { return (db.prepare(sql).get(...params) ?? null) as any; },
  };
}

/** База в состоянии v51: до очков и до занятий по времени. */
function makeV51(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      weight_type INTEGER DEFAULT 10,
      tag TEXT,
      calories_per_rep REAL DEFAULT 0,
      priority INTEGER DEFAULT 5,
      is_preset INTEGER DEFAULT 0
    );
    CREATE TABLE exercise_muscles (
      exercise_id INTEGER NOT NULL,
      muscle_code TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'secondary',
      PRIMARY KEY (exercise_id, muscle_code)
    );
    CREATE TABLE workout_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exercise_id INTEGER NOT NULL,
      weight REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL,
      set_num INTEGER DEFAULT 1,
      date TEXT NOT NULL
    );
  `);
  return db;
}

function addExercise(db: Database.Database, name: string): number {
  const r = db.prepare('INSERT INTO exercises (name) VALUES (?)').run(name);
  return Number(r.lastInsertRowid);
}

function mark(db: Database.Database, exId: number, code: string, role: string) {
  db.prepare('INSERT INTO exercise_muscles (exercise_id, muscle_code, role) VALUES (?,?,?)')
    .run(exId, code, role);
}

describe('миграция v52 — очки за мышцы', () => {
  it('добавляет колонку и проставляет 5/3 по роли', async () => {
    const db = makeV51();
    const id = addExercise(db, 'Жим гантелей сидя');
    mark(db, id, 'delts', 'primary');
    mark(db, id, 'triceps', 'secondary');

    await migrateToV52(wrap(db));

    const rows = db.prepare('SELECT muscle_code, role, points FROM exercise_muscles ORDER BY role DESC').all() as any[];
    expect(rows.find((r) => r.role === 'primary').points).toBe(DEFAULT_PRIMARY_POINTS);
    // Жим гантелей сидя — курированная пара, трицепс там 4, а не дефолтные 3.
    expect(rows.find((r) => r.role === 'secondary').points).toBe(4);
  });

  it('не трогает объём: дефолты повторяют старые веса 1.0 / 0.5', async () => {
    const db = makeV51();
    // Упражнение вне карты — на нём видно чистые дефолты без курирования.
    const id = addExercise(db, 'Совершенно новое упражнение');
    mark(db, id, 'chest', 'primary');
    mark(db, id, 'triceps', 'secondary');

    await migrateToV52(wrap(db));

    const rows = db.prepare('SELECT role, points FROM exercise_muscles').all() as any[];
    expect(rows.find((r) => r.role === 'primary').points).toBe(5);
    expect(rows.find((r) => r.role === 'secondary').points).toBe(3);
  });

  it('сносит разметку у упражнений из списка перепометки', async () => {
    const db = makeV51();
    const id = addExercise(db, 'Становая тяга'); // есть в REMARK_ON_V52
    mark(db, id, 'hamstrings', 'primary');       // старая, неверная разметка
    const other = addExercise(db, 'Подъёмы на носки');
    mark(db, other, 'calves', 'primary');

    await migrateToV52(wrap(db));

    const deadlift = db.prepare('SELECT COUNT(*) c FROM exercise_muscles WHERE exercise_id = ?').get(id) as any;
    expect(deadlift.c).toBe(0); // syncExerciseMuscles перепишет с карты
    const calves = db.prepare('SELECT COUNT(*) c FROM exercise_muscles WHERE exercise_id = ?').get(other) as any;
    expect(calves.c).toBe(1);   // остальных не трогает
  });

  it('идемпотентна: повторный прогон не ломает и не двоит', async () => {
    const db = makeV51();
    const id = addExercise(db, 'Жим гантелей сидя');
    mark(db, id, 'delts', 'primary');
    mark(db, id, 'triceps', 'secondary');

    await migrateToV52(wrap(db));
    const first = db.prepare('SELECT muscle_code, points FROM exercise_muscles ORDER BY muscle_code').all();
    await migrateToV52(wrap(db)); // ALTER упадёт на duplicate column — должен быть проглочен
    const second = db.prepare('SELECT muscle_code, points FROM exercise_muscles ORDER BY muscle_code').all();

    expect(second).toEqual(first);
  });

  it('сохраняет логи тренировок', async () => {
    const db = makeV51();
    const id = addExercise(db, 'Жим лежа');
    mark(db, id, 'chest', 'primary');
    db.prepare('INSERT INTO workout_logs (exercise_id, weight, reps, set_num, date) VALUES (?,?,?,?,?)')
      .run(id, 80, 8, 3, '2026-08-01');

    await migrateToV52(wrap(db));

    const logs = db.prepare('SELECT * FROM workout_logs').all() as any[];
    expect(logs).toHaveLength(1);
    expect(logs[0].weight).toBe(80);
  });
});

describe('миграция v53 — занятия по времени', () => {
  it('добавляет колонки и заводит все групповые занятия', async () => {
    const db = makeV51();
    const wrapped = wrap(db);
    await migrateToV52(wrapped);
    await migrateToV53(wrapped);

    const classes = db.prepare('SELECT name, met FROM exercises WHERE duration_based = 1 ORDER BY name').all() as any[];
    expect(classes).toHaveLength(GROUP_CLASSES.length);
    for (const cls of GROUP_CLASSES) {
      const found = classes.find((c) => c.name === cls.name);
      expect(found?.met).toBe(cls.met);
    }
    const cols = db.prepare('PRAGMA table_info(workout_logs)').all() as any[];
    expect(cols.some((c) => c.name === 'minutes')).toBe(true);
  });

  it('не двоит занятия при повторном прогоне', async () => {
    const db = makeV51();
    const wrapped = wrap(db);
    await migrateToV53(wrapped);
    await migrateToV53(wrapped);

    const count = db.prepare('SELECT COUNT(*) c FROM exercises WHERE duration_based = 1').get() as any;
    expect(count.c).toBe(GROUP_CLASSES.length);
  });

  it('не теряет упражнение, заведённое вручную с тем же именем', async () => {
    const db = makeV51();
    // Пользователь сам создал «Пилатес» до апгрейда — миграция должна его
    // подхватить, а не создать второй такой же.
    const id = addExercise(db, 'Пилатес');
    db.prepare('INSERT INTO workout_logs (exercise_id, weight, reps, set_num, date) VALUES (?,?,?,?,?)')
      .run(id, 0, 1, 1, '2026-08-01');

    await migrateToV53(wrap(db));

    const rows = db.prepare("SELECT id, duration_based, met FROM exercises WHERE name = 'Пилатес'").all() as any[];
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(id);          // тот же id — лог не осиротел
    expect(rows[0].duration_based).toBe(1);
    expect(rows[0].met).toBeGreaterThan(0);
  });

  it('обычные упражнения остаются не-временными', async () => {
    const db = makeV51();
    const id = addExercise(db, 'Жим лежа');
    await migrateToV53(wrap(db));
    const row = db.prepare('SELECT duration_based, met FROM exercises WHERE id = ?').get(id) as any;
    expect(row.duration_based).toBe(0);
    expect(row.met).toBe(0);
  });
});

describe('v51 → v53 подряд', () => {
  it('проводит реальную базу через обе миграции без потерь', async () => {
    const db = makeV51();
    const squat = addExercise(db, 'Приседания');
    mark(db, squat, 'quads', 'primary');
    mark(db, squat, 'glutes', 'secondary');
    const bench = addExercise(db, 'Жим лежа');
    mark(db, bench, 'chest', 'primary');
    for (let i = 0; i < 5; i++) {
      db.prepare('INSERT INTO workout_logs (exercise_id, weight, reps, set_num, date) VALUES (?,?,?,?,?)')
        .run(squat, 100, 5, 3, `2026-08-0${i + 1}`);
    }

    const wrapped = wrap(db);
    await migrateToV52(wrapped);
    await migrateToV53(wrapped);

    const logs = db.prepare('SELECT COUNT(*) c FROM workout_logs').get() as any;
    expect(logs.c).toBe(5);
    // Приседания в списке перепометки — их разметка снесена под перезапись.
    const squatRows = db.prepare('SELECT COUNT(*) c FROM exercise_muscles WHERE exercise_id = ?').get(squat) as any;
    expect(squatRows.c).toBe(0);
    // Жим не в списке — разметка на месте и с очками.
    const benchRow = db.prepare('SELECT points FROM exercise_muscles WHERE exercise_id = ?').get(bench) as any;
    expect(benchRow.points).toBe(DEFAULT_PRIMARY_POINTS);
    // Занятия добавились поверх пользовательских упражнений.
    const total = db.prepare('SELECT COUNT(*) c FROM exercises').get() as any;
    expect(total.c).toBe(2 + GROUP_CLASSES.length);
  });
});
