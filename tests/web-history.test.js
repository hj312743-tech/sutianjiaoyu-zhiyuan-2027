const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const history = require('../web/data/historical-cutoffs.json');
const colleges = require('../web/data/college-originals.json');
const originals = require('../web/data/originals.json');
const controls = require('../web/data/controls.json');
const emblems = require('../web/data/emblems.json');
const sources = require('../web/data/sources.json');
const categories = require('../web/data/category-originals.json');
const root = path.resolve(__dirname, '..');
const assetPath = asset => path.join(root, 'web', asset);
const exists = asset => fs.existsSync(assetPath(asset)) || fs.existsSync(path.join(root, 'miniprogram', asset));

test('各年份大类表覆盖全部原表记录，按分数降序且同分保留原顺序', () => {
  for (const [year, tables] of Object.entries(categories)) {
    assert.equal(tables.length, 21);
    const covered = new Set();
    for (const table of tables) {
      assert.equal(table.rows, history[year].filter(r => r.category === table.category).length);
      assert.equal(table.scores.length, table.rows);
      assert.equal(table.sourceRows.length, table.rows);
      for (let i = 0; i < table.rows; i++) {
        const index = table.sourceRows[i] - 1;
        assert.ok(!covered.has(index)); covered.add(index);
        assert.equal(history[year][index].category, table.category);
        assert.equal(history[year][index].score, table.scores[i]);
        if (i) {
          assert.ok(table.scores[i - 1] >= table.scores[i]);
          if (table.scores[i - 1] === table.scores[i]) assert.ok(table.sourceRows[i - 1] < table.sourceRows[i]);
        }
      }
      const bytes = fs.readFileSync(assetPath(table.image));
      assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), table.sha256);
    }
    assert.equal(covered.size, history[year].length);
  }
});

test('five-year college indexes cover every official row exactly once', () => {
  const expected = { 2022: [488, 50], 2023: [486, 52], 2024: [489, 50], 2025: [474, 49], 2026: [512, 54] };
  assert.deepEqual(Object.keys(colleges).sort(), Object.keys(expected).sort());
  for (const [year, [rowCount, collegeCount]] of Object.entries(expected)) {
    assert.equal(history[year].length, rowCount);
    assert.equal(colleges[year].length, collegeCount);
    assert.equal(colleges[year].reduce((n, c) => n + c.rows, 0), rowCount);
    const document = originals.find(d => d.id === `cutoffs${year}`);
    assert.ok(sources.find(s => s.id === document.id)?.url.includes('jseea.cn'));
    for (const college of colleges[year]) {
      const rows = history[year].filter(r => r.collegeCode === college.code);
      assert.equal(college.rows, rows.length);
      assert.ok(rows.every(r => r.college === college.name));
      assert.ok(exists(college.image), college.image);
      assert.ok(college.pages.every(p => p > 0 && p <= document.pages.length));
    }
    for (const page of document.pages) assert.ok(exists(page), page);
  }
});

test('all college cards have an archived, sourced high-resolution emblem', () => {
  for (const college of Object.values(colleges).flat()) {
    const emblem = emblems[college.name];
    assert.ok(emblem, college.name);
    assert.ok(emblem.source.startsWith('https://'));
    const bytes = fs.readFileSync(assetPath(emblem.asset));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), emblem.sha256);
    if (emblem.format === 'svg') {
      assert.match(bytes.toString(), /<svg/);
      assert.doesNotMatch(bytes.toString(), /<script\b|<foreignObject\b/i);
    } else {
      assert.ok(emblem.width >= 400 && emblem.height >= 400, college.name);
    }
  }
});

test('2022 and 2023 province scores agree by category with the official tables', () => {
  const expected = {
    '财经类': [259, 276], '管理类(文)': [272, 277], '管理类(理)': [168, 274],
    '计算机类': [331, 346], '电子信息类': [125, 229], '机械工程类': [201, 217],
    '音乐类': [243, 311], '美术设计类': [279, 280], '化工生物类': [229, 289],
    '文史类': [330, 329], '土木建筑类': [288, 313], '新闻传播类': [297, 292],
    '医护类(文)': [319, 299], '医护类(理)': [289, 299], '日语类': [309, 262],
    '英语类': [334, 338], '法学类': [296, 301], '教育类': [338, 362],
    '资源环境类': [225, 189], '农林类': [280, 237], '食品类': [267, 294],
  };
  assert.equal(controls.length, 21);
  for (const row of controls) {
    assert.deepEqual([row.scores[2022], row.scores[2023]], expected[row.category]);
    assert.equal(Object.keys(row.scores).length, 5);
    if (['电子信息类', '音乐类'].includes(row.category)) assert.equal(row.notes[2022], '不含技能分');
  }
  for (const year of [2022, 2023, 2024, 2025, 2026]) {
    const doc = originals.find(d => d.id === `controls${year}`);
    assert.ok(doc);
    if (doc.pages) doc.pages.forEach(p => assert.ok(exists(p), p));
    else assert.equal(doc.table.length, 22);
    assert.ok(sources.find(s => s.id === doc.id)?.url);
  }
});
