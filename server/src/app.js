import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { audit, isConstraintError } from './db.js';
import { bookableDays, buildPrompt, parseModelJson, resolve, isUserError } from './recommend.js';

const SESSION_MS = 7 * 24 * 3600 * 1000;
const EMPNO_RE = /^[A-Za-z0-9]{4,12}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const readCookie = (req, name) => {
  const m = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
};
const isInt = v => Number.isInteger(v);
const endOf = (r) => { const [y, m, d] = r.date.split('-').map(Number); return new Date(y, m - 1, d, r.end_hour); };

/**
 * @param {object} o
 * @param {import('node:sqlite').DatabaseSync} o.db
 * @param {{messages:{create:Function}}|null} [o.anthropic] 없으면 말로 예약 기능이 꺼진다
 */
export function createApp({ db, anthropic = null, model = 'claude-haiku-5-5', adminEmpnos = [], now = () => new Date(), staticDir = null }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  const calls = new Map(); // 사번 → 최근 호출 시각들(추천 호출 제한)

  /* ---------- 인증 ---------- */
  app.use((req, _res, next) => {
    const token = readCookie(req, 'sid');
    req.user = null;
    if (token) {
      const s = db.prepare('SELECT empno, expires_at FROM sessions WHERE token=?').get(token);
      if (s && s.expires_at > now().getTime()) req.user = { empno: s.empno, token };
    }
    next();
  });
  const needLogin = (req, res, next) => req.user ? next() : res.status(401).json({ error: '로그인이 필요해요.' });

  app.get('/api/config', (_req, res) => res.json({ aiEnabled: !!anthropic }));

  app.post('/api/login', (req, res) => {
    const empno = String(req.body?.empno ?? '').trim().toUpperCase();
    if (!EMPNO_RE.test(empno)) return res.status(400).json({ error: '사번은 영문·숫자 4~12자로 입력해 주세요.' });
    db.prepare('INSERT OR IGNORE INTO users(empno, created_at) VALUES(?,?)').run(empno, now().toISOString());
    const token = crypto.randomBytes(24).toString('hex');
    db.prepare('INSERT INTO sessions(token, empno, expires_at) VALUES(?,?,?)').run(token, empno, now().getTime() + SESSION_MS);
    audit(db, { empno, action: 'login' });
    res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`);
    res.json({ empno });
  });
  app.post('/api/logout', (req, res) => {
    if (req.user) db.prepare('DELETE FROM sessions WHERE token=?').run(req.user.token);
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ ok: true });
  });
  app.get('/api/me', (req, res) => req.user ? res.json({ empno: req.user.empno }) : res.status(401).json({ error: '로그인이 필요해요.' }));

  /* ---------- 자리·예약 조회 ---------- */
  app.get('/api/spaces', needLogin, (_req, res) =>
    res.json(db.prepare('SELECT * FROM spaces ORDER BY space_id').all()));

  // 타인의 이름·차량번호는 내려주지 않는다. 시간대와 "내 예약" 여부만.
  app.get('/api/reservations', needLogin, (req, res) => {
    const date = String(req.query.date ?? '');
    if (!DATE_RE.test(date)) return res.status(400).json({ error: 'date(YYYY-MM-DD)가 필요해요.' });
    const rows = db.prepare(`SELECT id, space_id, date, start_hour, end_hour, empno FROM reservations WHERE date=? AND status='active'`).all(date);
    res.json(rows.map(r => ({ id: r.id, space_id: r.space_id, date: r.date, start_hour: r.start_hour, end_hour: r.end_hour, mine: r.empno === req.user.empno })));
  });

  app.get('/api/reservations/mine', needLogin, (req, res) => {
    const rows = db.prepare(`SELECT id, space_id, date, start_hour, end_hour, name, plate, created_at FROM reservations
      WHERE empno=? AND status='active' ORDER BY date, start_hour`).all(req.user.empno);
    res.json(rows.map(r => ({ ...r, ended: endOf(r) <= now() })));
  });

  /* ---------- ① 예약 생성: 겹침은 DB 제약이 최종 방어 ---------- */
  app.post('/api/reservations', needLogin, (req, res) => {
    const b = req.body ?? {};
    const empno = req.user.empno;
    const { space_id, date, start_hour, end_hour } = b;
    const name = String(b.name ?? '').trim(), plate = String(b.plate ?? '').trim();
    const bad = msg => res.status(400).json({ error: msg });

    if (!db.prepare('SELECT 1 FROM spaces WHERE space_id=?').get(space_id)) return bad('없는 자리예요.');
    if (!DATE_RE.test(String(date)) || !bookableDays(now()).includes(date)) return bad('예약은 오늘부터 7일 안에서만 할 수 있어요.');
    if (!isInt(start_hour) || !isInt(end_hour) || start_hour < 0 || end_hour > 24 || start_hour >= end_hour) return bad('시간이 올바르지 않아요.');
    if (date === bookableDays(now())[0] && start_hour < now().getHours()) return bad('이미 지난 시간은 예약할 수 없어요.');
    if (!name || name.length > 30) return bad('이름을 1~30자로 입력해 주세요.');
    if (!plate || plate.length > 20) return bad('차량번호를 1~20자로 입력해 주세요.');

    const rec = { space_id, date, start_hour, end_hour };
    try {
      db.exec('BEGIN IMMEDIATE');
      try {
        const info = db.prepare(`INSERT INTO reservations(space_id,date,start_hour,end_hour,empno,name,plate,created_at) VALUES(?,?,?,?,?,?,?,?)`)
          .run(space_id, date, start_hour, end_hour, empno, name, plate, now().toISOString());
        const id = Number(info.lastInsertRowid);
        const slot = db.prepare('INSERT INTO reservation_slots(space_id,date,hour,reservation_id) VALUES(?,?,?,?)');
        for (let h = start_hour; h < end_hour; h++) slot.run(space_id, date, h, id);
        audit(db, { empno, action: 'create', reservation_id: id, ...rec });
        db.exec('COMMIT');
        return res.status(201).json({ id, ...rec, name, plate });
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    } catch (e) {
      if (isConstraintError(e)) {
        audit(db, { empno, action: 'create_rejected', ...rec, detail: 'overlap' });
        return res.status(409).json({ error: '방금 다른 분이 예약한 자리예요. 다른 자리를 골라 주세요.' });
      }
      console.error(e);
      return res.status(500).json({ error: '예약을 저장하지 못했어요.' });
    }
  });

  /* ---------- ② 본인 예약만 취소 ---------- */
  app.delete('/api/reservations/:id', needLogin, (req, res) => {
    const id = Number(req.params.id), empno = req.user.empno;
    try {
      db.exec('BEGIN IMMEDIATE');
      let out;
      try {
        const r = db.prepare('SELECT * FROM reservations WHERE id=?').get(id);
        const rec = r && { reservation_id: id, space_id: r.space_id, date: r.date, start_hour: r.start_hour, end_hour: r.end_hour };
        if (!r || r.status !== 'active') out = { code: 404, error: '예약을 찾을 수 없어요.' };
        else if (r.empno !== empno) {
          audit(db, { empno, action: 'cancel_denied', ...rec, detail: `owner=${r.empno}` });
          out = { code: 403, error: '본인의 예약만 취소할 수 있어요.' };
        } else if (endOf(r) <= now()) out = { code: 409, error: '이미 지난 예약은 취소할 수 없어요.' };
        else {
          db.prepare(`UPDATE reservations SET status='cancelled' WHERE id=?`).run(id);
          db.prepare('DELETE FROM reservation_slots WHERE reservation_id=?').run(id);
          audit(db, { empno, action: 'cancel', ...rec });
          out = { code: 204 };
        }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return out.code === 204 ? res.status(204).end() : res.status(out.code).json({ error: out.error });
    } catch (e) { console.error(e); return res.status(500).json({ error: '취소하지 못했어요.' }); }
  });

  /* ---------- ③ 감사 기록 ---------- */
  app.get('/api/audit', needLogin, (req, res) => {
    const admin = adminEmpnos.includes(req.user.empno);
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const rows = admin
      ? db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit)
      : db.prepare('SELECT * FROM audit_log WHERE empno=? ORDER BY id DESC LIMIT ?').all(req.user.empno, limit);
    res.json(rows);
  });

  /* ---------- ④ 말로 예약 ---------- */
  app.post('/api/recommend', needLogin, async (req, res) => {
    if (!anthropic) return res.status(503).json({ error: '말로 예약 기능이 꺼져 있어요.' });
    const text = String(req.body?.text ?? '').trim();
    if (!text) return res.status(400).json({ error: '내용을 입력해 주세요.' });
    const t = now().getTime();
    const recent = (calls.get(req.user.empno) ?? []).filter(x => t - x < 60_000);
    if (recent.length >= 10) return res.status(429).json({ error: '요청이 많아요. 잠시 후 다시 시도해 주세요.' });
    calls.set(req.user.empno, [...recent, t]);

    let parsed;
    try {
      const msg = await anthropic.messages.create({
        model, max_tokens: 300,
        messages: [{ role: 'user', content: buildPrompt(text, now(), bookableDays(now())) }],
      });
      parsed = parseModelJson(msg.content?.map(c => c.text ?? '').join(''));
    } catch (e) {
      console.error('recommend:', e?.message);
      return res.status(502).json({ error: '조건을 읽지 못했어요. 문장을 조금 바꿔 다시 입력해 보세요.' });
    }
    try {
      const ctx = req.body?.context ?? {};
      res.json(resolve(db, parsed, { date: ctx.date, start: ctx.start, end: ctx.end }, now()));
    } catch (e) {
      if (isUserError(e)) return res.status(422).json({ error: e.message });
      console.error(e); res.status(500).json({ error: '추천하지 못했어요.' });
    }
  });

  /* ---------- 정적 파일(운영) ---------- */
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }
  return app;
}
