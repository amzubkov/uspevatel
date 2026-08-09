-- Seed workout program "Катя-Лето-2026" (week repeated 6 weeks).
-- Idempotent: wipes and recreates the program; ensures exercises exist by name.
-- Apply to a pulled DB:  sqlite3 /tmp/uspevatel.db < scripts/seed-leto2026.sql

BEGIN;

-- 1. Clean any previous copy (children first — FK enforcement is off in CLI).
DELETE FROM day_exercises WHERE day_id IN (
  SELECT id FROM days WHERE program_id IN (SELECT id FROM programs WHERE name = 'Катя-Лето-2026'));
DELETE FROM days WHERE program_id IN (SELECT id FROM programs WHERE name = 'Катя-Лето-2026');
DELETE FROM programs WHERE name = 'Катя-Лето-2026';

-- 2. Program.
INSERT INTO programs (name) VALUES ('Катя-Лето-2026');

-- 3. Days (name = weekday + focus, description = full prescription text).
INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 1, 'Понедельник — Ноги + ягодицы',
'🔴 Ноги + ягодицы

Разминка: 10 мин дорожка.

Основная часть:
• Ягодичный мост — 4×12
• Румынская тяга — 4×10
• Жим ногами — 3×12
• Болгарские выпады — 3×10 на каждую ногу
• Отведение ноги в кроссовере — 3×15
• Подъёмы на носки — 3×20

После: 20 мин дорожка (наклон 5–6%, скорость 5,5–6 км/ч).

📌 Прогрессия (вся программа):
Каждую неделю увеличивай ТОЛЬКО один параметр: либо вес +2,5–5 кг, либо повторы +1–2. Не всё сразу.

Правила:
• Последний подход дался легко (мог бы ещё +3–4 повтора) → в следующий раз немного больше вес.
• Техника начинает страдать → оставь прежний вес, работай качественно.

Кардио: после силовой 20–25 мин, не часами.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 2, 'Вторник — Восстановление',
'🟢 Восстановление

Выбери одно: пилатес / растяжка / йога / прогулка 10–12 тыс. шагов.
Без тяжёлых силовых.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 3, 'Среда — Верх тела',
'🔵 Верх тела

Разминка: 10 мин эллипс.

Основная часть:
• Тяга верхнего блока — 4×10–12
• Тяга горизонтального блока — 3×12
• Жим гантелей сидя — 3×12
• Жим гантелей на наклонной скамье — 3×12
• Тяга гантели одной рукой — 3×12
• Французский жим — 3×12
• Планка — 3×40–60 сек

После: 20 мин дорожка.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 4, 'Четверг — Кардио',
'🟠 Кардио

Лучший вариант: Functional / Total Body / Body Pump.
Если группового нет: 45–60 мин дорожка или эллипс.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 5, 'Пятница — Всё тело',
'🟣 Всё тело

• Ягодичный мост — 3×12
• Приседания с гантелью — 3×12
• Жим ногами — 3×12
• Тяга верхнего блока — 3×12
• Жим гантелей — 3×12
• Скручивания — 3×20

Затем: 20 мин ходьбы.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 6, 'Суббота — Активный отдых',
'🟡 Только удовольствие

Прогулка / плавание / велосипед / пилатес.
Никаких тяжёлых тренировок.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Катя-Лето-2026'), 7, 'Воскресенье — Отдых',
'⚪ Полный отдых.

Или прогулка 8–10 тыс. шагов.');

-- 4. Ensure exercises exist (reuse by exact name, else create). weight_type: 0=body, 10=dumbbell, 100=barbell/heavy.
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Румынская тяга',100,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Румынская тяга');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Жим ногами',100,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Жим ногами');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Болгарские выпады',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Болгарские выпады');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Отведение ноги в кроссовере',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Отведение ноги в кроссовере');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Подъёмы на носки',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Подъёмы на носки');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Тяга верхнего блока',100,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Тяга верхнего блока');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Тяга горизонтального блока',100,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Тяга горизонтального блока');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Жим гантелей сидя',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Жим гантелей сидя');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Жим гантелей на наклонной скамье',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Жим гантелей на наклонной скамье');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Тяга гантели одной рукой',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Тяга гантели одной рукой');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Французский жим',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Французский жим');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Планка',0,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Планка');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Приседания с гантелью',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Приседания с гантелью');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Жим гантелей',10,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Жим гантелей');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Скручивания',0,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Скручивания');
INSERT INTO exercises (name, weight_type, order_num, is_preset) SELECT 'Ягодичный мост',0,0,0 WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name='Ягодичный мост');

-- 5. Link exercises to days (order_num = position in the day). Rest/cardio days (2,4,6,7) have none.
-- Monday (day 1)
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Ягодичный мост' ORDER BY id LIMIT 1), 1 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=1;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Румынская тяга' ORDER BY id LIMIT 1), 2 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=1;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Жим ногами' ORDER BY id LIMIT 1), 3 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=1;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Болгарские выпады' ORDER BY id LIMIT 1), 4 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=1;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Отведение ноги в кроссовере' ORDER BY id LIMIT 1), 5 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=1;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Подъёмы на носки' ORDER BY id LIMIT 1), 6 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=1;
-- Wednesday (day 3)
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Тяга верхнего блока' ORDER BY id LIMIT 1), 1 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Тяга горизонтального блока' ORDER BY id LIMIT 1), 2 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Жим гантелей сидя' ORDER BY id LIMIT 1), 3 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Жим гантелей на наклонной скамье' ORDER BY id LIMIT 1), 4 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Тяга гантели одной рукой' ORDER BY id LIMIT 1), 5 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Французский жим' ORDER BY id LIMIT 1), 6 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Планка' ORDER BY id LIMIT 1), 7 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=3;
-- Friday (day 5)
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Ягодичный мост' ORDER BY id LIMIT 1), 1 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=5;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Приседания с гантелью' ORDER BY id LIMIT 1), 2 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=5;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Жим ногами' ORDER BY id LIMIT 1), 3 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=5;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Тяга верхнего блока' ORDER BY id LIMIT 1), 4 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=5;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Жим гантелей' ORDER BY id LIMIT 1), 5 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=5;
INSERT INTO day_exercises (day_id, exercise_id, order_num) SELECT d.id, (SELECT id FROM exercises WHERE name='Скручивания' ORDER BY id LIMIT 1), 6 FROM days d WHERE d.program_id=(SELECT id FROM programs WHERE name='Катя-Лето-2026') AND d.day_number=5;

COMMIT;
