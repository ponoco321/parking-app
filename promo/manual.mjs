// manual-src.html + 캡처 → docs/주차예약_시스템_매뉴얼.pdf
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
let html = fs.readFileSync(path.join(here, 'manual-src.html'), 'utf8');
for (const n of [1, 2, 3, 4, 5, 6, 7]) {
  const f = fs.readdirSync(path.join(here, 'shots')).find(x => x.startsWith(n + '-'));
  const b64 = fs.readFileSync(path.join(here, 'shots', f)).toString('base64');
  html = html.replace(`__SHOT${n}__`, `data:image/png;base64,${b64}`);
}
const tmp = path.join(here, 'manual-built.html');
fs.writeFileSync(tmp, html);

const browser = await launch();
const page = await browser.newPage();
await page.goto('file:///' + tmp.replaceAll('\\', '/'));
await page.waitForTimeout(500);
const out = path.resolve(here, '..', 'docs', '주차예약_시스템_매뉴얼.pdf');
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.pdf({ path: out, format: 'A4', printBackground: true, margin: { top: '18mm', bottom: '16mm', left: '16mm', right: '16mm' },
  displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: '<div style="font:9px Malgun Gothic;width:100%;text-align:center;color:#667085">주차 예약 시스템 매뉴얼 · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
await browser.close();
fs.rmSync(tmp);
console.log('saved', out, fs.statSync(out).size, 'bytes');
