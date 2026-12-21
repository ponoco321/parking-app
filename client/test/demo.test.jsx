import { test, expect, beforeEach, vi } from 'vitest';
import { demoApi } from '../src/demoApi.js';
import { bookableDays } from '../src/util.js';

// 새 Node가 내장 localStorage 전역을 따로 두어 jsdom 것을 가릴 수 있어, 테스트용 저장소를 직접 만든다.
const mem = () => { let m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
vi.stubGlobal('localStorage', mem());
vi.stubGlobal('sessionStorage', mem());

const tomorrow = bookableDays()[2];
const as = async empno => { sessionStorage.clear(); await demoApi.login(empno); };
const body = (o = {}) => ({ space_id: 'A07', date: tomorrow, start_hour: 9, end_hour: 12, name: '홍길동', plate: '12가 3456', ...o });

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

test('로그인 없이는 401', async () => {
  await expect(demoApi.spaces()).rejects.toMatchObject({ status: 401 });
  await expect(demoApi.reserve(body())).rejects.toMatchObject({ status: 401 });
});

test('겹치는 예약은 409, 맞닿는 예약은 허용', async () => {
  await as('E1001');
  await demoApi.reserve(body());
  await as('E1002');
  await expect(demoApi.reserve(body({ start_hour: 11, end_hour: 13 }))).rejects.toMatchObject({ status: 409 });
  await expect(demoApi.reserve(body({ start_hour: 12, end_hour: 14 }))).resolves.toBeTruthy();
});

test('본인 예약만 취소할 수 있고 기록이 남는다', async () => {
  await as('E1001');
  const r = await demoApi.reserve(body());
  await as('E1002');
  await expect(demoApi.cancel(r.id)).rejects.toMatchObject({ status: 403 });
  await as('E1001');
  await expect(demoApi.cancel(r.id)).resolves.toBeNull();
  const actions = window.__parkingAudit().map(a => `${a.empno}:${a.action}`);
  expect(actions).toEqual(expect.arrayContaining(['E1001:create', 'E1002:cancel_denied', 'E1001:cancel']));
});

test('데모에서는 말로 예약이 꺼져 있다', async () => {
  expect(await demoApi.config()).toEqual({ aiEnabled: false });
});
