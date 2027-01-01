import { readFileSync } from 'node:fs';
import pg from 'pg';
import { createApp } from './app.mjs';
import { site } from './lib.mjs';

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
db.on('error', (e) => console.error('Mất kết nối cơ sở dữ liệu:', e.message));
await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const port = Number(process.env.PORT) || 3000;
createApp({ db, env: process.env, site }).listen(port, '0.0.0.0', () => console.log(`api.skills.vn chạy ở cổng ${port}`));
