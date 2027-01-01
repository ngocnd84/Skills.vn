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
      async run() { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
    };
  };
  return { prepare, raw: db };
}
