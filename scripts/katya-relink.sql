-- Katya-Лето-2026: relink program to EXISTING base exercises, drop duplicates,
-- and normalize exercise tags (case/spacing/plural). Idempotent-ish.
BEGIN;

-- 1. Relink day_exercises from my duplicate exercises (104..117) to base ones.
UPDATE OR IGNORE day_exercises SET exercise_id=73  WHERE exercise_id=104; -- Румынская тяга -> RDL
UPDATE OR IGNORE day_exercises SET exercise_id=97  WHERE exercise_id=105; -- Жим ногами -> платформа
UPDATE OR IGNORE day_exercises SET exercise_id=89  WHERE exercise_id=106; -- Болгарские выпады -> сплит-присед
UPDATE OR IGNORE day_exercises SET exercise_id=90  WHERE exercise_id=107; -- Отведение ноги -> на блоке
UPDATE OR IGNORE day_exercises SET exercise_id=2   WHERE exercise_id=109; -- Тяга верхнего блока -> сверху широким хватом
UPDATE OR IGNORE day_exercises SET exercise_id=1   WHERE exercise_id=110; -- Тяга горизонт. блока -> сидя на блочном
UPDATE OR IGNORE day_exercises SET exercise_id=11  WHERE exercise_id=111; -- Жим гантелей на наклонной
UPDATE OR IGNORE day_exercises SET exercise_id=74  WHERE exercise_id=112; -- Тяга гантели одной рукой
UPDATE OR IGNORE day_exercises SET exercise_id=100 WHERE exercise_id=113; -- Французский жим
UPDATE OR IGNORE day_exercises SET exercise_id=22  WHERE exercise_id=114; -- Планка
UPDATE OR IGNORE day_exercises SET exercise_id=85  WHERE exercise_id=116; -- Жим гантелей -> сидя
UPDATE OR IGNORE day_exercises SET exercise_id=25  WHERE exercise_id=117; -- Скручивания -> классические
-- any row that could not move (target already in that day) is a dup link: drop it
DELETE FROM day_exercises WHERE exercise_id IN (104,105,106,107,109,110,111,112,113,114,116,117);

-- 2. Remove now-unused duplicate exercises (keep 108 калф-райз, 115 присед с гантелью — нет аналога).
DELETE FROM exercises WHERE id IN (104,105,106,107,109,110,111,112,113,114,116,117);

-- 3. Normalize tag case (SQLite lower() is ASCII-only -> explicit map).
UPDATE exercises SET tag='бицепс'     WHERE tag='Бицепс';
UPDATE exercises SET tag='грудь'      WHERE tag='Грудь';
UPDATE exercises SET tag='ноги'       WHERE tag='Ноги';
UPDATE exercises SET tag='плечи'      WHERE tag='Плечи';
UPDATE exercises SET tag='поясница'   WHERE tag='Поясница';
UPDATE exercises SET tag='предплечья' WHERE tag='Предплечья';
UPDATE exercises SET tag='пресс'      WHERE tag='Пресс';
UPDATE exercises SET tag='спина'      WHERE tag='Спина';
UPDATE exercises SET tag='трицепс'    WHERE tag='Трицепс';
UPDATE exercises SET tag='шея'        WHERE tag='Шея';
UPDATE exercises SET tag='широчайшие' WHERE tag='Широчайшие';
-- plural -> singular
UPDATE exercises SET tag = replace(tag, 'бицепсы', 'бицепс') WHERE tag LIKE '%бицепсы%';
-- comma spacing -> single ", " + trim
UPDATE exercises SET tag = replace(replace(replace(tag, ', ', ','), ',', ', '), '  ', ' ') WHERE tag LIKE '%,%';
UPDATE exercises SET tag = trim(tag) WHERE tag IS NOT NULL;
-- fill the one remaining NULL
UPDATE exercises SET tag='ноги' WHERE id=32 AND (tag IS NULL OR tag='');
-- ensure the two kept new exercises are tagged
UPDATE exercises SET tag='ноги, икры' WHERE name='Подъёмы на носки' AND (tag IS NULL OR tag='');
UPDATE exercises SET tag='ноги'       WHERE name='Приседания с гантелью' AND (tag IS NULL OR tag='');

COMMIT;
