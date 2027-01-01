import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeDoc, search } from '../src/lib/search.js';
import { toSkillName, uniqueSkillNames, buildSkillMd } from '../src/lib/skill-file.js';
import { zipOne } from '../src/lib/zip.js';
import { cardHtml } from '../src/lib/card.js';

const docs = ['Soạn hợp đồng thuê nhà', 'Kê khai thuế hộ kinh doanh', 'Hướng dẫn xem phong thuỷ', 'Định giá xe cũ', 'Đăng tin bất động sản', 'Phù hợp với đồng đội']
  .map((name) => ({ name, doc: makeDoc(name) }));
const find = (q) => search(docs, q).map((d) => d.name);

test('tìm kiếm phân biệt dấu khi gõ có dấu', () => {
  const nhieu = ['Thuế A', 'Thuế B', 'Thuế C', 'Thuê D'].map((name) => ({ name, doc: makeDoc(name) }));
  assert.deepEqual(search(nhieu, 'thuế').map((d) => d.name), ['Thuế A', 'Thuế B', 'Thuế C']);
  assert.deepEqual(find('thue'), ['Soạn hợp đồng thuê nhà', 'Kê khai thuế hộ kinh doanh']);
});
test('tìm kiếm: từ ngắn khớp cả từ, cụm từ, viết tắt', () => {
  assert.deepEqual(find('xe'), ['Định giá xe cũ']);
  assert.deepEqual(find('hợp đồng'), ['Soạn hợp đồng thuê nhà']);
  assert.deepEqual(find('BĐS'), ['Đăng tin bất động sản']);
  assert.deepEqual(find('nhà thuê'), ['Soạn hợp đồng thuê nhà']);
  assert.deepEqual(find('phong thủy'), ['Hướng dẫn xem phong thuỷ']);
  assert.deepEqual(find('hợp đòng'), ['Soạn hợp đồng thuê nhà']);
  assert.equal(find('   ').length, docs.length);
  assert.deepEqual(find('zzz'), []);
});

test('tên cài hợp lệ: bỏ từ cấm, tối đa 64 ký tự, không trùng', () => {
  assert.equal(toSkillName('tao-skill-cho-claude-code'), 'tao-skill-cho-code');
  const long = 'a'.repeat(10) + '-bbbbbbbbbb'.repeat(8);
  assert.ok(toSkillName(long).length <= 64 && !toSkillName(long).endsWith('-'));
  const n = uniqueSkillNames([`${long}-1`, `${long}-2`]);
  assert.equal(new Set(n.values()).size, 2);
  for (const v of n.values()) assert.ok(v.length <= 64);
});

test('SKILL.md: mô tả có dấu hai chấm, ngoặc kép vẫn đọc được', () => {
  const md = buildSkillMd({ description: 'Viết "hook": 3 giây', whenToUse: ['A.', 'B'], skillMd: '---\nname: x\ndescription: y: z\n---\n\n# X\n\nNội dung' }, 'x');
  assert.equal(JSON.parse(md.match(/description: (.+)/)[1]), 'Viết "hook": 3 giây. Dùng khi: A; B.');
  assert.ok(md.endsWith('# X\n\nNội dung\n'));
});

test('file .zip mở được và đúng cấu trúc <tên>/SKILL.md', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  const file = path.join(dir, 'a.zip');
  fs.writeFileSync(file, Buffer.from(await zipOne('soan-don/SKILL.md', 'Tiếng Việt\n').arrayBuffer()));
  execFileSync('python3', ['-I', '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; assert z.namelist()==["soan-don/SKILL.md"]; assert z.read("soan-don/SKILL.md").decode()=="Tiếng Việt\\n"', file]);
});

test('thẻ skill không cho chèn mã', () => {
  const html = cardHtml({ slug: 'a', name: '<img onerror=1>', emoji: '', category: '"', categorySlug: 'b', subcategory: '', description: '', tags: [] });
  assert.ok(!html.includes('<img'));
});
