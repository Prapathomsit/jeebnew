// Imported songs live in this browser only (IndexedDB).
let db;
const open = () => db ||= new Promise((ok, no) => {
  const r = indexedDB.open('jeebnew', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const tx = d.transaction('songs', mode), r = fn(tx.objectStore('songs')); tx.oncomplete = () => ok(r.result); tx.onabort = tx.onerror = () => no(tx.error); }); };
export const allSongs = () => run('readonly', s => s.getAll()).then(a => a.sort((x, y) => y.added - x.added)).catch(() => []);
export const saveSong = s => run('readwrite', st => st.put(s));
export const dropSong = id => run('readwrite', s => s.delete(id));
