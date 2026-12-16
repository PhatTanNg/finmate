import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.FINMATE_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'finmate-en-')), 'en.db');
const { get } = await import('../src/db.js');
const { bootstrap } = await import('../src/bootstrap.js');
const { setupEnglish, parseMoney } = await import('../src/services/chat/english.js');
const { chat } = await import('../src/services/chat/index.js');
bootstrap();
setupEnglish();

const count = () => get('SELECT COUNT(*) n FROM transactions').n;
const say = (t) => chat(t, { lang: 'en' });

test('reads common ways of writing money', () => {
  assert.deepEqual(parseMoney('€4.50 coffee'), { value: 4.5, code: 'EUR' });
  assert.deepEqual(parseMoney('lunch 12,50'), { value: 12.5, code: null });
  assert.deepEqual(parseMoney('salary 2,600 euro'), { value: 2600, code: 'EUR' });
});

test('logs expense and income in euro, reports and undoes', async () => {
  const a = await say('lunch 12.50');
  assert.equal(a.intent, 'add_expense');
  assert.match(a.reply, /€12\.50.*Food & drink/s);
  assert.equal((await say('salary 2600')).intent, 'add_income');
  assert.match((await say('How much did I spend this month?')).reply, /€12\.50/);
  assert.match((await say('what is my balance?')).reply, /€2,587\.50/);
  await say('undo');
  assert.equal(count(), 1);
});

test('plans and questions are not recorded', async () => {
  const before = count();
  for (const t of ['I want to save 500', 'can I afford a 900 laptop?', 'should I buy a car for 3000']) await say(t);
  assert.equal(count(), before);
});
