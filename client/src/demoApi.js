// GitHub Pages 같은 정적 호스팅용 "데모 모드" 백엔드.
// 서버·DB 대신 브라우저 저장소를 쓰고, 서버(server/src/app.js)와 같은 규칙을 흉내 낸다.
//   - 예약·기록: localStorage (같은 브라우저의 모든 탭이 공유)
//   - 로그인: sessionStorage (탭마다 다른 사번으로 로그인해 겹침·타인 취소를 시험할 수 있음)
// 말로 예약(Claude)은 서버 키가 필요하므로 데모에서는 꺼져 있다.
import csv from '../../data/주차면.csv?raw';
import { ApiError } from './errors.js';
import { bookableDays, ymd } from './util.js';

const KEY = 'parking-demo-v1', SESS = 'parking-demo-session';
const EMPNO_RE = /^[A-Za-z0-9]{4,12}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const spaces = csv.replace(/^\ufeff/, '').trim().split(/\r?\n/).slice(1).map(l => {
  const [space_id, zone, floor, type, d] = l.split(',').map(s => s.trim());
  return { space_id, zone, floor, type, distance_m: Number(d) };
});

function load() {
  let db; try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { db = null; }
  if (!db) db = { nextId: 1, reservations: [], audit: [], seededOn: null };
  const today = ymd(new Date());
  if (db.seededOn !== today) {            // 처음이거나 날짜가 바뀌면 "다른 사람" 예약을 채운다
    const days = bookableDays();
    const put = (space_id, date, s, e) => db.reservations.push({ id: db.nextId++, space_id, date, start_hour: s, end_hour: e, empno: 'DEMO01', name: '데모', plate: '00가 0000', status: 'active' });
    for (const s of ['A04', 'A09', 'A12', 'A13', 'A17', 'A19', 'B02', 'B07']) put(s, days[0], 0, 24);
    for (const s of ['A03', 'A04', 'A09', 'B05']) put(s, days[1], 0, 24);
    db.seededOn = today;
    save(db);
  }
  return db;
}
const save = db => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* 저장 불가 */ } };
const sessionEmp = () => { try { return sessionStorage.getItem(SESS); } catch { return null; } };
const need = () => { const e = sessionEmp(); if (!e) throw new ApiError(401, '로그인이 필요해요.'); return e; };
const log = (db, empno, action, r = {}, detail = null) =>
  db.audit.push({ id: db.audit.length + 1, at: new Date().toISOString(), empno, action, reservation_id: r.id ?? null, space_id: r.space_id ?? null, date: r.date ?? null, start_hour: r.start_hour ?? null, end_hour: r.end_hour ?? null, detail });
const endOf = r => { const [y, m, d] = r.date.split('-').map(Number); return new Date(y, m - 1, d, r.end_hour); };
const overlap = (a, b) => a.date === b.date && a.space_id === b.space_id && a.start_hour < b.end_hour && b.start_hour < a.end_hour;

export const demoApi = {
  config: async () => ({ aiEnabled: false }),
  me: async () => ({ empno: need() }),
  login: async raw => {
    const empno = String(raw ?? '').trim().toUpperCase();
    if (!EMPNO_RE.test(empno)) throw new ApiError(400, '사번은 영문·숫자 4~12자로 입력해 주세요.');
    const db = load(); log(db, empno, 'login'); save(db);
    sessionStorage.setItem(SESS, empno);
    return { empno };
  },
  logout: async () => { sessionStorage.removeItem(SESS); return { ok: true }; },
  spaces: async () => { need(); return spaces; },
  reservations: async date => {
    const me = need();
    if (!DATE_RE.test(date)) throw new ApiError(400, 'date(YYYY-MM-DD)가 필요해요.');
    return load().reservations.filter(r => r.date === date && r.status === 'active')
      .map(r => ({ id: r.id, space_id: r.space_id, date: r.date, start_hour: r.start_hour, end_hour: r.end_hour, mine: r.empno === me }));
  },
  mine: async () => {
    const me = need();
    return load().reservations.filter(r => r.empno === me && r.status === 'active')
      .sort((a, b) => (a.date + String(a.start_hour).padStart(2, '0')).localeCompare(b.date + String(b.start_hour).padStart(2, '0')))
      .map(r => ({ id: r.id, space_id: r.space_id, date: r.date, start_hour: r.start_hour, end_hour: r.end_hour, name: r.name, plate: r.plate, ended: endOf(r) <= new Date() }));
  },
  reserve: async b => {
    const me = need(), now = new Date();
    const name = String(b.name ?? '').trim(), plate = String(b.plate ?? '').trim();
    const bad = m => { throw new ApiError(400, m); };
    if (!spaces.some(s => s.space_id === b.space_id)) bad('없는 자리예요.');
    if (!DATE_RE.test(String(b.date)) || !bookableDays(now).includes(b.date)) bad('예약은 오늘부터 7일 안에서만 할 수 있어요.');
    if (!Number.isInteger(b.start_hour) || !Number.isInteger(b.end_hour) || b.start_hour < 0 || b.end_hour > 24 || b.start_hour >= b.end_hour) bad('시간이 올바르지 않아요.');
    if (b.date === ymd(now) && b.start_hour < now.getHours()) bad('이미 지난 시간은 예약할 수 없어요.');
    if (!name || name.length > 30) bad('이름을 1~30자로 입력해 주세요.');
    if (!plate || plate.length > 20) bad('차량번호를 1~20자로 입력해 주세요.');
    const db = load();
    const rec = { space_id: b.space_id, date: b.date, start_hour: b.start_hour, end_hour: b.end_hour };
    if (db.reservations.some(r => r.status === 'active' && overlap(r, rec))) {
      log(db, me, 'create_rejected', rec, 'overlap'); save(db);
      throw new ApiError(409, '방금 다른 분이 예약한 자리예요. 다른 자리를 골라 주세요.');
    }
    const row = { id: db.nextId++, ...rec, empno: me, name, plate, status: 'active' };
    db.reservations.push(row); log(db, me, 'create', row); save(db);
    return { id: row.id, ...rec, name, plate };
  },
  cancel: async id => {
    const me = need(), db = load();
    const r = db.reservations.find(x => x.id === Number(id));
    if (!r || r.status !== 'active') throw new ApiError(404, '예약을 찾을 수 없어요.');
    if (r.empno !== me) { log(db, me, 'cancel_denied', r, `owner=${r.empno}`); save(db); throw new ApiError(403, '본인의 예약만 취소할 수 있어요.'); }
    if (endOf(r) <= new Date()) throw new ApiError(409, '이미 지난 예약은 취소할 수 없어요.');
    r.status = 'cancelled'; log(db, me, 'cancel', r); save(db);
    return null;
  },
  recommend: async () => { throw new ApiError(503, '데모에서는 말로 예약을 쓸 수 없어요.'); },
};

// 데모에서 "기록"을 확인하는 방법: 개발자 도구 콘솔에서 __parkingAudit() 실행
if (typeof window !== 'undefined') window.__parkingAudit = () => load().audit;
