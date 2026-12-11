const test = require('node:test');
const assert = require('node:assert/strict');

function homeWithStorage(state) {
  let stored = JSON.parse(JSON.stringify(state));
  global.wx = { getStorageSync: () => stored };
  let page;
  global.Page = definition => { page = definition; };
  const file = require.resolve('../miniprogram/pages/index/index');
  delete require.cache[file];
  require(file);
  page.data = JSON.parse(JSON.stringify(page.data));
  page.setData = patch => Object.assign(page.data, patch);
  return { page, replace: next => { stored = next; } };
}

test('首页状态随本地方案与志愿变化刷新，并按模拟时间取最近记录', () => {
  const older = new Date(2026, 11, 5, 20, 30).getTime();
  const newer = new Date(2026, 11, 6, 9, 7).getTime();
  const records = [
    { id: 'older', report: { createdAt: older, results: [] } },
    { id: 'newer', report: { createdAt: newer, results: [] } },
  ];
  const runtime = homeWithStorage({ preferences: ['a', 'b', 'c'], records });
  runtime.page.onShow();
  assert.equal(runtime.page.data.preferenceCount, 3);
  assert.equal(runtime.page.data.recordCount, 2);
  assert.equal(runtime.page.data.recentText, '12-06 09:07');
  runtime.replace({ preferences: ['a'], records: [records[0]] });
  runtime.page.onShow();
  assert.equal(runtime.page.data.preferenceCount, 1);
  assert.equal(runtime.page.data.recordCount, 1);
  assert.equal(runtime.page.data.recentText, '12-05 20:30');
  runtime.replace({ preferences: [], records: [] });
  runtime.page.onShow();
  assert.equal(runtime.page.data.preferenceCount, 0);
  assert.equal(runtime.page.data.recordCount, 0);
  assert.equal(runtime.page.data.recentText, '—');
});

test('首次使用及缺少有效模拟时间的记录能正常显示', () => {
  const runtime = homeWithStorage({ preferences: [], records: [] });
  runtime.page.onShow();
  assert.equal(runtime.page.data.recordCount, 0);
  assert.equal(runtime.page.data.recentText, '—');
  runtime.replace({ preferences: [], records: [null, {report:null}, {report:{results:[],createdAt:'invalid'}}] });
  runtime.page.onShow();
  assert.equal(runtime.page.data.recordCount, 1);
  assert.equal(runtime.page.data.recentText, '—');
});
