process.env.TZ = process.env.TZ || 'Asia/Seoul';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { openDb, seedSpaces } from './db.js';
import { createApp } from './app.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
try { process.loadEnvFile(path.join(root, '.env')); } catch { /* .env 없음 */ }

const dbPath = path.resolve(root, process.env.DB_PATH || 'server/parking.db');
const db = openDb(dbPath);
const n = seedSpaces(db, path.join(root, 'data', '주차면.csv'));

const key = (process.env.ANTHROPIC_API_KEY || '').trim();
const app = createApp({
  db,
  anthropic: key ? new Anthropic({ apiKey: key }) : null,
  model: process.env.CLAUDE_MODEL || 'claude-haiku-5-5',
  adminEmpnos: (process.env.ADMIN_EMPNOS || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean),
  staticDir: path.join(root, 'client', 'dist'),
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`주차 예약 서버 http://localhost:${port} (자리 ${n}면, 말로 예약 ${key ? '켜짐' : '꺼짐'})`));
