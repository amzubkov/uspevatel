// AI food recognition via Ollama Cloud vision model: photo of a dish -> name,
// estimated portion and per-100g KБЖУ, ready to prefill the nutrition form.

import { ollamaChatJson, VISION_MODEL, getSetting } from './ollamaClient';

export interface ParsedFood {
  name: string;          // dish/product name in Russian
  amountGrams: number;   // estimated portion weight
  kcalPer100: number;
  proteinPer100: number;
  fatPer100: number;
  carbsPer100: number;
  isLabel?: boolean;     // photo was a nutrition label -> macros read verbatim
}

const FOOD_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    amountGrams: { type: 'number' },
    kcalPer100: { type: 'number' },
    proteinPer100: { type: 'number' },
    fatPer100: { type: 'number' },
    carbsPer100: { type: 'number' },
    isLabel: { type: 'boolean' },
  },
  required: ['name', 'amountGrams', 'kcalPer100', 'proteinPer100', 'fatPer100', 'carbsPer100'],
};

const FOOD_PROMPT = `Ты нутрициолог, распознаёшь еду по фото.

СНАЧАЛА определи, что на фото:
1) Таблица пищевой ценности / состав на упаковке (числа "на 100 г": ккал/кДж, белки, жиры, углеводы) — тогда isLabel=true.
2) Само блюдо/продукт — тогда isLabel=false.

Если isLabel=true (этикетка):
- kcalPer100, proteinPer100, fatPer100, carbsPer100 — СЧИТАЙ СТРОГО С ФОТО, цифры из таблицы "на 100 г". НЕ придумывай и НЕ округляй по памяти. Если ценность указана на порцию, а не на 100 г — пересчитай на 100 г.
- name: название продукта с упаковки по-русски (если видно), иначе кратко по составу.
- amountGrams: вес порции/упаковки, если указан; иначе 100.

Если isLabel=false (блюдо):
- name: название по-русски кратко ("Гречка с курицей", "Творог 5%").
- amountGrams: примерный вес порции на фото (по тарелке/упаковке).
- kcalPer100..carbsPer100: пищевая ценность на 100 г (оценка).
- Несколько блюд — оцени вместе как одну порцию, name через запятую, КБЖУ усредни на 100 г.

Числа реалистичные, запятую считай десятичной точкой.
Ответ — только JSON: {"name":"...","amountGrams":250,"kcalPer100":130,"proteinPer100":8,"fatPer100":4,"carbsPer100":15,"isLabel":false}`;

const num = (v: any, max = 100_000): number => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= max ? n : 0;
};

function normalizeFood(parsed: ParsedFood, fallbackName = ''): ParsedFood {
  const food: ParsedFood = {
    name: String(parsed?.name || fallbackName || '').trim().slice(0, 300),
    amountGrams: num(parsed?.amountGrams, 10_000),
    kcalPer100: num(parsed?.kcalPer100, 5_000),
    proteinPer100: num(parsed?.proteinPer100, 500),
    fatPer100: num(parsed?.fatPer100, 500),
    carbsPer100: num(parsed?.carbsPer100, 500),
    ...(parsed?.isLabel ? { isLabel: true } : {}),
  };
  if (food.amountGrams <= 0) food.amountGrams = 100;
  return food;
}

const MACRO_KEYS = ['kcalPer100', 'proteinPer100', 'fatPer100', 'carbsPer100'] as const;

function median(values: number[]): number {
  const sorted = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function lookupWithModel(model: string, name: string): Promise<ParsedFood> {
  const parsed: ParsedFood = await ollamaChatJson({
    model,
    user: `${LOOKUP_PROMPT}\n\nБлюдо: ${name}`,
    format: FOOD_SCHEMA,
    timeoutMs: 45_000,
  });
  return normalizeFood(parsed, name);
}

// Vision model reads the photo (name + portion + macros); two text models
// independently estimate macros for the recognized dish; each per-100g value
// is the median of the available estimates so one hallucinating model can't
// skew the result.
export async function parseFoodPhoto(base64Image: string): Promise<ParsedFood> {
  const parsed: ParsedFood = await ollamaChatJson({
    model: VISION_MODEL,
    user: FOOD_PROMPT,
    images: [base64Image],
    format: FOOD_SCHEMA,
    retries: 2,
  });
  const visionFood = normalizeFood(parsed);
  if (!visionFood.name) throw new Error('На фото не удалось распознать еду');

  // Nutrition label: the exact macros are printed on the photo. Averaging them
  // with text-model guesses (which never saw the photo) corrupts real numbers.
  if (visionFood.isLabel) return visionFood;

  const textEstimates = await Promise.allSettled([
    lookupWithModel('glm-5.2', visionFood.name),
    lookupWithModel('qwen3.5', visionFood.name),
  ]);
  const estimates: ParsedFood[] = [
    visionFood,
    ...textEstimates
      .filter((r): r is PromiseFulfilledResult<ParsedFood> => r.status === 'fulfilled')
      .map((r) => r.value),
  ];

  const food: ParsedFood = { ...visionFood };
  for (const key of MACRO_KEYS) {
    const value = median(estimates.map((estimate) => estimate[key]));
    if (value > 0) food[key] = Math.round(value * 10) / 10;
  }
  return food;
}

const LOOKUP_PROMPT = `Ты нутрициолог. По названию блюда/продукта дай его пищевую ценность.
- name: приведи название к аккуратному виду по-русски (можно уточнить, например "Окрошка на квасе").
- amountGrams: типичный размер порции в граммах (тарелка супа ~350, гарнир ~200, напиток ~250 и т.п.).
- kcalPer100, proteinPer100, fatPer100, carbsPer100: пищевая ценность на 100 г (ккал и граммы БЖУ), реалистичные средние значения.
Запятую считай десятичной точкой.
Ответ — только JSON: {"name":"...","amountGrams":350,"kcalPer100":60,"proteinPer100":2,"fatPer100":2.5,"carbsPer100":6}`;

export async function lookupFoodByName(name: string): Promise<ParsedFood> {
  const query = name.trim();
  if (!query) throw new Error('Введите название блюда');
  // Pin to reliable text models. The user's configured model may be a vision
  // one (gemma4), which returns prose instead of JSON for a plain text prompt.
  let food: ParsedFood | null = null;
  let lastErr: any;
  for (const model of ['glm-5.2', 'qwen3.5']) {
    try {
      food = await lookupWithModel(model, query);
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!food) throw new Error(`Не удалось распознать КБЖУ: ${String(lastErr?.message || lastErr || '')}`);
  if (food.kcalPer100 === 0 && food.proteinPer100 === 0 && food.fatPer100 === 0 && food.carbsPer100 === 0) {
    throw new Error('Не удалось найти данные по этому названию');
  }
  return food;
}

export type MenuMealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface MenuIngredient {
  name: string;
  grams: number;
}

export interface MenuItem {
  mealType: MenuMealType;
  name: string;
  amountGrams: number;
  kcalPer100: number;
  proteinPer100: number;
  fatPer100: number;
  carbsPer100: number;
  ingredients: MenuIngredient[];
}

const MENU_SCHEMA = {
  type: 'object',
  properties: {
    meals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          mealType: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
          name: { type: 'string' },
          amountGrams: { type: 'number' },
          kcalPer100: { type: 'number' },
          proteinPer100: { type: 'number' },
          fatPer100: { type: 'number' },
          carbsPer100: { type: 'number' },
          ingredients: {
            type: 'array',
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, grams: { type: 'number' } },
              required: ['name', 'grams'],
            },
          },
        },
        required: ['mealType', 'name', 'amountGrams', 'kcalPer100', 'proteinPer100', 'fatPer100', 'carbsPer100', 'ingredients'],
      },
    },
  },
  required: ['meals'],
};

export async function generateDietMenu(params: {
  dietName: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  avoid?: string[];
}): Promise<MenuItem[]> {
  if (!Number.isFinite(params.kcal) || params.kcal < 500 || params.kcal > 10_000) throw new Error('Некорректная цель по калориям');
  for (const macro of [params.protein, params.fat, params.carbs]) {
    if (!Number.isFinite(macro) || macro < 0 || macro > 1_000) throw new Error('Некорректная цель по БЖУ');
  }
  const restrictions = (await getSetting('aiRestrictions')).trim();
  const avoid = (params.avoid || []).filter(Boolean).slice(0, 40);
  const prompt = `Ты нутрициолог. Составь примерное меню на один день по диете «${params.dietName}».
Цели на день: ${Math.round(params.kcal)} ккал, белки ${Math.round(params.protein)} г, жиры ${Math.round(params.fat)} г, углеводы ${Math.round(params.carbs)} г.
${restrictions ? `Ограничения/предпочтения: ${restrictions}.` : ''}
${avoid.length ? `НЕ повторяй эти блюда (они уже запланированы на другие дни), предложи другие: ${avoid.join(', ')}.` : ''}
Правила:
- 4–6 блюд, распределены по приёмам: breakfast, lunch, dinner, snack.
- Для каждого: mealType, name (по-русски), amountGrams (вес порции), и пищевая ценность на 100 г: kcalPer100, proteinPer100, fatPer100, carbsPer100.
- ingredients: список продуктов блюда с граммовкой (name + grams). Только сырые продукты для покупки (например "овсяные хлопья" 60, "молоко" 200, "банан" 100), а не готовое блюдо. Сумма граммов ингредиентов ≈ amountGrams.
- Суммарно по дню приблизься к целям КБЖУ. Реалистичные продукты и числа, запятую считай точкой.
Ответ — только JSON: {"meals":[{"mealType":"breakfast","name":"Овсянка на молоке с бананом","amountGrams":360,"kcalPer100":90,"proteinPer100":3.5,"fatPer100":2,"carbsPer100":15,"ingredients":[{"name":"овсяные хлопья","grams":60},{"name":"молоко","grams":200},{"name":"банан","grams":100}]}]}`;

  const raw = await ollamaChatJson({ user: prompt, format: MENU_SCHEMA });
  const meals: any[] = Array.isArray(raw?.meals) ? raw.meals : [];
  const validMeal = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
  const items: MenuItem[] = meals.map((m) => ({
    mealType: (validMeal.has(m?.mealType) ? m.mealType : 'snack') as MenuMealType,
    name: String(m?.name || '').trim(),
    amountGrams: num(m?.amountGrams, 10_000) || 100,
    kcalPer100: num(m?.kcalPer100, 5_000),
    proteinPer100: num(m?.proteinPer100, 500),
    fatPer100: num(m?.fatPer100, 500),
    carbsPer100: num(m?.carbsPer100, 500),
    ingredients: (Array.isArray(m?.ingredients) ? m.ingredients : [])
      .map((g: any) => ({ name: String(g?.name || '').trim().slice(0, 300), grams: num(g?.grams, 10_000) }))
      .filter((g: MenuIngredient) => g.name && g.grams > 0),
  })).filter((m) => m.name).slice(0, 12);

  if (items.length === 0) throw new Error('Модель не вернула меню');
  return items;
}
