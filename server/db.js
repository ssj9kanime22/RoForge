import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), 'data');

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const DB_FILE = path.join(DATA_DIR, 'db.json');

const EMPTY = {
  users: [],
  sessions: [],
  projects: [],
  conversations: [],
  assets: [],
  skills: [],
  generations: [],
  bridgeTokens: [],
  studioCalls: [],
  instances: [],
  notifications: [],
};

function load() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...structuredClone(EMPTY), ...parsed };
  } catch {
    return structuredClone(EMPTY);
  }
}

let state = load();
let timer = null;

function writeNow() {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, DB_FILE);
}

export const db = {
  get data() {
    return state;
  },
  save() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        writeNow();
      } catch (err) {
        console.error('[db] save failed', err.message);
      }
    }, 120);
  },
  saveSync() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    try {
      writeNow();
    } catch (err) {
      console.error('[db] sync save failed', err.message);
    }
  },
  id(prefix) {
    return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
  },
  find(collection, predicate) {
    return state[collection].find(predicate);
  },
  filter(collection, predicate) {
    return state[collection].filter(predicate);
  },
  insert(collection, doc) {
    state[collection].push(doc);
    this.save();
    return doc;
  },
  remove(collection, predicate) {
    const before = state[collection].length;
    state[collection] = state[collection].filter((d) => !predicate(d));
    if (state[collection].length !== before) this.save();
    return before - state[collection].length;
  },
  persist() {
    this.save();
  },
};

process.on('exit', () => db.saveSync());
process.on('SIGTERM', () => {
  db.saveSync();
  process.exit(0);
});
process.on('SIGINT', () => {
  db.saveSync();
  process.exit(0);
});

/* ------------------------------------------------------------------ */
/* File storage helpers                                                */
/* ------------------------------------------------------------------ */

const EXT_BY_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'text/plain': '.txt',
  'application/json': '.json',
  'application/pdf': '.pdf',
};

export function extForMime(mime, fallback = '.bin') {
  return EXT_BY_MIME[String(mime || '').toLowerCase()] || fallback;
}

export function writeAssetFile(id, data, ext) {
  const filename = `${id}${ext.startsWith('.') ? ext : `.${ext}`}`;
  const full = path.join(UPLOAD_DIR, filename);
  fs.writeFileSync(full, data);
  return filename;
}

export function readAssetFile(filename) {
  const safe = path.basename(filename || '');
  if (!safe) return null;
  const full = path.join(UPLOAD_DIR, safe);
  if (!fs.existsSync(full)) return null;
  return full;
}

export function deleteAssetFile(filename) {
  const full = readAssetFile(filename);
  if (full) {
    try {
      fs.unlinkSync(full);
    } catch {
      /* ignore */
    }
  }
}

export function dataUrlToBuffer(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(dataUrl || ''));
  if (!match) return null;
  const mime = match[1] || 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const payload = match[3];
  const buffer = isBase64
    ? Buffer.from(payload, 'base64')
    : Buffer.from(decodeURIComponent(payload), 'utf8');
  return { mime, buffer };
}
