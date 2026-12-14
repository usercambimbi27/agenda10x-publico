import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import * as db from './db.js';
import { nowParts, addDays, toDate } from './time.js';
import { blocksOn } from './routine.js';

const native = () => Capacitor.isNativePlatform();
const MSG = { leitura: 'Está na hora da leitura.', estudo: 'Hora de estudar.', intervalo: 'Intervalo. Descansa um pouco.', podcast: 'Está na hora do podcast.' };

export async function alarmStatus() {
  if (!native()) return { native: false };
  const p = await LocalNotifications.checkPermissions();
  let exact = 'granted';
  try { exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch {}
  return { native: true, notif: p.display, exact };
}
async function setup() {
  try { await LocalNotifications.createChannel({ id: 'alarmes', name: 'Alarmes da rotina', description: 'Alarmes da AGENDA 10X', importance: 5, visibility: 1, vibration: true, lights: true }); } catch {}
  try { await LocalNotifications.registerActionTypes({ types: [{ id: 'ALARME', actions: [{ id: 'adiar', title: 'Adiar 10 min' }] }] }); } catch {}
}
export async function enableAlarms() {
  if (!native()) return false;
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
  try { const e = await LocalNotifications.checkExactNotificationSetting(); if (e.exact_alarm !== 'granted') await LocalNotifications.changeExactNotificationSetting(); } catch {}
  await rescheduleAll();
  return p.display === 'granted';
}
// Agenda os próximos 30 dias como alarmes exatos; é refeito sempre que abres a app ou mudas a rotina.
export async function rescheduleAll() {
  if (!native()) return;
  try {
    const p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') return;
    await setup();
    const pend = await LocalNotifications.getPending();
    const old = pend.notifications.filter((n) => n.id < 900000);
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
    const [versions, extras] = await Promise.all([db.getSetting('versions', []), db.all('extras')]);
    const now = Date.now(); const np = nowParts(); const list = []; let id = 1;
    for (let i = 0; i < 30 && list.length < 440; i++) {
      const d = addDays(np.date, i);
      for (const b of blocksOn(d, versions, extras)) {
        if (b.extra && b.alarm === false) continue;
        const at = toDate(d, b.start);
        if (at.getTime() <= now + 3000) continue;
        list.push({ id: id++, title: `${b.start} · ${b.title}`, body: MSG[b.kind] || b.title, schedule: { at, allowWhileIdle: true }, channelId: 'alarmes', actionTypeId: 'ALARME', extra: { key: b.key, kind: b.kind } });
      }
    }
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch (e) { console.warn('alarmes', e); }
}
export async function testAlarm() {
  if (!native()) return false;
  await setup();
  await LocalNotifications.schedule({ notifications: [{ id: 999999, title: 'Teste de alarme', body: 'Se estás a ouvir isto, os alarmes funcionam.', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }, channelId: 'alarmes' }] });
  return true;
}
export function listen(onOpen) {
  if (!native()) return;
  LocalNotifications.addListener('localNotificationActionPerformed', async (ev) => {
    if (ev.actionId === 'adiar') {
      await LocalNotifications.schedule({ notifications: [{ id: 900000 + Math.floor(Math.random() * 90000), title: ev.notification.title, body: '(adiado) ' + (ev.notification.body || ''), schedule: { at: new Date(Date.now() + 600000), allowWhileIdle: true }, channelId: 'alarmes', actionTypeId: 'ALARME' }] });
    } else onOpen(ev.notification.extra);
  });
}
