import { parseLocalDate, todayStr, shiftDateStr, WEEKDAYS_SUN_LOWER } from '../utils/date';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, FlatList, StyleSheet, Alert } from 'react-native';
import { useSettingsStore } from '../store/settingsStore';
import { useDailyLogStore } from '../store/dailyLogStore';
import { useSportStore } from '../store/sportStore';
import { useExerciseStore, useExerciseById } from '../store/exerciseStore';
import { useTaskStore } from '../store/taskStore';
import { useNutritionStore } from '../store/nutritionStore';
import { useNutritionGoalStore } from '../store/nutritionGoalStore';
import { sumNutrition } from '../utils/nutrition';
import { colors } from '../utils/theme';
import { calcDailyEntriesKcal, getBodyWeightAt, logKcal } from '../utils/calories';
import { dayPoints } from '../utils/points';
import { useNavigation } from '@react-navigation/native';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { PolishTextButton } from '../components/PolishTextButton';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WEEKDAYS = WEEKDAYS_SUN_LOWER;

// Notes block: an explicit line height is what lets the collapsed box clip at a
// whole number of lines and lets the editor match its height exactly.
const NOTES_FONT_SIZE = 13;
const NOTES_LINE_HEIGHT = 18;
const NOTES_COLLAPSED_LINES = 3;
function fmtDate(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${MONTHS[m - 1]}`;
}
function fmtDateFull(d: string): string {
  const dt = parseLocalDate(d);
  const day = dt.getDate();
  const month = MONTHS[dt.getMonth()];
  const wd = WEEKDAYS[dt.getDay()];
  return `${day} ${month}, ${wd}`;
}

function RatingDots({ value, onChange, color }: { value: number | undefined; onChange: (v: number) => void; color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <TouchableOpacity key={n} onPress={() => onChange(value === n ? 0 : n)}
          style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: value && value >= n ? color : '#444', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>{n}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function ChipPicker({ values, value, onChange, color, suffix }: { values: number[]; value: number | undefined; onChange: (v: number) => void; color: string; suffix?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {values.map((v) => (
        <TouchableOpacity key={v} onPress={() => onChange(value === v ? 0 : v)}
          style={{ paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: value === v ? color : '#444' }}>
          <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '600' }}>{v}{suffix || ''}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function DayReviewScreen() {
  const navigation = useNavigation<any>();
  const theme = useSettingsStore((s) => s.theme);
  const pointsUnit = useSettingsStore((s) => s.pointsUnit);
  const c = colors[theme];
  const { logs, saveLog, getLog } = useDailyLogStore();
  const sportEntries = useSportStore((s) => s.entries);
  const allTasks = useTaskStore((s) => s.tasks);

  const [date, setDate] = useState(todayStr());
  const [showHistory, setShowHistory] = useState(false);

  // Header height and title size come from the navigator's screenOptions.
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={() => setShowHistory((v) => !v)} style={{ paddingHorizontal: 12 }}>
          <Text style={{ fontSize: 18 }}>{showHistory ? '📊' : '📋'}</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, showHistory]);

  const [sleepHours, setSleepHours] = useState('');
  const [sleepQuality, setSleepQuality] = useState<number | undefined>();
  const [motivation, setMotivation] = useState<number | undefined>();
  const [dayRating, setDayRating] = useState<number | undefined>();
  const [sportFootball, setSportFootball] = useState('');
  const [sportRun, setSportRun] = useState('');
  const [notes, setNotes] = useState('');
  // Notes read/edit split: a live TextInput keeps its scroll at the caret, so a
  // long note only ever showed its tail. Reading is a plain <Text>, which
  // always starts at the first line.
  const [notesEditing, setNotesEditing] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [notesOverflows, setNotesOverflows] = useState(false);

  // Load existing data when date changes
  useEffect(() => {
    setNotesEditing(false);
    setNotesExpanded(false);
    const log = getLog(date);
    if (log) {
      setSleepHours(log.sleepHours ? String(log.sleepHours) : '');
      setSleepQuality(log.sleepQuality);
      setMotivation(log.motivation);
      setDayRating(log.dayRating);
      setSportFootball(log.sportFootball ? String(log.sportFootball) : '');
      setSportRun(log.sportRun ? String(log.sportRun) : '');
      setNotes(log.notes);
    } else {
      setSleepHours(''); setSleepQuality(undefined);
      setMotivation(undefined); setDayRating(undefined);
      setSportFootball(''); setSportRun(''); setNotes('');
    }
  }, [date]);

  const exercises = useExerciseStore((s) => s.exercises);
  const workoutLogs = useExerciseStore((s) => s.logs);
  const exById = useExerciseById();

  // Auto sport data from sportStore (daily counters)
  const sportData = useMemo(() => {
    const dayEntries = sportEntries.filter((e) => e.date === date);
    return {
      pullups: dayEntries.filter((e) => e.type === 'pullups').reduce((s, e) => s + e.count, 0),
      abs: dayEntries.filter((e) => e.type === 'abs').reduce((s, e) => s + e.count, 0),
      triceps: dayEntries.filter((e) => e.type === 'triceps').reduce((s, e) => s + e.count, 0),
      squats: dayEntries.filter((e) => e.type === 'squats').reduce((s, e) => s + e.count, 0),
      football: dayEntries.filter((e) => e.type === 'football').reduce((s, e) => s + e.count, 0),
      // legacy run rows labeled 'football' carry count=1, not km — exclude
      run: dayEntries.filter((e) => e.type === 'run' && e.label !== 'football').reduce((s, e) => s + e.count, 0),
      walk: dayEntries.filter((e) => e.type === 'walk').reduce((s, e) => s + e.count, 0),
      bike: dayEntries.filter((e) => e.type === 'bike').reduce((s, e) => s + e.count, 0),
      swim: dayEntries.filter((e) => e.type === 'swim').reduce((s, e) => s + e.count, 0),
    };
  }, [sportEntries, date]);

  // Body weight on this date (last known weight entry on/before date).
  const bodyWeight = useMemo(() => getBodyWeightAt(sportEntries, date), [sportEntries, date]);

  // kcal per cardio type for the day chips
  const sportKcal = useMemo(() => {
    const day = sportEntries.filter((e) => e.date === date);
    const kcalOf = (type: string) =>
      Math.round(calcDailyEntriesKcal(day.filter((e) => e.type === type), bodyWeight));
    return { run: kcalOf('run'), walk: kcalOf('walk'), football: kcalOf('football'), bike: kcalOf('bike'), swim: kcalOf('swim') };
  }, [sportEntries, date, bodyWeight]);

  // Workout logs from exerciseStore (gym exercises)
  const dayWorkouts = useMemo(() => {
    const dayLogs = workoutLogs.filter((l) => l.date === date);
    const grouped = new Map<number, { name: string; sets: number; totalReps: number; maxWeight: number; calories: number }>();
    for (const log of dayLogs) {
      const ex = exById.get(log.exerciseId);
      if (!ex) continue;
      const g = grouped.get(log.exerciseId) || { name: ex.name, sets: 0, totalReps: 0, maxWeight: 0, calories: 0 };
      g.sets++;
      g.totalReps += log.reps;
      if (log.weight > g.maxWeight) g.maxWeight = log.weight;
      g.calories += logKcal(ex, { ...log, setNum: 1 }, bodyWeight);
      grouped.set(log.exerciseId, g);
    }
    return [...grouped.values()];
  }, [workoutLogs, exercises, date, bodyWeight]);

  // Training points for the day — what the sets paid the muscles, as opposed to
  // kcal, which a walk also earns.
  const dayPointsTotal = useMemo(
    () => dayPoints({ exercises, logs: workoutLogs, counters: sportEntries, date, unit: pointsUnit }),
    [exercises, workoutLogs, sportEntries, date, pointsUnit],
  );

  // Total day kcal: gym + daily counters (pullups/abs/squats/run/bike/football/swim)
  const dayCalories = useMemo(() => {
    const gymCal = dayWorkouts.reduce((s, w) => s + w.calories, 0);
    const dailyEntries = sportEntries.filter((e) => e.date === date && e.type !== 'weight');
    const dailyCal = calcDailyEntriesKcal(dailyEntries, bodyWeight);
    return Math.round(gymCal + dailyCal);
  }, [dayWorkouts, sportEntries, date, bodyWeight]);

  // Food: calories + macros logged for this date
  const nutritionEntries = useNutritionStore((s) => s.entries);
  const goalKcal = useNutritionGoalStore((s) => s.kcal);
  const foodData = useMemo(() => {
    const day = nutritionEntries.filter((e) => e.date === date);
    // Overnight fasting window: last meal today -> first meal tomorrow.
    const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const nextDay = nutritionEntries.filter((e) => e.date === shiftDateStr(date, 1));
    let fastingMin: number | null = null;
    if (day.length && nextDay.length) {
      const lastToday = Math.max(...day.map((e) => toMin(e.time)));
      const firstNext = Math.min(...nextDay.map((e) => toMin(e.time)));
      fastingMin = 24 * 60 - lastToday + firstNext;
    }
    return { totals: sumNutrition(day), count: day.length, fastingMin };
  }, [nutritionEntries, date]);

  // Goals & tasks
  const goalsData = useMemo(() => {
    const dayGoalsTotal = allTasks.filter((t) => t.goalType === 'day').length;
    const dayGoalsDone = allTasks.filter((t) => t.goalType === 'day' && t.completed && t.completedAt?.startsWith(date)).length;
    const weekGoalsTotal = allTasks.filter((t) => t.goalType === 'week').length;
    const weekGoalsDone = allTasks.filter((t) => t.goalType === 'week' && t.completed && t.completedAt?.startsWith(date)).length;
    const tasksDone = allTasks.filter((t) => t.completed && t.completedAt?.startsWith(date)).length;
    return { dayGoalsTotal, dayGoalsDone, weekGoalsTotal, weekGoalsDone, tasksDone };
  }, [allTasks, date]);

  const buildLogPayload = (overrides?: { notes?: string }) => ({
    sleepHours: sleepHours ? parseFloat(sleepHours.replace(',', '.')) : undefined,
    sleepQuality, motivation, dayRating,
    sportFootball: parseInt(sportFootball) || 0,
    sportRun: parseInt(sportRun) || 0,
    notes,
    ...overrides,
  });

  const handleSave = async () => {
    await saveLog(date, buildLogPayload());
    Alert.alert('Сохранено');
  };

  // Notes persist as soon as the editor closes. Dictation and the polish button
  // used to live in state only, so leaving the screen without pressing
  // "Сохранить" threw the text away.
  const commitNotes = async (next: string) => {
    setNotes(next);
    await saveLog(date, buildLogPayload({ notes: next }));
  };

  // Tapping "Готово" blurs the input first, so both handlers fire for one
  // gesture. The ref settles it in the same tick — a state guard would not,
  // both callbacks close over the same pre-update render.
  const notesClosing = useRef(false);
  const finishNotesEdit = () => {
    if (notesClosing.current) return;
    notesClosing.current = true;
    setNotesEditing(false);
    setNotesExpanded(false);
    void commitNotes(notes).finally(() => { notesClosing.current = false; });
  };

  const changeDate = (offset: number) => {
    setDate(shiftDateStr(date, offset));
  };

  const hasSport = sportData.pullups > 0 || sportData.abs > 0 || sportData.triceps > 0 || sportData.squats > 0;

  const mainContent = (
    <ScrollView style={[s.container, { backgroundColor: c.background }]} contentContainerStyle={{ padding: 12, paddingBottom: 48 }}>
      {/* Date selector */}
      <View style={s.dateRow}>
        <TouchableOpacity onPress={() => changeDate(-1)}><Text style={[s.dateArrow, { color: c.primary }]}>{'<'}</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setDate(todayStr())}>
          <Text style={[s.dateText, { color: c.text }]}>{fmtDateFull(date)} {date === todayStr() ? '(сегодня)' : date.substring(0, 4)}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => changeDate(1)}><Text style={[s.dateArrow, { color: c.primary }]}>{'>'}</Text></TouchableOpacity>
      </View>

      {/* Notes: read as text, tap to edit */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        {notesEditing ? (
          <TextInput
            style={[s.notesInput, { color: c.text, backgroundColor: c.card, borderColor: c.border, flex: 1 }]}
            value={notes} onChangeText={setNotes}
            placeholder="Заметки к дню..." placeholderTextColor={c.textSecondary}
            multiline numberOfLines={3}
            autoFocus
            onBlur={finishNotesEdit}
          />
        ) : (
          // "Ещё" is a sibling of the tap-to-edit area, not a child: a nested
          // pressable Text inside a Touchable can fire both handlers on Android,
          // which would expand the note and open the editor in one tap.
          <View style={[s.notesReadBox, { backgroundColor: c.card, borderColor: c.border, flex: 1 }]}>
            <TouchableOpacity activeOpacity={0.7} onPress={() => setNotesEditing(true)}>
              {notes.trim() ? (
                // No numberOfLines on purpose: on Android it makes onTextLayout
                // report the clipped lines, so overflow becomes undetectable.
                // maxHeight does the clipping instead.
                <View style={notesExpanded ? undefined : s.notesClamp}>
                  <Text
                    style={[s.notesText, { color: c.text }]}
                    onTextLayout={(e) => setNotesOverflows(e.nativeEvent.lines.length > NOTES_COLLAPSED_LINES)}
                  >
                    {notes}
                  </Text>
                </View>
              ) : (
                <Text style={[s.notesText, { color: c.textSecondary }]}>Заметки к дню...</Text>
              )}
            </TouchableOpacity>
            {notesOverflows && notes.trim() ? (
              <TouchableOpacity onPress={() => setNotesExpanded((v) => !v)} hitSlop={{ top: 6, bottom: 6, left: 12, right: 12 }}>
                <Text style={[s.notesMore, { color: c.primary }]}>{notesExpanded ? 'Свернуть' : 'Ещё'}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
        <View style={{ paddingTop: 10, gap: 10, alignItems: 'center' }}>
          <VoiceInputButton onText={(text) => commitNotes(notes.trim() ? `${notes.trim()} ${text}` : text)} />
          <PolishTextButton text={notes} onText={commitNotes} />
          {notesEditing && (
            <Text style={[s.notesMore, { color: c.primary }]} onPress={finishNotesEdit} suppressHighlighting>
              Готово
            </Text>
          )}
        </View>
      </View>

      {/* Sleep */}
      <View style={[s.section, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '600' }}>😴</Text>
          <ChipPicker values={[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5]} value={sleepHours ? parseFloat(sleepHours) : undefined} onChange={(h) => setSleepHours(String(h))} color="#3B82F6" suffix="ч" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '600' }}>💤</Text>
          <ChipPicker values={[70, 75, 80, 85, 90]} value={sleepQuality} onChange={setSleepQuality} color="#60A5FA" suffix="%" />
        </View>
      </View>

      {/* Ratings */}
      <View style={[s.section, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={s.ratingRow}>
          <Text style={[s.label, { color: c.text }]}>Мотивация</Text>
          <RatingDots value={motivation} onChange={setMotivation} color="#F59E0B" />
        </View>
        <View style={s.ratingRow}>
          <Text style={[s.label, { color: c.text }]}>Оценка дня</Text>
          <RatingDots value={dayRating} onChange={setDayRating} color="#8B5CF6" />
        </View>
      </View>

      {/* Sport */}
        <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('Sport')} style={[s.section, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[s.sectionTitle, { color: c.textSecondary }]}>Спорт ›</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {dayPointsTotal > 0 && (
                <Text style={{ color: '#8E7CFF', fontSize: 12, fontWeight: '700' }}>⭐ {dayPointsTotal} очк.</Text>
              )}
              {dayCalories > 0 && (
                <Text style={{ color: '#F59E0B', fontSize: 12, fontWeight: '600' }}>🔥 {dayCalories} ккал · {bodyWeight}кг</Text>
              )}
            </View>
          </View>
          {/* Daily counters */}
          {(sportData.pullups > 0 || sportData.abs > 0 || sportData.triceps > 0 || sportData.squats > 0) && (
            <View style={s.sportAutoRow}>
              {sportData.pullups > 0 && <Text style={[s.sportChip, { color: c.text }]}>🏋️ {sportData.pullups}</Text>}
              {sportData.abs > 0 && <Text style={[s.sportChip, { color: c.text }]}>🔥 {sportData.abs}</Text>}
              {sportData.triceps > 0 && <Text style={[s.sportChip, { color: c.text }]}>💪 {sportData.triceps}</Text>}
              {sportData.squats > 0 && <Text style={[s.sportChip, { color: c.text }]}>🦵 {sportData.squats}</Text>}
            </View>
          )}
          {/* Cardio: same row layout as gym exercises — kcal right, orange */}
          {([
            { key: 'run', name: '🏃 Бег', amount: `${sportData.run} км`, show: sportData.run > 0, kcal: sportKcal.run },
            { key: 'walk', name: '🚶 Ходьба', amount: `${sportData.walk} шагов`, show: sportData.walk > 0, kcal: sportKcal.walk },
            { key: 'football', name: '⚽ Футбол', amount: `${sportData.football} мин`, show: sportData.football > 0, kcal: sportKcal.football },
            { key: 'bike', name: '🚴 Вело', amount: `${sportData.bike} км`, show: sportData.bike > 0, kcal: sportKcal.bike },
            { key: 'swim', name: '🏊 Плавание', amount: `${sportData.swim} мин`, show: sportData.swim > 0, kcal: sportKcal.swim },
          ].filter((row) => row.show)).map((row) => (
            <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <Text style={{ color: c.text, fontSize: 13, flex: 1 }} numberOfLines={1}>{row.name}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>{row.amount}</Text>
              {row.kcal > 0 && <Text style={{ color: '#F59E0B', fontSize: 11 }}>{row.kcal}ккал</Text>}
            </View>
          ))}
          {/* Gym exercises */}
          {dayWorkouts.length > 0 && (
            <View style={{ gap: 2, marginTop: sportData.pullups > 0 || sportData.abs > 0 ? 4 : 0 }}>
              {dayWorkouts.map((w, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: c.text, fontSize: 13, flex: 1 }} numberOfLines={1}>{w.name}</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12 }}>{w.sets}×{Math.round(w.totalReps / w.sets)}</Text>
                  {w.maxWeight > 0 && <Text style={{ color: c.primary, fontSize: 12 }}>{w.maxWeight}кг</Text>}
                  {w.calories > 0 && <Text style={{ color: '#F59E0B', fontSize: 11 }}>{Math.round(w.calories)}ккал</Text>}
                </View>
              ))}
            </View>
          )}
        </TouchableOpacity>

      {/* Food */}
      <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('Nutrition')} style={[s.section, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[s.sectionTitle, { color: c.textSecondary }]}>Еда ›</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {foodData.fastingMin != null && (
              <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '600' }}>
                🌙 {Math.floor(foodData.fastingMin / 60)}ч {foodData.fastingMin % 60}м
              </Text>
            )}
            {foodData.count > 0 && (
              <Text style={{ color: goalKcal > 0 && foodData.totals.kcal > goalKcal ? '#EF4444' : '#22C55E', fontSize: 12, fontWeight: '600' }}>
                🍽️ {Math.round(foodData.totals.kcal)}{goalKcal > 0 ? ` / ${Math.round(goalKcal)}` : ''} ккал
              </Text>
            )}
          </View>
        </View>
        {foodData.count > 0 ? (
          <Text style={{ color: c.text, fontSize: 14, marginTop: 4 }}>
            Б {Math.round(foodData.totals.protein)} · Ж {Math.round(foodData.totals.fat)} · У {Math.round(foodData.totals.carbs)} г · {foodData.count} записей
          </Text>
        ) : (
          <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 4 }}>Ничего не записано</Text>
        )}
      </TouchableOpacity>

      {/* Goals & tasks */}
      <View style={[s.section, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={[s.sectionTitle, { color: c.textSecondary }]}>Цели и задачи</Text>
        <Text style={{ color: c.text, fontSize: 14 }}>🎯 Цели дня: {goalsData.dayGoalsDone}/{goalsData.dayGoalsTotal}</Text>
        <Text style={{ color: c.text, fontSize: 14 }}>🎯 Цели недели: {goalsData.weekGoalsDone}/{goalsData.weekGoalsTotal}</Text>
        <Text style={{ color: c.text, fontSize: 14, marginTop: 4 }}>✅ Задач выполнено: {goalsData.tasksDone}</Text>
      </View>

      {/* Save */}
      <TouchableOpacity style={[s.saveBtn, { backgroundColor: c.primary }]} onPress={handleSave}>
        <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 15 }}>Сохранить</Text>
      </TouchableOpacity>
    </ScrollView>
  );

  if (showHistory) return (
      <View style={[s.container, { backgroundColor: c.background }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 }}>
          <TouchableOpacity onPress={() => setShowHistory(false)}>
            <Text style={{ color: c.primary, fontSize: 15, fontWeight: '600' }}>← Назад</Text>
          </TouchableOpacity>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', flex: 1 }}>История ({logs.length})</Text>
        </View>
        <FlatList
          data={[...logs].sort((a, b) => b.date.localeCompare(a.date))}
          keyExtractor={(log) => log.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 20 }}
          renderItem={({ item: log }) => {
            const daySport = sportEntries.filter((e) => e.date === log.date);
            const hasFootball = daySport.some((e) => e.type === 'football');
            const hasRun = daySport.some((e) => e.type === 'run');
            const hasBike = daySport.some((e) => e.type === 'bike');
            const hasSwim = daySport.some((e) => e.type === 'swim');
            const hasGym = workoutLogs.some((l) => l.date === log.date);
            return (
            <TouchableOpacity style={[s.historyRow, { borderColor: c.border }]}
              onPress={() => { setDate(log.date); setShowHistory(false); }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ color: c.text, fontSize: 13, fontWeight: '600', width: 70 }}>{fmtDate(log.date)}, {WEEKDAYS[parseLocalDate(log.date).getDay()]}</Text>
                {log.dayRating != null && <Text style={{ color: '#8B5CF6', fontSize: 13, fontWeight: '700' }}>📊{log.dayRating}</Text>}
                {log.sleepHours != null && <Text style={{ color: c.textSecondary, fontSize: 12 }}>😴{log.sleepHours}</Text>}
                {log.sleepQuality != null && <Text style={{ color: '#3B82F6', fontSize: 12 }}>💤{log.sleepQuality}%</Text>}
                {log.productivity != null && <Text style={{ color: '#22C55E', fontSize: 12 }}>💪{log.productivity}</Text>}
                {log.motivation != null && <Text style={{ color: '#F59E0B', fontSize: 12 }}>🔥{log.motivation}</Text>}
                {hasGym && <Text style={{ fontSize: 11 }}>🏋️</Text>}
                {hasFootball && <Text style={{ fontSize: 11 }}>⚽</Text>}
                {hasRun && <Text style={{ fontSize: 11 }}>🏃</Text>}
                {hasBike && <Text style={{ fontSize: 11 }}>🚴</Text>}
                {hasSwim && <Text style={{ fontSize: 11 }}>🏊</Text>}
              </View>
              {log.notes ? <Text style={{ color: c.textSecondary, fontSize: 11, paddingLeft: 70 }} numberOfLines={2}>{log.notes}</Text> : null}
            </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<View style={s.empty}><Text style={{ color: c.textSecondary }}>Нет записей</Text></View>}
        />
      </View>
  );

  return mainContent;
}

const s = StyleSheet.create({
  container: { flex: 1 },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 8 },
  dateArrow: { fontSize: 16, fontWeight: '700', paddingHorizontal: 8 },
  dateText: { fontSize: 12, fontWeight: '700' },
  section: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8, gap: 6 },
  sectionTitle: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 3 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 12, fontWeight: '600', flex: 1 },
  smallInput: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 13, width: 45, textAlign: 'center' },
  sportAutoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  sportChip: { fontSize: 13, fontWeight: '600' },
  sportInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notesInput: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: NOTES_FONT_SIZE, lineHeight: NOTES_LINE_HEIGHT, minHeight: NOTES_LINE_HEIGHT * NOTES_COLLAPSED_LINES + 20, textAlignVertical: 'top', marginBottom: 8 },
  notesReadBox: { borderWidth: 1, borderRadius: 10, padding: 10, minHeight: NOTES_LINE_HEIGHT * NOTES_COLLAPSED_LINES + 20, marginBottom: 8 },
  notesText: { fontSize: NOTES_FONT_SIZE, lineHeight: NOTES_LINE_HEIGHT },
  notesClamp: { maxHeight: NOTES_LINE_HEIGHT * NOTES_COLLAPSED_LINES, overflow: 'hidden' },
  notesMore: { fontSize: 12, fontWeight: '700', paddingTop: 4 },
  saveBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 8 },
  historyRow: { paddingVertical: 8, borderBottomWidth: 0.5 },
  empty: { paddingVertical: 24, alignItems: 'center' },
});
