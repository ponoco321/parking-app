// 매뉴얼용 화면 캡처(빨간펜 표시 포함) → promo/shots/*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDemo, launch, installPen, pen } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'shots');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);

const demo = await startDemo(3078);
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 480, height: 854 }, deviceScaleFactor: 2, locale: 'ko-KR' });
const page = await ctx.newPage();
const shot = async name => { await page.waitForTimeout(1000); await page.screenshot({ path: path.join(out, name + '.png') }); await pen(page, 'clear'); };

await page.goto(demo.url);
await page.waitForSelector('#empno');
await installPen(page);
await pen(page, 'underline', '#empno', '사번을 입력하세요', { nx: 120, size: 38 });
await shot('1-login');

await page.fill('#empno', 'E1001'); await page.click('button.btn.p');
await page.waitForSelector('.grid .sp'); await installPen(page); await page.waitForTimeout(500);
await pen(page, 'underline', '.dates', '① 날짜', { nx: 330, ny: 335, size: 38 });
await pen(page, 'underline', '.times', '② 시간', { nx: 330, ny: 440, size: 38 });
await pen(page, 'circle', '.zones button.on', '③ 구역', { nx: 330, ny: 530, size: 38 });
await shot('2-main');

await page.evaluate(() => document.querySelector('.legend').scrollIntoView({ block: 'start' }));
await page.waitForTimeout(300);
await pen(page, 'underline', '.legend');
await pen(page, 'circle', '.sp.rsv');
await pen(page, 'circle', '.sp.ev');
await shot('3-grid');

await page.evaluate(() => window.scrollTo(0, 0));
await page.locator('#ai-input').fill('내일 오후 2시부터 3시간, 전기차');
await page.click('.ai .row button'); await page.waitForSelector('.rec');
await pen(page, 'underline', '#ai-input', '말하듯 입력', { nx: 300, ny: 130, size: 36 });
await pen(page, 'circle', '.rec', '추천 자리를 누르면 바로 예약', { nx: 110, ny: 470, size: 34 });
await shot('4-ai');

await page.click('.rec'); await page.waitForSelector('#f-name');
await page.fill('#f-name', '홍길동'); await page.fill('#f-plate', '12가 3456');
await pen(page, 'underline', '.sumcard', '선택한 자리·시간 확인', { nx: 150, ny: 330, size: 34 });
await pen(page, 'underline', '#f-plate', '이름·차량번호 입력 후 [예약 확정]', { nx: 90, ny: 660, size: 34 });
await shot('5-form');

await page.click('.btn.p'); await page.waitForSelector('.okbar');
await pen(page, 'circle', '.okbar');
await pen(page, 'circle', '.card .btn.d', '본인 예약만 취소 가능', { nx: 200, size: 34 });
await shot('6-mine');

await page.click('.card .btn.d'); await page.waitForSelector('.modal.on');
await pen(page, 'circle', '.modal .btn.d', '한 번 더 확인 후 취소', { nx: 140, size: 36 });
await shot('7-cancel');

await ctx.close(); await browser.close(); await demo.close();
console.log(fs.readdirSync(out).join(', '));
