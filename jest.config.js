// Unit tests for pure modules, plus migrations. Screens need jest-expo and are
// covered by integration/build checks instead.
//
// src/db: миграции гоняются на настоящем SQLite (better-sqlite3, обёртка под
// MigrationDb живёт в тесте) — проверяется боевой код, а не копия SQL.
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/utils', '<rootDir>/src/services', '<rootDir>/src/db'],
  testMatch: ['**/__tests__/**/*.test.ts'],
};
