// store.test.js — 守住核心产品规则。跑:npm test
const test = require('node:test');
const assert = require('node:assert');
const store = require('./store');

test('捕捉:条目进收件箱顶部', () => {
  let s = store.addToInbox(store.emptyState(), '写周报');
  assert.equal(s.inbox.length, 1);
  assert.equal(s.inbox[0].text, '写周报');
  assert.equal(s.today.length, 0);
});

test('捕捉:空白输入被忽略', () => {
  const s = store.addToInbox(store.emptyState(), '   ');
  assert.equal(s.inbox.length, 0);
});

test('分诊:条目从收件箱移到今天', () => {
  let s = store.addToInbox(store.emptyState(), 'A');
  const r = store.moveToToday(s, s.inbox[0].id);
  assert.equal(r.ok, true);
  assert.equal(r.state.today.length, 1);
  assert.equal(r.state.inbox.length, 0);
});

test('铁律:今天最多 3 件,第 4 件被挡住', () => {
  let s = store.emptyState();
  for (const t of ['A', 'B', 'C', 'D']) s = store.addToInbox(s, t);
  let blocked = 0;
  for (const item of [...s.inbox]) {
    const r = store.moveToToday(s, item.id);
    if (r.ok) s = r.state; else blocked += 1;
  }
  assert.equal(s.today.length, store.TODAY_LIMIT); // 恰好 3
  assert.equal(blocked, 1);                        // 第 4 件被挡
});

test('完成一件腾出名额,第 4 件随后可加入', () => {
  let s = store.emptyState();
  for (const t of ['A', 'B', 'C', 'D']) s = store.addToInbox(s, t);
  const ids = s.inbox.map((i) => i.id);
  for (const id of ids.slice(0, 3)) s = store.moveToToday(s, id).state;
  assert.equal(s.today.length, 3);
  assert.equal(store.moveToToday(s, ids[3]).ok, false); // 满了,挡住

  s = store.completeToday(s, s.today[0].id);            // 完成一件
  assert.equal(s.today.length, 2);
  assert.equal(s.done.length, 1);                       // 进了「已完成」
  const r = store.moveToToday(s, ids[3]);               // 现在可加入
  assert.equal(r.ok, true);
  assert.equal(r.state.today.length, 3);
  assert.equal(r.state.done.length, 1);                 // moveToToday 不丢 done
});

test('退回:今天的一条放回收件箱', () => {
  let s = store.addToInbox(store.emptyState(), 'A');
  s = store.moveToToday(s, s.inbox[0].id).state;
  assert.equal(s.today.length, 1);
  s = store.removeToday(s, s.today[0].id);
  assert.equal(s.today.length, 0);
  assert.equal(s.inbox.length, 1);
});

test('完成:条目进「已完成」并带完成时刻', () => {
  let s = store.addToInbox(store.emptyState(), 'A');
  s = store.moveToToday(s, s.inbox[0].id).state;
  s = store.completeToday(s, s.today[0].id);
  assert.equal(s.today.length, 0);
  assert.equal(s.done.length, 1);
  assert.equal(s.done[0].text, 'A');
  assert.equal(typeof s.done[0].completedAt, 'number');
});

test('清空已完成', () => {
  let s = store.addToInbox(store.emptyState(), 'A');
  s = store.moveToToday(s, s.inbox[0].id).state;
  s = store.completeToday(s, s.today[0].id);
  s = store.clearDone(s);
  assert.equal(s.done.length, 0);
});

test('主题:addToInbox 可带主题,默认未分类(null)', () => {
  let s = store.addToInbox(store.emptyState(), 'MMR', '优化RAG召回');
  assert.equal(s.inbox[0].theme, '优化RAG召回');
  s = store.addToInbox(s, '随手记一条');
  assert.equal(s.inbox[0].theme, null); // 捕捉默认无主题
});

test('主题:setTheme 设置 / 修改 / 清除(空白=未分类)', () => {
  let s = store.addToInbox(store.emptyState(), 'MMR');
  const id = s.inbox[0].id;
  assert.equal(s.inbox[0].theme, null);
  s = store.setTheme(s, id, '优化RAG召回');
  assert.equal(s.inbox[0].theme, '优化RAG召回');
  s = store.setTheme(s, id, '   ');
  assert.equal(s.inbox[0].theme, null);
});

test('红线②:跨多个主题,「今天」仍全局封顶 3 件', () => {
  let s = store.emptyState();
  for (const t of ['a', 'b', 'c']) s = store.addToInbox(s, t, '主题X');
  for (const t of ['d', 'e', 'f']) s = store.addToInbox(s, t, '主题Y');
  let moved = 0;
  for (const item of [...s.inbox]) {
    const r = store.moveToToday(s, item.id);
    if (r.ok) { s = r.state; moved += 1; }
  }
  assert.equal(s.today.length, 3); // 两个主题加起来也只有 3
  assert.equal(moved, 3);
});

test('主题:createTheme 可建空主题,重复不增', () => {
  let s = store.createTheme(store.emptyState(), '优化RAG召回');
  assert.deepEqual(s.themes, ['优化RAG召回']);
  assert.equal(s.inbox.length, 0); // 空主题,允许没有条目
  s = store.createTheme(s, '优化RAG召回');
  assert.equal(s.themes.length, 1);
});

test('主题:加条 / 归类会自动登记主题', () => {
  let s = store.addToInbox(store.emptyState(), 'MMR', 'RAG');
  assert.ok(s.themes.includes('RAG'));
  s = store.addToInbox(s, 'x');
  s = store.setTheme(s, s.inbox[0].id, '作业');
  assert.ok(s.themes.includes('作业'));
});

test('主题:deleteTheme 删主题,条目回到未分类(不删条目)', () => {
  let s = store.createTheme(store.emptyState(), 'RAG');
  s = store.addToInbox(s, 'MMR', 'RAG');
  s = store.moveToToday(s, s.inbox[0].id).state; // MMR 进今天,带 RAG
  s = store.addToInbox(s, '阈值降级', 'RAG');     // 留收件箱
  s = store.deleteTheme(s, 'RAG');
  assert.ok(!s.themes.includes('RAG'));
  assert.equal(s.inbox.find((i) => i.text === '阈值降级').theme, null);
  assert.equal(s.today[0].theme, null);
  assert.equal(s.inbox.length + s.today.length, 2); // 条目都还在
});
