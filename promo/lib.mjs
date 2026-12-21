// 홍보 영상·매뉴얼 캡처용 데모 서버와 "빨간펜" 주석 도구.
// 데모 서버는 말로 예약 부분만 가짜 Claude 응답(내일 14~17시, 전기차)을 쓴다. 실제 Claude는 호출하지 않는다.
process.env.TZ = 'Asia/Seoul';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { openDb, seedSpaces } from '../server/src/db.js';
import { createApp } from '../server/src/app.js';
import { bookableDays } from '../server/src/recommend.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
export const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

export async function startDemo(port = 3077) {
  const db = openDb(':memory:');
  seedSpaces(db, path.join(root, 'data', '주차면.csv'));
  const days = bookableDays(new Date());
  const now = new Date().toISOString();
  for (const e of ['D0001', 'D0002', 'E1001']) db.prepare('INSERT OR IGNORE INTO users VALUES(?,NULL,?)').run(e, now);
  const put = (space, date, s, e, emp, plate) => {
    const id = Number(db.prepare(`INSERT INTO reservations(space_id,date,start_hour,end_hour,empno,name,plate,created_at) VALUES(?,?,?,?,?,?,?,?)`)
      .run(space, date, s, e, emp, '데모', plate, now).lastInsertRowid);
    for (let h = s; h < e; h++) db.prepare('INSERT INTO reservation_slots VALUES(?,?,?,?)').run(space, date, h, id);
  };
  for (const sp of ['A04', 'A09', 'A12', 'A13', 'A17', 'A19', 'B02', 'B07', 'B15']) put(sp, days[0], 0, 24, 'D0001', '00가 0000');
  for (const sp of ['A03', 'A04', 'A09', 'A12', 'B05', 'B11']) put(sp, days[1], 0, 24, 'D0002', '00가 0000');
  put('B04', days[3], 8, 13, 'E1001', '12가 3456');

  const fake = { messages: { create: async () => ({ content: [{ type: 'text', text: JSON.stringify({ date: days[1], startHour: 14, endHour: 17, type: '전기차', zone: null, nearExit: false }) }] }) } };
  const app = createApp({ db, anthropic: fake, staticDir: path.join(root, 'client', 'dist') });
  const server = await new Promise(r => { const s = app.listen(port, '127.0.0.1', () => r(s)); });
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise(r => server.close(r)) };
}

export const launch = () => chromium.launch({ executablePath: EDGE, headless: true });

/** 페이지 안에 빨간펜(밑줄·동그라미·손글씨 메모)을 그리는 함수를 넣는다. */
export async function installPen(page) {
  await page.addStyleTag({ url: 'https://fonts.googleapis.com/css2?family=Nanum+Pen+Script&display=swap' }).catch(() => {});
  await page.evaluate(async () => {
    try { await document.fonts.load('40px "Nanum Pen Script"', '빨간펜'); } catch {}
    const RED = '#e0242a', NS = 'http://www.w3.org/2000/svg';
    let svg = document.getElementById('pen');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg'); svg.id = 'pen';
      svg.setAttribute('style', 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999');
      document.body.append(svg);
    }
    const j = n => (Math.random() - 0.5) * n;
    const stroke = (d, delay = 0, dur = 550) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', RED);
      p.setAttribute('stroke-width', '4'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
      svg.append(p);
      const L = p.getTotalLength();
      p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
      p.getBoundingClientRect();
      p.style.transition = `stroke-dashoffset ${dur}ms ease-out ${delay}ms`;
      requestAnimationFrame(() => { p.style.strokeDashoffset = 0; });
    };
    const note = (text, x, y, rot = -3, size = 34) => {
      const t = document.createElement('div');
      t.textContent = text;
      t.style.cssText = `position:fixed;left:${Math.max(8, Math.min(x, innerWidth - 8))}px;top:${y}px;color:${RED};font:${size}px/1.1 "Nanum Pen Script","Malgun Gothic",cursive;`
        + `transform:rotate(${rot}deg);transform-origin:left top;white-space:nowrap;opacity:0;transition:opacity .35s .35s;text-shadow:0 0 6px #fff,0 0 6px #fff,0 0 3px #fff;pointer-events:none;z-index:99999`;
      document.body.append(t); requestAnimationFrame(() => { t.style.opacity = 1; });
      return t;
    };
    window.pen = {
      clear() { svg.replaceChildren(); document.querySelectorAll('[data-pen-note]').forEach(n => n.remove()); },
      underline(sel, text, o = {}) {
        const r = document.querySelector(sel).getBoundingClientRect();
        const y = r.bottom + 4, x0 = r.left - 4, x1 = r.right + 4, mid = (x0 + x1) / 2;
        stroke(`M${x0} ${y + j(3)} Q${mid} ${y + 5 + j(4)} ${x1} ${y - 2 + j(3)} M${x0 + 10} ${y + 8} Q${mid} ${y + 12} ${x1 - 20} ${y + 6}`);
        if (text) { const n = note(text, o.nx ?? x0, o.ny ?? y + 14, o.rot ?? -2, o.size); n.dataset.penNote = 1; }
      },
      circle(sel, text, o = {}) {
        const r = document.querySelector(sel).getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rx = r.width / 2 + 10, ry = r.height / 2 + 8;
        let d = '';
        for (let i = 0; i <= 44; i++) {
          const a = -2.2 + (i / 44) * (Math.PI * 2 + 0.7), k = 1 + (i / 44) * 0.06;
          d += `${i ? 'L' : 'M'}${cx + Math.cos(a) * rx * k + j(2.5)} ${cy + Math.sin(a) * ry * k + j(2.5)} `;
        }
        stroke(d, 0, 700);
        if (text) { const n = note(text, o.nx ?? r.left, o.ny ?? r.bottom + ry - r.height / 2 + 8, o.rot ?? -3, o.size); n.dataset.penNote = 1; }
      },
    };
  });
}
export const pen = (page, fn, ...a) => page.evaluate(([f, args]) => window.pen[f](...args), [fn, a]);
