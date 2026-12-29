import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDbDir = path.join(__dirname, 'data');
const dbPath = process.env.DB_PATH || path.join(defaultDbDir, 'app.db');

if (!fs.existsSync(path.dirname(dbPath))) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Schema
db.exec(`
CREATE TABLE IF NOT EXISTS sitzungen (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  erstellt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS programmpunkte (
  id TEXT PRIMARY KEY,
  sitzungId TEXT NOT NULL,
  nummer INTEGER NOT NULL,
  name TEXT NOT NULL,
  typ TEXT NOT NULL,
  einzugCD INTEGER NOT NULL DEFAULT 0,
  auszugCD INTEGER NOT NULL DEFAULT 0,
  trainer TEXT,
  betreuer TEXT,
  namensliste TEXT, -- JSON string
  anmoderation TEXT,
  abmoderation TEXT,
  notizen TEXT,
  audioDateien TEXT, -- JSON string
  lichtStimmung TEXT,
  dauer INTEGER NOT NULL DEFAULT 0,
  audioCues TEXT, -- JSON string
  lightCues TEXT, -- JSON string
  pinboardNotes TEXT,
  buehne TEXT,
  erstellt TEXT NOT NULL,
  FOREIGN KEY (sitzungId) REFERENCES sitzungen(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS zettel (
  id TEXT PRIMARY KEY,
  sitzungId TEXT NOT NULL,
  text TEXT NOT NULL,
  type TEXT NOT NULL,
  priority TEXT NOT NULL,
  sender TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  geschlossen INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (sitzungId) REFERENCES sitzungen(id) ON DELETE CASCADE
);

-- Links für Mitwirkende: geben ohne Login Zugriff auf genau eine Pinnwand
CREATE TABLE IF NOT EXISTS pinnwand_links (
  token TEXT PRIMARY KEY,
  sitzungId TEXT NOT NULL,
  programmpunktId TEXT NOT NULL UNIQUE,
  erstellt TEXT NOT NULL,
  FOREIGN KEY (sitzungId) REFERENCES sitzungen(id) ON DELETE CASCADE,
  FOREIGN KEY (programmpunktId) REFERENCES programmpunkte(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`);

function parseJson(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  try { return JSON.parse(value); } catch (_) { return fallback; }
}

function stringifyJson(value) {
  if (value === undefined) return null;
  try { return JSON.stringify(value); } catch (_) { return null; }
}

// Migration: ensure 'pinboardNotes' exists for older databases
try {
  const cols = db.prepare("PRAGMA table_info('programmpunkte')").all();
  if (!cols.some(c => c.name === 'pinboardNotes')) {
    db.exec("ALTER TABLE programmpunkte ADD COLUMN pinboardNotes TEXT");
  }
  // Angaben, die Mitwirkende über ihren Link machen (JSON), z.B. ob die Musik
  // für den Einmarsch noch offen ist oder welche Mikrofone gebraucht werden.
  if (!cols.some(c => c.name === 'angaben')) {
    db.exec("ALTER TABLE programmpunkte ADD COLUMN angaben TEXT");
  }
} catch (_) {}

// Sitzungen
function createSitzung(name, programmpunkte = []) {
  const id = uuidv4();
  const erstellt = new Date().toISOString();
  const insertSitzung = db.prepare('INSERT INTO sitzungen (id, name, erstellt) VALUES (?, ?, ?)');
  const insertProgrammpunkt = db.prepare(`
    INSERT INTO programmpunkte (
      id, sitzungId, nummer, name, typ, einzugCD, auszugCD, trainer, betreuer,
      namensliste, anmoderation, abmoderation, notizen, audioDateien, lichtStimmung,
      dauer, audioCues, lightCues, pinboardNotes, buehne, erstellt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tx = db.transaction(() => {
    insertSitzung.run(id, name, erstellt);
    programmpunkte.forEach((punkt, index) => {
      insertProgrammpunkt.run(
        uuidv4(),
        id,
        index + 1,
        punkt.name,
        punkt.typ,
        punkt.einzugCD ? 1 : 0,
        punkt.auszugCD ? 1 : 0,
        punkt.trainer || '',
        punkt.betreuer || '',
        stringifyJson(punkt.namensliste || []),
        punkt.anmoderation || 'Es wurde kein Moderationstext hinterlegt',
        punkt.abmoderation || 'Es wurde kein Moderationstext hinterlegt',
        punkt.notizen || 'Es wurden keine Notizen hinterlegt',
        stringifyJson(punkt.audioDateien || []),
        punkt.lichtStimmung || 'Standard',
        punkt.dauer || 0,
        stringifyJson(punkt.audioCues || []),
        stringifyJson(punkt.lightCues || []),
        stringifyJson(punkt.pinboardNotes || []),
        punkt.buehne || 'Bühne: frei',
        new Date().toISOString()
      );
    });
  });
  tx();
  return getSitzungById(id);
}

function getSitzungen() {
  const list = db.prepare('SELECT id, name, erstellt FROM sitzungen ORDER BY erstellt DESC').all();
  return list.map(s => ({ ...s, programmpunkte: getProgrammpunkteForSitzung(s.id) }));
}

function getSitzungById(id) {
  const s = db.prepare('SELECT id, name, erstellt FROM sitzungen WHERE id = ?').get(id);
  if (!s) return null;
  return { ...s, programmpunkte: getProgrammpunkteForSitzung(id) };
}

function getProgrammpunkteForSitzung(sitzungId) {
  const rows = db.prepare('SELECT * FROM programmpunkte WHERE sitzungId = ? ORDER BY nummer ASC').all(sitzungId);
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    typ: r.typ,
    einzugCD: !!r.einzugCD,
    auszugCD: !!r.auszugCD,
    trainer: r.trainer || '',
    betreuer: r.betreuer || '',
    namensliste: parseJson(r.namensliste, []),
    anmoderation: r.anmoderation,
    abmoderation: r.abmoderation,
    notizen: r.notizen,
    audioDateien: parseJson(r.audioDateien, []),
    lichtStimmung: r.lichtStimmung,
    dauer: r.dauer || 0,
    audioCues: parseJson(r.audioCues, []),
    lightCues: parseJson(r.lightCues, []),
    pinboardNotes: parseJson(r.pinboardNotes, []),
    angaben: parseJson(r.angaben, {}),
    buehne: r.buehne,
    erstellt: r.erstellt,
    nummer: r.nummer
  }));
}

function addProgrammpunkt(sitzungId, punkt, insertAfter) {
  const countRow = db.prepare('SELECT COUNT(*) as c FROM programmpunkte WHERE sitzungId = ?').get(sitzungId);
  const newIndex = insertAfter !== undefined && insertAfter !== null ? insertAfter + 2 : (countRow.c + 1);

  const shiftStmt = db.prepare('UPDATE programmpunkte SET nummer = nummer + 1 WHERE sitzungId = ? AND nummer >= ?');
  const insertStmt = db.prepare(`
    INSERT INTO programmpunkte (
      id, sitzungId, nummer, name, typ, einzugCD, auszugCD, trainer, betreuer,
      namensliste, anmoderation, abmoderation, notizen, audioDateien, lichtStimmung,
      dauer, audioCues, lightCues, pinboardNotes, buehne, erstellt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const id = uuidv4();
  const created = new Date().toISOString();
  const tx = db.transaction(() => {
    if (newIndex <= countRow.c) {
      shiftStmt.run(sitzungId, newIndex);
    }
    insertStmt.run(
      id,
      sitzungId,
      newIndex,
      punkt.name,
      punkt.typ,
      punkt.einzugCD ? 1 : 0,
      punkt.auszugCD ? 1 : 0,
      punkt.trainer || '',
      punkt.betreuer || '',
      stringifyJson(punkt.namensliste || []),
      punkt.anmoderation || 'Es wurde kein Moderationstext hinterlegt',
      punkt.abmoderation || 'Es wurde kein Moderationstext hinterlegt',
      punkt.notizen || 'Es wurden keine Notizen hinterlegt',
      stringifyJson(punkt.audioDateien || []),
      punkt.lichtStimmung || 'Standard',
      punkt.dauer || 0,
      stringifyJson(punkt.audioCues || []),
      stringifyJson(punkt.lightCues || []),
      stringifyJson(punkt.pinboardNotes || []),
      punkt.buehne || 'Bühne: frei',
      created
    );
  });
  tx();
  return db.prepare('SELECT * FROM programmpunkte WHERE id = ?').get(id);
}

function updateProgrammpunkt(sitzungId, punktId, updates) {
  const existing = db.prepare('SELECT * FROM programmpunkte WHERE id = ? AND sitzungId = ?').get(punktId, sitzungId);
  if (!existing) return null;
  const merged = {
    ...existing,
    ...updates,
    einzugCD: updates.einzugCD !== undefined ? (updates.einzugCD ? 1 : 0) : existing.einzugCD,
    auszugCD: updates.auszugCD !== undefined ? (updates.auszugCD ? 1 : 0) : existing.auszugCD,
    namensliste: updates.namensliste !== undefined ? stringifyJson(updates.namensliste) : existing.namensliste,
    audioDateien: updates.audioDateien !== undefined ? stringifyJson(updates.audioDateien) : existing.audioDateien,
    audioCues: updates.audioCues !== undefined ? stringifyJson(updates.audioCues) : existing.audioCues,
    lightCues: updates.lightCues !== undefined ? stringifyJson(updates.lightCues) : existing.lightCues,
    pinboardNotes: updates.pinboardNotes !== undefined ? stringifyJson(updates.pinboardNotes) : existing.pinboardNotes,
    angaben: updates.angaben !== undefined ? stringifyJson(updates.angaben) : existing.angaben
  };
  const stmt = db.prepare(`UPDATE programmpunkte SET
    name = @name,
    typ = @typ,
    einzugCD = @einzugCD,
    auszugCD = @auszugCD,
    trainer = @trainer,
    betreuer = @betreuer,
    namensliste = @namensliste,
    anmoderation = @anmoderation,
    abmoderation = @abmoderation,
    notizen = @notizen,
    audioDateien = @audioDateien,
    lichtStimmung = @lichtStimmung,
    dauer = @dauer,
    audioCues = @audioCues,
    lightCues = @lightCues,
    pinboardNotes = @pinboardNotes,
    angaben = @angaben,
    buehne = @buehne
    WHERE id = @id AND sitzungId = @sitzungId`);
  stmt.run({ ...merged, id: punktId, sitzungId });
  const updated = db.prepare('SELECT * FROM programmpunkte WHERE id = ?').get(punktId);
  return updated;
}

function deleteProgrammpunkt(sitzungId, punktId) {
  const existing = db.prepare('SELECT nummer FROM programmpunkte WHERE id = ? AND sitzungId = ?').get(punktId, sitzungId);
  if (!existing) return false;
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM programmpunkte WHERE id = ? AND sitzungId = ?').run(punktId, sitzungId);
    db.prepare('UPDATE programmpunkte SET nummer = nummer - 1 WHERE sitzungId = ? AND nummer > ?').run(sitzungId, existing.nummer);
  });
  tx();
  return true;
}

// Aktive Sitzung
function setAktiveSitzung(sitzungId) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run('aktiveSitzung', sitzungId || '');
}

function getAktiveSitzung() {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('aktiveSitzung');
  return row && row.value ? row.value : null;
}

// Zettel
function getZettelList(sitzungId) {
  const rows = db.prepare('SELECT * FROM zettel WHERE sitzungId = ? ORDER BY timestamp ASC').all(sitzungId);
  return rows.map(r => ({
    id: r.id,
    text: r.text,
    type: r.type,
    priority: r.priority,
    sender: r.sender,
    timestamp: r.timestamp,
    geschlossen: !!r.geschlossen
  }));
}

function addZettel(sitzungId, data) {
  const id = uuidv4();
  const timestamp = new Date().toISOString();
  db.prepare('INSERT INTO zettel (id, sitzungId, text, type, priority, sender, timestamp, geschlossen) VALUES (?, ?, ?, ?, ?, ?, ?, 0)')
    .run(id, sitzungId, data.text, data.type || 'anAlle', data.priority || 'normal', data.sender || 'unknown', timestamp);
  return db.prepare('SELECT * FROM zettel WHERE id = ?').get(id);
}

function closeZettel(sitzungId, zettelId) {
  const result = db.prepare('UPDATE zettel SET geschlossen = 1 WHERE id = ? AND sitzungId = ?').run(zettelId, sitzungId);
  return result.changes > 0;
}

function updateSitzungName(sitzungId, newName) {
  const result = db.prepare('UPDATE sitzungen SET name = ? WHERE id = ?').run(newName, sitzungId);
  return result.changes > 0;
}

function reorderProgrammpunkte(sitzungId, programmpunkte) {
  const tx = db.transaction(() => {
    programmpunkte.forEach((punkt, index) => {
      db.prepare('UPDATE programmpunkte SET nummer = ? WHERE id = ? AND sitzungId = ?')
        .run(index + 1, punkt.id, sitzungId);
    });
  });
  tx();
  return true;
}

function deleteSitzung(sitzungId) {
  const res = db.prepare('DELETE FROM sitzungen WHERE id = ?').run(sitzungId);
  if (getAktiveSitzung() === sitzungId) setAktiveSitzung(null);
  return res.changes > 0;
}

// Links für Mitwirkende
function getPinnwandLinkForProgrammpunkt(sitzungId, programmpunktId) {
  return db.prepare('SELECT token, sitzungId, programmpunktId, erstellt FROM pinnwand_links WHERE sitzungId = ? AND programmpunktId = ?')
    .get(sitzungId, programmpunktId) || null;
}

function getPinnwandLinksForSitzung(sitzungId) {
  return db.prepare('SELECT token, sitzungId, programmpunktId, erstellt FROM pinnwand_links WHERE sitzungId = ?').all(sitzungId);
}

function getPinnwandLinkByToken(token) {
  return db.prepare('SELECT token, sitzungId, programmpunktId, erstellt FROM pinnwand_links WHERE token = ?').get(token) || null;
}

// Pro Programmpunkt gibt es höchstens einen Link; ein neuer ersetzt den alten.
function setPinnwandLink(sitzungId, programmpunktId, token) {
  const erstellt = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM pinnwand_links WHERE programmpunktId = ?').run(programmpunktId);
    db.prepare('INSERT INTO pinnwand_links (token, sitzungId, programmpunktId, erstellt) VALUES (?, ?, ?, ?)')
      .run(token, sitzungId, programmpunktId, erstellt);
  });
  tx();
  return { token, sitzungId, programmpunktId, erstellt };
}

function deletePinnwandLink(sitzungId, programmpunktId) {
  const res = db.prepare('DELETE FROM pinnwand_links WHERE sitzungId = ? AND programmpunktId = ?').run(sitzungId, programmpunktId);
  return res.changes > 0;
}

// Allgemeine Einstellungen
function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value);
}

// Password Management
function setPasswordHash(hash) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run('passwordHash', hash);
}

// Beendet alle Anmeldungen außer der angegebenen (Tabelle des Session-Stores).
function deleteOtherSessions(keepSessionId) {
  db.prepare('DELETE FROM sessions WHERE sid != ?').run(keepSessionId);
}

function getPasswordHash() {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('passwordHash');
  return row && row.value ? row.value : null;
}

export {
  createSitzung,
  getSitzungen,
  getSitzungById,
  getProgrammpunkteForSitzung,
  addProgrammpunkt,
  updateProgrammpunkt,
  deleteProgrammpunkt,
  reorderProgrammpunkte,
  setAktiveSitzung,
  getAktiveSitzung,
  getZettelList,
  addZettel,
  closeZettel,
  updateSitzungName,
  deleteSitzung,
  setPasswordHash,
  getPasswordHash,
  deleteOtherSessions,
  getSetting,
  setSetting,
  getPinnwandLinkForProgrammpunkt,
  getPinnwandLinksForSitzung,
  getPinnwandLinkByToken,
  setPinnwandLink,
  deletePinnwandLink,
  db // Export db instance for session store
};



