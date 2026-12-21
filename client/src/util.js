export const WD = '일월화수목금토';
export const TYPE = { 일반: 'gen', 경차: 'kc', EV: 'ev', 장애인: 'dis' };
export const TYPE_LABEL = { 일반: '일반', 경차: '경차', EV: '전기차', 장애인: '장애인' };
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hh = h => `${pad(h)}:00`;
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const dayLabel = s => { const d = parseYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일(${WD[d.getDay()]})`; };

export function bookableDays(now = new Date()) {
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return ymd(d); });
}

/** 화면 표시용 판정. 최종 판정은 서버가 한다. */
export function spaceStatus(spaceId, sel, reservations) {
  let mine = false, taken = false;
  for (const r of reservations) {
    if (r.space_id !== spaceId || r.date !== sel.date) continue;
    if (r.start_hour < sel.end && sel.start < r.end_hour) { if (r.mine) mine = true; else taken = true; }
  }
  return mine ? 'mine' : taken ? 'rsv' : 'free';
}

/** 오늘이면 지난 시각을 고르지 못하게 맞춘다. */
export function normalize(sel, now = new Date()) {
  const min = sel.date === ymd(now) ? now.getHours() : 0;
  let start = Math.min(Math.max(sel.start, min), 23);
  let end = Math.min(Math.max(sel.end, start + 1), 24);
  return { ...sel, start, end };
}

export const store = {
  get() { try { return JSON.parse(localStorage.getItem('parking-me') || 'null'); } catch { return null; } },
  set(v) { try { localStorage.setItem('parking-me', JSON.stringify(v)); } catch { /* 저장 불가 */ } },
  clear() { try { localStorage.removeItem('parking-me'); } catch { /* 저장 불가 */ } },
};
