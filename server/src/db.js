import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS spaces (
  space_id TEXT PRIMARY KEY, zone TEXT NOT NULL, floor TEXT NOT NULL,
  type TEXT NOT NULL, distance_m INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  empno TEXT PRIMARY KEY, name TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, empno TEXT NOT NULL REFERENCES users(empno), expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  space_id TEXT NOT NULL REFERENCES spaces(space_id),
  date TEXT NOT NULL,
  start_hour INTEGER NOT NULL, end_hour INTEGER NOT NULL,
  empno TEXT NOT NULL REFERENCES users(empno),
  name TEXT NOT NULL, plate TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  created_at TEXT NOT NULL,
  CHECK (start_hour >= 0 AND end_hour <= 24 AND start_hour < end_hour)
);
CREATE INDEX IF NOT EXISTS idx_res_date ON reservations(date, status);
CREATE INDEX IF NOT EXISTS idx_res_emp ON reservations(empno, status);
-- 예약이 차지하는 1시간 칸. 같은 자리·날짜·시각은 한 번만 들어갈 수 있다(겹침 방지의 최종 보장).
CREATE TABLE IF NOT EXISTS reservation_slots (
  space_id TEXT NOT NULL, date TEXT NOT NULL, hour INTEGER NOT NULL,
  reservation_id INTEGER NOT NULL REFERENCES reservations(id),
  PRIMARY KEY (space_id, date, hour)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, empno TEXT NOT NULL, action TEXT NOT NULL,
  reservation_id INTEGER, space_id TEXT, date TEXT, start_hour INTEGER, end_hour INTEGER, detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_emp ON audit_log(empno, id);
`;

export function openDb(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA foreign_keys = ON');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  db.exec(SCHEMA);
  return db;
}

export function parseSpacesCsv(text) {
  const lines = text.replace(/^\ufeff/, '').trim().split(/\r?\n/);
  const head = lines.shift().split(',').map(s => s.trim());
  return lines.filter(Boolean).map(l => {
    const c = l.split(',');
    const o = Object.fromEntries(head.map((h, i) => [h, (c[i] ?? '').trim()]));
    return { ...o, distance_m: Number(o.distance_m) };
  });
}

export function seedSpaces(db, csvPath) {
  const rows = parseSpacesCsv(fs.readFileSync(csvPath, 'utf8'));
  const up = db.prepare(`INSERT INTO spaces(space_id,zone,floor,type,distance_m) VALUES(?,?,?,?,?)
    ON CONFLICT(space_id) DO UPDATE SET zone=excluded.zone, floor=excluded.floor, type=excluded.type, distance_m=excluded.distance_m`);
  db.exec('BEGIN');
  try { for (const r of rows) up.run(r.space_id, r.zone, r.floor, r.type, r.distance_m); db.exec('COMMIT'); }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  return rows.length;
}

export function audit(db, { empno, action, reservation_id = null, space_id = null, date = null, start_hour = null, end_hour = null, detail = null }) {
  db.prepare(`INSERT INTO audit_log(at,empno,action,reservation_id,space_id,date,start_hour,end_hour,detail) VALUES(?,?,?,?,?,?,?,?,?)`)
    .run(new Date().toISOString(), empno, action, reservation_id, space_id, date, start_hour, end_hour, detail);
}

export const isConstraintError = e => /constraint/i.test(String(e?.message));
