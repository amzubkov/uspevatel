/**
 * Минимальный интерфейс БД, которого хватает миграциям.
 *
 * Зачем он: миграции — самый дорогой в ошибке код в приложении (испортил
 * базу — потерял данные пользователя), но раньше их можно было проверить
 * только вручную на живом телефоне. `SQLiteDatabase` из expo-sqlite этот
 * интерфейс удовлетворяет как есть, а в тестах его закрывает тонкая обёртка
 * над better-sqlite3 — так тест гоняет ровно тот код, что уедет на телефон.
 */
// params обязателен, а не опционален: у expo-sqlite перегруженная сигнатура
// (params | ...variadic), и необязательный параметр в неё не укладывается.
// Вызовы без параметров передают [] явно.
export interface MigrationDb {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: any[]): Promise<unknown>;
  getAllAsync<T = any>(sql: string, params: any[]): Promise<T[]>;
  getFirstAsync<T = any>(sql: string, params: any[]): Promise<T | null>;
}

/**
 * ALTER TABLE ADD COLUMN не умеет IF NOT EXISTS. Повторный прогон миграции
 * (или колонка, добавленная более ранней версией) не должен валить старт.
 */
export async function alterIgnoringDuplicate(db: MigrationDb, sql: string): Promise<void> {
  try {
    await db.execAsync(sql);
  } catch (error) {
    const message = String((error as any)?.message ?? error).toLowerCase();
    if (!message.includes('duplicate column')) throw error;
  }
}
