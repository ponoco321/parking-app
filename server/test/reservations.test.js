import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { setup, book, TOMORROW, days } from './helper.js';
import { openDb } from '../src/db.js';

let t, kim, lee;
before(async () => { t = await setup(); kim = await t.login('E1001'); lee = await t.login('E1002'); });
after(() => t.close());

/* ---------- ① 겹침 방지 ---------- */
test('같은 자리·겹치는 시간은 409', async () => {
  assert.equal((await book(kim, { space_id: 'A01', start_hour: 9, end_hour: 12 })).status, 201);
  for (const [s, e] of [[9, 12], [10, 11], [8, 10], [11, 14], [8, 13]]) {
    const r = await book(lee, { space_id: 'A01', start_hour: s, end_hour: e });
    assert.equal(r.status, 409, `${s}-${e}`);
  }
});

test('끝 시각과 다음 시작 시각이 같은 연속 예약은 허용', async () => {
  assert.equal((await book(kim, { space_id: 'A02', start_hour: 9, end_hour: 12 })).status, 201);
  assert.equal((await book(lee, { space_id: 'A02', start_hour: 12, end_hour: 15 })).status, 201);
  assert.equal((await book(lee, { space_id: 'A02', start_hour: 6, end_hour: 9 })).status, 201);
});

test('다른 자리·다른 날은 같은 시간이어도 허용', async () => {
  assert.equal((await book(kim, { space_id: 'A03', start_hour: 9, end_hour: 12 })).status, 201);
  assert.equal((await book(lee, { space_id: 'A04', start_hour: 9, end_hour: 12 })).status, 201);
  assert.equal((await book(lee, { space_id: 'A03', date: days()[2], start_hour: 9, end_hour: 12 })).status, 201);
});

test('동시에 20명이 같은 자리를 눌러도 하나만 성공', async () => {
  const users = await Promise.all(Array.from({ length: 20 }, (_, i) => t.login('C' + String(2000 + i))));
  const rs = await Promise.all(users.map(u => book(u, { space_id: 'B10', start_hour: 14, end_hour: 17 })));
  assert.equal(rs.filter(r => r.status === 201).length, 1);
  assert.equal(rs.filter(r => r.status === 409).length, 19);
  const n = t.db.prepare(`SELECT COUNT(*) c FROM reservations WHERE space_id='B10' AND status='active'`).get().c;
  assert.equal(n, 1);
});

test('서로 다른 DB 연결(서버 여러 대)에서도 시간 칸 제약이 중복을 막는다', async () => {
  const file = path.join(os.tmpdir(), `parking-${process.pid}-${Date.now()}.db`);
  const a = openDb(file), b = openDb(file);
  try {
    const mk = db => { db.exec(`INSERT INTO spaces VALUES('X1','A','B1','일반',1)`); };
    mk(a);
    for (const db of [a, b]) db.prepare(`INSERT OR IGNORE INTO users VALUES('U1',NULL,'now')`).run();
    const ins = db => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const id = Number(db.prepare(`INSERT INTO reservations(space_id,date,start_hour,end_hour,empno,name,plate,created_at) VALUES('X1','2030-01-01',9,10,'U1','n','p','now')`).run().lastInsertRowid);
        db.prepare(`INSERT INTO reservation_slots VALUES('X1','2030-01-01',9,?)`).run(id);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    };
    ins(a);
    assert.throws(() => ins(b), /constraint/i);
    assert.equal(b.prepare('SELECT COUNT(*) c FROM reservations').get().c, 1, '실패한 예약 행은 롤백되어야 한다');
  } finally { a.close(); b.close(); for (const s of ['', '-wal', '-shm']) fs.rmSync(file + s, { force: true }); }
});

test('잘못된 입력은 400', async () => {
  for (const over of [{ space_id: 'Z99' }, { start_hour: 12, end_hour: 12 }, { start_hour: 20, end_hour: 25 },
    { date: '2001-01-01' }, { date: days()[0] + 'x' }, { name: '' }, { plate: '' }]) {
    assert.equal((await book(kim, { space_id: 'B05', ...over })).status, 400, JSON.stringify(over));
  }
});

/* ---------- ② 로그인·본인 취소 ---------- */
test('로그인 없이는 401', async () => {
  const anon = { get: u => t.call('GET', u), post: (u, b) => t.call('POST', u, b), del: u => t.call('DELETE', u) };
  assert.equal((await anon.get('/api/spaces')).status, 401);
  assert.equal((await anon.get('/api/reservations/mine')).status, 401);
  assert.equal((await book(anon)).status, 401);
  assert.equal((await anon.del('/api/reservations/1')).status, 401);
});

test('사번 형식이 틀리면 로그인 거부', async () => {
  for (const empno of ['', 'ab', 'a b c d', '한글사번12', 'x'.repeat(13)]) {
    assert.equal((await t.call('POST', '/api/login', { empno })).status, 400, empno);
  }
});

test('타인의 예약은 취소할 수 없고(403) 본인은 취소할 수 있다(204)', async () => {
  const r = await book(kim, { space_id: 'B01', start_hour: 7, end_hour: 9 });
  assert.equal(r.status, 201);
  assert.equal((await lee.del(`/api/reservations/${r.body.id}`)).status, 403);
  assert.equal(t.db.prepare('SELECT status FROM reservations WHERE id=?').get(r.body.id).status, 'active');
  assert.equal((await kim.del(`/api/reservations/${r.body.id}`)).status, 204);
  assert.equal((await kim.del(`/api/reservations/${r.body.id}`)).status, 404);
  // 취소하면 같은 시간을 다른 사람이 예약할 수 있다
  assert.equal((await book(lee, { space_id: 'B01', start_hour: 7, end_hour: 9 })).status, 201);
});

test('지난 예약은 취소할 수 없다', async () => {
  const id = Number(t.db.prepare(`INSERT INTO reservations(space_id,date,start_hour,end_hour,empno,name,plate,created_at)
    VALUES('B02','2020-01-01',9,10,'E1001','n','p','now')`).run().lastInsertRowid);
  assert.equal((await kim.del(`/api/reservations/${id}`)).status, 409);
});

test('목록에는 타인의 이름·차량번호가 없고 mine 표시만 있다', async () => {
  await book(kim, { space_id: 'B03', start_hour: 10, end_hour: 11, name: '비밀이름', plate: '99허 9999' });
  const r = await lee.get(`/api/reservations?date=${TOMORROW()}`);
  const row = r.body.find(x => x.space_id === 'B03');
  assert.ok(row); assert.equal(row.mine, false);
  assert.ok(!('name' in row) && !('plate' in row) && !('empno' in row));
  const mine = await kim.get('/api/reservations/mine');
  assert.ok(mine.body.some(x => x.space_id === 'B03' && x.plate === '99허 9999'));
  assert.ok(!(await lee.get('/api/reservations/mine')).body.some(x => x.space_id === 'B03'));
});

/* ---------- ③ 감사 기록 ---------- */
test('생성·취소·거부 시도가 누가·언제·무엇을로 기록된다', async () => {
  const a = await t.login('AUD01'), b = await t.login('AUD02');
  const date = days()[3];
  const r = await book(a, { space_id: 'B20', date, start_hour: 13, end_hour: 15 });
  await book(b, { space_id: 'B20', date, start_hour: 14, end_hour: 16 });      // 409
  await b.del(`/api/reservations/${r.body.id}`);                                  // 403
  await a.del(`/api/reservations/${r.body.id}`);                                  // 204
  const rows = t.db.prepare(`SELECT empno, action, space_id, date, start_hour, end_hour, at, reservation_id FROM audit_log
    WHERE space_id='B20' ORDER BY id`).all();
  assert.deepEqual(rows.map(x => [x.empno, x.action]), [['AUD01', 'create'], ['AUD02', 'create_rejected'], ['AUD02', 'cancel_denied'], ['AUD01', 'cancel']]);
  assert.ok(rows.every(x => x.date === date && !Number.isNaN(Date.parse(x.at))));
  assert.deepEqual([rows[0].start_hour, rows[0].end_hour, rows[0].reservation_id], [13, 15, r.body.id]);
  assert.equal(t.db.prepare(`SELECT COUNT(*) c FROM audit_log WHERE empno='AUD01' AND action='login'`).get().c, 1);
});

test('감사 조회는 본인 기록만, 관리자는 전체', async () => {
  const mine = await t.login('AUD01');
  const rows = (await mine.get('/api/audit')).body;
  assert.ok(rows.length > 0 && rows.every(x => x.empno === 'AUD01'));

  const adminEnv = await setup({ app: { adminEmpnos: ['BOSS01'] } });
  try {
    const u = await adminEnv.login('USER01'), boss = await adminEnv.login('BOSS01');
    await book(u, { space_id: 'A10' });
    assert.ok((await u.get('/api/audit')).body.every(x => x.empno === 'USER01'));
    assert.ok((await boss.get('/api/audit')).body.some(x => x.empno === 'USER01'));
  } finally { await adminEnv.close(); }
});
