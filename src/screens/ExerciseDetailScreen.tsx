import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Image, StyleSheet, Alert, Modal, Vibration } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAudioPlayer } from 'expo-audio';
import { MuscleMarking, useExerciseStore } from '../store/exerciseStore';
import { useSportStore } from '../store/sportStore';
import { useSettingsStore } from '../store/settingsStore';
import { getBodyWeightAt, logKcal } from '../utils/calories';
import { MuscleCode, POINTS_MAX, POINTS_MIN } from '../db/muscleMap';
import { muscleContributions, pointsSummary } from '../utils/points';
import { ZoomableImage } from '../components/ZoomableImage';
import { colors } from '../utils/theme';
import { scheduleRestTimer, cancelRestTimer } from '../utils/notifications';
import { useRoute } from '@react-navigation/native';

const WEIGHT_LABELS: Record<number, string> = { 0: 'Без веса', 10: 'Гантели', 100: 'Штанга' };
const WEIGHT_OPTIONS: { key: number; label: string }[] = [
  { key: 0, label: 'Без веса' },
  { key: 10, label: 'Гантели' },
  { key: 100, label: 'Штанга' },
];

export function ExerciseDetailScreen() {
  const route = useRoute<any>();
  const { exerciseId } = route.params;
  const theme = useSettingsStore((s) => s.theme);
  const c = colors[theme];
  const exercises = useExerciseStore((s) => s.exercises);
  const logs = useExerciseStore((s) => s.logs);
  const addLog = useExerciseStore((s) => s.addLog);
  const removeLog = useExerciseStore((s) => s.removeLog);
  const updateExercise = useExerciseStore((s) => s.updateExercise);
  const allMuscles = useExerciseStore((s) => s.muscles);
  const setExerciseMuscles = useExerciseStore((s) => s.setExerciseMuscles);
  const pointsUnit = useSettingsStore((s) => s.pointsUnit);

  const exercise = useMemo(() => exercises.find((e) => e.id === exerciseId), [exercises, exerciseId]);
  const exLogs = useMemo(() => logs.filter((l) => l.exerciseId === exerciseId), [logs, exerciseId]);

  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [sets, setSets] = useState('1');
  const [minutes, setMinutes] = useState('');
  const [showFullImg, setShowFullImg] = useState(false);

  // Rest timer between sets
  const [showTimerPrompt, setShowTimerPrompt] = useState(false);
  const [timerEnd, setTimerEnd] = useState<number | null>(null);
  const [timerLeft, setTimerLeft] = useState(0);
  const beep = useAudioPlayer(require('../../assets/beep.wav'));

  useEffect(() => {
    if (timerEnd == null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
      setTimerLeft(left);
      if (left <= 0) {
        setTimerEnd(null);
        void cancelRestTimer(); // foreground handled it; avoid a duplicate notification sound
        // Foreground feedback; the scheduled notification covers backgrounded/left-screen.
        Vibration.vibrate([0, 400, 200, 400]);
        try { beep.seekTo(0); beep.play(); } catch {}
        Alert.alert('⏱ Отдых окончен', 'Пора к следующему подходу');
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [timerEnd]);

  const startTimer = (min: number) => {
    setShowTimerPrompt(false);
    setTimerEnd(Date.now() + min * 60000);
    void scheduleRestTimer(min * 60);
  };

  const stopTimer = () => {
    setTimerEnd(null);
    void cancelRestTimer();
  };

  // Edit state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editTag, setEditTag] = useState('');
  const [editWeightType, setEditWeightType] = useState(0);
  const [editDescription, setEditDescription] = useState('');
  const [editCalPerRep, setEditCalPerRep] = useState('');
  const [editPriority, setEditPriority] = useState('5');
  const [editImageUri, setEditImageUri] = useState<string | null>(null);
  const [imageChanged, setImageChanged] = useState(false);
  // Muscle marking being edited: first row is the primary muscle, the rest are
  // secondary. Each carries its own 1-5 points.
  const [editDuration, setEditDuration] = useState(false);
  const [editMet, setEditMet] = useState('');
  const [editMuscles, setEditMuscles] = useState<MuscleMarking[]>([]);
  const [showMusclePicker, setShowMusclePicker] = useState(false);

  const today = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const todayLogs = useMemo(() => exLogs.filter((l) => l.date === today), [exLogs, today]);
  const historyByDate = useMemo(() => {
    const map = new Map<string, typeof exLogs>();
    for (const l of exLogs) {
      const arr = map.get(l.date) || [];
      arr.push(l);
      map.set(l.date, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [exLogs]);

  const maxWeight = useMemo(() => exLogs.reduce((max, l) => Math.max(max, l.weight), 0), [exLogs]);
  const sportEntries = useSportStore((s) => s.entries);
  const todayCalories = useMemo(() => {
    if (!exercise) return 0;
    const bw = getBodyWeightAt(sportEntries, today);
    return todayLogs.reduce((sum, l) => sum + logKcal(exercise, l, bw), 0);
  }, [todayLogs, exercise, sportEntries, today]);

  const muscleNameByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const muscle of allMuscles) map.set(muscle.code, muscle.name);
    return map;
  }, [allMuscles]);

  // What this exercise pays each muscle per set — the 1-5 points, not the role.
  const muscleRows = useMemo(() => (exercise ? muscleContributions(exercise) : []), [exercise]);

  const todayPoints = useMemo(() => {
    if (!exercise) return 0;
    return pointsSummary({ exercises: [exercise], logs: todayLogs, from: today, to: today, unit: pointsUnit }).total;
  }, [exercise, todayLogs, today, pointsUnit]);

  if (!exercise) return <View style={[styles.container, { backgroundColor: c.background }]}><Text style={{ color: c.textSecondary, textAlign: 'center', marginTop: 40 }}>Упражнение не найдено</Text></View>;

  const currentImage = exercise.imageBase64 || exercise.imageUri;

  const startEdit = () => {
    setEditName(exercise.name);
    setEditTag(exercise.tag || '');
    setEditWeightType(exercise.weightType);
    setEditDescription(exercise.description || '');
    setEditCalPerRep(exercise.caloriesPerRep ? String(exercise.caloriesPerRep) : '');
    setEditPriority(String(exercise.priority || 5));
    setEditImageUri(currentImage);
    setImageChanged(false);
    setEditDuration(!!exercise.durationBased);
    setEditMet(exercise.met ? String(exercise.met) : '');
    setEditMuscles(muscleRows.map((row) => ({ code: row.code, role: row.role, points: row.points })));
    setShowMusclePicker(false);
    setEditing(true);
  };

  const addEditMuscle = (code: MuscleCode) => {
    setShowMusclePicker(false);
    setEditMuscles((rows) => {
      if (rows.some((r) => r.code === code)) return rows;
      // The first muscle added becomes the primary; everything after assists.
      const role = rows.some((r) => r.role === 'primary') ? 'secondary' : 'primary';
      return [...rows, { code, role, points: role === 'primary' ? POINTS_MAX : 3 }];
    });
  };

  const removeEditMuscle = (code: MuscleCode) => {
    setEditMuscles((rows) => {
      const left = rows.filter((r) => r.code !== code);
      // Dropping the primary promotes the next one, so a marking never ends up
      // with only assisting muscles and no owner.
      if (left.length && !left.some((r) => r.role === 'primary')) left[0] = { ...left[0], role: 'primary' };
      return left;
    });
  };

  const makeEditPrimary = (code: MuscleCode) => {
    setEditMuscles((rows) => rows.map((r) => ({ ...r, role: r.code === code ? 'primary' : 'secondary' })));
  };

  const bumpEditPoints = (code: MuscleCode, delta: number) => {
    setEditMuscles((rows) => rows.map((r) => (
      r.code === code
        ? { ...r, points: Math.min(POINTS_MAX, Math.max(POINTS_MIN, r.points + delta)) }
        : r
    )));
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Нет доступа', 'Разрешите доступ к галерее'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      setEditImageUri(result.assets[0].uri);
      setImageChanged(true);
    }
  };

  const removeImage = () => {
    setEditImageUri(null);
    setImageChanged(true);
  };

  const saveEdit = async () => {
    if (!editName.trim()) return;
    const updates: any = {
      name: editName.trim(),
      tag: editTag.trim() || null,
      weightType: editWeightType,
      description: editDescription.trim() || null,
      caloriesPerRep: parseFloat(editCalPerRep.replace(',', '.')) || 0,
      priority: Math.min(10, Math.max(1, parseInt(editPriority) || 5)),
      durationBased: editDuration,
      met: editDuration ? parseFloat(editMet.replace(',', '.')) || 0 : 0,
    };
    if (imageChanged) {
      updates.imageUri = editImageUri; // null = remove, uri = new image
    }
    try {
      await updateExercise(exercise.id, updates);
      await setExerciseMuscles(exercise.id, editMuscles);
      setEditing(false);
    } catch (error: any) {
      Alert.alert('Не удалось сохранить', String(error?.message || error));
    }
  };

  const handleAdd = () => {
    // Занятие пишется одной строкой: минуты вместо веса/повторов/подходов.
    if (exercise.durationBased) {
      const m = parseFloat(minutes.replace(',', '.')) || 0;
      if (m <= 0) return;
      addLog(exerciseId, 0, 0, 1, m);
      setMinutes('');
      return;
    }
    const w = parseFloat(weight.replace(',', '.')) || 0;
    const r = parseInt(reps) || 0;
    const s = parseInt(sets) || 1;
    if (exercise.weightType !== 0 && w <= 0) return;
    if (r <= 0) return;
    addLog(exerciseId, w, r, s);
    setWeight('');
    setReps('');
    setSets('1');
    if (timerEnd == null) setShowTimerPrompt(true);
  };

  const logTime = (log: typeof exLogs[0]) => {
    if (log.createdAt && log.createdAt.includes(' ')) {
      return log.createdAt.split(' ')[1]?.slice(0, 5) || '';
    }
    return '';
  };

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      {/* Header */}
      <View style={styles.header}>
        {currentImage ? (
          <>
          <TouchableOpacity activeOpacity={0.9} onPress={() => setShowFullImg(true)}>
            <Image source={{ uri: currentImage }} style={styles.headerImg} />
          </TouchableOpacity>
          <ZoomableImage uri={showFullImg ? currentImage ?? null : null} onClose={() => setShowFullImg(false)} />
          </>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.exName, { color: c.text }]}>{exercise.name}</Text>
          {exercise.tag && <Text style={[styles.exTag, { color: c.primary }]}>{exercise.tag}</Text>}
          {maxWeight > 0 && <Text style={[styles.maxWeight, { color: c.primary }]}>Макс: {maxWeight} кг</Text>}
          {exercise.caloriesPerRep > 0 && <Text style={[styles.exTag, { color: c.textSecondary }]}>{exercise.caloriesPerRep} ккал/повт</Text>}
          {muscleRows.length > 0 && (
            <View style={styles.muscleChips}>
              {muscleRows.map((row) => (
                <View
                  key={row.code}
                  style={[styles.muscleChip, {
                    borderColor: row.role === 'primary' ? c.primary : c.border,
                    backgroundColor: row.role === 'primary' ? c.primary + '22' : 'transparent',
                  }]}
                >
                  <Text style={[styles.muscleChipText, { color: row.role === 'primary' ? c.primary : c.textSecondary }]}>
                    {muscleNameByCode.get(row.code) ?? row.code} {row.points}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
        <TouchableOpacity onPress={startEdit} style={styles.editBtn}>
          <Text style={{ fontSize: 18 }}>✏️</Text>
        </TouchableOpacity>
      </View>

      {/* Edit modal */}
      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <View style={styles.editOverlay}>
          <View style={[styles.editModal, { backgroundColor: c.card }]}>
            <Text style={[styles.editTitle, { color: c.text }]}>Редактировать</Text>
            <TextInput
              style={[styles.editInput, { color: c.text, borderColor: c.border }]}
              value={editName}
              onChangeText={setEditName}
              placeholder="Название"
              placeholderTextColor={c.textSecondary}
            />
            <TextInput
              style={[styles.editInput, { color: c.text, borderColor: c.border }]}
              value={editTag}
              onChangeText={setEditTag}
              placeholder="Тег (напр. Грудь)"
              placeholderTextColor={c.textSecondary}
            />
            <TextInput
              style={[styles.editInput, { color: c.text, borderColor: c.border, minHeight: 60 }]}
              value={editDescription}
              onChangeText={setEditDescription}
              placeholder="Описание"
              placeholderTextColor={c.textSecondary}
              multiline
            />
            <TextInput
              style={[styles.editInput, { color: c.text, borderColor: c.border }]}
              value={editCalPerRep}
              onChangeText={setEditCalPerRep}
              placeholder="Ккал за повтор"
              placeholderTextColor={c.textSecondary}
              keyboardType="decimal-pad"
            />
            <TextInput
              style={[styles.editInput, { color: c.text, borderColor: c.border }]}
              value={editPriority}
              onChangeText={setEditPriority}
              placeholder="Приоритет 1-10"
              placeholderTextColor={c.textSecondary}
              keyboardType="number-pad"
              maxLength={2}
            />
            {/* Занятие по времени: минуты вместо повторов, калории по MET. */}
            <View style={styles.durationRow}>
              <TouchableOpacity
                style={[styles.typeBtn, { flex: 1, backgroundColor: editDuration ? c.primary : 'rgba(128,128,128,0.15)' }]}
                onPress={() => setEditDuration((v) => !v)}
              >
                <Text style={[styles.typeBtnText, { color: editDuration ? '#FFF' : c.textSecondary }]}>
                  {editDuration ? '⏱ Занятие по времени' : 'Считать по повторам'}
                </Text>
              </TouchableOpacity>
              {editDuration && (
                <TextInput
                  style={[styles.editInput, { color: c.text, borderColor: c.border, width: 90 }]}
                  value={editMet}
                  onChangeText={setEditMet}
                  placeholder="MET"
                  placeholderTextColor={c.textSecondary}
                  keyboardType="decimal-pad"
                />
              )}
            </View>

            {/* Muscles and their 1-5 points. The first row owns the exercise. */}
            <View style={[styles.muscleEditor, { borderColor: c.border }]}>
              <View style={styles.muscleEditorHead}>
                <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>МЫШЦЫ И ОЧКИ</Text>
                <TouchableOpacity onPress={() => setShowMusclePicker(true)}>
                  <Text style={{ color: c.primary, fontSize: 13, fontWeight: '700' }}>+ мышца</Text>
                </TouchableOpacity>
              </View>
              {editMuscles.length === 0 ? (
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>Не размечено — упражнение не даёт очков</Text>
              ) : editMuscles.map((row) => (
                <View key={row.code} style={styles.muscleEditRow}>
                  <TouchableOpacity onPress={() => makeEditPrimary(row.code)} style={styles.roleBadgeBtn}>
                    <Text style={[styles.roleBadge, {
                      color: row.role === 'primary' ? '#FFF' : c.textSecondary,
                      backgroundColor: row.role === 'primary' ? c.primary : 'rgba(128,128,128,0.2)',
                    }]}>{row.role === 'primary' ? '1-я' : '2-я'}</Text>
                  </TouchableOpacity>
                  <Text style={{ color: c.text, fontSize: 14, flex: 1 }} numberOfLines={1}>
                    {muscleNameByCode.get(row.code) ?? row.code}
                  </Text>
                  <TouchableOpacity onPress={() => bumpEditPoints(row.code, -1)} style={styles.stepBtn}>
                    <Text style={{ color: c.textSecondary, fontSize: 18, fontWeight: '700' }}>−</Text>
                  </TouchableOpacity>
                  <Text style={{ color: c.primary, fontSize: 15, fontWeight: '800', width: 18, textAlign: 'center' }}>{row.points}</Text>
                  <TouchableOpacity onPress={() => bumpEditPoints(row.code, 1)} style={styles.stepBtn}>
                    <Text style={{ color: c.textSecondary, fontSize: 18, fontWeight: '700' }}>+</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => removeEditMuscle(row.code)} style={styles.stepBtn}>
                    <Text style={{ color: '#FF3B30', fontSize: 14 }}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {showMusclePicker && (
                <View style={styles.musclePickGrid}>
                  {allMuscles
                    .filter((m) => !editMuscles.some((r) => r.code === m.code))
                    .map((m) => (
                      <TouchableOpacity
                        key={m.code}
                        style={[styles.musclePickChip, { borderColor: c.border }]}
                        onPress={() => addEditMuscle(m.code)}
                      >
                        <Text style={{ color: c.text, fontSize: 12 }}>{m.name}</Text>
                      </TouchableOpacity>
                    ))}
                </View>
              )}
            </View>
            <View style={styles.typeRow}>
              {WEIGHT_OPTIONS.map((wt) => (
                <TouchableOpacity
                  key={wt.key}
                  style={[styles.typeBtn, editWeightType === wt.key && { backgroundColor: c.primary }]}
                  onPress={() => setEditWeightType(wt.key)}
                >
                  <Text style={[styles.typeBtnText, { color: editWeightType === wt.key ? '#FFF' : c.textSecondary }]}>{wt.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.imageRow}>
              <TouchableOpacity style={[styles.imagePickBtn, { borderColor: c.border }]} onPress={pickImage}>
                {editImageUri ? (
                  <Image source={{ uri: editImageUri }} style={styles.previewImg} />
                ) : (
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>Добавить фото</Text>
                )}
              </TouchableOpacity>
              {editImageUri && (
                <TouchableOpacity onPress={removeImage} style={styles.removeImgBtn}>
                  <Text style={{ color: '#FF3B30', fontSize: 13, fontWeight: '600' }}>Убрать</Text>
                </TouchableOpacity>
              )}
            </View>
            <View style={styles.editActions}>
              <TouchableOpacity onPress={() => setEditing(false)}>
                <Text style={{ color: c.textSecondary, fontSize: 15 }}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, { backgroundColor: c.primary }]} onPress={saveEdit}>
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 15 }}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Description */}
      {exercise.description ? (
        <View style={[styles.descBlock, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.descText, { color: c.textSecondary }]}>{exercise.description}</Text>
        </View>
      ) : null}

      {/* Log form */}
      <View style={[styles.logForm, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={styles.logRow}>
          {exercise.durationBased ? (
            <>
              <TextInput
                style={[styles.logInput, { color: c.text, borderColor: c.border }]}
                value={minutes}
                onChangeText={setMinutes}
                placeholder="Минут"
                placeholderTextColor={c.textSecondary}
                keyboardType="number-pad"
              />
              {[30, 45, 60].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.minuteChip, { borderColor: c.border }]}
                  onPress={() => setMinutes(String(m))}
                >
                  <Text style={{ color: c.text, fontSize: 13, fontWeight: '600' }}>{m}</Text>
                </TouchableOpacity>
              ))}
            </>
          ) : (
            <>
              {exercise.weightType !== 0 && (
                <TextInput
                  style={[styles.logInput, { color: c.text, borderColor: c.border }]}
                  value={weight}
                  onChangeText={setWeight}
                  placeholder="Вес"
                  placeholderTextColor={c.textSecondary}
                  keyboardType="decimal-pad"
                />
              )}
              <TextInput
                style={[styles.logInput, { color: c.text, borderColor: c.border }]}
                value={reps}
                onChangeText={setReps}
                placeholder="Повт."
                placeholderTextColor={c.textSecondary}
                keyboardType="number-pad"
              />
              <TextInput
                style={[styles.logInput, { color: c.text, borderColor: c.border, width: 50 }]}
                value={sets}
                onChangeText={setSets}
                placeholder="Подх."
                placeholderTextColor={c.textSecondary}
                keyboardType="number-pad"
              />
            </>
          )}
          <TouchableOpacity style={[styles.logBtn, { backgroundColor: c.primary }]} onPress={handleAdd}>
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16 }}>+</Text>
          </TouchableOpacity>
        </View>
        {timerEnd != null ? (
          <View style={styles.timerRow}>
            <Text style={[styles.timerText, { color: c.primary }]}>
              ⏱ Отдых: {Math.floor(timerLeft / 60)}:{String(timerLeft % 60).padStart(2, '0')}
            </Text>
            <TouchableOpacity onPress={stopTimer} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={{ color: c.textSecondary, fontSize: 16 }}>✕</Text>
            </TouchableOpacity>
          </View>
        ) : showTimerPrompt ? (
          <View style={styles.timerRow}>
            <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600' }}>Запустить таймер?</Text>
            {[1, 2, 3, 4, 5].map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.timerChip, { backgroundColor: c.primary }]}
                onPress={() => startTimer(m)}
              >
                <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '700' }}>{m}м</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setShowTimerPrompt(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={{ color: c.textSecondary, fontSize: 16 }}>✕</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* Today */}
      {todayLogs.length > 0 && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 }}>
          <Text style={[styles.section, { color: c.textSecondary, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }]}>Сегодня</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {todayPoints > 0 && <Text style={{ color: '#8E7CFF', fontSize: 12, fontWeight: '700' }}>{todayPoints} очк.</Text>}
            {todayCalories > 0 && <Text style={{ color: c.primary, fontSize: 12, fontWeight: '600' }}>{Math.round(todayCalories)} ккал</Text>}
          </View>
        </View>
      )}

      <FlatList
        data={todayLogs}
        keyExtractor={(l) => String(l.id)}
        renderItem={({ item, index }) => (
          <TouchableOpacity
            onLongPress={() => Alert.alert('Удалить?', '', [
              { text: 'Отмена', style: 'cancel' },
              { text: 'Удалить', style: 'destructive', onPress: () => removeLog(item.id) },
            ])}
            style={[styles.logRow2, { backgroundColor: index % 2 === 1 ? (theme === 'dark' ? '#252525' : '#F0F0F0') : 'transparent' }]}
          >
            <Text style={[styles.logTime, { color: c.textSecondary }]}>{logTime(item)}</Text>
            {item.minutes ? (
              <Text style={[styles.logVal, { color: c.text }]}>{item.minutes} мин</Text>
            ) : (
              <>
                {item.weight > 0 && <Text style={[styles.logVal, { color: c.text }]}>{item.weight} кг</Text>}
                <Text style={[styles.logVal, { color: c.text }]}>{item.reps} повт.</Text>
                <Text style={[styles.logVal, { color: c.textSecondary }]}>×{item.setNum}</Text>
              </>
            )}
          </TouchableOpacity>
        )}
        contentContainerStyle={{ paddingBottom: 16 }}
        ListFooterComponent={
          historyByDate.length > (todayLogs.length > 0 ? 1 : 0) ? (
            <View style={{ marginTop: 12 }}>
              <Text style={[styles.section, { color: c.textSecondary }]}>История</Text>
              {historyByDate.filter(([date]) => date !== today).slice(0, 14).map(([date, dayLogs]) => (
                <View key={date} style={[styles.histDay, { borderColor: c.border }]}>
                  <Text style={[styles.histDate, { color: c.text }]}>{date}</Text>
                  {dayLogs.map((l) => (
                    <Text key={l.id} style={[styles.histEntry, { color: c.textSecondary }]}>
                      {l.weight > 0 ? `${l.weight}кг ` : ''}{l.reps}×{l.setNum}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 },
  headerImg: { width: 64, height: 64, borderRadius: 10 },
  exName: { fontSize: 20, fontWeight: '800' },
  exTag: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  maxWeight: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  editBtn: { padding: 8 },
  descBlock: { marginHorizontal: 12, marginBottom: 8, padding: 10, borderRadius: 8, borderWidth: 0.5 },
  descText: { fontSize: 13, lineHeight: 18 },
  logForm: { marginHorizontal: 12, padding: 10, borderRadius: 10, borderWidth: 1 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logInput: { flex: 1, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, textAlign: 'center' },
  minuteChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  logBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  timerChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  timerText: { fontSize: 16, fontWeight: '700', flex: 1, fontVariant: ['tabular-nums'] },
  section: { fontSize: 12, fontWeight: '600', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4, textTransform: 'uppercase' },
  logRow2: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, gap: 12 },
  logTime: { fontSize: 13, width: 45 },
  logVal: { fontSize: 14, fontWeight: '600' },
  histDay: { paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 0.5 },
  histDate: { fontSize: 13, fontWeight: '600', marginBottom: 2 },
  histEntry: { fontSize: 13 },
  // Edit modal
  editOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  editModal: { borderRadius: 14, padding: 16, gap: 12 },
  editTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  editInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
  muscleChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  muscleChip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  muscleChipText: { fontSize: 11, fontWeight: '700' },
  muscleEditor: { borderWidth: 1, borderRadius: 8, padding: 10, gap: 8 },
  muscleEditorHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muscleEditRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roleBadgeBtn: { paddingVertical: 2 },
  roleBadge: { fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  stepBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  musclePickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 },
  musclePickChip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  typeRow: { flexDirection: 'row', gap: 6 },
  durationRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  typeBtn: { flex: 1, paddingVertical: 6, borderRadius: 6, alignItems: 'center', backgroundColor: 'rgba(128,128,128,0.15)' },
  typeBtnText: { fontSize: 12, fontWeight: '600' },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  imagePickBtn: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 8, padding: 12, alignItems: 'center', minHeight: 60, justifyContent: 'center', flex: 1 },
  previewImg: { width: 80, height: 80, borderRadius: 8 },
  removeImgBtn: { padding: 8 },
  editActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  saveBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
});
