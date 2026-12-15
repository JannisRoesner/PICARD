// Offline-Cache für Audio-Dateien der Technik-Ansicht.
// Die Dateien werden als Blob in IndexedDB gespeichert und über Object-URLs
// abgespielt, damit die Musik auch bei WLAN- oder Internet-Ausfall weiterläuft.

const DB_NAME = 'picard-offline-audio';
const STORE = 'audio';
const DB_VERSION = 1;

const objectUrls = new Map(); // audioUrl -> objectURL
const listeners = new Set();
let dbPromise = null;

const isSupported = () => typeof indexedDB !== 'undefined';

const openDb = () => {
  if (!isSupported()) return Promise.reject(new Error('IndexedDB nicht verfügbar'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'url' });
          store.createIndex('sitzungId', 'sitzungId', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
  }
  return dbPromise;
};

const runRequest = async (mode, fn) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = fn(tx.objectStore(STORE));
    let result;
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
};

const notify = () => listeners.forEach((listener) => listener());

export const subscribeOfflineAudio = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Liefert eine abspielbare Object-URL für eine gecachte Datei, sonst null.
export const getOfflineAudioUrl = async (url) => {
  if (!url || !isSupported()) return null;
  if (objectUrls.has(url)) return objectUrls.get(url);
  try {
    const entry = await runRequest('readonly', (store) => store.get(url));
    if (!entry?.blob) return null;
    if (!objectUrls.has(url)) objectUrls.set(url, URL.createObjectURL(entry.blob));
    return objectUrls.get(url);
  } catch {
    return null;
  }
};

const getCachedUrlsForSitzung = async (sitzungId) => {
  const entries = await runRequest('readonly', (store) => store.index('sitzungId').getAllKeys(sitzungId));
  return new Set(entries || []);
};

// Sammelt alle Audio-URLs einer Sitzung aus den Pinnwand-Notizen.
export const collectSitzungAudioUrls = (sitzung) => {
  const urls = new Set();
  (sitzung?.programmpunkte || []).forEach((punkt) => {
    (punkt.pinboardNotes || []).forEach((note) => {
      if (note?.type === 'audio' && typeof note.audioUrl === 'string' && note.audioUrl) {
        urls.add(note.audioUrl);
      }
    });
  });
  return [...urls];
};

export const getOfflineStatus = async (sitzungId, urls) => {
  if (!isSupported() || !sitzungId) return { cached: 0, total: urls.length };
  try {
    const cachedUrls = await getCachedUrlsForSitzung(sitzungId);
    return { cached: urls.filter((url) => cachedUrls.has(url)).length, total: urls.length };
  } catch {
    return { cached: 0, total: urls.length };
  }
};

// Lädt fehlende Dateien herunter und entfernt Dateien, die nicht mehr zur Sitzung gehören.
export const syncSitzungAudio = async (sitzungId, urls, onProgress) => {
  if (!isSupported()) throw new Error('Dieser Browser unterstützt keinen Offline-Speicher.');

  if (navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {});
  }

  const cachedUrls = await getCachedUrlsForSitzung(sitzungId);
  const wanted = new Set(urls);

  const obsolete = [...cachedUrls].filter((url) => !wanted.has(url));
  for (const url of obsolete) {
    await runRequest('readwrite', (store) => store.delete(url));
    if (objectUrls.has(url)) {
      URL.revokeObjectURL(objectUrls.get(url));
      objectUrls.delete(url);
    }
  }

  let cached = urls.filter((url) => cachedUrls.has(url)).length;
  const failed = [];
  onProgress?.({ cached, total: urls.length });

  for (const url of urls) {
    if (cachedUrls.has(url)) continue;
    try {
      const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      await runRequest('readwrite', (store) => store.put({
        url,
        sitzungId,
        blob,
        size: blob.size,
        cachedAt: new Date().toISOString()
      }));
      cached += 1;
      onProgress?.({ cached, total: urls.length });
    } catch (error) {
      failed.push(url);
    }
  }

  if (obsolete.length > 0 || cached > 0) notify();
  return { cached, total: urls.length, failed };
};

export const clearSitzungAudio = async (sitzungId) => {
  if (!isSupported()) return;
  const cachedUrls = await getCachedUrlsForSitzung(sitzungId);
  for (const url of cachedUrls) {
    await runRequest('readwrite', (store) => store.delete(url));
    if (objectUrls.has(url)) {
      URL.revokeObjectURL(objectUrls.get(url));
      objectUrls.delete(url);
    }
  }
  notify();
};

const AUTO_SYNC_KEY = 'picard-offline-audio-sitzungen';

export const isAutoSyncEnabled = (sitzungId) => {
  try {
    return JSON.parse(localStorage.getItem(AUTO_SYNC_KEY) || '[]').includes(sitzungId);
  } catch {
    return false;
  }
};

export const setAutoSyncEnabled = (sitzungId, enabled) => {
  try {
    const current = new Set(JSON.parse(localStorage.getItem(AUTO_SYNC_KEY) || '[]'));
    if (enabled) current.add(sitzungId); else current.delete(sitzungId);
    localStorage.setItem(AUTO_SYNC_KEY, JSON.stringify([...current]));
  } catch {
    // localStorage nicht verfügbar: Auto-Sync bleibt aus
  }
};
