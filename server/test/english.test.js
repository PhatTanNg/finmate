import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.FINMATE_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'finmate-en-')), 'en.db');
const { get, run, insert } = await import('../src/db.js');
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
  assert.equal(parseMoney('2 coffees 7').value, 7);
  assert.equal(parseMoney('gym 40 for 3 months').value, 40);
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

test('setup runs once: a currency chosen later is kept, notices stay', () => {
  run("UPDATE profile SET currency = 'USD' WHERE id = 1");
  run('DELETE FROM transactions');
  run('DELETE FROM chat_messages');
  insert('chat_messages', { role: 'assistant', content: 'Bank notice', intent: 'ingest', data: '{}' });
  setupEnglish();
  assert.equal(get('SELECT currency FROM profile WHERE id = 1').currency, 'USD');
  assert.equal(get('SELECT content FROM chat_messages').content, 'Bank notice');
});

test('replaces a Vietnamese greeting left by a chat reset', () => {
  run('DELETE FROM chat_messages');
  insert('chat_messages', { role: 'assistant', content: 'Chào bạn', intent: 'greeting', data: '{}' });
  setupEnglish();
  assert.equal(get('SELECT intent FROM chat_messages').intent, 'welcome');
});
