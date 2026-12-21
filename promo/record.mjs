// 10초 소개 영상(무음) 녹화: 480x854 → 나중에 ffmpeg로 확대·내레이션 합성
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDemo, launch, installPen, pen } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'rec');
fs.rmSync(out, { recursive: true, force: true });

const demo = await startDemo();
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 480, height: 854 }, recordVideo: { dir: out, size: { width: 480, height: 854 } }, locale: 'ko-KR' });
const page = await ctx.newPage();
const tCtx = Date.now();

await page.goto(demo.url);
await page.fill('#empno', 'E1001');
await page.click('button.btn.p');
await page.waitForSelector('.grid .sp');
await installPen(page);
await page.waitForTimeout(600);

const t0 = Date.now();
const offset = (t0 - tCtx) / 1000;
const at = s => page.waitForTimeout(Math.max(0, t0 + s * 1000 - Date.now()));

// 장면 1 (0~3.1초): 날짜·시간 고르기
await at(0.3); await pen(page, 'underline', '.dates', '① 날짜 고르고', { nx: 150, ny: 330, size: 36 });
await at(1.3); await pen(page, 'underline', '.times', '② 시간 정하고', { nx: 150, ny: 435, size: 36 });
await at(2.2); await pen(page, 'circle', '.zones button.on', '③ 빈 자리 확인!', { nx: 250, ny: 520, size: 36 });

// 장면 2 (3.1~7.1초): 말로 입력해 추천받기
await at(3.1); await pen(page, 'clear');
await page.locator('#ai-input').click();
await page.keyboard.type('내일 오후 2시부터 3시간, 전기차', { delay: 45 });
await at(4.3); await page.click('.ai .row button');
await page.waitForSelector('.rec');
await at(5.0); await pen(page, 'circle', '.rec', 'Claude가 빈 자리 추천', { nx: 150, ny: 470, size: 38 });

// 장면 3 (7.1~9.9초): 예약 확정 후 내 예약
await at(7.1); await pen(page, 'clear');
await page.click('.rec');
await page.waitForSelector('#f-name');
await page.fill('#f-name', '홍길동'); await page.fill('#f-plate', '12가 3456');
await pen(page, 'underline', '.sumcard', '겹치면 서버가 막아요', { nx: 120, ny: 330, size: 36 });
await at(8.4); await page.click('.btn.p');
await page.waitForSelector('.okbar');
await pen(page, 'clear');
await at(8.8); await pen(page, 'circle', '.card .btn.d', '내 예약만 취소', { nx: 230, size: 38 });
await at(10.1);

const vid = page.video();
await ctx.close(); await browser.close(); await demo.close();
fs.writeFileSync(path.join(here, 'offset.txt'), String(offset));
console.log('video', await vid.path(), 'offset', offset.toFixed(2));
