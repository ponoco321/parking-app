import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, book, TOMORROW, days } from './helper.js';

const fake = (replyText, calls = []) => ({
  calls,
  messages: { create: async (args) => { calls.push(args); if (replyText instanceof Error) throw replyText; return { content: [{ type: 'text', text: replyText }] }; } },
});

test('키가 없으면 config는 aiEnabled:false, recommend는 503', async () => {
  const t = await setup();
  try {
    assert.deepEqual((await t.call('GET', '/api/config')).body, { aiEnabled: false });
    const u = await t.login('AI0001');
    assert.equal((await u.post('/api/recommend', { text: '내일 전기차' })).status, 503);
  } finally { await t.close(); }
});

test('키가 있으면 모델이 읽은 조건으로 서버가 빈 자리를 계산한다', async () => {
  const calls = [];
  const reply = JSON.stringify({ date: TOMORROW(), startHour: 14, endHour: 17, type: '전기차', zone: null, nearExit: false });
  const t = await setup({ app: { anthropic: fake('```json\n' + reply + '\n```', calls), model: 'test-model' } });
  try {
    assert.deepEqual((await t.call('GET', '/api/config')).body, { aiEnabled: true });
    const u = await t.login('AI0001'), other = await t.login('AI0002');
    // 가장 가까운 EV(A03, 10m·A06 10m)를 다른 사람이 먼저 예약 → 추천에서 빠져야 한다
    await book(other, { space_id: 'A03', start_hour: 15, end_hour: 16 });
    const r = await u.post('/api/recommend', { text: '내일 오후 2시부터 3시간, 전기차' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.conditions, { date: TOMORROW(), start: 14, end: 17, type: 'EV', zone: null, typeDefaulted: false });
    assert.deepEqual(r.body.candidates.map(c => c.space_id), ['A06', 'B03', 'B06']);
    assert.ok(r.body.candidates.every(c => c.type === 'EV'));
    assert.equal(calls[0].model, 'test-model');
    assert.match(calls[0].messages[0].content, /오후 2시=14/);
  } finally { await t.close(); }
});

test('유형을 말하지 않으면 일반 자리만 추천', async () => {
  const reply = JSON.stringify({ date: TOMORROW(), startHour: 9, endHour: 10, type: null, zone: 'B' });
  const t = await setup({ app: { anthropic: fake(reply) } });
  try {
    const u = await t.login('AI0001');
    const r = await u.post('/api/recommend', { text: 'B구역' });
    assert.equal(r.status, 200);
    assert.equal(r.body.conditions.typeDefaulted, true);
    assert.ok(r.body.candidates.length > 0 && r.body.candidates.every(c => c.type === '일반' && c.zone === 'B'));
  } finally { await t.close(); }
});

test('모델이 이상한 답을 하거나 실패하면 안전하게 거부', async () => {
  for (const replyText of ['죄송합니다', '{"startHour": 99}', '{"type":"트럭"}', new Error('boom')]) {
    const t = await setup({ app: { anthropic: fake(replyText) } });
    try {
      const u = await t.login('AI0001');
      assert.equal((await u.post('/api/recommend', { text: 'x' })).status, 502, String(replyText));
    } finally { await t.close(); }
  }
});

test('예약 가능 범위 밖 날짜·지난 시간·시간 범위 오류는 422', async () => {
  for (const j of [{ date: '2001-01-01' }, { date: days()[0], startHour: 5, endHour: 5 }, { startHour: 10, endHour: 9 }]) {
    const t = await setup({ app: { anthropic: fake(JSON.stringify(j)) } });
    try {
      const u = await t.login('AI0001');
      const r = await u.post('/api/recommend', { text: 'x', context: { date: days()[1], start: 9, end: 10 } });
      assert.equal(r.status, 422, JSON.stringify(j));
      assert.ok(r.body.error);
    } finally { await t.close(); }
  }
});

test('로그인 없이는 401, 사번당 분당 호출 제한 429', async () => {
  const t = await setup({ app: { anthropic: fake(JSON.stringify({ date: TOMORROW(), startHour: 9, endHour: 10 })) } });
  try {
    assert.equal((await t.call('POST', '/api/recommend', { text: 'x' })).status, 401);
    const u = await t.login('AI0001');
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await u.post('/api/recommend', { text: 'x' })).status);
    assert.equal(codes.slice(0, 10).every(c => c === 200), true);
    assert.equal(codes[10], 429);
  } finally { await t.close(); }
});
