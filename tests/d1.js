// D1 giả chạy trên SQLite có sẵn trong Node, đủ cho các câu lệnh của skills.vn.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

export function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const prepare = (sql) => {
    let args = [];
    return {
      bind(...a) { args = a; return this; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
    };
  };
  // Như D1 thật: cả nhóm cùng thành công hoặc cùng huỷ.
  const batch = async (list) => {
    db.exec('BEGIN');
    try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return { prepare, batch, raw: db };
}

// Kho R2 giả: { 'thu-muc/ten.zip': 'nội dung' }.
export function fakeR2(files) {
  const size = (k) => new TextEncoder().encode(files[k]).length;
  return {
    files,
    async list({ prefix }) { return { objects: Object.keys(files).filter((k) => k.startsWith(prefix)).map((key) => ({ key, size: size(key) })) }; },
    async get(key) { return key in files ? { body: files[key], size: size(key) } : null; },
  };
}
