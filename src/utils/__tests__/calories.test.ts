import { bodyWeightResolver, getBodyWeightAt } from '../calories';
import type { SportEntry } from '../../store/sportStore';

const weight = (date: string, count: number, time = '08:00'): SportEntry => ({
  id: `${date}-${count}`,
  type: 'weight',
  count,
  date,
  time,
});

describe('bodyWeightResolver', () => {
  const entries: SportEntry[] = [
    weight('2026-08-01', 90),
    weight('2026-08-10', 88),
    weight('2026-08-20', 86),
    // Не-весовые записи не должны влиять на поиск.
    { id: 'run', type: 'run', count: 5, date: '2026-08-15', time: '09:00' },
  ];

  it('берёт последнее взвешивание на дату или раньше', () => {
    const at = bodyWeightResolver(entries);
    expect(at('2026-08-20')).toBe(86);
    expect(at('2026-08-15')).toBe(88);
    expect(at('2026-08-05')).toBe(90);
  });

  it('до первого взвешивания отдаёт самое раннее известное', () => {
    expect(bodyWeightResolver(entries)('2026-07-01')).toBe(90);
  });

  it('без записей веса отдаёт запасное значение', () => {
    const at = bodyWeightResolver([{ id: 'r', type: 'run', count: 5, date: '2026-08-01', time: '09:00' }], 77);
    expect(at('2026-08-01')).toBe(77);
  });

  it('не зависит от исходного порядка записей', () => {
    const shuffled = [entries[2], entries[0], entries[3], entries[1]];
    const at = bodyWeightResolver(shuffled);
    expect(at('2026-08-15')).toBe(88);
    expect(at('2026-08-20')).toBe(86);
  });

  it('различает два взвешивания в один день по времени', () => {
    const sameDay = [weight('2026-08-10', 88, '08:00'), weight('2026-08-10', 87, '20:00')];
    // Последнее по времени — вечернее.
    expect(bodyWeightResolver(sameDay)('2026-08-10')).toBe(87);
  });

  it('даёт тот же ответ, что и разовый getBodyWeightAt', () => {
    const at = bodyWeightResolver(entries);
    for (const d of ['2026-07-01', '2026-08-05', '2026-08-15', '2026-08-25']) {
      expect(at(d)).toBe(getBodyWeightAt(entries, d));
    }
  });
});
