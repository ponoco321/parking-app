process.env.TZ = 'Asia/Seoul';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, seedSpaces } from '../src/db.js';
import { createApp } from '../src/app.js';
import { bookableDays } from '../src/recommend.js';

const csv = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/주차면.csv');
export const days = () => bookableDays(new Date());
export const TOMORROW = () => days()[1];

export async function setup(opts = {}) {
  const db = opts.db ?? openDb(':memory:');
  seedSpaces(db, csv);
  const app = createApp({ db, ...opts.app });
  const server = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, url, body, cookie) {
    const res = await fetch(base + url, {
      method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
  }
  async function login(empno) {
    const r = await call('POST', '/api/login', { empno });
    const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    const as = {
      empno, cookie,
      get: (u) => call('GET', u, null, cookie),
      post: (u, b) => call('POST', u, b, cookie),
      del: (u) => call('DELETE', u, null, cookie),
    };
    return as;
  }
  const close = () => new Promise(r => server.close(r));
  return { db, base, call, login, close };
}

export const book = (as, over = {}) => as.post('/api/reservations', {
  space_id: 'A07', date: TOMORROW(), start_hour: 9, end_hour: 12, name: '홍길동', plate: '12가 3456', ...over,
});
