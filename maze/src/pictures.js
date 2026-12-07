// The pictures he takes (P, or the picture button). Every one is put in the journal, kept in this browser's
// IndexedDB, where the journal's Pictures pages show them and can hand any of them to the device again.
//
// A computer also gets the picture as a file: in its Downloads, or in a folder chosen in settings where the browser
// lets a page write to a folder (Chrome and Edge on a computer: the File System Access API; elsewhere the setting
// is not offered). A phone or a tablet gets none, because no browser there can be relied on to put a file in the
// photo library without a question: iOS asks, then puts it in Files; in-app browsers drop it. From the journal a
// picture can be sent on with the system's share sheet, which has "Save Image".
const DB = 'radmoss-pictures', PICS = 'pics', META = 'meta';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(PICS, { keyPath: 'id' }); r.result.createObjectStore(META); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
    t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
  });
}

export const fileName = at => `radmoss-${new Date(at).toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`;

export const pictures = {
  // put one in: { blob (jpeg), where: 'maze 2, the bog' }; returns its record
  async add(blob, where = '') { const p = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), at: Date.now(), where, blob }; await tx(PICS, 'readwrite', s => s.put(p)); dispatchEvent(new Event('radmoss-pictures')); return p; },
  async list() { const all = (await tx(PICS, 'readonly', s => s.getAll())) || []; return all.sort((a, b) => a.at - b.at); },
  async remove(id) { await tx(PICS, 'readwrite', s => s.delete(id)); dispatchEvent(new Event('radmoss-pictures')); },

  // --- the folder a computer saves into (only where the browser can write to one)
  canPickFolder: typeof window.showDirectoryPicker === 'function' && !matchMedia('(pointer: coarse)').matches,
  folder: null,      // the chosen folder's handle, read once at start so a save need not wait for it
  async loadFolder() { try { this.folder = (await tx(META, 'readonly', s => s.get('folder'))) || null; } catch { this.folder = null; } return this.folder; },
  async pickFolder() {
    const h = await window.showDirectoryPicker({ id: 'radmoss-pictures', mode: 'readwrite', startIn: 'pictures' });
    await tx(META, 'readwrite', s => s.put(h, 'folder')); this.folder = h; return h;
  },
  async clearFolder() { await tx(META, 'readwrite', s => s.delete('folder')); this.folder = null; },
  // the file onto the computer: into the chosen folder if it may still be written to, else a download.
  // Says where it went: the folder's name, or 'downloads'
  async toComputer(blob, name) {
    const h = this.folder;
    if (h) {
      try {
        let ok = (await h.queryPermission({ mode: 'readwrite' })) === 'granted';
        if (!ok) ok = (await h.requestPermission({ mode: 'readwrite' })) === 'granted';      // asked within the key press or click
        if (ok) { const f = await h.getFileHandle(name, { create: true }), w = await f.createWritable(); await w.write(blob); await w.close(); return h.name; }
      } catch { /* the folder is gone or refused: Downloads instead */ }
    }
    download(blob, name); return 'downloads';
  },
};

export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// from the journal, a picture to the device: the share sheet where there is one that takes files (a phone: "Save
// Image" is on it), else a download. Must be called inside the tap, with the blob already in hand.
// Resolves 'shared', 'cancelled' or 'downloaded'
export async function toDevice(blob, name) {
  const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
  if (navigator.canShare && navigator.share && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  download(blob, name); return 'downloaded';
}
