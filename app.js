import * as D from './data.js';
import * as S from './scanner.js';

const $ = s => document.querySelector(s), v = $('#view');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const age = d => Math.max(0, D.daysSince(d));
const T = {};
const MSG = {
  invalid: 'Kode tidak dikenali. Pastikan kamu memindai QR GrowPet yang ada di pot-mu.',
  claimed: 'Kode ini sudah diklaim. Kalau ini petmu, pulihkan akunmu lewat menu Profil.',
  cam: 'Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser, atau ketik kode manual di bawah.',
  nocam: 'Kamera tidak tersedia di perangkat ini. Ketik kode manual di bawah.'
};
const msg = e => e.err === 'locked' ? `Terlalu banyak percobaan. Coba lagi ${e.sec} detik lagi.` : MSG[e.err];
const toast = m => { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 2500); };
let splash = null;
const iv = p => T[p.type].water_interval_days;
const BADGE = { due: ['💧 Siram hari ini', 'due'], done: ['✅ Sudah disiram', ''], snoozed: ['⏰ Ditunda', 'snz'] };
const petCard = p => {
  const t = T[p.type], st = D.status(p, iv(p)), [lb, cl] = BADGE[st];
  return `<div class="card${splash === p.id ? ' splash' : ''}"><div class="pet"><div class="av">${t.emoji}</div><div><b>${esc(p.nickname)}</b><br><small>${t.name}, hari ke-${age(p.planted) + 1}</small><br><span class="chip ${cl}">${lb}</span><span class="chip">🔥 ${D.streak(p, iv(p))} hari</span></div></div>
    ${st === 'done' ? '' : `<button class="btn" data-a="water" data-id="${p.id}">Sudah disiram 💧</button>`}
    ${st === 'due' ? `<button class="btn alt" data-a="snooze" data-id="${p.id}">Tunda 1 jam</button>` : ''}
    <a class="link" href="#/history/${p.id}">Lihat riwayat siram</a>
    <a class="link" href="#/progress/${p.id}">Progres mingguan</a></div>`;
};
const summary = ps => { const n = ps.filter(p => D.status(p, iv(p)) === 'done').length; return `<div class="card"><b>Checklist hari ini</b><br><small>${n} dari ${ps.length} pet sudah disiram</small><div class="bar"><i style="width:${Math.round(n / ps.length * 100)}%"></i></div></div>`; };
const remindCard = () => `<div class="card"><b>Pengingat</b><label for="rt">Jam pengingat</label><input id="rt" type="time" value="${D.settings().remind}"><button class="btn alt" id="nt">${'Notification' in window && Notification.permission === 'granted' ? 'Notifikasi aktif ✅' : 'Aktifkan notifikasi'}</button><p><small>Pengingat siram dan foto mingguan muncul saat GrowPet terbuka (termasuk di latar belakang). Notifikasi saat aplikasi tertutup butuh server, nanti di tahap Supabase.</small></p></div>`;
function notify(title, body) {
  navigator.serviceWorker?.ready.then(r => r.showNotification(title, { body, icon: 'icons/icon.svg' })).catch(() => new Notification(title, { body }));
}
function checkReminder() {
  const s = D.settings(), hm = new Date().toTimeString().slice(0, 5);
  if (!('Notification' in window) || Notification.permission !== 'granted' || hm < s.remind) return;
  if (s.last !== D.today()) {
    const due = D.pets().filter(p => D.status(p, iv(p)) === 'due');
    if (due.length) { D.markNotified(); notify('Waktunya menyiram!', due.map(p => p.nickname).join(', ') + ' butuh disiram hari ini 💧'); }
  }
  if (s.lastPhoto !== D.today()) {
    const ph = D.pets().filter(p => D.photoDue(p) && D.photoDay(p));
    if (ph.length) { D.markPhotoNotified(); notify('Waktunya foto mingguan 📸', ph.map(p => p.nickname).join(', ') + ' belum difoto minggu ini.'); }
  }
}
let G = {};
const SYM = { kuning: ['🟡', 'Daun menguning'], bercak: ['🟤', 'Bercak pada daun'], keriting: ['🌀', 'Daun keriting'], bolong: ['🕳️', 'Daun bolong'], layu: ['🥀', 'Tanaman layu'], buah: ['🍅', 'Buah bermasalah'] };
const sellerBtn = note => { const n = (G.cfg?.seller_whatsapp || '').replace(/\D/g, ''); return n ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${n}?text=${encodeURIComponent('Halo, tanaman saya bermasalah. ' + note)}">Hubungi penjual</a>` : '<button class="btn" data-a="seller">Hubungi penjual</button>'; };
const soon = () => { v.innerHTML = '<div class="card center"><div class="big">🚧</div><h2>Segera hadir</h2><p>Fitur ini dibuat di modul berikutnya.</p></div>'; };

// ---------- Modul 4: progres mingguan ----------
const tasksOf = p => T[p.type].weekly_tasks || [];
const ctx = p => ({ iv: iv(p), tasks: tasksOf(p) });
const pet = id => D.pets().find(p => p.id === id);
const fmt = d => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const weeks = n => Array.from({ length: n }, (_, i) => i + 1);
const stageIdx = p => { const t = T[p.type], pct = D.daysSince(p.planted) / t.harvest_days * 100; let i = -1; (t.stages || []).forEach((s, k) => { if (pct >= s.pct) i = k; }); return i; };
const stageOf = p => (T[p.type].stages || [])[stageIdx(p)] || null;
const awards = id => { const n = D.awardNew(id, ctx(pet(id))); return n.length ? '🏅 Lencana baru: ' + n.map(b => b.n).join(', ') : ''; };
const photoBanner = ps => { const d = ps.filter(p => D.photoDue(p)); return d.length ? `<div class="card"><b>📸 Foto mingguan</b><br><small>${d.map(p => esc(p.nickname)).join(', ')} belum difoto minggu ini.</small><a class="link" href="#/progress">Unggah foto sekarang</a></div>` : ''; };

// Foto disimpan sebagai Blob; object URL dibuat sekali per foto dan dilepas saat pindah halaman
let urls = new Map();
const urlOf = pid => { if (!urls.has(pid)) urls.set(pid, D.photoURL(pid).catch(() => null)); return urls.get(pid); };
const freeUrls = () => { urls.forEach(q => q.then(u => u && URL.revokeObjectURL(u))); urls = new Map(); };
const fillPhotos = (root = v) => Promise.all([...root.querySelectorAll('img[data-pid]')].map(async img => {
  if (!img.isConnected) return;
  const u = await urlOf(img.dataset.pid);
  if (!img.isConnected) return;
  if (u) img.src = u; else img.alt = 'Foto tidak ditemukan';
}));

const checklistHTML = (p, w) => {
  const tasks = tasksOf(p), x = D.week(p, w), pr = D.weekProgress(p, w, tasks);
  if (!tasks.length) return '<b>Checklist perawatan</b><p><small>Belum ada checklist untuk jenis ini.</small></p>';
  return `<b>Checklist minggu ke-${w}${w === D.weekOf(p) ? ' (minggu ini)' : ''}</b><br><small>${pr.n} dari ${pr.total} selesai</small><div class="bar"><i style="width:${Math.round(pr.n / pr.total * 100)}%"></i></div>`
    + tasks.map(k => { const on = x.done.includes(k.id); return `<button class="chk${on ? ' on' : ''}" aria-pressed="${on}" data-a="task" data-id="${p.id}" data-w="${w}" data-k="${k.id}"><i>${on ? '✓' : ''}</i>${esc(k.t)}</button>`; }).join('');
};
const photoCard = (p, w) => {
  const x = D.week(p, w);
  return `<b>Foto minggu ke-${w}</b>` + (x.photo
    ? `<img class="ph" data-pid="${x.photo}" alt="Foto ${esc(p.nickname)} minggu ke-${w}"><small>Diunggah ${fmt(x.pd)}</small>`
    : '<div class="slot">📷<br><small>Belum ada foto untuk minggu ini</small></div>')
    + `<button class="btn alt" data-a="pick">${x.photo ? 'Ganti foto' : 'Ambil atau pilih foto'}</button><input id="up" type="file" accept="image/*" hidden data-id="${p.id}" data-w="${w}">`;
};
const cmpImgs = (a, b) => [['Sebelum', a], ['Sesudah', b]].map(([l, f]) => `<figure><img data-pid="${f.id}" alt="${l}, minggu ke-${f.w}"><figcaption>${l}: minggu ke-${f.w}</figcaption></figure>`).join('');

function progressList() {
  const ps = D.pets();
  if (!ps.length) { v.innerHTML = '<div class="card center"><div class="big">📈</div><h2>Belum ada progres</h2><p>Daftarkan pet dulu, lalu catat perkembangannya tiap minggu.</p><a class="btn" href="#/scan">Scan QR sekarang</a></div>'; return; }
  v.innerHTML = '<h2>Progres mingguan</h2>' + ps.map(p => {
    const t = T[p.type], w = D.weekOf(p), pr = D.weekProgress(p, w, tasksOf(p)), st = stageOf(p), has = !!D.week(p, w).photo;
    return `<a class="card pet" href="#/progress/${p.id}"><div class="av">${t.emoji}</div><div><b>${esc(p.nickname)}</b><br><small>Minggu ke-${w}${st ? `, ${st.emoji} ${st.name}` : ''}</small><br><span class="chip">☑️ ${pr.n}/${pr.total}</span><span class="chip ${has ? '' : 'due'}">${has ? '📸 Sudah difoto' : '📸 Belum difoto'}</span></div></a>`;
  }).join('');
}

function progressPet(p, sel) {
  const t = T[p.type], w0 = D.weekOf(p), w = Math.min(w0, Math.max(1, parseInt(sel, 10) || w0));
  const total = Math.ceil(t.harvest_days / 7), st = stageOf(p), ph = D.photoWeeks(p), byW = Object.fromEntries(ph.map(f => [f.w, f]));
  const S = t.stages || [], cur = stageIdx(p), B = D.badges(p, ctx(p));
  const opts = sel => ph.map(f => `<option value="${f.id}"${f.id === sel ? ' selected' : ''}>Minggu ke-${f.w}</option>`).join('');
  v.innerHTML = `<a class="link" href="#/progress">Semua pet</a><h2>${t.emoji} ${esc(p.nickname)}</h2>
    <p><span class="chip">Minggu ke-${w0}${w0 <= total ? ` dari sekitar ${total}` : ''}</span>${st ? `<span class="chip">${st.emoji} ${st.name}</span>` : ''}</p>
    <div class="wks">${weeks(w0).map(n => `<a class="wk${n === w ? ' on' : ''}" href="#/progress/${p.id}/${n}"${n === w ? ' aria-current="true"' : ''}>Minggu ${n}${D.week(p, n).photo ? ' 📸' : ''}</a>`).join('')}</div>
    <div class="card" id="ck">${checklistHTML(p, w)}</div>
    <div class="card" id="pc">${photoCard(p, w)}</div>
    ${ph.length >= 2 ? `<div class="card"><b>Sebelum dan sesudah</b><div class="cmpsel"><label for="ca">Sebelum<select id="ca" data-id="${p.id}">${opts(ph[0].id)}</select></label><label for="cb">Sesudah<select id="cb" data-id="${p.id}">${opts(ph.at(-1).id)}</select></label></div><div class="cmp" id="cmp">${cmpImgs(ph[0], ph.at(-1))}</div></div>` : ''}
    ${ph.length ? `<div class="card"><b>Linimasa foto</b><div class="grid">${weeks(w0).map(n => `<a class="tile" href="#/progress/${p.id}/${n}">${byW[n] ? `<img data-pid="${byW[n].id}" alt="Foto minggu ke-${n}">` : '<div class="empty">+</div>'}<small>Minggu ${n}</small></a>`).join('')}</div></div>` : ''}
    ${S.length ? `<div class="card"><b>Tahap pertumbuhan</b><br><small>Perkiraan dari umur tanam</small><div class="stg">${S.map((s, k) => `<div class="${k <= cur ? 'on' : ''}${k === cur ? ' cur' : ''}"><span>${k <= cur ? s.emoji : '🔒'}</span><small>${esc(s.name)}</small></div>`).join('')}</div></div>` : ''}
    <div class="card"><b>Lencana</b> <small>${B.filter(b => b.got).length} dari ${B.length}</small><div class="bdgs">${B.map(b => `<div class="bdg${b.got ? '' : ' lock'}"><span>${b.got ? b.e : '🔒'}</span><b>${esc(b.n)}</b><small>${esc(b.d)}</small></div>`).join('')}</div></div>`;
  fillPhotos();
  $('.wk.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

const views = {
  home() {
    const ps = D.pets();
    v.innerHTML = ps.length
      ? `${summary(ps)}${photoBanner(ps)}${ps.map(petCard).join('')}<a class="btn alt" href="#/scan">Tambah pet baru</a>`
      : `<div class="card center"><div class="big">🪴</div><h2>Halo, calon petani!</h2><p>Scan QR di pot untuk mendaftarkan pet pertamamu.</p><a class="btn" href="#/scan">Scan QR sekarang</a></div>`;
  },
  scan() {
    v.innerHTML = `<h2>Scan QR pot</h2><video id="cam" playsinline muted></video><div id="msg"></div>
      <form id="f"><label for="code">Atau ketik kode manual</label><input id="code" placeholder="TOMA-8F3K2" autocapitalize="characters" autocomplete="off"><button class="btn alt">Cek kode</button></form>
      <p><small>Kode demo: TOMA-8F3K2, CABI-7H2M9, PAKO-4D8N1, AWI-3Q6P5</small></p>`;
    const go = t => {
      const r = D.check(t);
      if (r.err) { $('#msg').innerHTML = `<div class="err">${msg(r)}</div>`; return false; }
      location.hash = '#/p/' + r.code;
    };
    $('#f').onsubmit = e => { e.preventDefault(); go($('#code').value); };
    S.start($('#cam'), go).catch(e => {
      $('#cam').remove();
      $('#msg').innerHTML = `<div class="err">${e.name === 'NotAllowedError' ? MSG.cam : MSG.nocam}</div>`;
    });
  },
  p(code) {
    const r = D.check(code);
    if (r.err) { v.innerHTML = `<div class="card center"><div class="big">😕</div><div class="err">${msg(r)}</div><a class="btn alt" href="#/scan">Scan ulang</a></div>`; return; }
    const t = T[r.code.split('-')[0]], u = D.user();
    v.innerHTML = `<div class="card center"><div class="big">${t.emoji}</div><h2>${t.name} baru!</h2><p>Beri nama panggilan untuk petmu.</p></div>
      <form id="f"><label for="nick">Nama panggilan</label><input id="nick" required maxlength="20" placeholder="Contoh: Tomi">
      ${u ? '' : '<label for="ct">Email atau WhatsApp <small>(opsional, untuk pemulihan akun)</small></label><input id="ct" placeholder="nama@email.com atau 0812...">'}
      <button class="btn">Daftarkan pet</button></form>`;
    $('#f').onsubmit = e => {
      e.preventDefault();
      D.claim(r.code, $('#nick').value.trim(), $('#ct')?.value.trim());
      toast('Pet terdaftar! 🎉'); location.hash = '#/';
    };
  },
  profile() {
    const u = D.user();
    v.innerHTML = `<h2>Profil</h2><div class="card">${u
      ? `<b>Akunmu aktif</b><br><small>Kontak pemulihan: ${esc(u.contact || 'belum diisi')}<br>Jumlah pet: ${D.pets().length}</small>`
      : 'Belum ada akun. Scan QR pertamamu untuk mulai.'}</div>${remindCard()}<button class="btn alt" id="rs">Reset data demo</button>`;
    $('#rs').onclick = () => { if (confirm('Hapus semua data demo?')) { D.reset(); route(); } };
    $('#rt').onchange = e => { D.setRemind(e.target.value); toast('Jam pengingat disimpan'); };
    $('#nt').onclick = async () => { if (!('Notification' in window)) return toast('Browser belum mendukung notifikasi'); await Notification.requestPermission(); route(); };
  },
  history(id) {
    const p = D.pets().find(x => x.id === id);
    if (!p) return views.home();
    const L = [...p.water_log].reverse();
    v.innerHTML = `<a class="link" href="#/">Kembali</a><h2>Riwayat ${esc(p.nickname)}</h2><div class="card"><small>Total ${L.length} kali disiram, streak ${D.streak(p, iv(p))} hari</small></div>`
      + (L.length ? `<div class="card">${L.map(l => `<div class="row">💧 ${new Date(l.t).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>`).join('')}</div>` : '<div class="card center">Belum ada riwayat. Siram petmu dulu ya!</div>');
  },
  guide(t, s) {
    if (!t || !T[t]) {
      v.innerHTML = '<h2>Panduan hama dan penyakit</h2><p>Pilih tanamanmu:</p>' + Object.values(T).map(x => `<a class="btn alt" href="#/guide/${x.code}">${x.emoji} ${x.name}</a>`).join('');
      return;
    }
    const pt = T[t];
    if (!s || !SYM[s]) {
      v.innerHTML = `<a class="link" href="#/guide">Ganti tanaman</a><h2>${pt.emoji} ${pt.name}: apa gejalanya?</h2>` + Object.entries(SYM).map(([k, [e, l]]) => `<a class="btn alt" href="#/guide/${t}/${k}">${e} ${l}</a>`).join('');
      return;
    }
    const L = (G.guides || []).filter(g => g.plants.includes(t) && g.sym.includes(s));
    const head = `<a class="link" href="#/guide/${t}">Ganti gejala</a><h2>${pt.emoji} ${pt.name}: ${SYM[s][1].toLowerCase()}</h2>`;
    const note = `<div class="card"><small>Ini informasi umum, bukan diagnosis pasti. Ikuti label produk bila memakai pestisida. Hubungi penjual atau penyuluh bila gejala menyebar cepat atau tidak membaik. Sumber terakhir diperiksa: ${G.checked || '-'}.</small></div>`;
    if (!L.length) { v.innerHTML = head + `<div class="card"><b>Belum ada panduan terverifikasi</b><p>Gejala ini belum punya saran dengan sumber jelas untuk ${pt.name}, jadi belum kami tampilkan.</p></div>` + sellerBtn(`${pt.name}: ${SYM[s][1]}`) + note; return; }
    v.innerHTML = head + '<p><small>Kemungkinan penyebab (ketuk untuk membuka):</small></p>' + L.map(g => {
      const ids = [...new Set([...g.cr, ...g.steps.flatMap(x => x.r)])], n = id => ids.indexOf(id) + 1;
      return `<details class="card"><summary><b>${esc(g.name)}</b> <span class="chip">${g.kind}</span></summary>
        <p>${esc(g.ciri)} <small>[${g.cr.map(n).join(', ')}]</small></p><b>Langkah penanganan</b>
        <ol class="steps">${g.steps.map(x => `<li>${esc(x.t)} <small>[${x.r.map(n).join(', ')}]</small></li>`).join('')}</ol>
        <b>Sumber</b><ul class="src">${ids.map((id, i) => { const r = G.refs[id]; return `<li>[${i + 1}] ${esc(r.a)} (${r.y || 'tahun tidak tercantum'}). <i>${esc(r.t)}</i>. ${esc(r.p)}. <a href="${r.u}" target="_blank" rel="noopener">Buka sumber</a> <small>(${r.k}, diperiksa ${r.c})</small></li>`; }).join('')}</ul></details>`;
    }).join('') + note + sellerBtn(`${pt.name}: ${SYM[s][1]}`);
  },
  progress(id, w) {
    const p = pet(id);
    p ? progressPet(p, w) : progressList();
  }
};

function route() {
  S.stop(); freeUrls(); scrollTo(0, 0);
  const [, n, a, b] = (location.hash.slice(1) || '/').split('/'), k = n || 'home';
  document.querySelectorAll('.bottom a').forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#/' + (k === 'home' ? '' : k)));
  (views[k] || views.home)(a, b);
}

(async () => {
  (await D.types()).forEach(t => T[t.code] = t);
  try { G = await (await fetch('data/pest_guides.json')).json(); G.cfg = await (await fetch('data/config.json')).json(); } catch {}
  v.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'water') {
      D.water(b.dataset.id); splash = b.dataset.id; views.home(); splash = null; toast('Segar! Petmu senang 💧');
      const m = awards(b.dataset.id); if (m) setTimeout(() => toast(m), 1600);
    }
    if (b.dataset.a === 'task') {
      const w = +b.dataset.w, p = pet(b.dataset.id);
      D.toggleTask(p.id, w, b.dataset.k); $('#ck').innerHTML = checklistHTML(p, w); $(`#ck [data-k="${b.dataset.k}"]`)?.focus();
      const m = awards(p.id) || (D.weekProgress(p, w, tasksOf(p)).full ? 'Checklist minggu ini lengkap! 🎉' : ''); if (m) toast(m);
    }
    if (b.dataset.a === 'pick') $('#up').click();
    if (b.dataset.a === 'seller') return toast('Nomor WhatsApp penjual belum diatur (lihat data/config.json)');
    if (b.dataset.a === 'snooze') { D.snooze(b.dataset.id, 60); views.home(); toast('Diingatkan lagi 1 jam lagi'); }
  };
  v.onchange = async e => {
    const el = e.target;
    if (el.id === 'up' && el.files?.[0]) {
      const f = el.files[0], id = el.dataset.id, w = +el.dataset.w;
      toast('Menyimpan foto...');
      try { await D.setPhoto(id, w, f); } catch { return toast('Foto belum bisa disimpan. Coba pilih foto lain ya.'); }
      const [, , pid, cw] = location.hash.slice(1).split('/');
      if (pid === id) views.progress(id, cw);   // masih di halaman pet ini: segarkan tampilan
      toast(awards(id) || 'Foto tersimpan 📸');
    }
    if (el.id === 'ca' || el.id === 'cb') {
      const ph = D.photoWeeks(pet(el.dataset.id)), f = id => ph.find(x => x.id === id), a = f($('#ca').value), b = f($('#cb').value);
      if (a && b) { $('#cmp').innerHTML = cmpImgs(a, b); fillPhotos($('#cmp')); }
    }
  };
  addEventListener('hashchange', route); route();
  checkReminder(); setInterval(checkReminder, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
