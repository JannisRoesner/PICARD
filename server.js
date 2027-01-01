import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { randomUUID, randomBytes, createHmac, timingSafeEqual } from 'crypto';
import session from 'express-session';
import SqliteStore from 'better-sqlite3-session-store';
import bcrypt from 'bcrypt';
// Persistente Datenbank
import * as db from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mediaRoot = path.join(__dirname, 'data', 'media');

if (!fs.existsSync(mediaRoot)) {
  fs.mkdirSync(mediaRoot, { recursive: true });
}

const toPosixPath = (value = '') => value.replace(/\\/g, '/').replace(/^\/+/, '');
const getAbsoluteMediaPath = (relativePath = '') => path.resolve(mediaRoot, toPosixPath(relativePath));
const isPathInsideMediaRoot = (absolutePath) => absolutePath.startsWith(path.resolve(mediaRoot) + path.sep);

const getAudioStoragePathFromNote = (note = {}) => {
  if (typeof note.audioStoragePath === 'string' && note.audioStoragePath.trim()) {
    return toPosixPath(note.audioStoragePath.trim());
  }
  if (typeof note.audioUrl === 'string' && note.audioUrl.startsWith('/media/')) {
    return toPosixPath(note.audioUrl.slice('/media/'.length));
  }
  return null;
};

const getProgrammpunktIdMap = (sitzung) => {
  return new Map((sitzung?.programmpunkte || []).map((punkt) => [punkt.id, punkt]));
};

// Multer liefert Dateinamen als latin1-dekodierte Bytes; Browser senden UTF-8.
// Ohne Umwandlung wird aus "Büttenrede.wav" z.B. "BÃ¼ttenrede.wav".
const decodeUploadFileName = (name = '') => {
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? name : decoded;
};

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.aac', '.m4a', '.wma', '.ogg', '.oga', '.opus', '.flac', '.aif', '.aiff']);

const audioUploadStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Über einen Mitwirkenden-Link kommen Sitzung und Programmpunkt aus dem Link, nie aus der Anfrage.
    const sitzungId = req.pinnwandLink?.sitzungId || req.params.id;
    const punktId = req.pinnwandLink?.programmpunktId || req.params.punktId;
    const relativeDir = toPosixPath(path.join('audio', sitzungId, punktId));
    const absoluteDir = getAbsoluteMediaPath(relativeDir);
    fs.mkdirSync(absoluteDir, { recursive: true });
    cb(null, absoluteDir);
  },
  filename: (req, file, cb) => {
    // Nur bekannte Audio-Endungen übernehmen. Sonst ließe sich z.B. eine .html- oder
    // .svg-Datei mit gefälschtem Audio-Typ hochladen, die unter /media als Webseite
    // auf derselben Domain ausgeliefert würde.
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${randomUUID()}${AUDIO_EXTENSIONS.has(ext) ? ext : ''}`);
  }
});

const audioUpload = multer({
  storage: audioUploadStorage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB pro Audio-Datei (auch im Client in Pinboard.jsx)
  fileFilter: (req, file, cb) => {
    // Manche Handys melden bei Audio-Dateien keinen passenden Typ, daher zusätzlich die Endung prüfen.
    const hasAudioExtension = AUDIO_EXTENSIONS.has(path.extname(file.originalname || '').toLowerCase());
    if (!(file.mimetype || '').startsWith('audio/') && !hasAudioExtension) {
      cb(Object.assign(new Error('Nur Audio-Dateien sind erlaubt.'), { status: 400 }));
      return;
    }
    cb(null, true);
  }
});

// Eine volle Festplatte legt auch die Datenbank lahm, also Zettel und Programm.
// Uploads enden deshalb, solange noch genug Platz für den Betrieb da ist.
const MIN_FREE_DISK_BYTES = (Number(process.env.MIN_FREE_DISK_MB) || 1024) * 1024 * 1024;

const requireFreeDisk = async (req, res, next) => {
  const { bavail, bsize } = await fs.promises.statfs(mediaRoot);
  if (bavail * bsize < MIN_FREE_DISK_BYTES) {
    console.warn('⚠️  Upload abgelehnt: Auf dem Server ist kaum noch Speicherplatz frei.');
    return res.status(507).json({ error: 'Auf dem Server ist kaum noch Speicherplatz frei. Bitte melde dich bei der Technik.' });
  }
  next();
};

const zipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 }
});

const app = express();
const server = createServer(app);
// Oberfläche und API laufen auf derselben Adresse (in der Entwicklung über den Vite-Proxy),
// daher keine CORS-Freigabe für fremde Webseiten.
// Der Browser schickt das Login-Cookie auch mit, wenn eine andere Seite unter derselben
// Hauptdomain (z.B. die Vereinsseite) die Anfrage auslöst, und Live-Verbindungen kennen gar
// keine CORS-Sperre. Daher hier selbst prüfen, ob die Anfrage von PICARD kommt.
// Programme wie SPOCK2 senden keinen Origin-Header und sind nicht betroffen.
const isFromForeignSite = (req) => {
  const { origin, host } = req.headers;
  if (!origin || !host) return false;
  try {
    const ownName = new URL(`http://${host}`).hostname;
    // Reicht der Proxy nur einen internen Namen oder eine IP weiter, ist kein Vergleich möglich.
    if (!/\.[a-z][a-z0-9-]*$/i.test(ownName)) return false;
    return new URL(origin).hostname !== ownName;
  } catch {
    return true;
  }
};

const io = new SocketIOServer(server, {
  allowRequest: (req, callback) => callback(null, !isFromForeignSite(req))
});

// Hinter einem Reverse Proxy (z.B. Nginx Proxy Manager) steht die echte Adresse des
// Besuchers in X-Forwarded-For. TRUST_PROXY ist die Anzahl der Proxys davor.
const trustedProxies = Number.parseInt(process.env.TRUST_PROXY ?? '1', 10);
app.set('trust proxy', Number.isNaN(trustedProxies) ? 1 : trustedProxies);
app.disable('x-powered-by');

// Eingebettetes JavaScript ist überall verboten, auch in den Druckfenstern.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join('; ');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  // Suchmaschinen sollen nichts indizieren. Bewusst keine robots.txt-Sperre: Sonst lesen
  // sie diesen Header nicht und könnten die Adresse trotzdem aufführen.
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && isFromForeignSite(req)) {
    return res.status(403).json({ error: 'Anfrage von einer fremden Seite abgelehnt' });
  }
  next();
});

app.use('/media', express.static(mediaRoot, {
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; media-src 'self'; sandbox");
  }
}));

// Session Store
// Ohne festes SESSION_SECRET wird ein Schlüssel einmalig erzeugt und gespeichert,
// damit ein Neustart des Servers nicht alle abmeldet.
const getSessionSecret = () => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  let secret = db.getSetting('sessionSecret');
  if (!secret) {
    secret = randomBytes(32).toString('hex');
    db.setSetting('sessionSecret', secret);
  }
  return secret;
};

const sessionSecret = getSessionSecret();

const SessionStore = SqliteStore(session);
const sessionMiddleware = session({
  store: new SessionStore({
    client: db.db,
    expired: {
      clear: true,
      intervalMs: 900000 // Clean expired sessions every 15 minutes
    }
  }),
  secret: sessionSecret,
  proxy: true,
  resave: false,
  saveUninitialized: false,
  // Jede Nutzung verlängert die Anmeldung, man bleibt also angemeldet, solange man die App benutzt.
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: 'auto', // über HTTPS nur verschlüsselt senden, lokal weiter über HTTP nutzbar
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30 Tage nach der letzten Nutzung
    sameSite: 'lax'
  }
});
app.use(sessionMiddleware);
io.engine.use(sessionMiddleware);

// ---------------------------------------------------------------------------
// Helfer-PIN für den Zettel-Chat (Elferrat, Kulissen, Sitzungsablauf, SPOCK2).
// Nach richtiger Eingabe merkt sich das Gerät die Freigabe in einem eigenen Cookie.
// Es hängt nur an der PIN und dem Server-Schlüssel, läuft also weder durch
// Server-Neustarts noch durch Sitzungs-Ablauf ab. Eine neue PIN macht es ungültig.
// ---------------------------------------------------------------------------
const HELFER_COOKIE = 'picard_helfer';
const HELFER_PIN_PATTERN = /^[0-9]{6,12}$/;
// Browser erlauben höchstens 400 Tage. Jeder Besuch verlängert die Zeit.
const HELFER_COOKIE_MAX_AGE = 1000 * 60 * 60 * 24 * 400;

const getHelferPin = () => db.getSetting('helferPin') || '';
const createHelferToken = (pin) => createHmac('sha256', sessionSecret).update(`helfer-pin:${pin}`).digest('base64url');

const isSameText = (a, b) => {
  const digest = (value) => createHmac('sha256', sessionSecret).update(String(value)).digest();
  return timingSafeEqual(digest(a), digest(b));
};

const hasHelferCookie = (req) => {
  const pin = getHelferPin();
  if (!pin) return false;
  const cookie = (req.headers.cookie || '').split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(`${HELFER_COOKIE}=`));
  return !!cookie && isSameText(cookie.slice(HELFER_COOKIE.length + 1), createHelferToken(pin));
};

const hasHelferAccess = (req) => !getHelferPin() || !!req.session?.authenticated || hasHelferCookie(req);

const setHelferCookie = (req, res) => {
  res.cookie(HELFER_COOKIE, createHelferToken(getHelferPin()), {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: HELFER_COOKIE_MAX_AGE
  });
};

// Login-Pflicht für die API. Grundsätzlich braucht jede Anfrage den Admin-Login.
// Ausnahmen sind nur, was die Ansichten ohne Passwort (Kulissen, Elferrat,
// Programmansicht, Sitzungsablauf) brauchen, sowie Login und Pinnwand-Links,
// die über ihren eigenen Schlüssel abgesichert sind.
const PUBLIC_API_ROUTES = [
  { methods: ['GET'], pattern: /^\/api\/typen$/ },
  { methods: ['GET'], pattern: /^\/api\/sitzungen$/ },
  { methods: ['GET'], pattern: /^\/api\/aktive-sitzung$/ },
  { methods: ['GET'], pattern: /^\/api\/sitzung\/[^/]+$/ },
  { methods: ['GET'], pattern: /^\/api\/sitzung\/[^/]+\/aktiv$/ },
  // Zettel/Chat zwischen Elferrat, Kulisse, Moderation und Technik (mit Helfer-PIN)
  { methods: ['GET', 'POST'], pattern: /^\/api\/sitzung\/[^/]+\/zettel$/ },
  { methods: ['DELETE'], pattern: /^\/api\/sitzung\/[^/]+\/zettel\/[^/]+$/ },
  // Impressum-Link und Datenschutz-Angaben; das Ändern verlangt den Login
  { methods: ['GET'], pattern: /^\/api\/rechtliches$/ },
  // Prüfen Login und PIN selbst
  { methods: ['GET', 'POST', 'PUT'], pattern: /^\/api\/auth\// },
  { methods: ['GET', 'PUT', 'POST'], pattern: /^\/api\/pinnwand\/[^/]+(\/(notes|audio|angaben))?$/ }
];

// Express vergleicht Routen ohne Groß-/Kleinschreibung (/API/... trifft /api/...),
// daher hier ebenfalls in Kleinbuchstaben prüfen.
const isPublicApiRequest = (req, apiPath) => {
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  return PUBLIC_API_ROUTES.some(route => route.methods.includes(method) && route.pattern.test(apiPath));
};

app.use((req, res, next) => {
  const apiPath = req.path.toLowerCase();
  if (!apiPath.startsWith('/api/') || req.session?.authenticated || isPublicApiRequest(req, apiPath)) {
    return next();
  }
  res.status(401).json({ error: 'Nicht angemeldet' });
});

// Große Anfragen (ganze Sitzungen, Pinnwände) nur mit Login oder gültigem Pinnwand-Link
// einlesen. Sonst könnte jeder den Server mit riesigen Anfragen auslasten.
const jsonLarge = express.json({ limit: '50mb' });
const jsonSmall = express.json({ limit: '100kb' });

app.use((req, res, next) => {
  const token = /^\/api\/pinnwand\/([^/]+)/i.exec(req.path)?.[1];
  const mayBeLarge = req.session?.authenticated
    || (PINNWAND_TOKEN_PATTERN.test(token || '') && db.getPinnwandLinkByToken(token));
  (mayBeLarge ? jsonLarge : jsonSmall)(req, res, next);
});

// Zählt Ereignisse pro Besucher-Adresse in einem Zeitfenster (im Arbeitsspeicher).
const createRateLimiter = (max, windowMs) => {
  const entries = new Map();
  setInterval(() => {
    const now = Date.now();
    entries.forEach((entry, key) => { if (entry.resetAt <= now) entries.delete(key); });
  }, windowMs).unref();

  const current = (key) => {
    const entry = entries.get(key);
    return entry && entry.resetAt > Date.now() ? entry : null;
  };
  return {
    hit: (key) => {
      const entry = current(key) || { count: 0, resetAt: Date.now() + windowMs };
      entry.count += 1;
      entries.set(key, entry);
    },
    undo: (key) => {
      const entry = current(key);
      if (entry) entry.count -= 1;
    },
    isBlocked: (key) => (current(key)?.count || 0) >= max,
    retryAfter: (key) => Math.max(1, Math.ceil(((current(key)?.resetAt || 0) - Date.now()) / 1000))
  };
};

// Ein IPv6-Anschluss hat sehr viele Adressen, daher dort nur das /64-Netz zählen.
const getClientKey = (req) => {
  const ip = (req.ip || '').replace(/^::ffff:/i, '');
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - headParts.length - tailParts.length);
  return [...headParts, ...Array(zeros).fill('0'), ...tailParts].slice(0, 4).join(':');
};

// 10 falsche Passwörter in 5 Minuten, danach kurz gesperrt. Bereits angemeldete Geräte
// sind davon nicht betroffen.
const loginLimiter = createRateLimiter(10, 5 * 60 * 1000);
// Alle Geräte im Saal teilen sich oft eine Adresse, daher großzügig.
const zettelLimiter = createRateLimiter(60, 60 * 1000);
// Mit PIN deutlich mehr. Nur gegen eine Flut, die alle Ansichten ausbremsen würde.
const zettelLimiterMitPin = createRateLimiter(300, 60 * 1000);

// Passwort-Prüfungen belegen dieselben Threads wie Dateizugriffe. Viele gleichzeitige
// Login-Versuche von verschiedenen Adressen würden sonst die ganze Seite anhalten.
// Daher immer nur eine Prüfung auf einmal. Liefert null, wenn zu viele warten.
const MAX_WAITING_LOGINS = 20;
let waitingLogins = 0;
let lastPasswordCheck = Promise.resolve();

const comparePassword = async (password, hash) => {
  if (waitingLogins >= MAX_WAITING_LOGINS) return null;
  waitingLogins += 1;
  const check = lastPasswordCheck.then(() => bcrypt.compare(password, hash));
  lastPasswordCheck = check.catch(() => {});
  try {
    return await check;
  } finally {
    waitingLogins -= 1;
  }
};

// Zählt nur verschiedene falsche PINs: Ein Gerät, das immer wieder dieselbe veraltete
// PIN schickt (z.B. SPOCK2), sperrt so nicht die anderen Geräte im selben Netz.
const createPinGuard = (max, windowMs) => {
  const entries = new Map();
  setInterval(() => {
    const now = Date.now();
    entries.forEach((entry, key) => { if (entry.resetAt <= now) entries.delete(key); });
  }, windowMs).unref();

  // Liefert 'ok', 'falsch' oder 'gesperrt'.
  return (key, pin) => {
    let entry = entries.get(key);
    if (!entry || entry.resetAt <= Date.now()) entry = null;
    if (entry && entry.wrong.size >= max) return 'gesperrt';
    if (isSameText(pin, getHelferPin())) return 'ok';
    if (!entry) {
      entry = { wrong: new Set(), resetAt: Date.now() + windowMs };
      entries.set(key, entry);
    }
    entry.wrong.add(String(pin).slice(0, 20));
    return 'falsch';
  };
};
const checkHelferPin = createPinGuard(10, 5 * 60 * 1000);

const PIN_ERRORS = {
  falsch: { status: 401, error: 'Falsche PIN' },
  gesperrt: { status: 429, error: 'Zu viele falsche Versuche. Bitte in 5 Minuten erneut versuchen.' }
};

// Zugriff auf den Chat: Admin-Login, gemerktes Gerät oder die PIN im Header
// X-Helfer-Pin (für SPOCK2). Der Header setzt ebenfalls das Cookie.
const requireHelfer = (req, res, next) => {
  if (hasHelferAccess(req)) return next();
  const pin = req.get('X-Helfer-Pin');
  if (!pin) {
    return res.status(401).json({ error: 'Helfer-PIN erforderlich', pinErforderlich: true });
  }
  const result = checkHelferPin(getClientKey(req), pin);
  if (result !== 'ok') {
    const { status, error } = PIN_ERRORS[result];
    return res.status(status).json({ error, pinErforderlich: true });
  }
  setHelferCookie(req, res);
  next();
};

// Ohne PIN ist der Chat für alle offen, dann gilt die engere Grenze.
const limitZettel = (req, res, next) => {
  if (req.session?.authenticated) return next();
  const limiter = getHelferPin() ? zettelLimiterMitPin : zettelLimiter;
  const key = getClientKey(req);
  if (limiter.isBlocked(key)) {
    res.set('Retry-After', String(limiter.retryAfter(key)));
    return res.status(429).json({ error: 'Zu viele Nachrichten. Bitte kurz warten.' });
  }
  limiter.hit(key);
  next();
};

const MIN_PASSWORD_LENGTH = 8;

// Initialize password if not set
(async () => {
  const existingHash = db.getPasswordHash();
  if (existingHash) {
    if (await bcrypt.compare('admin', existingHash)) {
      console.warn('⚠️  WARNUNG: Das Admin-Passwort ist noch "admin". Bitte sofort in der App ändern!');
    }
  } else {
    // Ohne Vorgabe ein zufälliges Passwort erzeugen statt eines bekannten Standards.
    const initialPassword = process.env.ADMIN_PASSWORD || randomBytes(9).toString('base64url');
    const hash = await bcrypt.hash(initialPassword, 10);
    db.setPasswordHash(hash);
    if (!process.env.ADMIN_PASSWORD) {
      console.warn(`⚠️  Kein ADMIN_PASSWORD gesetzt. Zufälliges Admin-Passwort: ${initialPassword}`);
      console.warn('   Bitte ändern Sie das Passwort nach dem ersten Login!');
    } else {
      console.log('✓ Initiales Admin-Passwort wurde gesetzt.');
    }
  }
})();

// Prüfe ob Build-Verzeichnis existiert
const buildPath = path.join(__dirname, 'client/build');
const buildExists = fs.existsSync(buildPath);

if (buildExists) {
  // Produktionsmodus: Statische Dateien aus Build-Verzeichnis
  app.use(express.static(buildPath));
  console.log('Produktionsmodus: Verwende Build-Verzeichnis');
} else {
  // Entwicklungsmodus: Proxy zu React Development Server
  console.log('Entwicklungsmodus: Proxy zu React Development Server');
  console.log('Starten Sie den React Development Server mit: cd client && npm start');
  
  // Fallback für API-Aufrufe
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
    } else {
      res.status(404).json({ 
        error: 'Frontend nicht verfügbar', 
        message: 'Bitte starten Sie den React Development Server mit: cd client && npm start',
        development: true
      });
    }
  });
}

// Persistenter Status in DB (aktive Sitzung wird in Settings-Tabelle gespeichert)

// ---------------------------------------------------------------------------
// Links für Mitwirkende (Pinnwand ohne Login)
// Ein Link gibt nur Zugriff auf die Pinnwand genau eines Programmpunkts:
// Zettel lesen, anlegen, ändern, löschen und Musik hochladen.
// ---------------------------------------------------------------------------
const LINK_MAX_NOTES = 200;
const LINK_AUDIO_ROLLEN = ['einzug', 'musik', 'auszug'];
const ANGABEN_NOTE_ID = 'angaben-ton-licht';
const ANGABEN_OPTIONEN = {
  einzug: ['cd', 'kapelle', 'offen'],
  musik: ['cd', 'kapelle', 'keine', 'offen'],
  auszug: ['cd', 'kapelle', 'offen'],
  mikrofon: ['keins', 'hand', 'headset', 'offen'],
  licht: ['egal', 'hell', 'bunt', 'ruhig']
};
const ANGABEN_TEXTE = {
  mikrofon: { keins: 'Kein Mikrofon', hand: 'Handmikrofon', headset: 'Headset (am Kopf)', offen: 'Wissen wir noch nicht' },
  licht: { egal: 'Macht ihr, wie es passt', hell: 'Hell und freundlich', bunt: 'Bunt und bewegt', ruhig: 'Ruhig und stimmungsvoll' }
};
const linkWriteLimiter = createRateLimiter(120, 60 * 1000);
const LINK_MAX_AUDIO_FILES = 60;
const PINNWAND_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

const requireAuth = (req, res, next) => {
  if (!req.session?.authenticated) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }
  next();
};

const createPinnwandToken = () => randomBytes(32).toString('base64url');

const resolvePinnwandLink = (req, res, next) => {
  const token = req.params.token;
  const link = PINNWAND_TOKEN_PATTERN.test(token || '') ? db.getPinnwandLinkByToken(token) : null;
  const sitzung = link ? db.getSitzungById(link.sitzungId) : null;
  const programmpunkt = sitzung?.programmpunkte?.find(p => p.id === link.programmpunktId);
  if (!programmpunkt) {
    return res.status(404).json({ error: 'Dieser Link ist ungültig oder wurde gelöscht.' });
  }
  req.pinnwandLink = link;
  req.pinnwandSitzung = sitzung;
  req.pinnwandProgrammpunkt = programmpunkt;
  next();
};

const toPublicPinnwandLink = (link) => link ? {
  token: link.token,
  programmpunktId: link.programmpunktId,
  erstellt: link.erstellt
} : null;

const clampNumber = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
};

const limitText = (value, maxLength) => (typeof value === 'string' ? value.slice(0, maxLength) : '');

const getPunktAudioPrefix = (link) => toPosixPath(path.join('audio', link.sitzungId, link.programmpunktId)) + '/';

const isUploadedPunktAudio = (storagePath, link) => {
  if (typeof storagePath !== 'string') return false;
  const normalized = toPosixPath(storagePath);
  const absolutePath = getAbsoluteMediaPath(normalized);
  return normalized.startsWith(getPunktAudioPrefix(link))
    && !normalized.includes('..')
    && isPathInsideMediaRoot(absolutePath)
    && fs.existsSync(absolutePath);
};

// Baut aus den Daten, die über einen Link kommen, einen sauberen Zettel.
// Unbekannte Felder werden verworfen. Bei bestehenden Audio-Zetteln bleibt
// die Datei unverändert, neue dürfen nur auf hochgeladene Dateien dieses
// Programmpunkts zeigen.
const sanitizeLinkNote = (raw, existing, link) => {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.slice(0, 40) : '';
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
  const type = existing?.type || (raw.type === 'audio' ? 'audio' : 'text');
  const now = new Date().toISOString();
  const note = {
    ...(existing || {}),
    id,
    type,
    title: limitText(raw.title, 200),
    x: clampNumber(raw.x, 0, 20000, 20),
    y: clampNumber(raw.y, 0, 20000, 20),
    width: clampNumber(raw.width, 100, 2000, 200),
    height: clampNumber(raw.height, 80, 2000, 140),
    color: /^#[0-9a-fA-F]{6}$/.test(raw.color || '') ? raw.color : (existing?.color || '#fbbf24'),
    zIndex: clampNumber(raw.zIndex, 1, 100000, 1),
    createdAt: existing?.createdAt || limitText(raw.createdAt, 40) || now,
    updatedAt: limitText(raw.updatedAt, 40) || now
  };
  // Neue Zettel über den Link merken sich das, damit die Link-Seite eigene
  // Nachrichten von denen der Technik unterscheiden kann. Angezeigt wird es nicht.
  if (!existing) note.vonGruppe = true;
  if (LINK_AUDIO_ROLLEN.includes(raw.rolle)) note.rolle = raw.rolle;
  if (type === 'text') {
    note.text = limitText(raw.text, 5000);
    return note;
  }
  if (existing) return note;
  if (!isUploadedPunktAudio(raw.audioStoragePath, link)) return null;
  const storagePath = toPosixPath(raw.audioStoragePath);
  note.audioStoragePath = storagePath;
  note.audioUrl = `/media/${storagePath}`;
  note.audioName = limitText(raw.audioName, 200);
  note.audioMimeType = limitText(raw.audioMimeType, 100);
  if (Array.isArray(raw.waveformBars)) {
    note.waveformBars = raw.waveformBars.slice(0, 64).map(v => clampNumber(v, 0, 100, 20));
  }
  return note;
};

const deleteMediaFile = (storagePath) => {
  if (!storagePath) return;
  const absolutePath = getAbsoluteMediaPath(storagePath);
  if (isPathInsideMediaRoot(absolutePath) && fs.existsSync(absolutePath)) {
    fs.unlinkSync(absolutePath);
  }
};

// Zettel, die ein Bearbeiter beim Speichern noch nie gesehen hat (z.B. weil
// sie gerade erst über einen Link dazukamen), dürfen nicht verloren gehen.
const keepUnseenNotes = (existingNotes, nextNotes, seenIds) => {
  if (!Array.isArray(seenIds)) return nextNotes;
  const seen = new Set(seenIds.filter(id => typeof id === 'string'));
  const nextIds = new Set(nextNotes.map(n => n?.id));
  const unseen = existingNotes.filter(n => n && !nextIds.has(n.id) && !seen.has(n.id));
  return [...nextNotes, ...unseen];
};

// Programmpunkt-Typen
const TYPEN = {
  BUETTENREDE: 'BÜTTENREDE',
  MARSCH: 'MARSCH',
  POLKA: 'POLKA',
  SHOWTANZ: 'SHOWTANZ',
  GARDETANZ: 'GARDETANZ',
  SOLO: 'SOLO',
  GESANG: 'GESANG',
  MODERATION: 'MODERATION',
  PUBLIKUM: 'PUBLIKUM',
  PAUSE: 'PAUSE',
  SONSTIGES: 'SONSTIGES'
};

// Authentication Routes
app.post('/api/auth/login', async (req, res) => {
  const { password } = req.body || {};
  
  if (!password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Passwort erforderlich' });
  }

  const storedHash = db.getPasswordHash();
  if (!storedHash) {
    return res.status(500).json({ error: 'Keine Passwort-Konfiguration gefunden' });
  }

  const clientKey = getClientKey(req);
  if (loginLimiter.isBlocked(clientKey)) {
    const seconds = loginLimiter.retryAfter(clientKey);
    res.set('Retry-After', String(seconds));
    return res.status(429).json({
      error: `Zu viele falsche Versuche. Bitte in ${Math.ceil(seconds / 60)} Min. erneut versuchen.`
    });
  }

  // Schon vor der Prüfung zählen, damit gleichzeitige Versuche die Sperre nicht umgehen.
  loginLimiter.hit(clientKey);
  const isValid = await comparePassword(password, storedHash);
  if (isValid === null) {
    loginLimiter.undo(clientKey);
    res.set('Retry-After', '5');
    return res.status(503).json({ error: 'Gerade melden sich zu viele gleichzeitig an. Bitte gleich noch einmal versuchen.' });
  }
  
  if (!isValid) {
    return res.status(401).json({ error: 'Falsches Passwort' });
  }
  loginLimiter.undo(clientKey);

  // Neue Sitzungs-ID vergeben, damit eine vorher bekannte ID nicht angemeldet wird.
  req.session.regenerate((regenerateError) => {
    if (regenerateError) {
      return res.status(500).json({ error: 'Session-Fehler' });
    }
    req.session.authenticated = true;
    req.session.save((err) => {
      if (err) {
        return res.status(500).json({ error: 'Session-Fehler' });
      }
      res.json({ success: true });
    });
  });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout fehlgeschlagen' });
    }
    res.json({ success: true });
  });
});

app.get('/api/auth/status', (req, res) => {
  // Gemerkte Geräte bei jedem Besuch verlängern.
  if (hasHelferCookie(req)) setHelferCookie(req, res);
  res.json({ authenticated: !!req.session.authenticated, helfer: hasHelferAccess(req) });
});

app.post('/api/auth/helfer', (req, res) => {
  const pin = req.body?.pin;
  if (typeof pin !== 'string' || !pin) {
    return res.status(400).json({ error: 'PIN erforderlich' });
  }
  if (getHelferPin()) {
    const result = checkHelferPin(getClientKey(req), pin);
    if (result !== 'ok') {
      const { status, error } = PIN_ERRORS[result];
      return res.status(status).json({ error });
    }
    setHelferCookie(req, res);
  }
  res.json({ success: true });
});

app.get('/api/auth/helfer-pin', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ pin: getHelferPin() });
});

app.put('/api/auth/helfer-pin', requireAuth, (req, res) => {
  const pin = req.body?.pin;
  if (pin !== '' && !(typeof pin === 'string' && HELFER_PIN_PATTERN.test(pin))) {
    return res.status(400).json({ error: 'Die PIN muss aus 6 bis 12 Ziffern bestehen.' });
  }
  if (pin !== getHelferPin()) {
    db.setSetting('helferPin', pin);
    // Verbindungen neu aufbauen lassen, damit überall die neue PIN gilt.
    io.sockets.sockets.forEach((socket) => socket.conn.close());
  }
  res.json({ success: true });
});

// Impressum-Link und Angaben zum Betreiber für die Datenschutzseite, in der Verwaltung
// einstellbar und öffentlich lesbar. Leer heißt: nicht anzeigen.
const RECHTLICHE_TEXTE = ['verantwortlicher', 'hosting', 'speicherdauer'];
const RECHTLICHER_TEXT_MAX_LENGTH = 1000;
const getRechtliches = () => Object.fromEntries(
  ['impressumUrl', ...RECHTLICHE_TEXTE].map(key => [key, db.getSetting(key) || ''])
);

app.get('/api/rechtliches', (req, res) => {
  res.json(getRechtliches());
});

// Nur http(s), damit kein javascript:-Link auf den öffentlichen Seiten landet.
const parseWebUrl = (value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

// Ändert nur mitgeschickte Felder. Erst alles prüfen, dann speichern.
app.put('/api/rechtliches', requireAuth, (req, res) => {
  const changes = {};
  const { impressumUrl } = req.body || {};
  if (impressumUrl !== undefined) {
    const isText = typeof impressumUrl === 'string' && impressumUrl.length <= 500;
    changes.impressumUrl = isText && !impressumUrl.trim() ? '' : (isText ? parseWebUrl(impressumUrl.trim()) : null);
    if (changes.impressumUrl === null) {
      return res.status(400).json({ error: 'Bitte einen vollständigen Link angeben, der mit https:// beginnt.' });
    }
  }
  for (const key of RECHTLICHE_TEXTE) {
    const value = req.body?.[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.length > RECHTLICHER_TEXT_MAX_LENGTH) {
      return res.status(400).json({ error: `Texte dürfen höchstens ${RECHTLICHER_TEXT_MAX_LENGTH} Zeichen lang sein.` });
    }
    changes[key] = value.trim();
  }
  Object.entries(changes).forEach(([key, value]) => db.setSetting(key, value));
  res.json(getRechtliches());
});

// Schriftgrößen der Moderationsansicht in Prozent, gelten für alle Geräte.
const MODERATION_SCHRIFT = { min: 70, max: 250, standard: 100, felder: ['texte', 'namen', 'trainer'] };
const getModerationSchrift = () => Object.fromEntries(
  MODERATION_SCHRIFT.felder.map(feld => [feld, Number(db.getSetting(`moderationSchrift.${feld}`)) || MODERATION_SCHRIFT.standard])
);

app.get('/api/moderation-schrift', requireAuth, (req, res) => {
  res.json(getModerationSchrift());
});

// Ändert nur mitgeschickte Felder. Erst alles prüfen, dann speichern.
app.put('/api/moderation-schrift', requireAuth, (req, res) => {
  const { min, max, felder } = MODERATION_SCHRIFT;
  const changes = felder.filter(feld => req.body?.[feld] !== undefined).map(feld => [feld, req.body[feld]]);
  if (changes.some(([, wert]) => !Number.isInteger(wert) || wert < min || wert > max)) {
    return res.status(400).json({ error: `Schriftgrößen müssen zwischen ${min} und ${max} Prozent liegen.` });
  }
  changes.forEach(([feld, wert]) => db.setSetting(`moderationSchrift.${feld}`, String(wert)));
  const schrift = getModerationSchrift();
  io.emit('moderationSchriftGeaendert', schrift);
  res.json(schrift);
});

app.post('/api/auth/change-password', async (req, res) => {
  if (!req.session.authenticated) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }

  const { currentPassword, newPassword } = req.body || {};

  if (typeof currentPassword !== 'string' || !currentPassword
    || typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Ungültige Passwort-Daten (mindestens ${MIN_PASSWORD_LENGTH} Zeichen erforderlich)` });
  }

  const storedHash = db.getPasswordHash();
  const isValid = await bcrypt.compare(currentPassword, storedHash);

  if (!isValid) {
    return res.status(401).json({ error: 'Aktuelles Passwort ist falsch' });
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  db.setPasswordHash(newHash);
  // Alle anderen Geräte abmelden, falls das alte Passwort in falsche Hände geraten ist.
  db.deleteOtherSessions(req.sessionID);

  res.json({ success: true });
});

// Ohne Login nur, was die öffentlichen Ansichten anzeigen. Namen von Mitwirkenden,
// Moderationstexte, Notizen und Pinnwände bleiben hinter dem Login.
const toVisibleProgrammpunkt = (req, p) => {
  const authenticated = !!req.session?.authenticated;
  return {
    id: p.id,
    name: p.name,
    typ: p.typ,
    einzugCD: !!p.einzugCD,
    auszugCD: !!p.auszugCD,
    trainer: (authenticated && p.trainer) || '',
    betreuer: (authenticated && p.betreuer) || '',
    namensliste: authenticated && Array.isArray(p.namensliste) ? p.namensliste : [],
    anmoderation: authenticated ? p.anmoderation : '',
    abmoderation: authenticated ? p.abmoderation : '',
    notizen: authenticated ? p.notizen : '',
    dauer: p.dauer || 0,
    pinboardNotes: authenticated && Array.isArray(p.pinboardNotes) ? p.pinboardNotes : [],
    angaben: authenticated && p.angaben ? p.angaben : {},
    buehne: p.buehne,
    erstellt: p.erstellt,
    nummer: p.nummer
  };
};

// API Routes
app.get('/api/typen', (req, res) => {
  res.json(Object.values(TYPEN));
});

app.get('/api/sitzungen', (req, res) => {
  const list = db.getSitzungen();
  const sanitized = list.map(s => ({
    ...s,
    programmpunkte: (s.programmpunkte || []).map(p => toVisibleProgrammpunkt(req, p))
  }));
  res.json(sanitized);
});

app.post('/api/sitzung', (req, res) => {
  const { name, programmpunkte } = req.body;
  const created = db.createSitzung(name, programmpunkte || []);
  res.json(created);
});

app.patch('/api/sitzung/:id', (req, res) => {
  const { name } = req.body;
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Name ist erforderlich' });
  }
  const ok = db.updateSitzungName(req.params.id, name.trim());
  if (!ok) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
  res.json({ success: true, name: name.trim() });
});

app.get('/api/sitzung/:id', (req, res) => {
  // Moderation, Technik usw. fragen mit ?intern=1. Ist die Anmeldung weg, sollen sie
  // den Login zeigen und nicht mit den gekürzten Daten weiterarbeiten.
  if (req.query.intern && !req.session?.authenticated) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }
  const sitzung = db.getSitzungById(req.params.id);
  if (sitzung) {
    const sanitized = {
      ...sitzung,
      programmpunkte: (sitzung.programmpunkte || []).map(p => toVisibleProgrammpunkt(req, p))
    };
    res.json(sanitized);
  } else {
    res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
});

app.post('/api/sitzung/:id/programmpunkt', (req, res) => {
  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }

  const insertAfter = req.body.insertAfter;
  const created = db.addProgrammpunkt(req.params.id, req.body, insertAfter);
  const mapped = {
    id: created.id,
    name: created.name,
    typ: created.typ,
    einzugCD: !!created.einzugCD,
    auszugCD: !!created.auszugCD,
    trainer: created.trainer || '',
    betreuer: created.betreuer || '',
    namensliste: created.namensliste ? JSON.parse(created.namensliste) : [],
    anmoderation: created.anmoderation,
    abmoderation: created.abmoderation,
    notizen: created.notizen,
    dauer: created.dauer || 0,
    pinboardNotes: created.pinboardNotes ? JSON.parse(created.pinboardNotes) : [],
    buehne: created.buehne,
    erstellt: created.erstellt,
    nummer: created.nummer
  };
  // An alle Verbindungen (auch ohne Login) geht nur, was sich geändert hat, nicht der Inhalt.
  // Die Ansichten laden danach selbst neu.
  io.emit('programmpunktHinzugefuegt', { sitzungId: req.params.id, programmpunkt: { id: mapped.id } });
  res.json(mapped);
});

app.put('/api/sitzung/:id/programmpunkt/:punktId', (req, res) => {
  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
  const updates = { ...req.body };
  delete updates.pinboardSeenIds;
  if (Array.isArray(updates.pinboardNotes)) {
    const existingPunkt = getProgrammpunktIdMap(sitzung).get(req.params.punktId);
    updates.pinboardNotes = keepUnseenNotes(existingPunkt?.pinboardNotes || [], updates.pinboardNotes, req.body.pinboardSeenIds);
  }
  const updated = db.updateProgrammpunkt(req.params.id, req.params.punktId, updates);
  if (!updated) {
    return res.status(404).json({ error: 'Programmpunkt nicht gefunden' });
  }
  const mapped = {
    id: updated.id,
    name: updated.name,
    typ: updated.typ,
    einzugCD: !!updated.einzugCD,
    auszugCD: !!updated.auszugCD,
    trainer: updated.trainer || '',
    betreuer: updated.betreuer || '',
    namensliste: updated.namensliste ? JSON.parse(updated.namensliste) : [],
    anmoderation: updated.anmoderation,
    abmoderation: updated.abmoderation,
    notizen: updated.notizen,
    dauer: updated.dauer || 0,
    pinboardNotes: updated.pinboardNotes ? JSON.parse(updated.pinboardNotes) : [],
    angaben: updated.angaben ? JSON.parse(updated.angaben) : {},
    buehne: updated.buehne,
    erstellt: updated.erstellt,
    nummer: updated.nummer
  };
  io.emit('programmpunktAktualisiert', { 
    sitzungId: req.params.id, 
    programmpunkt: { id: mapped.id }
  });
  res.json(mapped);
});

app.delete('/api/sitzung/:id/programmpunkt/:punktId', (req, res) => {
  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
  const ok = db.deleteProgrammpunkt(req.params.id, req.params.punktId);
  if (!ok) {
    return res.status(404).json({ error: 'Programmpunkt nicht gefunden' });
  }
  io.emit('programmpunktGeloescht', { 
    sitzungId: req.params.id, 
    programmpunktId: req.params.punktId 
  });
  res.json({ success: true });
});

app.put('/api/sitzung/:id/programmpunkte/reorder', (req, res) => {
  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
  const { programmpunkte } = req.body;
  if (!Array.isArray(programmpunkte)) {
    return res.status(400).json({ error: 'Programmpunkte müssen ein Array sein' });
  }
  db.reorderProgrammpunkte(req.params.id, programmpunkte);
  io.emit('programmpunkteReordert', { sitzungId: req.params.id });
  res.json({ success: true });
});

app.post('/api/sitzung/:id/aktiv', (req, res) => {
  db.setAktiveSitzung(req.params.id);
  io.emit('aktiveSitzungGeaendert', { sitzungId: req.params.id });
  res.json({ success: true, aktiveSitzung: req.params.id });
});

app.get('/api/sitzung/:id/aktiv', (req, res) => {
  const aktiveSitzung = db.getAktiveSitzung();
  res.json({ aktiveSitzung });
});

// Neue Route: aktive Sitzung abrufen (ohne ID)
app.get('/api/aktive-sitzung', (req, res) => {
  const aktiveSitzung = db.getAktiveSitzung();
  res.json({ aktiveSitzung });
});

app.delete('/api/sitzung/:id', (req, res) => {
  const zielId = req.params.id;
  const warAktiv = db.getAktiveSitzung() === zielId;
  const ok = db.deleteSitzung(zielId);
  if (!ok) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
  const sitzungMediaDir = getAbsoluteMediaPath(path.join('audio', zielId));
  if (isPathInsideMediaRoot(sitzungMediaDir) && fs.existsSync(sitzungMediaDir)) {
    fs.rmSync(sitzungMediaDir, { recursive: true, force: true });
  }
  if (warAktiv) {
    io.emit('aktiveSitzungGeaendert', { sitzungId: null });
  }
  res.json({ success: true });
});

// Vor dem Speichern prüfen, ob es den Programmpunkt gibt. Die IDs werden Teil des Dateipfads.
const requireProgrammpunkt = (req, res, next) => {
  if (!getProgrammpunktIdMap(db.getSitzungById(req.params.id)).has(req.params.punktId)) {
    return res.status(404).json({ error: 'Programmpunkt nicht gefunden' });
  }
  next();
};

app.post('/api/sitzung/:id/programmpunkt/:punktId/pinboard-audio', requireProgrammpunkt, requireFreeDisk, audioUpload.single('audio'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Keine Audio-Datei hochgeladen' });
  }

  const audioStoragePath = toPosixPath(path.join('audio', req.params.id, req.params.punktId, req.file.filename));

  res.json({
    success: true,
    audioStoragePath,
    audioUrl: `/media/${audioStoragePath}`,
    audioName: decodeUploadFileName(req.file.originalname),
    audioMimeType: req.file.mimetype,
    audioSize: req.file.size
  });
});

app.delete('/api/sitzung/:id/programmpunkt/:punktId/pinboard-audio', (req, res) => {
  const { audioStoragePath } = req.body || {};
  if (!audioStoragePath || typeof audioStoragePath !== 'string') {
    return res.status(400).json({ error: 'audioStoragePath fehlt' });
  }

  const normalized = toPosixPath(audioStoragePath);
  const expectedPrefix = toPosixPath(path.join('audio', req.params.id, req.params.punktId));
  if (!normalized.startsWith(`${expectedPrefix}/`) && normalized !== expectedPrefix) {
    return res.status(400).json({ error: 'Ungültiger Audio-Pfad' });
  }

  const absolutePath = getAbsoluteMediaPath(normalized);
  if (!isPathInsideMediaRoot(absolutePath)) {
    return res.status(400).json({ error: 'Ungültiger Audio-Pfad' });
  }

  if (fs.existsSync(absolutePath)) {
    fs.unlinkSync(absolutePath);
  }

  res.json({ success: true });
});

// Links für Mitwirkende verwalten (nur mit Admin-Login)
app.get('/api/sitzung/:id/pinnwand-links', requireAuth, (req, res) => {
  res.json(db.getPinnwandLinksForSitzung(req.params.id).map(toPublicPinnwandLink));
});

app.get('/api/sitzung/:id/programmpunkt/:punktId/pinnwand-link', requireAuth, (req, res) => {
  res.json({ link: toPublicPinnwandLink(db.getPinnwandLinkForProgrammpunkt(req.params.id, req.params.punktId)) });
});

app.post('/api/sitzung/:id/programmpunkt/:punktId/pinnwand-link', requireAuth, (req, res) => {
  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung || !getProgrammpunktIdMap(sitzung).has(req.params.punktId)) {
    return res.status(404).json({ error: 'Programmpunkt nicht gefunden' });
  }
  const link = db.setPinnwandLink(req.params.id, req.params.punktId, createPinnwandToken());
  res.json({ link: toPublicPinnwandLink(link) });
});

app.delete('/api/sitzung/:id/programmpunkt/:punktId/pinnwand-link', requireAuth, (req, res) => {
  db.deletePinnwandLink(req.params.id, req.params.punktId);
  res.json({ success: true });
});

// Pinnwand über einen Mitwirkenden-Link (ohne Login)
const toGastPinnwand = (sitzung, punkt) => ({
  sitzungName: sitzung.name,
  programmpunkt: {
    id: punkt.id,
    name: punkt.name,
    typ: punkt.typ,
    nummer: punkt.nummer,
    trainer: punkt.trainer || '',
    betreuer: punkt.betreuer || '',
    namensliste: Array.isArray(punkt.namensliste) ? punkt.namensliste : [],
    einzugCD: !!punkt.einzugCD,
    auszugCD: !!punkt.auszugCD,
    angaben: punkt.angaben && typeof punkt.angaben === 'object' ? punkt.angaben : {},
    pinboardNotes: Array.isArray(punkt.pinboardNotes) ? punkt.pinboardNotes : []
  }
});

const limitLinkWrites = (req, res, next) => {
  const key = req.pinnwandLink.token;
  if (linkWriteLimiter.isBlocked(key)) {
    res.set('Retry-After', String(linkWriteLimiter.retryAfter(key)));
    return res.status(429).json({ error: 'Zu viele Änderungen auf einmal. Bitte kurz warten.' });
  }
  linkWriteLimiter.hit(key);
  next();
};

const cleanName = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 100) : '');

// Zettel „Ton und Licht“ auf der Pinnwand aus den Angaben der Gruppe pflegen,
// damit die Technik alles an einem Ort sieht.
const buildAngabenNote = (angaben, existingNote) => {
  const zeilen = [];
  if (angaben.mikrofon) zeilen.push(`Mikrofon: ${ANGABEN_TEXTE.mikrofon[angaben.mikrofon]}`);
  if (angaben.licht) zeilen.push(`Licht: ${ANGABEN_TEXTE.licht[angaben.licht]}`);
  if (angaben.sonstiges) zeilen.push(`Sonstiges: ${angaben.sonstiges}`);
  if (!zeilen.length) return null;
  const now = new Date().toISOString();
  return {
    x: 20, y: 20, width: 260, height: 170, zIndex: 1,
    ...(existingNote || {}),
    id: ANGABEN_NOTE_ID,
    type: 'text',
    vonGruppe: true,
    title: 'Ton und Licht',
    text: zeilen.join('\n'),
    color: '#caffbf',
    createdAt: existingNote?.createdAt || now,
    updatedAt: now
  };
};

app.put('/api/pinnwand/:token/angaben', resolvePinnwandLink, limitLinkWrites, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const link = req.pinnwandLink;
  const punkt = req.pinnwandProgrammpunkt;
  const updates = {};
  const angaben = { ...(punkt.angaben && typeof punkt.angaben === 'object' ? punkt.angaben : {}) };

  if (body.trainer !== undefined) updates.trainer = cleanName(body.trainer);
  if (body.betreuer !== undefined) updates.betreuer = cleanName(body.betreuer);
  if (body.namensliste !== undefined) {
    if (!Array.isArray(body.namensliste)) return res.status(400).json({ error: 'Ungültige Namensliste' });
    updates.namensliste = body.namensliste.map(cleanName).filter(Boolean).slice(0, 100);
  }
  for (const [feld, erlaubt] of Object.entries(ANGABEN_OPTIONEN)) {
    if (body[feld] === undefined) continue;
    if (body[feld] === null || body[feld] === '') delete angaben[feld];
    else if (erlaubt.includes(body[feld])) angaben[feld] = body[feld];
    else return res.status(400).json({ error: `Ungültige Angabe: ${feld}` });
  }
  if (body.sonstiges !== undefined) {
    const text = limitText(body.sonstiges, 1000).trim();
    if (text) angaben.sonstiges = text; else delete angaben.sonstiges;
  }
  if (body.abgeschlossen === true) angaben.abgeschlossen = true;
  angaben.geaendert = new Date().toISOString();
  updates.angaben = angaben;

  // Einzug/Auszug: bestehende Felder (CD oder Kapelle) weiter füllen, damit
  // Moderation, Technik, Druck und SPOCK2 wie gewohnt funktionieren.
  if (body.einzug === 'cd' || body.einzug === 'kapelle') updates.einzugCD = body.einzug === 'cd';
  if (body.auszug === 'cd' || body.auszug === 'kapelle') updates.auszugCD = body.auszug === 'cd';

  if (['mikrofon', 'licht', 'sonstiges'].some(feld => body[feld] !== undefined)) {
    const notes = Array.isArray(punkt.pinboardNotes) ? punkt.pinboardNotes : [];
    const existingNote = notes.find(n => n?.id === ANGABEN_NOTE_ID);
    const note = buildAngabenNote(angaben, existingNote);
    const rest = notes.filter(n => n?.id !== ANGABEN_NOTE_ID);
    updates.pinboardNotes = note ? [...rest, note] : rest;
  }

  db.updateProgrammpunkt(link.sitzungId, link.programmpunktId, updates);
  io.emit('programmpunktAktualisiert', {
    sitzungId: link.sitzungId,
    programmpunkt: { id: link.programmpunktId }
  });
  const sitzung = db.getSitzungById(link.sitzungId);
  const refreshed = sitzung?.programmpunkte?.find(p => p.id === link.programmpunktId);
  res.json(toGastPinnwand(sitzung, refreshed));
});

app.get('/api/pinnwand/:token', resolvePinnwandLink, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(toGastPinnwand(req.pinnwandSitzung, req.pinnwandProgrammpunkt));
});

app.put('/api/pinnwand/:token/notes', resolvePinnwandLink, limitLinkWrites, (req, res) => {
  const { pinboardNotes, pinboardSeenIds } = req.body || {};
  if (!Array.isArray(pinboardNotes)) {
    return res.status(400).json({ error: 'Zettel fehlen' });
  }
  const link = req.pinnwandLink;
  const existing = Array.isArray(req.pinnwandProgrammpunkt.pinboardNotes) ? req.pinnwandProgrammpunkt.pinboardNotes : [];
  const existingById = new Map(existing.filter(Boolean).map(n => [n.id, n]));

  const usedIds = new Set();
  const sanitized = [];
  for (const raw of pinboardNotes) {
    if (sanitized.length >= LINK_MAX_NOTES) break;
    if (!raw || usedIds.has(raw.id)) continue;
    const note = sanitizeLinkNote(raw, existingById.get(raw.id), link);
    if (note) {
      usedIds.add(note.id);
      sanitized.push(note);
    }
  }
  const nextNotes = keepUnseenNotes(existing, sanitized, pinboardSeenIds);
  // Auch zusammen mit den behaltenen Zetteln gilt die Grenze, sonst wächst die Pinnwand
  // mit jeder Anfrage weiter. Weniger werden darf es immer.
  if (nextNotes.length > LINK_MAX_NOTES && nextNotes.length > existing.length) {
    return res.status(400).json({ error: `Auf die Pinnwand passen höchstens ${LINK_MAX_NOTES} Zettel.` });
  }

  // Audio-Dateien gelöschter Zettel mit entfernen (nur aus diesem Programmpunkt).
  const keptAudio = new Set(nextNotes.map(n => n?.audioStoragePath).filter(Boolean));
  existing
    .filter(n => n?.type === 'audio' && n.audioStoragePath && !keptAudio.has(n.audioStoragePath))
    .map(n => toPosixPath(n.audioStoragePath))
    .filter(storagePath => storagePath.startsWith(getPunktAudioPrefix(link)))
    .forEach(deleteMediaFile);

  db.updateProgrammpunkt(link.sitzungId, link.programmpunktId, { pinboardNotes: nextNotes });
  io.emit('programmpunktAktualisiert', {
    sitzungId: link.sitzungId,
    programmpunkt: { id: link.programmpunktId }
  });
  res.json({ success: true, pinboardNotes: nextNotes });
});

// Laufende Uploads pro Link mitzählen, sonst umgehen viele gleichzeitige die Grenze.
const activeLinkUploads = new Map();

const limitLinkAudioFiles = (req, res, next) => {
  const { token, sitzungId, programmpunktId } = req.pinnwandLink;
  const dir = getAbsoluteMediaPath(path.join('audio', sitzungId, programmpunktId));
  const count = fs.existsSync(dir) ? fs.readdirSync(dir).length : 0;
  const active = activeLinkUploads.get(token) || 0;
  if (count + active >= LINK_MAX_AUDIO_FILES) {
    return res.status(429).json({ error: 'Es wurden schon zu viele Audio-Dateien hochgeladen. Bitte melde dich bei der Technik.' });
  }
  activeLinkUploads.set(token, active + 1);
  res.once('close', () => {
    const remaining = (activeLinkUploads.get(token) || 1) - 1;
    if (remaining > 0) activeLinkUploads.set(token, remaining);
    else activeLinkUploads.delete(token);
  });
  next();
};

app.post('/api/pinnwand/:token/audio', resolvePinnwandLink, requireFreeDisk, limitLinkAudioFiles, audioUpload.single('audio'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Keine Audio-Datei hochgeladen' });
  }
  const link = req.pinnwandLink;
  const audioStoragePath = toPosixPath(path.join('audio', link.sitzungId, link.programmpunktId, req.file.filename));
  res.json({
    success: true,
    audioStoragePath,
    audioUrl: `/media/${audioStoragePath}`,
    audioName: decodeUploadFileName(req.file.originalname),
    audioMimeType: req.file.mimetype,
    audioSize: req.file.size
  });
});

app.get('/api/sitzung/:id/export', (req, res) => {
  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }

  const exportPayload = JSON.parse(JSON.stringify(sitzung));
  const zip = new AdmZip();

  (exportPayload.programmpunkte || []).forEach((punkt) => {
    punkt.pinboardNotes = (punkt.pinboardNotes || []).map((note) => {
      if (note?.type !== 'audio') return note;

      const storagePath = getAudioStoragePathFromNote(note);
      if (!storagePath) return note;

      const absoluteSource = getAbsoluteMediaPath(storagePath);
      if (!isPathInsideMediaRoot(absoluteSource) || !fs.existsSync(absoluteSource)) {
        return note;
      }

      const zipPath = toPosixPath(path.join('media', storagePath));
      zip.addFile(zipPath, fs.readFileSync(absoluteSource));

      return {
        ...note,
        audioStoragePath: storagePath,
        audioUrl: `/media/${storagePath}`
      };
    });
  });

  zip.addFile('sitzung.json', Buffer.from(JSON.stringify(exportPayload, null, 2), 'utf8'));
  const zipBuffer = zip.toBuffer();

  const fileName = `sitzung_${(sitzung.name || 'export').replace(/[^a-zA-Z0-9-_]/g, '_')}_${new Date().toISOString().split('T')[0]}.zip`;
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(zipBuffer);
});


// Notfall-Export: menschenlesbares ZIP (ein Ordner pro Programmpunkt mit Audio + Pinnwand-Texten),
// gedacht als Rückfallebene, falls die Anwendung während der Sitzung ausfällt.
const toSafeFileName = (value = '', fallback = 'Unbenannt') => {
  const cleaned = String(value)
    .normalize('NFC')
    .replace(/\s*:\s*/g, ' - ')
    .replace(/[/\\]/g, '-')
    .replace(/[<>"|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
    .trim();
  if (!cleaned) return fallback;
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(cleaned) ? `_${cleaned}` : cleaned;
};

const makeUniqueName = (usedNames, name) => {
  const ext = path.extname(name);
  const base = ext ? name.slice(0, -ext.length) : name;
  let candidate = name;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base} (${counter})${ext}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
};

const formatDauer = (sekunden) => {
  const total = Number(sekunden) || 0;
  if (total <= 0) return '';
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, '0')} min`;
};

app.get('/api/sitzung/:id/notfall-export', (req, res) => {
  if (!req.session.authenticated) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }

  const sitzung = db.getSitzungById(req.params.id);
  if (!sitzung) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }

  const punkte = [...(sitzung.programmpunkte || [])].sort((a, b) => (a.nummer || 0) - (b.nummer || 0));
  const padWidth = Math.max(2, String(punkte.reduce((max, p) => Math.max(max, p.nummer || 0), punkte.length)).length);
  const zip = new AdmZip();
  const usedFolderNames = new Set();
  const uebersicht = [];
  const fehlendeAudios = [];

  punkte.forEach((punkt, index) => {
    const nummer = String(punkt.nummer || index + 1).padStart(padWidth, '0');
    const folderName = makeUniqueName(usedFolderNames, `${nummer} ${toSafeFileName(punkt.name, 'Programmpunkt')}`);
    const notes = Array.isArray(punkt.pinboardNotes) ? punkt.pinboardNotes : [];
    const usedFileNames = new Set(['pinnwand.txt']);
    const textBlocks = [];
    const audioZeilen = [];

    notes.forEach((note) => {
      if (note?.type === 'audio') {
        const storagePath = getAudioStoragePathFromNote(note);
        const absoluteSource = storagePath ? getAbsoluteMediaPath(storagePath) : null;
        const titel = (note.title || note.audioName || 'Audio').trim();
        if (!absoluteSource || !isPathInsideMediaRoot(absoluteSource) || !fs.existsSync(absoluteSource)) {
          fehlendeAudios.push(`${folderName}: ${titel}`);
          audioZeilen.push(`- ${titel} (Datei fehlt auf dem Server!)`);
          return;
        }
        const ext = path.extname(note.audioName || '') || path.extname(absoluteSource);
        const baseName = toSafeFileName(path.basename(note.audioName || titel, path.extname(note.audioName || '')), 'Audio');
        const fileName = makeUniqueName(usedFileNames, `${baseName}${ext}`);
        zip.addFile(`${folderName}/${fileName}`, fs.readFileSync(absoluteSource));
        audioZeilen.push(titel && titel !== note.audioName ? `- ${titel}  ->  ${fileName}` : `- ${fileName}`);
        return;
      }

      const titel = (note?.title || '').trim();
      const text = (note?.text || '').trim();
      if (!titel && !text) return;
      textBlocks.push([titel ? `### ${titel}` : '### (ohne Titel)', text].filter(Boolean).join('\n'));
    });

    const kopf = [
      `${nummer} ${punkt.name || ''}`.trim(),
      `Typ: ${punkt.typ || '-'}${formatDauer(punkt.dauer) ? ` | Dauer: ${formatDauer(punkt.dauer)}` : ''}`,
      ''
    ];
    const pinnwand = [
      ...kopf,
      '== Pinnwand-Notizen ==',
      '',
      textBlocks.length ? textBlocks.join('\n\n') : '(keine Notizen)',
      '',
      '== Audiodateien ==',
      '',
      audioZeilen.length ? audioZeilen.join('\n') : '(keine)',
      ''
    ].join('\n').replace(/\r?\n/g, '\r\n');

    zip.addFile(`${folderName}/Pinnwand.txt`, Buffer.from(`\uFEFF${pinnwand}`, 'utf8'));
    uebersicht.push(`${folderName}${audioZeilen.length ? `  [${audioZeilen.length} Audio]` : ''}${textBlocks.length ? `  [${textBlocks.length} Notiz${textBlocks.length === 1 ? '' : 'en'}]` : ''}`);
  });

  const programm = [
    `Notfall-Export: ${sitzung.name || 'Sitzung'}`,
    `Erstellt: ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}`,
    '',
    'Programmablauf:',
    '',
    ...(uebersicht.length ? uebersicht : ['(keine Programmpunkte)']),
    ...(fehlendeAudios.length ? ['', 'ACHTUNG, diese Audiodateien fehlen auf dem Server:', ...fehlendeAudios.map((z) => `- ${z}`)] : []),
    ''
  ].join('\r\n');
  zip.addFile('Programm.txt', Buffer.from(`\uFEFF${programm}`, 'utf8'));

  const zipBuffer = zip.toBuffer();
  const datum = new Date().toISOString().split('T')[0];
  const fileName = `Notfall_${toSafeFileName(sitzung.name, 'Sitzung')}_${datum}.zip`;
  const asciiFallback = fileName.normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '_');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(zipBuffer);
});
app.post('/api/sitzung/import-zip', requireFreeDisk, zipUpload.single('archive'), (req, res) => {
  if (!req.file?.buffer) {
    return res.status(400).json({ error: 'Keine ZIP-Datei hochgeladen' });
  }

  let zip;
  try {
    zip = new AdmZip(req.file.buffer);
  } catch {
    return res.status(400).json({ error: 'Ungültige ZIP-Datei' });
  }

  const entries = zip.getEntries();
  const sitzungEntry = entries.find((entry) => !entry.isDirectory && entry.entryName.endsWith('sitzung.json'));
  if (!sitzungEntry) {
    return res.status(400).json({ error: 'sitzung.json fehlt in der ZIP-Datei' });
  }

  let sitzungData;
  try {
    sitzungData = JSON.parse(sitzungEntry.getData().toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'sitzung.json ist ungültig' });
  }

  if (!sitzungData?.name || !Array.isArray(sitzungData.programmpunkte)) {
    return res.status(400).json({ error: 'Ungültige Sitzungsstruktur in sitzung.json' });
  }

  const preparedProgrammpunkte = sitzungData.programmpunkte.map((punkt) => ({
    ...punkt,
    pinboardNotes: Array.isArray(punkt.pinboardNotes) ? punkt.pinboardNotes : []
  }));

  const createdSitzung = db.createSitzung(`${sitzungData.name} (Importiert)`, preparedProgrammpunkte);
  const createdPunkte = createdSitzung?.programmpunkte || [];

  createdPunkte.forEach((createdPunkt, index) => {
    const importedPunkt = preparedProgrammpunkte[index] || {};
    const importedNotes = Array.isArray(importedPunkt.pinboardNotes) ? importedPunkt.pinboardNotes : [];

    const mappedNotes = importedNotes.map((note) => {
      if (note?.type !== 'audio') {
        return { ...note, type: 'text' };
      }

      const oldStoragePath = getAudioStoragePathFromNote(note);
      const zipCandidates = [
        oldStoragePath ? toPosixPath(path.join('media', oldStoragePath)) : null,
        oldStoragePath || null
      ].filter(Boolean);

      const audioEntry = zipCandidates
        .map((candidate) => entries.find((entry) => !entry.isDirectory && toPosixPath(entry.entryName) === candidate))
        .find(Boolean);

      if (!audioEntry) {
        return {
          ...note,
          type: 'audio'
        };
      }

      const extFromEntry = path.extname(audioEntry.entryName || '');
      const extFromName = path.extname(note.audioName || '');
      const importedExt = (extFromEntry || extFromName || '').toLowerCase();
      const ext = AUDIO_EXTENSIONS.has(importedExt) ? importedExt : '';
      const newFileName = `${randomUUID()}${ext}`;
      const newStoragePath = toPosixPath(path.join('audio', createdSitzung.id, createdPunkt.id, newFileName));
      const absoluteTarget = getAbsoluteMediaPath(newStoragePath);
      fs.mkdirSync(path.dirname(absoluteTarget), { recursive: true });
      fs.writeFileSync(absoluteTarget, audioEntry.getData());

      return {
        ...note,
        type: 'audio',
        audioStoragePath: newStoragePath,
        audioUrl: `/media/${newStoragePath}`,
        audioSrc: undefined
      };
    });

    db.updateProgrammpunkt(createdSitzung.id, createdPunkt.id, {
      pinboardNotes: mappedNotes
    });
  });

  const refreshed = db.getSitzungById(createdSitzung.id);
  res.json({ success: true, sitzung: refreshed });
});

// Zettel-System API
app.get('/api/sitzung/:id/zettel', requireHelfer, (req, res) => {
  const zettelListe = db.getZettelList(req.params.id);
  res.json(zettelListe);
});

const ZETTEL_MAX_LENGTH = 2000;
const ZETTEL_TYPES = new Set(['anModeration', 'anTechnik', 'anKulissen', 'anKueche', 'anAlle']);
const ZETTEL_PRIORITIES = new Set(['normal', 'wichtig', 'dringend']);

app.post('/api/sitzung/:id/zettel', requireHelfer, limitZettel, (req, res) => {
  const { text, type, priority, sender } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Text ist erforderlich' });
  }
  if (text.length > ZETTEL_MAX_LENGTH) {
    return res.status(400).json({ error: `Der Text ist zu lang (höchstens ${ZETTEL_MAX_LENGTH} Zeichen).` });
  }
  if (!db.getSitzungById(req.params.id)) {
    return res.status(404).json({ error: 'Sitzung nicht gefunden' });
  }
  const neuerZettel = db.addZettel(req.params.id, {
    text,
    type: ZETTEL_TYPES.has(type) ? type : 'anAlle',
    priority: ZETTEL_PRIORITIES.has(priority) ? priority : 'normal',
    sender: limitText(sender, 40)
  });
  io.to(req.params.id).emit('zettelHinzugefuegt', {
    ...neuerZettel,
    geschlossen: !!neuerZettel.geschlossen
  });
  res.json({
    ...neuerZettel,
    geschlossen: !!neuerZettel.geschlossen
  });
});

app.delete('/api/sitzung/:id/zettel/:zettelId', requireHelfer, limitZettel, (req, res) => {
  const ok = db.closeZettel(req.params.id, req.params.zettelId);
  if (!ok) {
    return res.status(404).json({ error: 'Zettel nicht gefunden' });
  }
  io.to(req.params.id).emit('zettelGeschlossen', { 
    zettelId: req.params.zettelId,
    sitzungId: req.params.id 
  });
  res.json({ success: true });
});

// Letzter Timer-Stand. Wer später dazukommt oder kurz offline war, fragt ihn beim
// Verbinden ab. In der Datenbank, damit er auch einen Server-Neustart übersteht.
let timerState = null;
try {
  timerState = JSON.parse(db.getSetting('timerState') || 'null');
} catch {
  timerState = null;
}
const setTimerState = (state) => {
  timerState = state;
  db.setSetting('timerState', JSON.stringify(state));
};

const toTimerUpdate = () => {
  if (!timerState) return { type: 'timerStop' };
  const elapsed = Math.floor((Date.now() - timerState.startedAt) / 1000);
  return {
    type: 'timerStart',
    duration: timerState.duration,
    programmpunkt: timerState.programmpunkt,
    remainingTime: Math.max(0, timerState.duration - elapsed)
  };
};

// Socket.IO Event Handler
io.on('connection', (socket) => {
  socket.on('timerAbfragen', () => socket.emit('timerUpdate', toTimerUpdate()));

  // Verbindungstest der Clients, siehe keepSocketAlive.js
  socket.on('lebenszeichen', (ack) => {
    if (typeof ack === 'function') ack();
  });

  console.log('Neuer Client verbunden:', socket.id);

  const isSitzungId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 64;

  socket.on('joinSitzung', (sitzungId) => {
    // Im Raum laufen die Zettel, daher nur mit Helfer-PIN oder Admin-Login.
    if (!hasHelferAccess(socket.request)) return;
    // Jede Verbindung ist zusätzlich in ihrem eigenen Raum, daher die Grenze.
    if (!isSitzungId(sitzungId) || socket.rooms.size > 20) return;
    socket.join(sitzungId);
    console.log(`Client ${socket.id} ist Sitzung ${sitzungId} beigetreten`);
  });

  socket.on('leaveSitzung', (sitzungId) => {
    if (!isSitzungId(sitzungId)) return;
    socket.leave(sitzungId);
    console.log(`Client ${socket.id} hat Sitzung ${sitzungId} verlassen`);
  });

  socket.on('disconnect', () => {
    console.log('Client getrennt:', socket.id);
  });

  // Timer-Events
  // Den Timer steuert nur die Moderation, also nur mit Admin-Login.
  // Die Sitzung wird pro Ereignis neu geladen, damit ein Logout sofort greift.
  const whenAdmin = (handler) => (...args) => {
    const sess = socket.request.session;
    if (!sess?.authenticated) return;
    sess.reload((err) => {
      if (!err && sess.authenticated) handler(...args);
    });
  };

  socket.on('timerStart', whenAdmin((payload) => {
    const { duration, programmpunkt, remainingTime } = payload || {};
    const total = Math.max(0, Number(duration) || 0);
    const remaining = Math.min(total, Math.max(0, Number(remainingTime ?? total) || 0));
    setTimerState({
      duration: total,
      startedAt: Date.now() - (total - remaining) * 1000,
      // Geht auch an Ansichten ohne Login, daher ohne Namen und Texte.
      programmpunkt: programmpunkt ? {
        id: programmpunkt.id,
        nummer: programmpunkt.nummer,
        name: programmpunkt.name,
        typ: programmpunkt.typ,
        dauer: programmpunkt.dauer
      } : null
    });
    socket.broadcast.emit('timerUpdate', toTimerUpdate());
  }));

  socket.on('timerStop', whenAdmin(() => {
    setTimerState(null);
    socket.broadcast.emit('timerUpdate', {
      type: 'timerStop'
    });
  }));
});

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Datei ist zu groß' });
    }
    return res.status(400).json({ error: error.message || 'Upload-Fehler' });
  }

  if (error) {
    const status = error.status || error.statusCode;
    if (status >= 400 && status < 500) {
      return res.status(status).json({ error: status === 413 ? 'Die Anfrage ist zu groß' : error.message });
    }
    // Interne Details nur ins Log, nicht an den Aufrufer.
    console.error('API-Fehler:', error);
    return res.status(500).json({ error: 'Interner Fehler' });
  }

  next();
});

// Serve React App (nur im Produktionsmodus)
if (buildExists) {
  app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'client/build', 'index.html'));
  });
}

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server läuft auf Port ${PORT}`);
}); 