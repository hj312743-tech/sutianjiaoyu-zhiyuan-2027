const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../miniprogram/utils/catalog');
const score = require('../miniprogram/utils/score');
const model = require('../miniprogram/utils/model');
const { DEFAULT_PROFILE: blankProfile, emptySlots, cleanWorkspace, cleanDraft, updateDraftProfile, updateDraftSlots, matchesLanguage, idsFromSlots, moveSlot, getScoreInversions, validateWebProfile, validateWorkspace, exportCsv } = require('../web/state.cjs');
const DEFAULT_PROFILE = { ...blankProfile, languageFilter: '英语', total: '295', cet: '500' };
const eligible = catalog.majors.filter(m => m.category === DEFAULT_PROFILE.category && catalog.eligibility(m, DEFAULT_PROFILE).ok);
const slot = major => ({ collegeCode: major.collegeCode, id: major.id });

test('计划对比按2026总计划统计，含专项且同一专业的文理计划分别计算', () => {
  const plans = require('../web/data/plans-2026.json');
  assert.equal(Object.values(plans).reduce((total, n) => total + n, 0), 30417);
  assert.equal(plans['1110|管理类(理)|行政管理'], 30);
  assert.equal(plans['1807|管理类(文)|养老服务管理'], 85);
  assert.equal(plans['1807|管理类(理)|养老服务管理'], 15);
  for (const m of catalog.majors) {
    const key = [m.collegeCode, m.category, m.major].join('|');
    assert.equal(Object.hasOwn(plans, key), m.history.some(row => row.year === 2026), key);
  }
});

test('分数倒挂比较跳过空位和缺少当年分数的志愿', () => {
  const lower = catalog.find('9100cc0a9252');
  const higher = catalog.find('08a8f1f74e9b');
  const slots = emptySlots();
  assert.deepEqual(getScoreInversions(slots), Array(8).fill(false));
  slots[1] = slot(lower);
  slots[2] = { collegeCode: higher.collegeCode, id: '' };
  slots[5] = slot(higher);
  assert.deepEqual(getScoreInversions(slots), [false, false, false, false, false, true, false, false]);

  const missingCurrent = catalog.queryMajors.find(major => !major.history.some(row => row.year === 2026));
  assert.ok(missingCurrent);
  slots[3] = slot(missingCurrent);
  assert.deepEqual(getScoreInversions(slots), [false, false, false, false, false, true, false, false]);

  const equalScores = ['f234c72a99af', 'a14510913a62'].map(id => catalog.find(id));
  assert.ok(equalScores.every(major => catalog.decorate(major).line2026 === 358));
  assert.deepEqual(getScoreInversions(equalScores.map(slot)), [false, false]);
});

test('后位志愿高于任一前位分数即标红，连续下降仍会比较更早的低分', () => {
  const majors = ['3c59b7e31543', '9b3bfbdbf3ad', '59e3fae8fa36', 'bd03fba904ce', '99a7d28c9315'].map(id => catalog.find(id));
  assert.deepEqual(majors.map(major => catalog.decorate(major).line2026), [375, 228, 372, 341, 334]);
  const slots = majors.map(slot);
  assert.deepEqual(getScoreInversions(slots), [false, false, true, true, true]);
  const descending = [slots[0], slots[2], slots[3], slots[4], slots[1]];
  assert.deepEqual(getScoreInversions(descending), [false, false, false, false, false]);
});

test('网页版使用小程序成绩规则和同一模拟引擎', () => {
  assert.equal(score.validateProfile(DEFAULT_PROFILE).total, 295);
  const slots = emptySlots(); slots[0] = slot(eligible[0]);
  const { ids, total } = validateWorkspace(DEFAULT_PROFILE, slots);
  const report = model.simulate(DEFAULT_PROFILE, ids);
  assert.equal(total, 295); assert.equal(report.score, total);
  assert.equal(report.results[0].id, eligible[0].id); assert.equal(report.iterations, 10000);
});
test('读取持久化草稿会剔除重复、未知与跨类别专业', () => {
  const foreign = catalog.majors.find(m => m.category !== DEFAULT_PROFILE.category);
  const result = cleanWorkspace({ profile: DEFAULT_PROFILE, slots: [slot(eligible[0]), slot(eligible[0]), slot(foreign), { id: 'unknown' }] });
  assert.deepEqual(idsFromSlots(result.slots), [eligible[0].id]);
  assert.equal(result.slots.length, 8);
  assert.equal(result.slots[1].collegeCode, eligible[0].collegeCode);
});
test('当前语种的志愿校验会剔除不符合报考条件的专业', () => {
  const english = eligible.find(m => m.language === '限英语');
  assert.ok(english);
  const result = cleanWorkspace({ profile: { ...DEFAULT_PROFILE, language: '日语' }, slots: [slot(english)] });
  assert.equal(result.slots[0].id, '');
});

test('八个英语志愿切换日语再返回后，专业及排序完整恢复', () => {
  const english = eligible.find(m => m.language === '限英语');
  const selected = [english, ...eligible.filter(m => m.id !== english.id).slice(0, 7)];
  assert.equal(selected.length, 8);
  const before = cleanDraft({ profile: DEFAULT_PROFILE, slots: selected.map(slot) });
  const japanese = updateDraftProfile(before, 'language', '日语');
  assert.ok(!idsFromSlots(japanese.slots).includes(english.id));
  const restored = updateDraftProfile(japanese, 'language', '英语');
  assert.deepEqual(restored.slots, before.slots);
  assert.equal(restored.profile.cet, '500');
  assert.equal(validateWorkspace(restored.profile, restored.slots).ids.length, 8);
});

test('分别编辑两种语种的志愿并刷新，互不覆盖且保留空位', () => {
  const englishSlots = emptySlots(); englishSlots[0] = slot(eligible[0]); englishSlots[7] = slot(eligible[1]);
  let draft = cleanDraft({ profile: DEFAULT_PROFILE, slots: englishSlots });
  draft = updateDraftProfile(draft, 'language', '日语');
  const japaneseMajors = catalog.majors.filter(m => m.category === draft.profile.category && catalog.eligibility(m, draft.profile).ok);
  assert.ok(japaneseMajors.length >= 2);
  const japaneseSlots = emptySlots(); japaneseSlots[2] = slot(japaneseMajors[0]); japaneseSlots[5] = slot(japaneseMajors[1]);
  draft = updateDraftSlots(draft, japaneseSlots);
  draft = cleanDraft(JSON.parse(JSON.stringify(draft)));
  draft = updateDraftProfile(draft, 'language', '英语');
  assert.deepEqual(draft.slots, englishSlots);
  draft = updateDraftProfile(draft, 'language', '日语');
  assert.deepEqual(draft.slots, japaneseSlots);
  draft = updateDraftSlots(draft, emptySlots());
  draft = updateDraftProfile(updateDraftProfile(draft, 'language', '英语'), 'language', '日语');
  assert.deepEqual(draft.slots, emptySlots());
});

test('更换专业大类后语种草稿不会带回其他大类的志愿', () => {
  let draft = cleanDraft({ profile: DEFAULT_PROFILE, slots: [slot(eligible[0])] });
  draft = updateDraftProfile(draft, 'language', '日语');
  draft = updateDraftProfile(draft, 'category', '财经类');
  draft = updateDraftProfile(draft, 'language', '日语');
  draft = updateDraftProfile(draft, 'language', '英语');
  assert.equal(idsFromSlots(draft.slots).length, 0);
});
test('排序保留八个位置及原始对象，模拟顺序跟随填报顺序', () => {
  const slots = emptySlots(); slots[0] = slot(eligible[0]); slots[2] = slot(eligible[1]);
  const result = moveSlot(slots, 2, 0);
  assert.deepEqual(idsFromSlots(result), [eligible[1].id, eligible[0].id]);
  assert.equal(result.length, 8); assert.equal(slots[0].id, eligible[0].id);
  assert.equal(moveSlot(slots, 0, 9), slots);
});
test('空表、重复志愿与超出范围的成绩无法提交模拟或导出', () => {
  assert.throws(() => validateWorkspace(DEFAULT_PROFILE, emptySlots()), /至少一个/);
  assert.throws(() => validateWorkspace(DEFAULT_PROFILE, [slot(eligible[0]), slot(eligible[0])]), /不重复/);
  assert.throws(() => validateWorkspace({ ...DEFAULT_PROFILE, total: 501 }, [slot(eligible[0])]), /0—500/);
  assert.throws(() => exportCsv({ ...DEFAULT_PROFILE, mode: 'total', total: 501 }, [slot(eligible[0])]), /0—500/);
});
test('CSV 保留空位后的志愿字母、两年历史分数和中文编码标识', () => {
  const slots = emptySlots(); slots[2] = slot(eligible[0]); slots[5] = slot(eligible[1]);
  const csv = exportCsv(DEFAULT_PROFILE, slots);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /"C",/); assert.match(csv, /"F",/);
  assert.ok(csv.indexOf(eligible[0].major) < csv.indexOf(eligible[1].major));
  assert.match(csv, /2026投档线/); assert.match(csv, /2025投档线/);
  assert.equal(csv.split('\r\n').length, 4);
  assert.ok(csv.split('\r\n').at(-1).startsWith('"F",'));
  assert.equal(JSON.parse(csv.split('\r\n')[0].split(',')[0].replace('\uFEFF', '')), '2027江苏专转本模拟志愿填报');
});
test('损坏的本机草稿恢复为可用的默认工作台', () => {
  for (const value of [null, [], 'invalid', { profile: { category: '不存在' } }]) {
    const result = cleanWorkspace(value); assert.deepEqual(result.profile, blankProfile); assert.equal(result.slots.length, 8);
  }
});

test('统一总分表单保留四级换算，总分不重复加分', () => {
  assert.equal(validateWebProfile(DEFAULT_PROFILE).total, 295);
  assert.equal(score.english(500), 85);
  assert.equal(validateWebProfile({ ...DEFAULT_PROFILE, cet: '600' }).total, 295);
  assert.equal(score.english(600), 102);
  for (const [input, output] of [[425, 72], [500, 85], [503, 86], [650, 111], [710, 120]]) assert.equal(score.english(input), output);
  for (let input = 0; input <= 710; input++) assert.equal(score.english(input), Math.min(120, Math.round(input * 17 / 100)));
  assert.throws(() => validateWebProfile({ ...DEFAULT_PROFILE, cet: '711' }), /0—710/);
  assert.equal(validateWebProfile({ ...DEFAULT_PROFILE, cet: '' }).total, 295);
});
test('既有分科草稿迁移成统一总分，志愿顺序保留', () => {
  const legacy = { ...DEFAULT_PROFILE, mode: 'subjects', total: '999', cet: '500', publicScore: '70', theory: '70', skill: '70' };
  const result = cleanWorkspace({ profile: legacy, slots: [slot(eligible[0])] });
  assert.equal(result.profile.mode, 'total');
  assert.equal(result.profile.total, '295');
  assert.deepEqual(idsFromSlots(result.slots), [eligible[0].id]);
});

test('分项填写完整后整数换算并自动合计，手填总分优先且不会重复加外语', () => {
  let draft = cleanDraft({ profile: DEFAULT_PROFILE, slots: [slot(eligible[0])] });
  draft = updateDraftProfile(draft, 'cet', '470');
  assert.equal(draft.profile.total, '295');
  for (const [key, value] of [['publicScore', '120'], ['theory', '13'], ['skill', '70']]) draft = updateDraftProfile(draft, key, value);
  assert.equal(draft.profile.entryMode, 'subjects');
  assert.equal(draft.profile.total, '283');
  assert.equal(validateWebProfile(draft.profile).total, 283);
  const restored = cleanDraft(JSON.parse(JSON.stringify(draft)));
  assert.equal(restored.profile.entryMode, 'subjects');
  assert.equal(restored.profile.publicScore, '120');
  assert.equal(validateWebProfile(restored.profile).total, 283);
  draft = updateDraftProfile(restored, 'total', '350');
  for (const key of ['cet', 'japanese', 'publicScore', 'theory', 'skill']) assert.equal(draft.profile[key], '');
  draft = updateDraftProfile(draft, 'cet', '500');
  assert.equal(draft.profile.entryMode, 'total');
  assert.equal(validateWebProfile(draft.profile).total, 350);
  draft = updateDraftProfile(draft, 'publicScore', '125');
  assert.equal(draft.profile.total, '');
  draft = updateDraftProfile(draft, 'theory', '13');
  draft = updateDraftProfile(draft, 'skill', '70');
  assert.equal(validateWebProfile(draft.profile).total, 293);
});

test('手填总分等于分项合计时保留成绩，不一致时清空双语外语及分项且保留志愿', () => {
  for (const [language, sum] of [['英语', 250], ['日语', 260]]) {
    const base = cleanDraft({ profile: { ...DEFAULT_PROFILE, language, languageFilter: language, entryMode: 'subjects', cet: '500', japanese: '95', publicScore: '55', theory: '55', skill: '55' }, slots: [slot(eligible.find(m => m.language === '不限'))] });
    const before = JSON.stringify(base);
    const matching = updateDraftProfile(base, 'total', `${sum}.00`);
    assert.equal(matching.profile.entryMode, 'subjects');
    for (const key of ['cet', 'japanese', 'publicScore', 'theory', 'skill']) assert.equal(matching.profile[key], base.profile[key]);
    const reentered = updateDraftProfile(matching, language === '英语' ? 'cet' : 'japanese', language === '英语' ? '600' : '100');
    assert.equal(validateWebProfile(reentered.profile).total, language === '英语' ? 267 : 265);
    const changed = updateDraftProfile(matching, 'total', '500');
    assert.equal(changed.profile.total, '500');
    assert.equal(validateWebProfile(changed.profile).total, 500);
    for (const key of ['cet', 'japanese', 'publicScore', 'theory', 'skill']) assert.equal(changed.profile[key], '');
    assert.deepEqual(changed.slots, base.slots);
    assert.deepEqual(changed.slotsByLanguage, base.slotsByLanguage);
    assert.equal(JSON.stringify(base), before);
    assert.deepEqual(cleanDraft(JSON.parse(JSON.stringify(changed))).profile, changed.profile);
  }
});

test('载入完整分项与手填总分不一致的旧方案时修正显示，原记录保持原样', () => {
  const original = { profile: { ...DEFAULT_PROFILE, entryMode: 'total', total: '500', cet: '500', japanese: '95', publicScore: '55', theory: '55', skill: '55' }, slots: [slot(eligible[0])] };
  const before = JSON.stringify(original);
  const loaded = cleanDraft(original);
  assert.equal(loaded.profile.total, '500');
  for (const key of ['cet', 'japanese', 'publicScore', 'theory', 'skill']) assert.equal(loaded.profile[key], '');
  assert.equal(loaded.slots[0].id, eligible[0].id);
  assert.equal(JSON.stringify(original), before);
  const matching = cleanWorkspace({ ...original, profile: { ...original.profile, total: '250.00' } });
  assert.equal(matching.profile.cet, '500');
  assert.equal(matching.profile.publicScore, '55');
  for (const total of ['', '501', 'invalid']) {
    const incompleteEdit = updateDraftProfile(cleanDraft({ ...original, profile: { ...original.profile, total: '250' } }), 'total', total);
    assert.equal(incompleteEdit.profile.publicScore, '55');
    assert.equal(incompleteEdit.profile.cet, '500');
  }
});

test('分项满分、缺项、超分及日语合计遵守同一成绩规则', () => {
  let draft = cleanDraft({ profile: DEFAULT_PROFILE, slots: [] });
  draft = updateDraftProfile(draft, 'publicScore', '150');
  assert.equal(draft.profile.total, '');
  assert.throws(() => validateWebProfile(draft.profile));
  for (const [key, value] of [['theory', '150'], ['skill', '80'], ['cet', '710']]) draft = updateDraftProfile(draft, key, value);
  assert.equal(validateWebProfile(draft.profile).total, 500);
  draft = updateDraftProfile(draft, 'skill', '81');
  assert.equal(draft.profile.total, '');
  assert.throws(() => validateWebProfile(draft.profile), /0—80/);
  draft = updateDraftProfile(draft, 'skill', '80');
  draft = updateDraftProfile(draft, 'languageFilter', '日语');
  assert.equal(draft.profile.total, '');
  draft = updateDraftProfile(draft, 'japanese', '95');
  assert.equal(validateWebProfile(draft.profile).total, 475);
});

test('只填一科或部分科目后手填总分也清空，单科与总分同为4或0也不保留', () => {
  for (const [key, value, total, language] of [['skill', '4', '4', '英语'], ['skill', '0', '0', '英语'], ['publicScore', '55', '55', '英语'], ['theory', '55', '55', '英语'], ['cet', '500', '85', '英语'], ['japanese', '95', '95', '日语']]) {
    let draft = cleanDraft({ profile: { ...blankProfile, language, languageFilter: language }, slots: [slot(eligible.find(m => m.language === '不限'))] });
    draft = updateDraftProfile(draft, key, value);
    const selected = draft.slots;
    draft = updateDraftProfile(draft, 'total', total);
    assert.equal(draft.profile.total, total);
    assert.equal(validateWebProfile(draft.profile).total, Number(total));
    for (const field of ['cet', 'japanese', 'publicScore', 'theory', 'skill']) assert.equal(draft.profile[field], '');
    assert.deepEqual(draft.slots, selected);
  }
  const old = cleanDraft({ profile: { ...DEFAULT_PROFILE, cet: '', total: '4', skill: '4' }, slots: [] });
  assert.equal(old.profile.total, '4');
  assert.equal(old.profile.skill, '');
});

test('已有草稿按实际语种恢复，英日语志愿分别保留且旧记录不被改写', () => {
  const english = eligible.find(m => m.language === '限英语');
  const unrestricted = eligible.find(m => m.language === '不限');
  const originalSlots = emptySlots(); originalSlots[0] = slot(english); originalSlots[2] = slot(unrestricted);
  const original = { profile: { ...DEFAULT_PROFILE, languageFilter: '不限' }, slots: originalSlots, slotsByLanguage: { 英语: originalSlots } };
  const before = JSON.stringify(original);
  let draft = cleanDraft(original);
  assert.equal(draft.profile.languageFilter, '英语');
  assert.equal(draft.slots[0].id, english.id);
  assert.equal(draft.slots[2].id, unrestricted.id);
  draft = updateDraftProfile(draft, 'language', '日语');
  assert.equal(draft.slots[0].id, '');
  draft = updateDraftSlots(draft, old => moveSlot(old, 2, 7));
  const japanese = draft.slots;
  draft = updateDraftProfile(draft, 'language', '英语');
  assert.deepEqual(draft.slots, originalSlots);
  draft = cleanDraft(JSON.parse(JSON.stringify(draft)));
  draft = updateDraftProfile(draft, 'language', '日语');
  assert.deepEqual(draft.slots, japanese);
  assert.equal(JSON.stringify(original), before);
  assert.throws(() => validateWorkspace({ ...DEFAULT_PROFILE, language: '日语' }, [slot(english)]), /外语语种/);
  const legacy = { ...DEFAULT_PROFILE }; delete legacy.languageFilter;
  assert.equal(cleanDraft({ profile: legacy, slots: originalSlots }).slots[0].id, english.id);
});

test('英语可选限英语和不限，日语可选限日语和不限并恢复对应志愿', () => {
  const english = eligible.find(m => m.language === '限英语');
  let draft = cleanDraft({ profile: DEFAULT_PROFILE, slots: [slot(english)] });
  draft = updateDraftProfile(draft, 'languageFilter', '英语');
  assert.equal(draft.profile.languageFilter, '英语');
  assert.equal(draft.profile.cet, '500');
  assert.equal(matchesLanguage({ language: '限日语' }, draft.profile), false);
  assert.equal(matchesLanguage({ language: '限英语' }, draft.profile), true);
  assert.equal(matchesLanguage({ language: '不限' }, draft.profile), true);
  const japanese = updateDraftProfile(draft, 'language', '日语');
  assert.equal(japanese.slots[0].id, '');
  assert.equal(matchesLanguage({ language: '限英语' }, japanese.profile), false);
  assert.equal(matchesLanguage({ language: '限日语' }, japanese.profile), true);
  assert.equal(matchesLanguage({ language: '不限' }, japanese.profile), true);
  assert.equal(catalog.eligibility(english, japanese.profile).ok, false);
  draft = updateDraftProfile(cleanDraft(JSON.parse(JSON.stringify(japanese))), 'language', '英语');
  assert.equal(draft.slots[0].id, english.id);
  assert.equal(draft.profile.languageFilter, '英语');
});

test('旧语种草稿迁移补回英语备份并保留当前新增专业', () => {
  const english = eligible.find(m => m.language === '限英语');
  const unrestricted = eligible.find(m => m.language === '不限');
  const previous = emptySlots(); previous[0] = slot(english);
  const current = emptySlots(); current[0] = slot(unrestricted);
  const old = { profile: { ...DEFAULT_PROFILE, languageFilter: '不限' }, slots: current, slotsByLanguage: { 英语: previous, 不限: current } };
  const snapshot = JSON.stringify(old);
  const migrated = cleanDraft(old);
  assert.equal(migrated.profile.language, '英语');
  assert.equal(migrated.profile.languageFilter, '英语');
  assert.equal(migrated.slots[0].id, english.id);
  assert.equal(migrated.slots[1].id, unrestricted.id);
  assert.equal(migrated.slotsByLanguage['不限'][0].id, unrestricted.id);
  assert.deepEqual(cleanDraft(JSON.parse(JSON.stringify(migrated))).slots, migrated.slots);
  assert.equal(JSON.stringify(old), snapshot);
});

test('2027 普通在校生目录按院校、专业和报考类别限定，旧代码不能替代新专业', () => {
  assert.equal(new Set(catalog.majors.map(m => m.collegeCode)).size, 57);
  assert.equal(catalog.majors.reduce((sum, m) => sum + m.plan, 0), 36016);
  const marketing = catalog.majors.filter(m => m.collegeCode === '1804' && m.major === '市场营销');
  assert.deepEqual(marketing.map(m => [m.category, m.plan]), [['管理类(理)', 65]]);
  const profile = { ...DEFAULT_PROFILE, category: '财经类' };
  const retired = { collegeCode: '1119', id: 'cd9c4c70773a' };
  const kept = { collegeCode: '1807', id: '91c43dd13403' };
  const restored = cleanWorkspace({ profile, slots: [retired, kept] });
  assert.deepEqual(idsFromSlots(restored.slots), [kept.id]);
  assert.equal(catalog.find(kept.id).majorCode, '02');
  assert.throws(() => exportCsv(profile, [retired]), /2027/);
  assert.throws(() => model.simulate(profile, [retired.id]), /2027/);
  assert.match(exportCsv(profile, [kept]), /2027计划人数/);
});
