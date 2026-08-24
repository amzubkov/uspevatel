import { create } from 'zustand';
import { Settings } from '../types';
import { getDb } from '../db/database';

interface SettingsState extends Settings {
  loaded: boolean;
  load: () => Promise<void>;
  addContextCategory: (name: string) => boolean;
  removeContextCategory: (name: string) => void;
  setDailyReminderTime: (time: string) => void;
  setWeeklyReminderTime: (time: string) => void;
  setWeeklyReminderDay: (day: number) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setFontSize: (size: number) => void;
  setNavBarPadding: (on: boolean) => void;
  setCity: (city: string) => void;
  setPointsUnit: (unit: 'set' | 'rep') => void;
}

async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  contextCategories: [],
  dailyReminderTime: '09:00',
  weeklyReminderTime: '10:00',
  weeklyReminderDay: 0,
  theme: 'dark',
  fontSize: 15,
  navBarPadding: false,
  city: '',
  pointsUnit: 'set',
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    // Одна выборка вместо девяти отдельных SELECT по ключу: это самый первый
    // await на старте — тема нужна до отрисовки, всё остальное ждёт его.
    const db = await getDb();
    const rows = await db.getAllAsync<{ key: string; value: string }>(
      'SELECT key, value FROM settings',
    );
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const val = (key: string, fallback: string) => map.get(key) ?? fallback;

    let contextCategories: string[] = [];
    try {
      const parsed = JSON.parse(val('contextCategories', '[]'));
      if (Array.isArray(parsed)) contextCategories = parsed;
    } catch {
      // Битый JSON не должен ронять весь старт — настройки важнее одного поля.
    }

    set({
      contextCategories,
      dailyReminderTime: val('dailyReminderTime', '09:00'),
      weeklyReminderTime: val('weeklyReminderTime', '10:00'),
      weeklyReminderDay: parseInt(val('weeklyReminderDay', '0')) || 0,
      theme: val('theme', 'dark') as 'light' | 'dark',
      fontSize: parseInt(val('fontSize', '15')) || 15,
      navBarPadding: val('navBarPadding', 'false') === 'true',
      city: val('city', ''),
      pointsUnit: val('pointsUnit', 'set') === 'rep' ? 'rep' : 'set',
      loaded: true,
    });
  },

  addContextCategory: (name) => {
    const current = get().contextCategories;
    if (current.length >= 5 || current.includes(name)) return false;
    const next = [...current, name];
    set({ contextCategories: next });
    setSetting('contextCategories', JSON.stringify(next));
    return true;
  },

  removeContextCategory: (name) => {
    const next = get().contextCategories.filter((c) => c !== name);
    set({ contextCategories: next });
    setSetting('contextCategories', JSON.stringify(next));
  },

  setDailyReminderTime: (time) => { set({ dailyReminderTime: time }); setSetting('dailyReminderTime', time); },
  setWeeklyReminderTime: (time) => { set({ weeklyReminderTime: time }); setSetting('weeklyReminderTime', time); },
  setWeeklyReminderDay: (day) => { set({ weeklyReminderDay: day }); setSetting('weeklyReminderDay', String(day)); },
  setTheme: (theme) => { set({ theme }); setSetting('theme', theme); },
  setFontSize: (size) => { const s = Math.max(12, Math.min(20, size)); set({ fontSize: s }); setSetting('fontSize', String(s)); },
  setNavBarPadding: (on) => { set({ navBarPadding: on }); setSetting('navBarPadding', String(on)); },
  setCity: (city) => { set({ city }); setSetting('city', city); },
  setPointsUnit: (unit) => { set({ pointsUnit: unit }); setSetting('pointsUnit', unit); },
}));
