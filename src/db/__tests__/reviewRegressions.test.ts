import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ts from 'typescript';
import Database from 'better-sqlite3';
import { EXERCISE_MUSCLES, DEFAULT_PRIMARY_POINTS, DEFAULT_SECONDARY_POINTS } from '../muscleMap';
import { isValidDateStr, isValidTimeStr } from '../../utils/date';

// Execute the actual non-exported orchestration functions without loading the
// React Native UI. SQLite is real; only device APIs are replaced with in-memory
// adapters. No copied SQL or copied business logic.
function loadFunctions(context: vm.Context, file: string, names: string[]) {
  const source = fs.readFileSync(path.join(__dirname, '../../', file), 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  for (const name of names) {
    const node = ast.statements.find((n): n is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(n) && n.name?.text === name);
    if (!node) throw new Error(`Missing function ${file}:${name}`);
    const code = node.getText(ast).replace(/^export\s+/, '');
    vm.runInContext(ts.transpile(code, { target: ts.ScriptTarget.ES2022 }), context);
  }
}

let sqlite: Database.Database;
let context: vm.Context;
beforeEach(() => {
  sqlite = new Database(':memory:');
  const db: any = {
    getFirstAsync: async (sql: string, args: any[] = []) => sqlite.prepare(sql).get(...args),
    getAllAsync: async (sql: string, args: any[] = []) => sqlite.prepare(sql).all(...args),
    runAsync: async (sql: string, args: any[] = []) => sqlite.prepare(sql).run(...args),
    withExclusiveTransactionAsync: async (fn: any) => fn(db),
  };
  context = vm.createContext({ getDb: async () => db, EXERCISE_MUSCLES,
    DEFAULT_PRIMARY_POINTS, DEFAULT_SECONDARY_POINTS, isValidDateStr, isValidTimeStr });
});
afterEach(() => sqlite.close());

test('restore preserves event/hotel/custom-flight reminders and automatic flights', async () => {
  sqlite.exec(`CREATE TABLE tasks(id, action, reminder_at, completed);
    CREATE TABLE recurring_payments(id, name, amount, currency, due_date, active);
    CREATE TABLE flights(id, title, flight_number, depart_date, depart_time, kind, status, reminder_at);`);
  for (const [id, kind, reminder] of [
    ['event', 'event', '2035-01-02T11:00:00'], ['hotel', 'hotel', '2035-01-02T11:00:00'],
    ['custom', 'flight', '2035-01-02T11:00:00'], ['auto', 'flight', null],
  ]) sqlite.prepare('INSERT INTO flights VALUES (?, ?, NULL, ?, ?, ?, ?, ?)')
    .run(id, id, '2035-01-02', '12:00', kind, 'booked', reminder);
  const scheduled = new Map<string, any>([['flight-event', { stale: true }]]);
  context.Notifications = {
    getAllScheduledNotificationsAsync: async () => [...scheduled.keys()].map(identifier => ({ identifier })),
    cancelScheduledNotificationAsync: async (id: string) => { scheduled.delete(id); },
    getPermissionsAsync: async () => ({ status: 'granted' }),
    SchedulableTriggerInputTypes: { DATE: 'date' },
    scheduleNotificationAsync: async (notification: any) => {
      scheduled.set(notification.identifier, notification); return notification.identifier;
    },
  };
  context.requestPermissions = async () => true;
  loadFunctions(context, 'utils/notifications.ts', ['scheduleFlightReminder', 'scheduleEventReminder', 'cancelFlightReminder']);
  loadFunctions(context, 'store/flightStore.ts', ['shouldScheduleFlight', 'reconcileFlightReminder']);
  loadFunctions(context, 'screens/SettingsScreen.tsx', ['reconcileRestoredNotifications']);
  await context.reconcileRestoredNotifications();
  expect([...scheduled.keys()].sort()).toEqual(['flight-auto', 'flight-custom', 'flight-event', 'flight-hotel']);
  for (const id of ['event', 'hotel', 'custom']) {
    expect(scheduled.get(`flight-${id}`).trigger.date.getTime()).toBe(new Date('2035-01-02T11:00:00').getTime());
  }
  expect(scheduled.get('flight-auto').trigger.date.getTime()).toBe(new Date('2035-01-02T09:00:00').getTime());
});

test('delete all data removes every configured service credential', async () => {
  const keys = new Set(['secret_tgBotToken', 'secret_ollamaApiKey', 'secret_fatSecretClientId', 'secret_fatSecretClientSecret']);
  const noop = async () => {};
  Object.assign(context, {
    SecureStore: { deleteItemAsync: async (key: string) => { keys.delete(key); } },
    Notifications: { cancelAllScheduledNotificationsAsync: noop, dismissAllNotificationsAsync: noop, setBadgeCountAsync: noop },
    setSyncFolder: noop, AsyncStorage: { clear: noop }, BACKUP_ASSET_DIRECTORIES: [],
    recreateEmptyDatabase: noop, reloadDatabaseStores: noop,
  });
  loadFunctions(context, 'screens/SettingsScreen.tsx', ['deleteAllPersistedData']);
  expect(await context.deleteAllPersistedData()).toEqual([]);
  expect([...keys]).toEqual([]);
});

test('startup marks renamed exercises without overwriting manual markings', async () => {
  sqlite.exec(`CREATE TABLE exercises(id INTEGER PRIMARY KEY, name);
    CREATE TABLE exercise_muscles(exercise_id, muscle_code, role, points);
    CREATE TABLE settings(key PRIMARY KEY, value);
    INSERT INTO exercises VALUES(1, 'Опечатка'), (2, 'Приседания');
    INSERT INTO exercise_muscles VALUES(2, 'core', 'primary', 2);`);
  loadFunctions(context, 'db/database.ts', ['syncExerciseMuscles']);
  await context.syncExerciseMuscles(await context.getDb());
  sqlite.exec("UPDATE exercises SET name = 'Приседания' WHERE id = 1");
  await context.syncExerciseMuscles(await context.getDb());
  expect(sqlite.prepare('SELECT muscle_code FROM exercise_muscles WHERE exercise_id=1 ORDER BY muscle_code').all())
    .toEqual([{ muscle_code: 'glutes' }, { muscle_code: 'quads' }]);
  expect(sqlite.prepare('SELECT muscle_code, points FROM exercise_muscles WHERE exercise_id=2').all())
    .toEqual([{ muscle_code: 'core', points: 2 }]);
});

test('Telegram imports a transaction using a differently cased Cyrillic account', async () => {
  sqlite.exec(`CREATE TABLE accounts(id, name); INSERT INTO accounts VALUES('sber', 'Сбер');
    CREATE TABLE transactions(id, account_id, amount, date, timestamp, category, tag, comment, is_correction, created_at);`);
  loadFunctions(context, 'store/moneyStore.ts', ['insertLedgerTransaction']);
  loadFunctions(context, 'components/TelegramSync.tsx', ['telegramEntityId', 'importInboxItem']);
  await context.importInboxItem({ updateId: 1, itemIndex: 0, item: {
    type: 'tx', account: 'сБеР', amount: -100, date: '2030-01-01', category: '', tag: '', comment: '',
  } }, 'unused');
  expect(sqlite.prepare('SELECT account_id, amount FROM transactions').all())
    .toEqual([{ account_id: 'sber', amount: -100 }]);
});
