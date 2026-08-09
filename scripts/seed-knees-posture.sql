-- Seed program "Колени и осанка" (2 дня в неделю) + 15 упражнений.
-- Профилактика колена для футбола/тенниса (мениск) + грудной отдел/лопатки.
-- Idempotent: упражнения создаются по имени только если их нет, программа
-- пересобирается целиком. Существующие упражнения переиспользуются, не дублируются.
-- Apply to a pulled DB:  sqlite3 /tmp/uspevatel.db < scripts/seed-knees-posture.sql

BEGIN;

-- 1. Новые упражнения (INSERT только если такого имени ещё нет).
--    weight_type: 0=свой вес, 10=гантели/резина, 100=штанга/блок.
INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Боковой выпад', 'Гантель у груди. Широкий шаг в сторону, вес на шагающую ногу, таз назад, вторая нога прямая. Колено не заваливается внутрь, стопа целиком на полу.

3×8–10 на каждую сторону.
Зачем: движение во фронтальной плоскости — приводящие, ягодица, контроль колена в сторону (теннис, смена направления в футболе).', 'Ноги, Ягодицы', 10, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Боковой выпад');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Step-down с платформы', 'Стоя на платформе 20–30 см на одной ноге. МЕДЛЕННО (3 секунды) опускаешь свободную ногу до касания пола пяткой, обратно. Колено смотрит на второй палец, таз не проваливается.

3×8–12 на каждую сторону.
Зачем: эксцентрик квадрицепса + контроль колена. Основное упражнение профилактики.', 'Ноги', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Step-down с платформы');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Присед на одной ноге', 'Начинать с приседа на высокую лавку/ящик, со временем ниже. Свободная нога вперёд, руки перед собой для баланса. Пятка не отрывается.

3×5–8 на каждую сторону.
Зачем: максимальный контроль положения колена под нагрузкой.', 'Ноги', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Присед на одной ноге');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Одноногая румынская тяга', 'Гантель в руке. Опорная нога чуть согнута, вторая уходит назад в линию с корпусом. Таз ровный (не разворачивать), спина прямая. Тянешься гантелью к полу до натяжения задней поверхности.

3×8–10 на каждую сторону.
Зачем: задняя цепь + баланс. Сильные хамстринги разгружают мениск.', 'Ноги, Ягодицы', 10, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Одноногая румынская тяга');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Боковые прыжки на одной ноге', 'Прыжок в сторону → приземление на ОДНУ ногу → удержать позицию 2–3 секунды, колено стабильно, стопа не гуляет. Только потом следующий.

3×5–8 в каждую сторону.
Главное — не высота прыжка, а контролируемое приземление. Ставить в конец силового блока, не на утомлённых ногах после игры.', 'Ноги', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Боковые прыжки на одной ноге');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Подъём на носок одной ногой', 'На краю ступеньки/платформы, пятка свисает. Полная амплитуда: вниз до растяжения, вверх до максимума, пауза 1 с сверху.

3×12–20 на каждую сторону.
Зачем: икра и ахилл — часть цепи, гасящей удар при беге. Слабая икра = нагрузка уходит в колено.', 'Икры', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Подъём на носок одной ногой');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Spanish squat', 'Резиновая лента вокруг стойки и под коленями (подколенная область). Отклоняешься назад в натяжение, приседаешь так, чтобы голени остались вертикальными, корпус прямой.

3×30–45 секунд удержания или 3×10–15 повторов.
Зачем: сильно грузит квадрицепс при малом сдвигающем усилии на коленный сустав — реабилитационное, комфортно чувствительным коленям.', 'Ноги', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Spanish squat');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Копенгагенская планка', 'Боковая планка на локте, верхняя нога лежит голенью на лавке. Поднимаешь таз и приводишь нижнюю ногу к верхней, держишь. Начинать с опоры на колено, а не на стопу.

3×15–30 секунд на каждую сторону.
Зачем: приводящие — самая частая мышечная травма в футболе, и они же держат колено внутрь-снаружи.', 'Ноги, Кор', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Копенгагенская планка');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Разведение резины перед собой', 'Лента в прямых руках перед грудью, разводишь в стороны до касания лентой груди, лопатки сводятся вниз-назад. Плечи не поднимать к ушам.

3×15–20.
Зачем: задняя дельта и межлопаточные — прямой антидот сутулости.', 'Плечи, Спина', 10, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Разведение резины перед собой');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Face pull на блоке', 'Верёвка на блоке на уровне лица. Тянешь к лицу, локти выше кистей, в конце внешняя ротация — кисти расходятся к ушам. Пауза 1 с.

3×12–15, вес небольшой.
Зачем: внешние ротаторы плеча + средняя трапеция. Ставит плечи назад.', 'Плечи, Спина', 100, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Face pull на блоке');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Y-T-W на наклонной', 'Лёжа грудью на наклонной скамье, лёгкие гантели (1–3 кг) или без веса. Подряд: руки в букву Y, затем T, затем W. Большие пальцы вверх, движение из лопатки, а не из кисти.

3×10 каждой буквы.
Зачем: нижняя и средняя трапеция — держатели лопаток, у сидячих всегда слабые.', 'Спина, Плечи', 10, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Y-T-W на наклонной');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Скольжение по стене', 'Спиной к стене, поясница прижата, предплечья и кисти касаются стены. Скользишь руками вверх, не отрывая их и не отрывая поясницу от стены.

3×10, медленно.
Зачем: мобильность грудного отдела и плеча. Кто не может выпрямиться — тут и вылезет.', 'Плечи', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Скольжение по стене');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Разгибание грудного отдела на валике', 'Валик/ролл под грудным отделом поперёк, руки за голову, таз на полу. Прогибаешься назад через валик, 3–5 вдохов, потом валик на 2–3 см выше.

3×8 или 3–5 позиций по 3 вдоха.
Зачем: вернуть разгибание грудному отделу. Без этого осанку не удержать никакой силой.', 'Спина', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Разгибание грудного отдела на валике');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Птица-собака', 'С упора на четвереньках одновременно вытягиваешь противоположные руку и ногу в линию с корпусом. Поясница не прогибается, таз не разворачивается. Пауза 2 с.

3×8 на каждую сторону.
Зачем: антиротация, стабилизация поясницы — база для осанки стоя.', 'Кор, Спина', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Птица-собака');

INSERT INTO exercises (name, description, tag, weight_type, order_num, media_type, is_preset)
SELECT 'Мёртвый жук', 'Лёжа на спине, руки вверх, бёдра и колени под 90°. Поясница ПРИЖАТА к полу всё время. Опускаешь противоположные руку и ногу почти до пола, возвращаешь.

3×10 на каждую сторону.
Зачем: глубокий кор без нагрузки на позвоночник. Держит поясницу нейтральной.', 'Кор', 0, 0, 'photo', 0
WHERE NOT EXISTS (SELECT 1 FROM exercises WHERE name = 'Мёртвый жук');

-- 2. Программа. Чистим прежнюю копию (дети первыми — FK в CLI выключены).
DELETE FROM day_exercises WHERE day_id IN (
  SELECT id FROM days WHERE program_id IN (SELECT id FROM programs WHERE name = 'Колени и осанка'));
DELETE FROM days WHERE program_id IN (SELECT id FROM programs WHERE name = 'Колени и осанка');
DELETE FROM programs WHERE name = 'Колени и осанка';

INSERT INTO programs (name) VALUES ('Колени и осанка');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Колени и осанка'), 1, 'A: Колени — сила',
'🦵 Колени: сила и контроль

Разминка 5 мин: велотренажёр или скакалка, потом 10 приседов и 10 подъёмов на носки.

Основная часть (2 круга или подряд по упражнениям):
• Болгарский сплит-присед — 3×8 на ногу
• Step-down с платформы — 3×10 на ногу (медленно, 3 с вниз)
• Боковой выпад — 3×10 на сторону
• Одноногая румынская тяга — 3×8 на ногу
• Подъём на носок одной ногой — 3×15 на ногу
• Присед на одной ноге — 3×6 на ногу (с лавки, если пока не выходит глубже)
• Боковые прыжки на одной ноге — 3×6 в каждую сторону (В КОНЦЕ, на свежих ногах не после игры)

Правила:
• Колено идёт над вторым пальцем стопы, не заваливается внутрь.
• Прыжки — только если предыдущие упражнения делаются чисто. Приземление держать 2–3 с.
• Прогрессия: сначала +повторы до верхней границы, только потом +вес 2,5 кг.
• Боль в колене (не жжение в мышце) — остановиться, а не терпеть.

2 раза в неделю, не в день игры.');

INSERT INTO days (program_id, day_number, name, description) VALUES
((SELECT id FROM programs WHERE name='Колени и осанка'), 2, 'B: Осанка + профилактика',
'🧍 Осанка и защита цепи

Мобильность (сначала):
• Разгибание грудного отдела на валике — 3×8
• Скольжение по стене — 3×10

Сила:
• Face pull на блоке — 3×12 (или Разведение резины — 3×18, если дома)
• Y-T-W на наклонной — 3×10 каждой буквы, вес 1–3 кг
• Птица-собака — 3×8 на сторону, пауза 2 с
• Мёртвый жук — 3×10 на сторону, поясница прижата

Профилактика ног:
• Spanish squat — 3×40 секунд
• Копенгагенская планка — 3×20 секунд на сторону (старт с опорой на колено)

Правила:
• Всё медленно, движение из лопатки, а не из кисти.
• Мобильность до силы, не после.
• Можно делать в день футбола как разминку — нагрузка низкая.

2 раза в неделю вместе с днём A.');

-- 3. Состав дней (по именам — id новых упражнений неизвестны заранее).
INSERT OR IGNORE INTO day_exercises (day_id, exercise_id, order_num)
SELECT (SELECT id FROM days WHERE day_number=1 AND program_id=(SELECT id FROM programs WHERE name='Колени и осанка')),
       (SELECT id FROM exercises WHERE name=e.n), e.o
FROM (SELECT 'Болгарский сплит-присед' AS n, 0 AS o
      UNION ALL SELECT 'Step-down с платформы', 1
      UNION ALL SELECT 'Боковой выпад', 2
      UNION ALL SELECT 'Одноногая румынская тяга', 3
      UNION ALL SELECT 'Подъём на носок одной ногой', 4
      UNION ALL SELECT 'Присед на одной ноге', 5
      UNION ALL SELECT 'Боковые прыжки на одной ноге', 6) e
WHERE (SELECT id FROM exercises WHERE name=e.n) IS NOT NULL;

INSERT OR IGNORE INTO day_exercises (day_id, exercise_id, order_num)
SELECT (SELECT id FROM days WHERE day_number=2 AND program_id=(SELECT id FROM programs WHERE name='Колени и осанка')),
       (SELECT id FROM exercises WHERE name=e.n), e.o
FROM (SELECT 'Разгибание грудного отдела на валике' AS n, 0 AS o
      UNION ALL SELECT 'Скольжение по стене', 1
      UNION ALL SELECT 'Face pull на блоке', 2
      UNION ALL SELECT 'Y-T-W на наклонной', 3
      UNION ALL SELECT 'Птица-собака', 4
      UNION ALL SELECT 'Мёртвый жук', 5
      UNION ALL SELECT 'Spanish squat', 6
      UNION ALL SELECT 'Копенгагенская планка', 7) e
WHERE (SELECT id FROM exercises WHERE name=e.n) IS NOT NULL;

COMMIT;
