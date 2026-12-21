import { ApiError } from './errors.js';
export { ApiError };

async function request(method, url, body) {
  let res;
  try {
    res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new ApiError(0, '서버에 연결하지 못했어요.'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || '요청을 처리하지 못했어요.');
  return data;
}

import { demoApi } from './demoApi.js';
export const DEMO = import.meta.env.VITE_DEMO === '1';

const real = {
  config: () => request('GET', '/api/config'),
  me: () => request('GET', '/api/me'),
  login: empno => request('POST', '/api/login', { empno }),
  logout: () => request('POST', '/api/logout'),
  spaces: () => request('GET', '/api/spaces'),
  reservations: date => request('GET', `/api/reservations?date=${date}`),
  mine: () => request('GET', '/api/reservations/mine'),
  reserve: body => request('POST', '/api/reservations', body),
  cancel: id => request('DELETE', `/api/reservations/${id}`),
  recommend: (text, context) => request('POST', '/api/recommend', { text, context }),
};

export const api = DEMO ? demoApi : real;
