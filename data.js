// Lapisan data (mode demo: localStorage + IndexedDB untuk foto). Nanti diganti Supabase tanpa mengubah app.js.
import * as P from './photos.js';
const KEY = 'growpet_v1';
const DEMO = ['TOMA-8F3K2', 'CABI-7H2M9', 'PAKO-4D8N1', 'AWI-3Q6P5'];
const fresh = () => ({ user: null, pets: [], qr: Object.fromEntries(DEMO.map(c => [c, { claimed: false }])), tries: { n: 0, until: 0 }, settings: { remind: '07:00', last: '', lastPhoto: '' } });
let db = JSON.parse(localStorage.getItem(KEY) || 'null') || fresh();
db.settings ??= { remind: '07:00', last: '' }; db.settings.lastPhoto ??= '';
db.pets.forEach(p => { p.water_log ??= []; p.snooze_until ??= 0; p.weeks ??= {}; p.badges ??= {}; });
const save = () => localStorage.setItem(KEY, JSON.stringify(db));

export const types = async () => (await fetch('data/plant_types.json')).json();
export const user = () => db.user;
export const pets = () => db.pets;
export const reset = () => { db = fresh(); save(); P.clear().catch(() => {}); };
export const extract = t => (String(t).toUpperCase().match(/(TOMA|CABI|PAKO|AWI)-[A-Z0-9]{5}/) || [])[0] || null;

// Validasi kode + batas percobaan (di produksi harus di server/RPC Supabase)
export function check(raw) {
  const now = Date.now();
  if (db.tries.until > now) return { err: 'locked', sec: Math.ceil((db.tries.until - now) / 1000) };
  const code = extract(raw), q = code && db.qr[code];
  if (!q) {
    if (++db.tries.n >= 5) db.tries = { n: 0, until: now + 30000 };
    save(); return { err: 'invalid' };
  }
  if (q.claimed) return { err: 'claimed' };
  db.tries.n = 0; save();
  return { code };
}

// Scan pertama otomatis membuat akun; scan berikutnya menambah pet ke akun yang sama
export function claim(code, nickname, contact) {
  if (!db.user) db.user = { id: crypto.randomUUID(), contact: contact || null, created: new Date().toISOString() };
  else if (contact && !db.user.contact) db.user.contact = contact;
  db.qr[code] = { claimed: true, by: db.user.id };
  const pet = { id: crypto.randomUUID(), code, type: code.split('-')[0], nickname, planted: today(), water_log: [], snooze_until: 0, weeks: {}, badges: {} };
  db.pets.push(pet); save();
  return pet;
}

// ---------- Modul 2: pengingat siram ----------
export function today() { return new Date().toLocaleDateString('sv-SE'); }   // YYYY-MM-DD waktu lokal
const dd = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);        // selisih hari
const find = id => db.pets.find(p => p.id === id);
export const settings = () => db.settings;
export const setRemind = t => { db.settings.remind = t || '07:00'; save(); };
export const markNotified = () => { db.settings.last = today(); save(); };

// iv = interval siram (hari) dari plant_types
export function status(p, iv) {
  if (p.snooze_until > Date.now()) return 'snoozed';
  const last = p.water_log.at(-1)?.d;
  return last && dd(last, today()) < iv ? 'done' : 'due';
}
export function water(id) { const p = find(id); p.water_log.push({ d: today(), t: Date.now() }); p.snooze_until = 0; save(); }
export function snooze(id, min) { find(id).snooze_until = Date.now() + min * 60000; save(); }

// Streak = berapa kali berturut-turut disiram tepat waktu (jarak antar siram <= interval)
export function streak(p, iv) {
  const ds = [...new Set(p.water_log.map(l => l.d))].reverse();
  if (!ds.length || dd(ds[0], today()) > iv) return 0;
  let n = 1; while (n < ds.length && dd(ds[n], ds[n - 1]) <= iv) n++;
  return n;
}

// ---------- Modul 4: progres mingguan ----------
export const daysSince = d => dd(d, today());                         // umur tanam dalam hari (0 = hari tanam)
export const weekOf = p => Math.floor(daysSince(p.planted) / 7) + 1;  // minggu ke-1 = hari 0-6 sejak tanam
const slot = (p, w) => (p.weeks[w] ??= { done: [], photo: null, pd: '' });
export const week = (p, w) => p.weeks[w] || { done: [], photo: null, pd: '' };

// tasks = daftar weekly_tasks dari plant_types; id yang sudah dihapus admin tidak ikut dihitung
export function weekProgress(p, w, tasks) {
  const ids = new Set(week(p, w).done), n = tasks.filter(t => ids.has(t.id)).length;
  return { n, total: tasks.length, full: tasks.length > 0 && n === tasks.length };
}
export function toggleTask(id, w, task) {
  const x = slot(find(id), w), i = x.done.indexOf(task);
  if (i < 0) x.done.push(task); else x.done.splice(i, 1);
  save();
}

// Satu slot foto per minggu; unggah ulang = mengganti foto minggu itu
export async function setPhoto(id, w, file) {
  const p = find(id), blob = await P.compress(file), pid = crypto.randomUUID();
  await P.put(pid, blob);
  const x = slot(p, w), old = x.photo;
  x.photo = pid; x.pd = today(); save();
  if (old) P.del(old).catch(() => {});
}
export const photoURL = pid => P.url(pid);   // Promise<string|null>, ingat revokeObjectURL
export const photoWeeks = p => Object.entries(p.weeks).filter(([, x]) => x.photo)
  .map(([w, x]) => ({ w: +w, id: x.photo, d: x.pd })).sort((a, b) => a.w - b.w);

// Pengingat foto mingguan: slot minggu ini kosong, diingatkan di hari pertama dan hari ke-4 tiap minggu
export const photoDue = p => !week(p, weekOf(p)).photo;
export const photoDay = p => [0, 3].includes(daysSince(p.planted) % 7);
export const markPhotoNotified = () => { db.settings.lastPhoto = today(); save(); };

// Lencana. c = { iv: interval siram, tasks: weekly_tasks jenis pet }
const fullWeeks = (p, tasks) => Object.keys(p.weeks).filter(w => weekProgress(p, w, tasks).full).length;
const BADGES = [
  { id: 'foto1', e: '📸', n: 'Foto pertama', d: 'Unggah foto progres pertamamu', ok: p => photoWeeks(p).length >= 1 },
  { id: 'cek1', e: '✅', n: 'Checklist lengkap', d: 'Selesaikan semua checklist dalam satu minggu', ok: (p, c) => fullWeeks(p, c.tasks) >= 1 },
  { id: 'siram7', e: '🔥', n: 'Streak 7 hari', d: 'Siram tepat waktu 7 kali beruntun', ok: (p, c) => streak(p, c.iv) >= 7 },
  { id: 'foto4', e: '🖼️', n: 'Juru foto tekun', d: 'Punya foto di 4 minggu berbeda', ok: p => photoWeeks(p).length >= 4 },
  { id: 'cek3', e: '🏅', n: 'Perawat rajin', d: 'Checklist lengkap di 3 minggu berbeda', ok: (p, c) => fullWeeks(p, c.tasks) >= 3 }
];
export const badges = (p, c) => BADGES.map(b => ({ id: b.id, e: b.e, n: b.n, d: b.d, got: !!p.badges[b.id] || b.ok(p, c) }));
// Simpan lencana yang baru terbuka dan kembalikan daftarnya (untuk toast)
export function awardNew(id, c) {
  const p = find(id), fresh = BADGES.filter(b => !p.badges[b.id] && b.ok(p, c));
  fresh.forEach(b => { p.badges[b.id] = today(); });
  if (fresh.length) save();
  return fresh.map(b => ({ e: b.e, n: b.n }));
}
