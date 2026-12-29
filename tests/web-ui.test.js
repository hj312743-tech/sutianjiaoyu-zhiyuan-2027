const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const esbuild = require('esbuild');
const { JSDOM } = require('jsdom');
const catalog = require('../miniprogram/utils/catalog');
const { DISPLAY_TITLE } = require('../web/config.cjs');
const { DEFAULT_PROFILE, emptySlots } = require('../web/state.cjs');
const appPath = path.resolve(__dirname, '../web/src/app.jsx');
const bootstrap = "createRoot(document.getElementById('root')).render(<App />);";
const source = fs.readFileSync(appPath, 'utf8');
assert.ok(source.includes(bootstrap));
const compiled = esbuild.buildSync({ stdin: { contents: source.replace(bootstrap, 'export { App };'), sourcefile: appPath, resolveDir: path.dirname(appPath), loader: 'jsx' }, bundle: true, platform: 'node', format: 'cjs', write: false, loader: { '.css': 'empty' }, external: ['react', 'react-dom', 'react-dom/client'] }).outputFiles[0].text;
const DRAFT_KEY = 'jiangsu-transfer-web-draft-v1', RECORD_KEY = 'jiangsu-transfer-web-records-v1';

async function withApp(run, workspaceFixture) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://test.example/', pretendToBeVisual: true });
  Object.defineProperty(dom.window, 'innerWidth', { value: 390, writable: true });
  Object.defineProperty(dom.window, 'innerHeight', { value: 844, writable: true });
  const viewport = new dom.window.EventTarget();
  Object.assign(viewport, { width: 390, height: 844, offsetTop: 0, offsetLeft: 0 });
  Object.defineProperty(dom.window, 'visualViewport', { value: viewport });
  const values = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, Event: dom.window.Event, MouseEvent: dom.window.MouseEvent, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  const major = catalog.majors.find(m => m.id === '91c43dd13403');
  const slots = emptySlots(); slots[0] = { collegeCode: major.collegeCode, id: major.id };
  const fixture = workspaceFixture || { profile: { ...DEFAULT_PROFILE, category: '财经类', total: '420', cet: '500' }, slots };
  const records = [{ id: 'saved-fixture', name: '已保存的方案', workspace: fixture }];
  localStorage.setItem(DRAFT_KEY, JSON.stringify(fixture));
  localStorage.setItem(RECORD_KEY, JSON.stringify(records));
  const { act } = require('react');
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const loaded = new Module(appPath, module); loaded.filename = appPath; loaded.paths = module.paths; loaded._compile(compiled, appPath);
  const root = createRoot(document.getElementById('root'));
  await act(async () => root.render(React.createElement(loaded.exports.App)));
  const input = async (element, value) => act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  const click = async element => act(async () => element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })));
  try { await run({ dom, viewport, act, input, click, major, fixture, records }); }
  finally {
    await act(async () => root.unmount()); dom.window.close();
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
  }
}

test('实际网页数字输入可逐字编辑，整数折算及时更新且保存方案保持原样', async () => withApp(async ({ input, records, fixture }) => {
  const total = document.querySelector('[aria-label="成绩总分"]');
  const cet = document.querySelector('[aria-label="四级成绩"]');
  assert.equal(total.type, 'text'); assert.equal(total.inputMode, 'decimal'); assert.equal(cet.inputMode, 'numeric');
  assert.equal(document.querySelector('h1').textContent, DISPLAY_TITLE);
  assert.equal(DISPLAY_TITLE, '江苏专转本模拟志愿填报');
  assert.equal(document.querySelector('.brand img + h1').previousElementSibling.getAttribute('src'), '/favicon.png');
  assert.equal(document.querySelector('main > .site-credit:last-child').textContent, '@苏天教育科技有限公司');
  await input(cet, '503');
  assert.equal(document.querySelector('.converted-score strong').textContent, '86');
  for (const value of ['', '4', '40', '400']) { await input(total, value); assert.equal(total.value, value); }
  const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
  assert.equal(draft.profile.total, '400'); assert.equal(draft.slots[0].id, fixture.slots[0].id);
  assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
}));

test('志愿表隐藏表头并保留各列，按实际投档分显示涨跌与缺年情况', async () => {
  const slots = emptySlots();
  const cases = [
    ['c2155e7ea4e7', '410', '404', '+6', 'rising'],
    ['3775a765c8eb', '385', '386', '-1', 'falling'],
    ['91c43dd13403', '348', '348', '0', 'steady'],
    ['ed1ad14c6bc1', '392', '—', null, null],
  ];
  cases.forEach(([id], index) => { slots[index] = { id, collegeCode: catalog.find(id).collegeCode }; });

  await withApp(async ({ click }) => {
    assert.equal(document.querySelector('.preference-table .table-head'), null);
    const rows = [...document.querySelectorAll('.preference-row')];
    assert.equal(rows.length, 8);
    assert.ok(rows.every(row => row.children.length === 6));
    cases.forEach(([id, latest, previous, difference, trend], index) => {
      const row = rows[index];
      assert.equal(row.querySelector('.line-cell:not(.previous) strong').textContent, latest);
      assert.equal(row.querySelector('.line-cell.previous strong').textContent, previous);
      assert.match(row.querySelector('.cutoff-meta').textContent, new RegExp(`计划 ${catalog.find(id).plan}`));
      const indicator = row.querySelector('.cutoff-score strong + .cutoff-change');
      assert.equal(row.querySelector('.cutoff-meta .cutoff-change'), null);
      assert.equal(row.querySelector('.cutoff-meta .plan-change').textContent, ['持平', '扩招10人', '扩招65人', '持平'][index]);
      assert.equal(indicator?.textContent ?? null, difference);
      if (trend) assert.ok(indicator.classList.contains(trend));
    });
    assert.equal(rows[4].querySelector('.cutoff-change'), null);
    assert.equal(rows[4].querySelector('.plan-change'), null);
    await click(document.querySelector('[aria-label="查看A志愿2026原表"]'));
    assert.ok(document.querySelector('.original-paper img').getAttribute('src').includes('/2026-'));
  }, { profile: { ...DEFAULT_PROFILE, category: '财经类', total: '420' }, slots });
});

test('志愿表显示匹配院校大类专业的2024投档分，缺年不借用其他专业并可查看原表', async () => {
  const slots = emptySlots();
  const cases = [
    ['08a8f1f74e9b', '365'],
    ['9100cc0a9252', '344'],
    ['6d312cfd6c00', '—'],
  ];
  cases.forEach(([id], index) => { slots[index] = { id, collegeCode: catalog.find(id).collegeCode }; });
  await withApp(async ({ click }) => {
    const rows = [...document.querySelectorAll('.preference-row')];
    assert.equal(rows.length, 8);
    assert.ok(rows.every(row => row.children.length === 6));
    for (const [index, [, score]] of cases.entries()) {
      const cell = rows[index].querySelector('[data-year="2024"]');
      assert.equal(cell.querySelector('.cutoff-year').textContent, '24年');
      assert.equal(cell.querySelector('strong').textContent, score);
    }
    assert.equal(rows[2].querySelector('[aria-label="查看C志愿2024原表"]').disabled, true);
    assert.equal(rows[3].querySelector('[data-year="2024"] strong').textContent, '—');
    assert.equal(rows[3].querySelector('[data-year="2024"] button'), null);
    assert.equal(rows[0].querySelector('[data-year="2026"] strong').textContent, '382');
    assert.equal(rows[0].querySelector('[data-year="2025"] strong').textContent, '372');
    assert.equal(rows[0].querySelector('.cutoff-change').textContent, '+10');
    await click(document.querySelector('[aria-label="查看A志愿2024原表"]'));
    assert.match(document.querySelector('.original-paper img').getAttribute('src'), /2024/);
  }, { profile: { ...DEFAULT_PROFILE, category: '管理类(理)', total: '420' }, slots });
});

test('分差和计划增减分别跟随分数和计划，调整顺序后仍与专业对应', async () => {
  const slots = emptySlots();
  slots[0] = { collegeCode: '1131', id: 'c8f6fa437ffd' };
  slots[1] = { collegeCode: '1128', id: 'cb8ba948061e' };
  await withApp(async ({ click }) => {
    const rows = document.querySelectorAll('.preference-row');
    assert.equal(rows[0].querySelector('.cutoff-score .rising').textContent, '+5');
    assert.equal(rows[0].querySelector('.cutoff-meta .expanded').textContent, '扩招30人');
    assert.equal(rows[1].querySelector('.cutoff-meta .reduced').textContent, '缩招8人');
    await click(document.querySelector('[aria-label="下移A志愿"]'));
    assert.equal(rows[0].querySelector('.cutoff-meta .reduced').textContent, '缩招8人');
    await click(document.querySelector('[aria-label="B志愿专业条件"]'));
    assert.match(document.querySelector('.detail-list').textContent, /扩招30人.*2026 计划50 人/);
  }, { profile: { ...DEFAULT_PROFILE, category: '财经类' }, slots });
});

test('分数倒挂仅标记后位院校专业，调整顺序与移除前项会实时更新', async () => {
  const slots = emptySlots();
  const lower = catalog.find('9100cc0a9252');
  const higher = catalog.find('08a8f1f74e9b');
  slots[2] = { collegeCode: lower.collegeCode, id: lower.id };
  slots[3] = { collegeCode: higher.collegeCode, id: higher.id };

  await withApp(async ({ click }) => {
    const markedLetters = () => [...document.querySelectorAll('.score-inversion .rank')].map(element => element.textContent);
    assert.deepEqual(markedLetters(), ['D']);
    const names = [...document.querySelectorAll('.score-inversion .slot-picker.filled')].map(element => element.querySelector('span').textContent);
    assert.deepEqual(names, ['南京工业大学', '行政管理']);

    await click(document.querySelector('[aria-label="上移D志愿"]'));
    assert.deepEqual(markedLetters(), []);
    await click(document.querySelector('[aria-label="下移C志愿"]'));
    assert.deepEqual(markedLetters(), ['D']);
    await click(document.querySelector('[aria-label="移除C志愿"]'));
    assert.deepEqual(markedLetters(), []);
  }, { profile: { ...DEFAULT_PROFILE, total: '420' }, slots });
});

test('截图中的C、D、E志愿均高于B时全部标红，移除B后自动清除', async () => {
  const slots = emptySlots();
  ['3c59b7e31543', '9b3bfbdbf3ad', '59e3fae8fa36', 'bd03fba904ce', '99a7d28c9315'].forEach((id, index) => {
    slots[index] = { collegeCode: catalog.find(id).collegeCode, id };
  });

  await withApp(async ({ click }) => {
    const markedLetters = () => [...document.querySelectorAll('.score-inversion .rank')].map(element => element.textContent);
    assert.deepEqual(markedLetters(), ['C', 'D', 'E']);
    assert.deepEqual([...document.querySelectorAll('.score-inversion .line-cell:not(.previous) strong')].map(element => element.textContent), ['372', '341', '334']);
    assert.equal(document.querySelectorAll('.score-inversion .slot-picker.filled').length, 6);
    await click(document.querySelector('[aria-label="移除B志愿"]'));
    assert.deepEqual(markedLetters(), []);
  }, { profile: { ...DEFAULT_PROFILE, total: '420' }, slots });
});

test('手机院校与专业搜索可输入、点选，键盘高度变化和滚动均不会关闭选择框', async () => withApp(async ({ dom, viewport, act, input, click, fixture }) => {
  await click(document.querySelector('[aria-label="A志愿选择院校"]'));
  assert.ok(document.querySelector('.picker'));
  const search = document.querySelector('.picker-search input');
  await act(async () => search.focus());
  await input(search, '南京审计');
  assert.ok([...document.querySelectorAll('.picker-option')].every(e => e.textContent.includes('南京审计')));
  for (const height of [480, 320]) {
    await act(async () => { viewport.height = height; dom.window.innerHeight = height; viewport.dispatchEvent(new dom.window.Event('resize')); dom.window.dispatchEvent(new dom.window.Event('resize')); });
    assert.ok(document.querySelector('.picker')); assert.equal(search.value, '南京审计');
    assert.equal(document.querySelector('.picker').style.maxHeight, `${height - 24}px`);
  }
  await act(async () => { viewport.offsetTop = 40; viewport.dispatchEvent(new dom.window.Event('scroll')); dom.window.dispatchEvent(new dom.window.Event('scroll')); });
  assert.ok(document.querySelector('.picker'));
  const college = [...document.querySelectorAll('.picker-option')].find(e => e.textContent.includes('南京审计大学金审学院'));
  assert.ok(college); await click(college); assert.equal(document.querySelector('.picker'), null);
  await click(document.querySelector('[aria-label="A志愿选择专业"]'));
  await input(document.querySelector('.picker-search input'), '会计');
  const major = [...document.querySelectorAll('.picker-option')].find(e => e.textContent.includes('会计学'));
  assert.ok(major); await click(major);
  assert.equal(document.querySelector('.picker'), null);
  assert.equal(JSON.parse(localStorage.getItem(DRAFT_KEY)).slots[0].id, fixture.slots[0].id);
}));

test('单年专业在实际分析界面显示达线与顺序比例', async () => {
  const slots = emptySlots();
  ['c5aef3cfce3c', 'd981418f4d24'].forEach((id, i) => { slots[i] = { id, collegeCode: catalog.find(id).collegeCode }; });
  await withApp(async ({ click, act, dom, records }) => {
    await click([...document.querySelectorAll('button')].find(button => button.textContent === '模拟分析'));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 100)); });
    const table = document.querySelector('.report-table');
    assert.ok(table);
    const rows = [...table.querySelectorAll('tbody tr')];
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.match(row.cells[3].textContent, /\d+%/);
      assert.match(row.cells[4].textContent, /\d+%/);
      assert.match(row.cells[3].title, /2026 年参考/);
    }
    assert.ok(!document.querySelector('.modal').textContent.includes('暂不计算'));
    const labels = [...document.querySelectorAll('.report-overview>div>span')].map(label => label.textContent);
    assert.deepEqual(labels, ['成绩总分', '志愿数', '录取参考']);
    assert.ok(!document.querySelector('.report-overview').textContent.includes('%'));
    const reference = document.querySelector('[aria-label="录取参考"]');
    const chosen = rows.reduce((a, b) => parseInt(a.cells[4].textContent, 10) >= parseInt(b.cells[4].textContent, 10) ? a : b);
    assert.equal(reference.querySelector('strong').textContent, chosen.cells[1].textContent);
    assert.equal(reference.querySelector('b').textContent, chosen.cells[2].textContent);
    assert.equal(document.querySelectorAll('.report-table tr.active').length, 1);
    const draft = localStorage.getItem(DRAFT_KEY);
    const selector = document.querySelector('[aria-label="报考压力情景"]');
    const values = {};
    for (const pressure of ['increase', 'decrease']) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set.call(selector, pressure);
        selector.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      });
      values[pressure] = [...table.querySelectorAll('tbody tr')].map(row => parseFloat(row.cells[3].textContent.replace(/[<>%]/g, '')));
      assert.ok(document.querySelector('[aria-label="录取参考"] strong'));
    }
    values.increase.forEach((value, i) => assert.ok(value <= values.decrease[i]));
    assert.equal(localStorage.getItem(DRAFT_KEY), draft);
    assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
  }, { profile: { ...DEFAULT_PROFILE, category: '电子信息类', total: '420', cet: '520' }, slots });
});

test('管理文旧草稿显示语文，大类切换同步公共课名称且保留成绩合计', async () => {
  const fixture = {
    profile: { ...DEFAULT_PROFILE, category: '管理类(文)', entryMode: 'subjects', cet: '500', publicScore: '120', theory: '130', skill: '65', total: '400' },
    slots: emptySlots(),
  };
  await withApp(async ({ input, act, dom }) => {
    assert.ok(document.querySelector('[aria-label="大学语文成绩"]'));
    assert.equal(document.querySelector('.score-subject > span').textContent, '语文');
    await input(document.querySelector('[aria-label="大学语文成绩"]'), '121');
    assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '401');

    for (const [category, subject, label] of [
      ['管理类(理)', '高等数学', '高数'],
      ['文史类', '大学语文', '语文'],
      ['财经类', '高等数学', '高数'],
      ['管理类(文)', '大学语文', '语文'],
    ]) {
      await act(async () => {
        const select = document.querySelector('[aria-label="专业大类"]');
        select.value = category;
        select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      });
      assert.equal(document.querySelector('.score-subject > span').textContent, label);
      assert.equal(document.querySelector(`[aria-label="${subject}成绩"]`).value, '121');
      assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '401');
    }
  }, fixture);
});

test('分项实时合计、英日语切换与底部导航协同工作，手填总分可覆盖合计', async () => withApp(async ({ input, click, act, dom, records, fixture }) => {
  assert.ok(document.querySelector('.app-header [aria-label="专业大类"]'));
  const nav = document.querySelector('footer nav[aria-label="主导航"]');
  assert.ok(nav);
  assert.equal(nav.closest('footer').parentElement, document.querySelector('main'));
  assert.equal(nav.closest('footer').previousElementSibling, document.querySelector('.preference-panel'));
  await input(document.querySelector('[aria-label="四级成绩"]'), '470');
  await input(document.querySelector('[aria-label="高等数学成绩"]'), '120');
  await input(document.querySelector('[aria-label="专业理论成绩"]'), '13');
  await input(document.querySelector('[aria-label="专业实操成绩"]'), '70');
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '283');
  assert.equal(document.querySelector('.converted-score strong').textContent, '80');
  await click([...nav.querySelectorAll('button')].find(button => button.textContent === '历年分数线'));
  assert.equal(document.querySelector('.score-form'), null);
  await click([...nav.querySelectorAll('button')].find(button => button.textContent === '模拟志愿'));
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '283');
  const selector = document.querySelector('[aria-label="外语语种"]');
  assert.deepEqual([...selector.options].map(option => option.value), ['英语', '日语']);
  const select = async value => act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set.call(selector, value); selector.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
  await select('日语');
  await input(document.querySelector('[aria-label="日语折算成绩"]'), '95');
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '298');
  await select('英语');
  assert.equal(document.querySelector('[aria-label="四级成绩"]').value, '470');
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '283');
  await input(document.querySelector('[aria-label="高等数学成绩"]'), '151');
  assert.match(document.querySelector('[role="alert"]').textContent, /0—150/);
  await input(document.querySelector('[aria-label="高等数学成绩"]'), '120');
  await input(document.querySelector('[aria-label="成绩总分"]'), '399');
  for (const label of ['四级成绩', '高等数学成绩', '专业理论成绩', '专业实操成绩']) assert.equal(document.querySelector(`[aria-label="${label}"]`).value, '');
  assert.equal(document.querySelector('.converted-score strong').textContent, '—');
  await input(document.querySelector('[aria-label="四级成绩"]'), '500');
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '399');
  const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
  assert.equal(saved.profile.entryMode, 'total');
  assert.equal(saved.profile.publicScore, '');
  assert.equal(saved.slots[0].id, fixture.slots[0].id);
  assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
}));

test('网页保存、修改后载入及CSV导出保留同一方案，已有记录不被覆盖', async () => withApp(async ({ input, click, dom, records, fixture }) => {
  const button = (scope, name) => [...scope.querySelectorAll('button')].find(item => item.textContent === name);
  await input(document.querySelector('[aria-label="成绩总分"]'), '430');
  await click(button(document.querySelector('main'), '保存方案'));
  await input(document.querySelector('[aria-label="方案名称"]'), '核验方案');
  await click(button(document.querySelector('[role="dialog"]'), '保存'));
  const saved = JSON.parse(localStorage.getItem(RECORD_KEY));
  assert.equal(saved.length, 2);
  assert.equal(saved[0].name, '核验方案');
  assert.equal(saved[0].workspace.profile.total, '430');
  assert.deepEqual(saved[1], records[0]);

  await input(document.querySelector('[aria-label="成绩总分"]'), '311');
  await click(document.querySelector('[aria-label="移除A志愿"]'));
  await click(button(document.querySelector('footer'), '我的方案'));
  const card = [...document.querySelectorAll('.record-card')].find(item => item.querySelector('h2').textContent === '核验方案');
  await click(button(card, '载入方案'));
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '430');
  assert.equal(document.querySelector('[aria-label="四级成绩"]').value, '');
  assert.match(document.querySelector('[aria-label="A志愿选择院校"]').textContent, /南京审计大学金审学院/);
  assert.match(document.querySelector('[aria-label="A志愿选择专业"]').textContent, /会计学/);
  assert.deepEqual(JSON.parse(localStorage.getItem(DRAFT_KEY)).slots, fixture.slots);

  let exported, downloadName;
  const originalCreate = URL.createObjectURL, originalClick = dom.window.HTMLAnchorElement.prototype.click;
  URL.createObjectURL = blob => { exported = blob; return 'blob:csv-audit'; };
  dom.window.HTMLAnchorElement.prototype.click = function () { downloadName = this.download; };
  try {
    await click(button(document.querySelector('main'), '导出'));
    const csv = await exported.text();
    assert.deepEqual([...new Uint8Array(await exported.arrayBuffer()).slice(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.match(csv, /430/);
    assert.ok(csv.includes('"A","南京审计大学金审学院","会计学","348","348","120","18000","不限"'));
    assert.doesNotMatch(csv, /计划未接入|依据小程序|不等同/);
    assert.match(downloadName, /430分\.csv$/);
  } finally {
    URL.createObjectURL = originalCreate;
    dom.window.HTMLAnchorElement.prototype.click = originalClick;
  }
}));

test('标题旁省控线支持五年切换和大类联动，查看历史不改动成绩及志愿', async () => withApp(async ({ act, click, dom, records }) => {
  const selector = document.querySelector('[aria-label="省控线年份"]');
  assert.equal(selector.value, '2026');
  assert.equal(selector.options.length, 5);
  const draft = localStorage.getItem(DRAFT_KEY);
  const select = async (element, value) => act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set.call(element, value);
    element.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  for (const [year, value] of [['2026', '263'], ['2025', '262'], ['2024', '220'], ['2023', '276'], ['2022', '259']]) {
    await select(selector, year);
    assert.equal(document.querySelector('.header-control .header-select > span').textContent, year + '省控线');
    assert.equal(document.querySelector(`[aria-label="${year}省控线分数"]`).textContent, value);
    assert.equal(localStorage.getItem(DRAFT_KEY), draft);
  }
  assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
  await select(document.querySelector('.app-header [aria-label="专业大类"]'), '电子信息类');
  assert.equal(document.querySelector('.header-category > .header-select > span').textContent, '电子信息类');
  assert.equal(selector.value, '2022');
  assert.equal(document.querySelector('[aria-label="2022省控线分数"]').textContent, '125');
  assert.equal(document.querySelector('.header-control-note').textContent, '不含技能分');
  const navigation = document.querySelector('footer');
  await click([...navigation.querySelectorAll('button')].find(button => button.textContent === '省控线'));
  await click([...navigation.querySelectorAll('button')].find(button => button.textContent === '模拟志愿'));
  assert.equal(selector.value, '2022');
  assert.equal(document.querySelector('[aria-label="2022省控线分数"]').textContent, '125');
}));

test('单科实操4再手填总分4会清空该科目，保留总分和已有志愿', async () => withApp(async ({ input, fixture, records }) => {
  await input(document.querySelector('[aria-label="专业实操成绩"]'), '4');
  await input(document.querySelector('[aria-label="成绩总分"]'), '4');
  assert.equal(document.querySelector('[aria-label="成绩总分"]').value, '4');
  for (const label of ['四级成绩', '高等数学成绩', '专业理论成绩', '专业实操成绩']) assert.equal(document.querySelector(`[aria-label="${label}"]`).value, '');
  assert.equal(document.querySelector('.converted-score strong').textContent, '—');
  const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
  assert.equal(saved.profile.total, '4');
  assert.equal(saved.profile.skill, '');
  assert.deepEqual(saved.slots, fixture.slots);
  assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
}));

test('英语包含不限专业，日语排除限英语，切回英语恢复原专业', async () => withApp(async ({ act, click, dom, records }) => {
  const selector = document.querySelector('[aria-label="外语语种"]');
  const select = async value => act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set.call(selector, value);
    selector.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  await select('英语');
  await click(document.querySelector('[aria-label="B志愿选择院校"]'));
  const englishCount = document.querySelectorAll('.picker-option').length;
  const xiaozhuang = [...document.querySelectorAll('.picker-option')].find(item => item.textContent.includes('南京晓庄学院'));
  assert.ok(xiaozhuang);
  await click(xiaozhuang);
  assert.match(document.querySelector('[aria-label="B志愿选择专业"]').textContent, /财务管理/);
  assert.equal(document.querySelector('.selected-count strong').textContent, '2');
  await select('日语');
  assert.equal(document.querySelector('[aria-label="B志愿选择院校"]').textContent, '选择院校');
  assert.equal(document.querySelector('[aria-label="B志愿选择专业"]').textContent, '选择专业');
  assert.equal(document.querySelector('.selected-count strong').textContent, '1');
  await click(document.querySelector('[aria-label="B志愿选择院校"]'));
  assert.ok(document.querySelectorAll('.picker-option').length < englishCount);
  assert.ok([...document.querySelectorAll('.picker-option')].every(item => !item.textContent.includes('南京晓庄学院')));
  await click(document.querySelector('[aria-label="关闭选择列表"]'));
  await select('英语');
  assert.match(document.querySelector('[aria-label="B志愿选择院校"]').textContent, /南京晓庄学院/);
  assert.match(document.querySelector('[aria-label="B志愿选择专业"]').textContent, /财务管理/);
  assert.equal(document.querySelector('.selected-count strong').textContent, '2');
  assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
}));

test('打开旧语种草稿时显示英语并恢复英语志愿备份，保存记录保持原样', async () => {
  const major = catalog.majors.find(item => item.category === '财经类' && item.collegeCode === '1120');
  const current = emptySlots(), previous = emptySlots(); previous[1] = { collegeCode: major.collegeCode, id: major.id };
  await withApp(async ({ records }) => {
    const selector = document.querySelector('[aria-label="外语语种"]');
    assert.deepEqual([...selector.options].map(option => option.value), ['英语', '日语']);
    assert.equal(selector.value, '英语');
    assert.match(document.querySelector('[aria-label="B志愿选择院校"]').textContent, /南京晓庄学院/);
    assert.match(document.querySelector('[aria-label="B志愿选择专业"]').textContent, /财务管理/);
    assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
  }, { profile: { ...DEFAULT_PROFILE, category: '财经类', language: '英语', languageFilter: '不限', total: '420' }, slots: current, slotsByLanguage: { 英语: previous, 不限: current } });
});

test('2027 停招院校不能通过历史草稿、保存方案或院校搜索恢复', async () => {
  const slots = emptySlots();
  slots[0] = { collegeCode: '1111', id: '01f4f924ea6d' };
  slots[1] = { collegeCode: '1128', id: 'a73cb5027944' };
  await withApp(async ({ click, input, records }) => {
    const verify = () => {
      assert.equal(document.querySelector('[aria-label="A志愿选择院校"]').textContent, '选择院校');
      assert.equal(document.querySelector('[aria-label="B志愿选择专业"]').textContent, '信息工程');
    };
    verify();
    await click([...document.querySelectorAll('footer button')].find(b => b.textContent.includes('我的方案')));
    await click(document.querySelector('.record-card .button'));
    verify();
    assert.deepEqual(JSON.parse(localStorage.getItem(RECORD_KEY)), records);
    await click(document.querySelector('[aria-label="A志愿选择院校"]'));
    await input(document.querySelector('.picker-search input'), '1111');
    assert.equal(document.querySelectorAll('.picker-option').length, 0);
  }, { profile: { ...DEFAULT_PROFILE, category: '电子信息类', total: '420' }, slots });
});

test('2027 新增院校无历史分数也可填，计划人数与投档线分开显示', async () => {
  await withApp(async ({ click, input }) => {
    await click(document.querySelector('[aria-label="A志愿选择院校"]'));
    await input(document.querySelector('.picker-search input'), '江苏建筑职业技术大学');
    await click(document.querySelector('.picker-option'));
    assert.equal(document.querySelector('[aria-label="A志愿选择专业"]').textContent, '装备智能化技术');
    assert.equal(document.querySelector('.cutoff-score strong').textContent, '—');
    assert.equal(document.querySelector('.cutoff-meta > span').textContent, '27计划 80');
    assert.equal(document.querySelector('.cutoff-meta .plan-change.new').textContent, '新增');
    await click(document.querySelector('[aria-label="A志愿专业条件"]'));
    assert.match(document.querySelector('.detail-list').textContent, /2027 计划80 人/);
  }, { profile: { ...DEFAULT_PROFILE, category: '机械工程类', total: '380' }, slots: emptySlots() });
});
