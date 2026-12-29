const catalog = require('../miniprogram/utils/catalog');
const score = require('../miniprogram/utils/score');
const rules = require('../miniprogram/config/rules');
const { APP_TITLE } = require('./config.cjs');
const DEFAULT_PROFILE = { category: '管理类(理)', language: '英语', languageFilter: '英语', mode: 'total', entryMode: 'total', total: '', cet: '', japanese: '', publicScore: '', theory: '', skill: '', vocationalCode: '', uncertainty: 10 };
const emptySlots = () => Array.from({ length: rules.maxPreferences }, () => ({ collegeCode: '', id: '' }));
const scoreFields = ['cet', 'japanese', 'publicScore', 'theory', 'skill'];
const preferenceLanguage = profile => profile.language;
const hasScore = value => value !== '' && value != null;

function getScoreInversions(slots) {
  let lowestEarlierScore = Infinity;
  return slots.map(slot => {
    const major = catalog.find(slot.id);
    if (!major) return false;
    const currentScore = catalog.decorate(major).line2026;
    if (!Number.isFinite(currentScore)) return false;
    const inverted = currentScore > lowestEarlierScore;
    lowestEarlierScore = Math.min(lowestEarlierScore, currentScore);
    return inverted;
  });
}

function refreshSubjectTotal(profile) {
  if (profile.entryMode !== 'subjects') return;
  try { profile.total = String(score.calculate({ ...profile, mode: 'subjects' }).total); } catch { profile.total = ''; }
}
function reconcileManualTotal(profile, clearIncomplete = false) {
  if (profile.entryMode !== 'total') return;
  let total;
  try { total = score.number(profile.total, rules.totalMax, '成绩总分'); } catch { return; }
  try {
    const calculated = score.calculate({ ...profile, mode: 'subjects' }).total;
    if (total === calculated) profile.entryMode = 'subjects';
    else for (const key of scoreFields) profile[key] = '';
  } catch {
    if (clearIncomplete || ['publicScore', 'theory', 'skill'].some(key => hasScore(profile[key]))) {
      for (const key of scoreFields) profile[key] = '';
    }
  }
}
function matchesLanguage(major, profile) {
  return major.language === '不限' || major.language.includes(profile.language);
}
function cleanWorkspace(value) {
  if (!value || typeof value !== 'object' || !value.profile || !catalog.categories.includes(value.profile.category)) return { profile: { ...DEFAULT_PROFILE }, slots: emptySlots() };
  const profile = { ...DEFAULT_PROFILE };
  for (const key of Object.keys(profile)) if (['string', 'number'].includes(typeof value.profile[key])) profile[key] = value.profile[key];
  if (!['英语', '日语'].includes(profile.language)) profile.language = '英语';
  profile.languageFilter = profile.language;
  profile.entryMode = value.profile.entryMode === 'subjects' ? 'subjects' : 'total';
  if (value.profile.mode === 'subjects') {
    try { profile.total = String(score.calculate(value.profile).total); } catch { profile.total = ''; }
  }
  profile.mode = 'total';
  refreshSubjectTotal(profile);
  reconcileManualTotal(profile);
  if (![0, 5, 10, 15].includes(Number(profile.uncertainty))) profile.uncertainty = 10;
  const seen = new Set();
  const slots = emptySlots().map((slot, index) => {
    const incoming = Array.isArray(value.slots) ? value.slots[index] : null;
    if (!incoming || typeof incoming !== 'object') return slot;
    const major = catalog.find(incoming.id);
    if (incoming.id && (!major || !major.planYear)) return slot;
    if (major && !seen.has(major.id) && matchesLanguage(major, profile) && catalog.eligibility(major, profile).ok) { seen.add(major.id); return { collegeCode: major.collegeCode, id: major.id }; }
    if (catalog.majors.some(m => m.category === profile.category && m.collegeCode === incoming.collegeCode && matchesLanguage(m, profile))) return { collegeCode: incoming.collegeCode, id: '' };
    return slot;
  });
  return { profile, slots };
}
function cleanDraft(value) {
  const active = cleanWorkspace(value);
  const slotsByLanguage = {};
  for (const language of ['英语', '日语']) {
    const incoming = Array.isArray(value?.slotsByLanguage?.[language]) ? value.slotsByLanguage[language] : language === active.profile.language && Array.isArray(value?.slots) ? value.slots : null;
    if (incoming) {
      slotsByLanguage[language] = cleanWorkspace({ profile: { ...active.profile, language }, slots: incoming }).slots;
    }
  }
  const legacy = value?.profile?.languageFilter === '不限';
  if (legacy) {
    const restored = (slotsByLanguage[active.profile.language] || active.slots).slice();
    const seen = new Set(restored.flatMap(slot => slot.id ? [slot.id] : []));
    active.slots.forEach((slot, index) => {
      if (!slot.collegeCode || (slot.id && seen.has(slot.id))) return;
      const target = !restored[index].collegeCode ? index : restored.findIndex(item => !item.collegeCode);
      if (target >= 0) { restored[target] = slot; if (slot.id) seen.add(slot.id); }
    });
    active.slots = restored;
  }
  const archived = value?.slotsByLanguage?.['不限'] || (legacy ? value?.slots : null);
  if (Array.isArray(archived)) slotsByLanguage['不限'] = cleanWorkspace({ profile: active.profile, slots: archived }).slots;
  slotsByLanguage[preferenceLanguage(active.profile)] = active.slots;
  return { ...active, slotsByLanguage };
}
function updateDraftSlots(draft, update) {
  const slots = typeof update === 'function' ? update(draft.slots) : update;
  return { ...draft, slots, slotsByLanguage: { ...draft.slotsByLanguage, [preferenceLanguage(draft.profile)]: slots } };
}
function updateDraftProfile(draft, key, value) {
  if (key === 'languageFilter') return ['英语', '日语'].includes(value) ? updateDraftProfile(draft, 'language', value) : draft;
  if (key === 'language' && !['英语', '日语'].includes(value)) return draft;
  if (draft.profile[key] === value && key !== 'total' && !(key === 'language' && draft.profile.languageFilter !== value)) return draft;
  const profile = { ...draft.profile, [key]: value, mode: 'total' };
  if (key === 'total') {
    profile.entryMode = 'total';
    reconcileManualTotal(profile, true);
  }
  if (['publicScore', 'theory', 'skill'].includes(key)) profile.entryMode = 'subjects';
  let slots = draft.slots;
  let slotsByLanguage = { ...draft.slotsByLanguage, [preferenceLanguage(draft.profile)]: slots };
  if (key === 'category') {
    profile.language = value === '日语类' ? '日语' : '英语';
    profile.languageFilter = profile.language;
    slots = cleanWorkspace({ profile, slots }).slots;
    slotsByLanguage = {};
  } else if (key === 'language') {
    profile.languageFilter = value;
    slots = cleanWorkspace({ profile, slots: slotsByLanguage[preferenceLanguage(profile)] || slots }).slots;
  } else if (key === 'vocationalCode') {
    slots = cleanWorkspace({ profile, slots }).slots;
  }
  refreshSubjectTotal(profile);
  slotsByLanguage[preferenceLanguage(profile)] = slots;
  return { profile, slots, slotsByLanguage };
}
function idsFromSlots(slots) { return slots.map(s => s.id).filter(Boolean); }
function moveSlot(slots, from, to) {
  if (from < 0 || to < 0 || from >= slots.length || to >= slots.length) return slots;
  const result = slots.slice(); result.splice(to, 0, result.splice(from, 1)[0]); return result;
}
function validateWebProfile(profile) {
  if (profile.mode !== 'total') throw new Error('请填写成绩总分');
  const result = score.validateProfile({ ...profile, mode: profile.entryMode === 'subjects' ? 'subjects' : 'total' });
  const foreign = profile.language === '日语' ? profile.japanese : profile.cet;
  if (foreign !== '' && foreign != null) {
    if (profile.language === '日语') score.number(foreign, 120, '日语折算成绩');
    else score.english(foreign);
  }
  return result;
}
function validateWorkspace(profile, slots) {
  const total = validateWebProfile(profile).total;
  const ids = idsFromSlots(slots);
  if (!ids.length) throw new Error('请先选择至少一个院校专业');
  if (new Set(ids).size !== ids.length || ids.length > rules.maxPreferences) throw new Error('最多选择 8 个不重复的志愿');
  for (const id of ids) {
    const major = catalog.find(id), check = catalog.eligibility(major, profile);
    if (!check.ok) throw new Error(check.reason);
  }
  return { total, ids };
}
function exportCsv(profile, slots) {
  const { total } = validateWorkspace(profile, slots);
  const cell = value => { let text = String(value ?? ''); if (/^[=+@\-\t\r]/.test(text)) text = "'" + text; return '"' + text.replace(/"/g, '""') + '"'; };
  const rows = [[APP_TITLE, profile.category, '总分（含外语）', total], ['志愿顺序', '院校', '专业', '2026投档线', '2025投档线', '2027计划人数', '学费（元/年）', '2027报考条件']];
  slots.forEach((slot, index) => { const raw = catalog.find(slot.id); if (!raw) return; const m = catalog.decorate(raw); rows.push([String.fromCharCode(65 + index), m.college, m.major, m.line2026, m.line2025, m.plan, m.tuition, [m.language, m.requirement, m.note].filter(Boolean).join('；')]); });
  return '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}
module.exports = { DEFAULT_PROFILE, emptySlots, cleanWorkspace, cleanDraft, updateDraftSlots, updateDraftProfile, matchesLanguage, idsFromSlots, moveSlot, getScoreInversions, validateWebProfile, validateWorkspace, exportCsv };
