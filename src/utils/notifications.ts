import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { isValidDateStr, isValidTimeStr } from './date';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestPermissions(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

// Rest timer between sets. Fires with sound+banner even if the screen is left or
// the app is backgrounded (an in-screen setInterval would be paused/lost there).
export async function scheduleRestTimer(seconds: number): Promise<void> {
  await cancelRestTimer();
  if (!(seconds > 0)) return;
  const granted = await requestPermissions();
  if (!granted) return;
  await Notifications.scheduleNotificationAsync({
    identifier: 'rest-timer',
    content: { title: '⏱ Отдых окончен', body: 'Пора к следующему подходу', sound: true },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.round(seconds),
    },
  });
}

export async function cancelRestTimer(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync('rest-timer');
  } catch {}
}

export async function scheduleDailyReminder(hour: number, minute: number) {
  await Notifications.cancelScheduledNotificationAsync('daily-routine');
  await Notifications.scheduleNotificationAsync({
    identifier: 'daily-routine',
    content: {
      title: 'Ежедневный регламент',
      body: 'Время обработать входящие и спланировать день!',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

export async function scheduleWeeklyReminder(weekday: number, hour: number, minute: number) {
  await Notifications.cancelScheduledNotificationAsync('weekly-routine');
  await Notifications.scheduleNotificationAsync({
    identifier: 'weekly-routine',
    content: {
      title: 'Еженедельный обзор',
      body: 'Время для еженедельного обзора проектов и статистики!',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday,
      hour,
      minute,
    },
  });
}

export async function scheduleTaskReminder(taskId: string, taskAction: string, date: Date): Promise<string | null> {
  const granted = await requestPermissions();
  if (!granted) return null;

  const id = await Notifications.scheduleNotificationAsync({
    identifier: `task-${taskId}`,
    content: {
      title: '🔔 Напоминание',
      body: taskAction,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
    },
  });
  return id;
}

export async function cancelTaskReminder(taskId: string) {
  try {
    await Notifications.cancelScheduledNotificationAsync(`task-${taskId}`);
  } catch {}
}

export async function scheduleFlightReminder(
  flightId: string,
  title: string,
  departDate: string,
  departTime?: string,
): Promise<string | null> {
  if (!isValidDateStr(departDate) || !departTime || !isValidTimeStr(departTime)) return null;

  const departure = new Date(`${departDate}T${departTime}`);
  if (isNaN(departure.getTime())) return null;

  const reminderDate = new Date(departure.getTime() - 3 * 60 * 60 * 1000);
  if (reminderDate.getTime() <= Date.now()) return null;

  const granted = await requestPermissions();
  if (!granted) return null;

  const id = await Notifications.scheduleNotificationAsync({
    identifier: `flight-${flightId}`,
    content: {
      title: '✈️ Вылет через 3 часа',
      body: title,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminderDate,
    },
  });
  return id;
}

export async function cancelFlightReminder(flightId: string) {
  try {
    await Notifications.cancelScheduledNotificationAsync(`flight-${flightId}`);
  } catch {}
}

// Custom-time reminder for an event (kind='event') — fires at the chosen moment,
// unlike the automatic 3h-before flight reminder. Shares the flight-<id> identifier.
export async function scheduleEventReminder(
  flightId: string,
  title: string,
  reminderAt: string,
): Promise<string | null> {
  const date = new Date(reminderAt);
  if (isNaN(date.getTime()) || date.getTime() <= Date.now()) return null;

  const granted = await requestPermissions();
  if (!granted) return null;

  const id = await Notifications.scheduleNotificationAsync({
    identifier: `flight-${flightId}`,
    content: {
      title: '📅 Напоминание',
      body: title,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
    },
  });
  return id;
}

// Payment reminders: fire at 10:00 three days and one day before the due date.
const PAYMENT_PLANS: { days: number; suffix: string; when: string }[] = [
  { days: 3, suffix: '-3d', when: 'через 3 дня' },
  { days: 1, suffix: '-1d', when: 'завтра' },
];

export async function schedulePaymentReminders(
  id: string,
  name: string,
  amountLabel: string,
  dueDate: string,
): Promise<void> {
  await cancelPaymentReminders(id);
  if (!isValidDateStr(dueDate)) return;
  const granted = await requestPermissions();
  if (!granted) return;

  const [y, m, d] = dueDate.split('-').map(Number);
  for (const plan of PAYMENT_PLANS) {
    const when = new Date(y, m - 1, d, 10, 0, 0);
    when.setDate(when.getDate() - plan.days);
    if (when.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `payment-${id}${plan.suffix}`,
      content: { title: `💳 Платёж ${plan.when}`, body: `${name} — ${amountLabel}`, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
    });
  }
}

export async function cancelPaymentReminders(id: string): Promise<void> {
  for (const plan of PAYMENT_PLANS) {
    try {
      await Notifications.cancelScheduledNotificationAsync(`payment-${id}${plan.suffix}`);
    } catch {}
  }
}
