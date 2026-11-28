// Penyimpanan foto progres (mode demo: IndexedDB di perangkat, jadi hanya bisa dibuka pemilik perangkat).
// Nanti diganti Supabase Storage: bucket PRIVAT, path {user_id}/{pet_id}/{minggu}.jpg,
// policy RLS "hanya pemilik", dan tampilkan lewat signed URL berumur pendek.
const NAME = 'growpet_photos', STORE = 'p';

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

// Satu transaksi kecil per operasi; hasil dibaca setelah transaksi selesai
async function tx(mode, fn) {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE));
    t.oncomplete = () => { d.close(); ok(q?.result); };
    t.onerror = t.onabort = () => { d.close(); no(t.error); };
  });
}

export const put = (id, blob) => tx('readwrite', s => s.put(blob, id));
export const get = id => tx('readonly', s => s.get(id));
export const del = id => tx('readwrite', s => s.delete(id));
export const clear = () => tx('readwrite', s => s.clear());

// Object URL untuk <img>. Pemanggil wajib memanggil URL.revokeObjectURL bila sudah tidak dipakai.
export async function url(id) {
  const b = await get(id);
  return b ? URL.createObjectURL(b) : null;
}

async function bitmap(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  }
  const u = URL.createObjectURL(file), img = new Image();
  img.src = u;
  try { await img.decode(); return img; } finally { URL.revokeObjectURL(u); }
}

// Perkecil ke sisi terpanjang 1280 px dan simpan sebagai JPEG supaya hemat ruang
export async function compress(file, max = 1280, quality = 0.82) {
  if (!file || !String(file.type).startsWith('image/')) throw new Error('bukan-gambar');
  const bmp = await bitmap(file);
  const w = bmp.naturalWidth || bmp.width, h = bmp.naturalHeight || bmp.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('gagal-kompres')), 'image/jpeg', quality));
}
