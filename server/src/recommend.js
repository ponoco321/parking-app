import { z } from 'zod';

export const WD = '일월화수목금토';
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const bookableDays = (now = new Date(), n = 7) =>
  Array.from({ length: n }, (_, i) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return ymd(d); });

const TYPE_MAP = { 일반: '일반', 경차: '경차', 전기차: 'EV', 장애인: '장애인' };

const Conditions = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  startHour: z.number().int().min(0).max(24).nullable().optional(),
  endHour: z.number().int().min(0).max(24).nullable().optional(),
  type: z.enum(['일반', '경차', '전기차', '장애인']).nullable().optional(),
  zone: z.enum(['A', 'B']).nullable().optional(),
  nearExit: z.boolean().nullable().optional(),
});

export function buildPrompt(text, now, days) {
  return `당신은 주차 예약 앱의 조건 해석기입니다. 사용자가 말로 입력한 요청에서 조건을 뽑아 JSON 객체 하나만 답하세요. 다른 말은 쓰지 마세요.
지금: ${ymd(now)}(${WD[now.getDay()]}요일) ${pad(now.getHours())}시 ${pad(now.getMinutes())}분
예약 가능한 날짜: ${days[0]} ~ ${days[days.length - 1]}
스키마: {"date":"YYYY-MM-DD"|null,"startHour":0~23 정수|null,"endHour":1~24 정수|null,"type":"일반"|"경차"|"전기차"|"장애인"|null,"zone":"A"|"B"|null,"nearExit":true|false}
규칙: '3시간'처럼 길이가 주어지면 endHour=startHour+길이(24 초과 시 24). 오후 2시=14, 저녁 7시=19, 정오=12. 분 단위는 시작은 내림, 종료는 올림. '오늘/내일/모레/이번 주 금요일' 등은 위 날짜로 환산. 종료만 말하면 startHour는 null. 말하지 않은 값은 null(nearExit는 '가까운'이라 했을 때만 true).
요청: """${text.slice(0, 200)}"""`;
}

export function parseModelJson(raw) {
  const m = String(raw ?? '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no json');
  return Conditions.parse(JSON.parse(m[0]));
}

class UserError extends Error {}
export const isUserError = e => e instanceof UserError;

/** Claude가 읽은 조건 + 화면의 현재 선택(ctx)으로 최종 조건과 후보 자리를 계산한다. */
export function resolve(db, j, ctx, now = new Date()) {
  const days = bookableDays(now);
  if (j.date && !days.includes(j.date)) throw new UserError(`예약은 오늘부터 7일 안(${days[0]} ~ ${days[6]})에서만 할 수 있어요.`);
  const date = j.date || (days.includes(ctx.date) ? ctx.date : days[0]);
  const isToday = date === days[0];
  const cs = Number.isInteger(ctx.start) ? ctx.start : 9;
  const ce = Number.isInteger(ctx.end) ? ctx.end : cs + 1;
  let st = Number.isInteger(j.startHour) ? Math.min(Math.max(j.startHour, 0), 23) : cs;
  let en = Number.isInteger(j.endHour) ? Math.min(Math.max(j.endHour, 1), 24)
    : Number.isInteger(j.startHour) ? Math.min(st + Math.max(ce - cs, 1), 24) : ce;
  if (!Number.isInteger(j.startHour) && Number.isInteger(j.endHour)) st = Math.max(Math.min(cs, en - 1), 0);
  if (en <= st) throw new UserError('시간 범위를 이해하지 못했어요. 시작과 종료 시각을 함께 말해 주세요.');
  if (isToday && en <= now.getHours()) throw new UserError('이미 지난 시간이에요. 지금 이후의 시간으로 말해 주세요.');
  if (isToday && st < now.getHours()) st = now.getHours();
  const type = j.type ? TYPE_MAP[j.type] : null;
  const zone = j.zone ?? null;

  const taken = new Set(db.prepare(
    `SELECT DISTINCT space_id FROM reservation_slots WHERE date=? AND hour>=? AND hour<?`).all(date, st, en).map(r => r.space_id));
  const free = db.prepare('SELECT * FROM spaces').all().filter(s => !taken.has(s.space_id));
  let cands = free.filter(s => (type ? s.type === type : s.type === '일반'));
  if (zone) cands = cands.filter(s => s.zone === zone);
  cands.sort((a, b) => a.distance_m - b.distance_m || a.space_id.localeCompare(b.space_id));
  return {
    conditions: { date, start: st, end: en, type, zone, typeDefaulted: !type },
    freeCount: free.length,
    candidates: cands.slice(0, 3).map(s => ({ space_id: s.space_id, zone: s.zone, type: s.type, distance_m: s.distance_m })),
    totalMatches: cands.length,
  };
}
