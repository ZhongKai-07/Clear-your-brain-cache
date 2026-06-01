// store.js — 纯逻辑 + 持久化助手。
// 这里住着整个产品唯一的硬规则:今天最多 3 件(TODAY_LIMIT)。
// 所有 mutation 都是纯函数(传入 state,返回新 state),不碰 Electron、易测试。
//
// 「主题」的两条红线(设计上焊死):
//   1) 主题是一层扁平的字符串列表;item 上只有一个 theme 字段 —— 结构上不可能有"子条目"。
//   2) moveToToday 仍然全局封顶 3 件,主题不参与 —— 「今天」永远不会变成一面墙。

const fs = require('node:fs');

const TODAY_LIMIT = 3;

function emptyState() {
  return { inbox: [], today: [], done: [], themes: [] };
}

let _seq = 0;
function newId() {
  _seq += 1;
  return `${Date.now().toString(36)}-${_seq}`;
}

function _clean(name) {
  return name && String(name).trim() ? String(name).trim() : null;
}

// 把主题名登记进 themes(去重)。themes 是一等公民:可以没有任何条目而独立存在。
function _ensureTheme(themes, name) {
  const t = _clean(name);
  if (!t) return themes;
  return themes.includes(t) ? themes : [...themes, t];
}

// 捕捉:新条目压入收件箱顶部。空白输入忽略。theme 可选(默认未分类),用到就自动登记。
function addToInbox(state, text, theme = null) {
  const trimmed = (text || '').trim();
  if (!trimmed) return state;
  const t = _clean(theme);
  const item = { id: newId(), text: trimmed, createdAt: Date.now(), theme: t };
  return { ...state, inbox: [item, ...state.inbox], themes: _ensureTheme(state.themes || [], t) };
}

// 分诊:把一条从收件箱移进今天。今天满 3 件则挡住(主题不影响这条规则)。
function moveToToday(state, id) {
  if (state.today.length >= TODAY_LIMIT) {
    return { ok: false, reason: 'full', state };
  }
  const item = state.inbox.find((i) => i.id === id);
  if (!item) return { ok: false, reason: 'not_found', state };
  return {
    ok: true,
    state: {
      ...state,
      inbox: state.inbox.filter((i) => i.id !== id),
      today: [...state.today, item],
    },
  };
}

// 完成:从今天移进「已完成」(腾出名额),记录完成时刻。
function completeToday(state, id) {
  const item = state.today.find((i) => i.id === id);
  if (!item) return state;
  const done = { ...item, completedAt: Date.now() };
  return {
    ...state,
    today: state.today.filter((i) => i.id !== id),
    done: [done, ...(state.done || [])],
  };
}

// 退回:今天的一条放回收件箱顶部。
function removeToday(state, id) {
  const item = state.today.find((i) => i.id === id);
  if (!item) return state;
  return {
    ...state,
    today: state.today.filter((i) => i.id !== id),
    inbox: [item, ...state.inbox],
  };
}

// 删除:从收件箱丢弃一条。
function deleteInbox(state, id) {
  return { ...state, inbox: state.inbox.filter((i) => i.id !== id) };
}

// 归类:给收件箱里的一条设/改/清主题(空白 = 回到未分类),用到的主题自动登记。
function setTheme(state, id, theme) {
  const t = _clean(theme);
  return {
    ...state,
    inbox: state.inbox.map((i) => (i.id === id ? { ...i, theme: t } : i)),
    themes: _ensureTheme(state.themes || [], t),
  };
}

// 新建主题:登记一个(可空)主题。
function createTheme(state, name) {
  return { ...state, themes: _ensureTheme(state.themes || [], name) };
}

// 删除主题:从列表移除,旗下条目(收件箱+今天)回到未分类 —— 不删条目。
function deleteTheme(state, name) {
  const t = _clean(name);
  if (!t) return state;
  const strip = (arr) => arr.map((i) => (i.theme === t ? { ...i, theme: null } : i));
  return {
    ...state,
    themes: (state.themes || []).filter((x) => x !== t),
    inbox: strip(state.inbox),
    today: strip(state.today),
  };
}

// 清空「已完成」。
function clearDone(state) {
  return { ...state, done: [] };
}

// ===== 持久化(本地 JSON 文件)=====
function load(filePath) {
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const inbox = data.inbox || [];
    const today = data.today || [];
    const done = data.done || [];
    let themes = data.themes || [];
    // 兼容老数据:把条目里用过的主题补登记进 themes
    for (const arr of [inbox, today]) for (const i of arr) themes = _ensureTheme(themes, i.theme);
    return { inbox, today, done, themes };
  } catch {
    return emptyState();
  }
}

function save(filePath, state) {
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
}

module.exports = {
  TODAY_LIMIT, emptyState, addToInbox, moveToToday, completeToday,
  removeToday, deleteInbox, setTheme, createTheme, deleteTheme, clearDone, load, save,
};
