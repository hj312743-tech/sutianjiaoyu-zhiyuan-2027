const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../miniprogram/utils/catalog');
const model = require('../web/model.cjs');
const { evaluate } = require('../scripts/backtest-web-model.cjs');
const profile = { mode: 'total', total: 330, category: '计算机类', language: '英语', uncertainty: 10, vocationalCode: '510201' };
const pool = catalog.majors.filter(m => m.category === profile.category && catalog.eligibility(m, profile).ok && model.estimate(m));
const ids = pool.slice(0, 6).map(m => m.id);

test('网页模型使用多年可比记录，并排除2022年不可比的技能计分大类', () => {
  assert.equal(ids.length, 6);
  assert.ok(pool.some(m => model.estimate(m).years.length >= 4));
  const finance = catalog.queryMajors.find(m => m.collegeCode === '1342' && m.category === '财经类' && m.major === '财务管理');
  assert.equal(model.historyFor(finance).find(row => row.year === 2024).score, 353);
  for (const major of catalog.majors) {
    const estimate = model.estimate(major);
    if (!estimate) continue;
    assert.ok(estimate.years[0] <= 2026);
    if (major.history.some(h => h.year === 2026)) assert.equal(estimate.years[0], 2026);
    assert.ok(estimate.mean >= catalog.control(major.category, 2026) && estimate.mean <= 500);
    assert.ok(estimate.sigma >= 10 && estimate.sigma <= 45);
    if (['电子信息类', '音乐类'].includes(major.category)) assert.ok(!estimate.years.includes(2022));
  }
});

test('历史留年回测无未来投档分泄漏，两年的参考分误差均改善', () => {
  const report = evaluate();
  assert.ok(report.records > 700);
  assert.ok(report.modelMAE < report.baselineMAE);
  for (const year of Object.values(report.byYear)) assert.ok(year.modelMAE < year.baselineMAE);
});

test('网页联合模拟保持重复稳定、分数单调以及排序和增加志愿的一致性', () => {
  const a = model.simulate(profile, ids), repeated = model.simulate(profile, ids);
  assert.equal(a.modelVersion, model.VERSION);
  assert.deepEqual(a.results.map(r => r.probability), repeated.results.map(r => r.probability));
  const reversed = model.simulate(profile, ids.slice().reverse());
  assert.equal(reversed.overall, a.overall);
  for (const row of a.results) assert.equal(row.probability, reversed.results.find(r => r.id === row.id).probability);
  assert.ok(Math.abs(a.results.reduce((n, r) => n + r.orderedProbability, 0) - a.overall) <= .5);
  assert.ok(a.overall >= model.simulate(profile, ids.slice(0, 3)).overall);
  let previous = model.simulate({ ...profile, total: 200 }, ids);
  for (const total of [250, 300, 350, 400, 450]) {
    const next = model.simulate({ ...profile, total }, ids);
    assert.ok(next.overall >= previous.overall);
    next.results.forEach((row, i) => assert.ok(row.probability >= previous.results[i].probability));
    previous = next;
  }
});

test('无匹配投档记录不混用其他专业，低分和报考条件不会被新模型绕过', () => {
  const missing = catalog.majors.find(m => !model.estimate(m));
  assert.ok(missing);
  const missingProfile = { ...profile, category: missing.category };
  const known = catalog.majors.find(m => m.category === missing.category && model.estimate(m) && catalog.eligibility(m, missingProfile).ok);
  const partial = model.simulate(missingProfile, [known.id, missing.id]);
  assert.equal(partial.overall, null);
  assert.equal(partial.results[1].probability, null);
  const low = model.simulate({ ...profile, total: 0, uncertainty: 0 }, ids);
  assert.equal(low.overall, 0);
  assert.ok(low.results.every(r => r.probability === 0));
  assert.throws(() => model.simulate({ ...profile, language: 'invalid' }, ids));
  assert.throws(() => model.simulate(profile, [ids[0], ids[0]]));
});

test('单年投档记录保留最新参考线，波动使用历年同类数据且不读取未来记录', () => {
  const sparse = catalog.find('c5aef3cfce3c');
  const estimate = model.estimate(sparse);
  assert.equal(estimate.basis, 'single-year');
  assert.equal(estimate.mean, 406);
  assert.equal(estimate.older, null);
  assert.ok(estimate.sigma >= 18);
  assert.ok(estimate.volatility.samples > 100);
  assert.deepEqual(estimate.volatility.years, [2026, 2025, 2024, 2023]);
  const prior = model.historicalVolatility(sparse, 2025);
  assert.ok(prior.samples > 0);
  assert.ok(prior.years.every(year => year <= 2025));
  assert.ok(!prior.years.includes(2022));
  const oldOnly = Object.values(require('../web/data/historical-cutoffs.json')).flat().find(row => {
    const rows = model.historyFor(row, 2024);
    return rows.length && rows[0].year < 2024;
  });
  assert.ok(oldOnly);
  const olderEstimate = model.estimate(oldOnly, { latestYear: 2024, referenceYear: 2026 });
  assert.ok(olderEstimate && olderEstimate.years[0] < 2024);
});

test('在招的八个电子信息类志愿可联合分析并输出顺序命中比例', () => {
  const selections = [['1242', '自动化'], ['1242', '电子信息工程'], ['1120', '自动化'], ['1128', '信息工程'], ['1222', '轨道交通信号与控制'], ['1136', '电气工程及自动化'], ['1203', '微电子科学与工程'], ['1211', '电气工程及自动化']];
  const selected = selections.map(([code, name]) => catalog.majors.find(m => m.collegeCode === code && m.major === name && m.category === '电子信息类'));
  assert.ok(selected.every(Boolean));
  const result = model.simulate({ ...profile, category: '电子信息类', total: 420 }, selected.map(m => m.id));
  assert.ok(result.overall > 0);
  assert.ok(result.results.every(row => row.probability != null && row.orderedProbability != null));
  assert.ok(Math.abs(result.results.reduce((sum, row) => sum + row.orderedProbability, 0) - result.overall) <= .5);
  assert.equal(result.results[4].model.basis, 'single-year');
  assert.equal(result.results[7].model.basis, 'single-year');
  assert.equal(catalog.majors.filter(m => model.estimate(m)).length, 491);
});

test('录取参考选择当前顺序的首次命中最高项，平分保留前位且资料不足不指定学校', () => {
  const rows = [{ id: 'A', probability: 60, orderedProbability: 58 }, { id: 'B', probability: 99, orderedProbability: 40 }];
  assert.equal(model.admissionReference(rows).id, 'A');
  assert.equal(model.admissionReference([{ ...rows[0], orderedProbability: 40 }, rows[1]]).id, 'A');
  assert.equal(model.admissionReference(rows.map(row => ({ ...row, orderedProbability: null }))), null);
  assert.equal(model.admissionReference(rows.map(row => ({ ...row, orderedProbability: 0 }))), null);
  const report = model.simulate(profile, ids);
  assert.equal(report.admissionReference.orderedProbability, Math.max(...report.results.map(row => row.orderedProbability)));
});

test('趋势使用受限外推，最新投档线不是下一年录取的硬门槛', () => {
  const samples = [2026, 2025, 2024].map((year, i) => ({ row: { year }, gap: 120 - i * 10, weight: .5 ** i }));
  assert.equal(model.trendFor(samples).annualChange, 10);
  assert.equal(model.trendFor(samples).adjustment, 1.5);
  assert.equal(model.trendFor(samples.map(s => ({ ...s, gap: s.gap * 10 }))).adjustment, 3);
  assert.equal(model.trendFor(samples.map(s => ({ ...s, gap: -s.gap * 10 }))).adjustment, -3);
  const major = catalog.find('c5aef3cfce3c');
  const report = model.simulate({ ...profile, category: major.category, total: 401, uncertainty: 0 }, [major.id]);
  assert.ok(report.score < model.historyFor(major)[0].score);
  assert.ok(report.results[0].probability > 0 && report.results[0].probability < 100);
});

test('招生规模只改变波动，未来计划不进入历史估算；竞争情景不会伪造报考人数', () => {
  const major = catalog.find('c5aef3cfce3c');
  assert.ok(model.estimate({ ...major, plan: 10 }).sigma >= model.estimate({ ...major, plan: 100 }).sigma);
  assert.equal(model.estimate({ ...catalog.find('91c43dd13403'), plan: 10 }, { latestYear: 2025 }).capacityFactor, 1);
  const competition = model.competitionModel(major.category, 2025);
  assert.equal(competition.applicants, null);
  assert.ok(competition.years.every(year => year <= 2025));
  const stable = model.simulate(profile, ids, { pressure: 'stable' });
  const increase = model.simulate(profile, ids, { pressure: 'increase' });
  const decrease = model.simulate(profile, ids, { pressure: 'decrease' });
  assert.ok(increase.overall <= stable.overall && stable.overall <= decrease.overall);
  stable.results.forEach((row, i) => assert.ok(increase.results[i].probability <= row.probability && row.probability <= decrease.results[i].probability));
  assert.throws(() => model.simulate(profile, ids, { pressure: 'unknown' }));
});

test('分项成绩由统一校验结果进入模拟，不使用过期缓存总分', () => {
  const result = model.simulate({ ...profile, entryMode: 'subjects', total: '999', publicScore: '120', theory: '13', skill: '70', cet: '470' }, ids);
  assert.equal(result.score, 283);
  assert.equal(result.profile.total, 283);
});
