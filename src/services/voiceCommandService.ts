// Voice command router: dictated phrase -> LLM intent JSON -> store action.
// Parsing runs on the fast model; food macros come from the offline catalog
// first, then an AI estimate as fallback.

import { ollamaChatJson, VISION_MODEL } from './ollamaClient';
import { searchLocalFood } from './foodDatabase';
import { lookupFoodByName } from './aiNutritionService';
import { useNutritionStore } from '../store/nutritionStore';
import { useTaskStore } from '../store/taskStore';
import { useSportStore } from '../store/sportStore';
import { useDailyLogStore } from '../store/dailyLogStore';
import { useFlightStore } from '../store/flightStore';
import { todayStr } from '../utils/date';

const PROMPT = `Ты роутер голосовых команд личного приложения (задачи, питание, спорт).
Команда надиктована голосом и распознана автоматически — в ней возможны ошибки распознавания.
Прежде чем разбирать: мысленно исправь ошибки распознавания, орфографию и пунктуацию,
восстанови правильные слова по контексту (напр. «гречка творог» вместо «гречко творок»).
В текстовые поля (name, text) записывай уже исправленный текст, а не сырой распознанный.
Разбери команду пользователя и верни ТОЛЬКО JSON одного из видов:
- Еда ("съел гречку 200 грамм", "добавь творог 150"):
  {"intent":"add_food","name":"гречка","grams":200}
  grams — число; если не сказано, поставь типичную порцию.
- Задача ("добавь задачу погулять с собакой", "задача: позвонить маме"):
  {"intent":"add_task","text":"погулять с собакой"}
  Если просят напомнить ("напомни завтра в 9 позвонить маме", "поставь напоминание на 18:00 ..."):
  добавь "reminder":"2026-07-16T09:00" — момент напоминания.
- Вода ("выпил 500 мл воды"): {"intent":"add_water","ml":500}
- Спорт: {"intent":"add_sport","type":"run","count":5}
  type: run (км), walk (шаги), bike (км), swim (мин), pullups, abs, squats, triceps (повторы)
  "пробежал 5 км" -> run 5; "прошёл 6000 шагов" -> walk 6000; "подтянулся 10 раз" -> pullups 10
- Вес ("вес 97.5"): {"intent":"add_weight","kg":97.5}
- Заметка ко дню ("заметка ...", "запиши ..."): {"intent":"add_note","text":"..."}
- Перелёт ("добавь перелёт Москва Париж 20 июля", "рейс SU100 завтра в 9:30"):
  {"intent":"add_flight","title":"Москва — Париж","date":"2026-07-20","time":"09:30","flightNumber":"SU100","city":"Париж"}
- Отель ("добавь отель Hilton в Париже с 20 по 25 июля"):
  {"intent":"add_hotel","title":"Hilton","city":"Париж","date":"2026-07-20","dateEnd":"2026-07-25"}
- Событие ("добавь событие концерт 22 июля в 19:00"):
  {"intent":"add_event","title":"Концерт","date":"2026-07-22","time":"19:00"}
  Событие с напоминанием ("...напомни за час", "напомни утром в день события"):
  добавь "reminder":"2026-07-22T18:00" — момент напоминания (ISO YYYY-MM-DDTHH:MM).
  date/dateEnd — ISO YYYY-MM-DD (резолвь «завтра», «20 июля» относительно сегодняшней даты выше);
  time — HH:MM или опусти. Заголовок — с большой буквы, исправленный.
- Просто фраза без явной команды (не еда/спорт/вода/вес/перелёт/отель/событие) — задача в инбокс:
  {"intent":"add_task","text":"исправленная фраза"}
- Не понял вообще: {"intent":"unknown"}`;

const SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string' },
    name: { type: 'string' },
    grams: { type: 'number' },
    text: { type: 'string' },
    ml: { type: 'number' },
    type: { type: 'string' },
    count: { type: 'number' },
    kg: { type: 'number' },
    title: { type: 'string' },
    date: { type: 'string' },
    dateEnd: { type: 'string' },
    time: { type: 'string' },
    flightNumber: { type: 'string' },
    city: { type: 'string' },
    reminder: { type: 'string' },
  },
  required: ['intent'],
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^\d{2}:\d{2}$/;
const ISO_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Validate a dictated reminder timestamp -> ISO, or undefined if absent/past/bad. */
function reminderISO(v: unknown): string | undefined {
  const raw = String(v || '').trim();
  if (!ISO_DT.test(raw)) return undefined;
  const d = new Date(raw);
  if (isNaN(d.getTime()) || d.getTime() <= Date.now()) return undefined;
  return d.toISOString();
}

const SPORT_TYPES = new Set(['run', 'walk', 'bike', 'swim', 'pullups', 'abs', 'squats', 'triceps']);

function currentTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function inferMeal(time: string): 'breakfast' | 'lunch' | 'dinner' | 'snack' {
  const hour = Number(time.slice(0, 2));
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 21) return 'dinner';
  return 'snack';
}

async function addFood(name: string, grams: number): Promise<string> {
  const amount = grams > 0 && grams <= 5000 ? grams : 100;
  const hits = await searchLocalFood(name, 1);
  let macro = hits[0];
  if (!macro) {
    const ai = await lookupFoodByName(name);
    macro = {
      name: ai.name,
      kcalPer100: ai.kcalPer100,
      proteinPer100: ai.proteinPer100,
      fatPer100: ai.fatPer100,
      carbsPer100: ai.carbsPer100,
      source: 'RU',
    };
  }
  const time = currentTime();
  await useNutritionStore.getState().addEntry({
    name: macro.name,
    date: todayStr(),
    time,
    mealType: inferMeal(time),
    amountGrams: amount,
    kcalPer100: macro.kcalPer100,
    proteinPer100: macro.proteinPer100,
    fatPer100: macro.fatPer100,
    carbsPer100: macro.carbsPer100,
    kcalAuto: true,
    notes: '',
  });
  const kcal = Math.round((macro.kcalPer100 * amount) / 100);
  return `🍽 ${macro.name}, ${amount} г (~${kcal} ккал) — в дневник`;
}

async function addTravel(
  kind: 'flight' | 'hotel' | 'event',
  parsed: any,
): Promise<string> {
  const title = String(parsed.title || '').trim();
  const date = String(parsed.date || '').trim();
  if (!title || !ISO_DATE.test(date)) return '';
  const time = HHMM.test(String(parsed.time || '')) ? String(parsed.time) : undefined;
  const dateEnd = ISO_DATE.test(String(parsed.dateEnd || '')) ? String(parsed.dateEnd) : undefined;
  const reminderAt = kind === 'event' ? reminderISO(parsed.reminder) : undefined;
  await useFlightStore.getState().addFlight({
    kind,
    title,
    city: String(parsed.city || '').trim() || undefined,
    flightNumber: kind === 'flight' ? String(parsed.flightNumber || '').trim() || undefined : undefined,
    status: 'planned',
    departDate: date,
    departTime: time,
    arriveDate: dateEnd,
    notes: '',
    currency: 'EUR',
    reminderAt,
    travelerIds: [],
  });
  const when = time ? `${date} ${time}` : date;
  const icon = kind === 'flight' ? '✈️' : kind === 'hotel' ? '🏨' : '📅';
  const label = kind === 'flight' ? 'Перелёт' : kind === 'hotel' ? 'Отель' : 'Событие';
  const tail = dateEnd ? `${date} → ${dateEnd}` : when;
  const bell = reminderAt ? ' 🔔' : '';
  return `${icon} ${label}: «${title}» (${tail})${bell}`;
}

async function addTask(text: string, reminderAt?: string): Promise<string> {
  await useTaskStore.getState().addTask({
    subject: '',
    action: text,
    category: 'IN',
    priority: 'normal',
    isRecurring: false,
    completed: false,
    notes: '',
    reminderAt,
  } as any);
  if (reminderAt) {
    const when = new Date(reminderAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return `✅ Задача: «${text}» 🔔 ${when}`;
  }
  return `✅ Задача: «${text}»`;
}

/** Parse a dictated command and execute it. Returns a human-readable summary. */
export async function runVoiceCommand(phrase: string): Promise<string> {
  const command = phrase.trim();
  if (!command) return '';
  const parsed = await ollamaChatJson({
    model: VISION_MODEL,
    user: `${PROMPT}\nСегодня: ${todayStr()}\nКоманда: ${command}`,
    format: SCHEMA,
    timeoutMs: 30_000,
  });

  switch (parsed?.intent) {
    case 'add_food': {
      const name = String(parsed.name || '').trim();
      if (!name) break;
      return addFood(name, Number(parsed.grams) || 0);
    }
    case 'add_task': {
      const text = String(parsed.text || '').trim();
      if (!text) break;
      return addTask(text, reminderISO(parsed.reminder));
    }
    case 'add_water': {
      const ml = Math.round(Number(parsed.ml) || 0);
      if (ml <= 0 || ml > 5000) break;
      useSportStore.getState().addEntry('water', ml);
      return `💧 Вода +${ml} мл`;
    }
    case 'add_sport': {
      const type = String(parsed.type || '');
      const count = Number(parsed.count) || 0;
      if (!SPORT_TYPES.has(type) || count <= 0) break;
      useSportStore.getState().addEntry(type as any, count);
      const units: Record<string, string> = { run: 'км', walk: 'шагов', bike: 'км', swim: 'мин' };
      return `💪 ${type}: +${count} ${units[type] || 'повт.'}`;
    }
    case 'add_weight': {
      const kg = Number(parsed.kg) || 0;
      if (kg < 20 || kg > 300) break;
      useSportStore.getState().addEntry('weight', kg);
      return `⚖️ Вес: ${kg} кг`;
    }
    case 'add_flight':
    case 'add_hotel':
    case 'add_event': {
      const kind = parsed.intent.replace('add_', '') as 'flight' | 'hotel' | 'event';
      const msg = await addTravel(kind, parsed);
      if (!msg) break;
      return msg;
    }
    case 'add_note': {
      const text = String(parsed.text || '').trim();
      if (!text) break;
      const date = todayStr();
      const existing = useDailyLogStore.getState().logs.find((l) => l.date === date);
      const notes = existing?.notes?.trim() ? `${existing.notes.trim()}\n${text}` : text;
      await useDailyLogStore.getState().saveLog(date, { notes });
      return `📝 Заметка ко дню: «${text}»`;
    }
  }
  // Unknown intent — fall back to creating an inbox task from the raw phrase.
  return addTask(command);
}
