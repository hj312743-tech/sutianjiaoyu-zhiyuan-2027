const engine = require('../miniprogram/utils/model');
const history = require('./data/historical-cutoffs.json');
const controls = require('./data/controls.json');
const workspace = require('./state.cjs');
const VERSION = 'web-trend-3.0.0';
const DECAY = .5;
const TREND_DAMPING = .15;
const controlMap = new Map(controls.map(row => [row.category, row.scores]));
const normalize = value => String(value).replace(/\s/g, '').replace(/（/g, '(').replace(/）/g, ')');
// 投档线原表省略公共事业管理的培养方向。
const identity = row => [row.collegeCode, normalize(row.category), normalize(row.major).replace(/^公共事业管理\((医疗保险|卫生事业管理方向)\)$/, '公共事业管理')].join('|');
const index = new Map();
for (const rows of Object.values(history)) for (const row of rows) {
  const key = identity(row);
  if (!index.has(key)) index.set(key, []);
  index.get(key).push(row);
}
const control = (category, year) => controlMap.get(category)?.[year];
const comparableYear = (category, year) => !(year === 2022 && ['电子信息类', '音乐类'].includes(category));
const round = n => Math.round(n * 10) / 10;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const volatilityCache = new Map();
const pressureCache = new Map();
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted.length ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2 : 0;
};

function trendFor(samples) {
  if (!samples.length) return { annualChange: 0, adjustment: 0 };
  const weight = samples.reduce((sum, sample) => sum + sample.weight, 0);
  const x = samples.reduce((sum, sample) => sum + sample.row.year * sample.weight, 0) / weight;
  const y = samples.reduce((sum, sample) => sum + sample.gap * sample.weight, 0) / weight;
  const denominator = samples.reduce((sum, sample) => sum + sample.weight * (sample.row.year - x) ** 2, 0);
  const slope = denominator ? samples.reduce((sum, sample) => sum + sample.weight * (sample.row.year - x) * (sample.gap - y), 0) / denominator : 0;
  return { annualChange: round(slope), adjustment: round(clamp(slope, -20, 20) * TREND_DAMPING) };
}

function competitionModel(category, latestYear = 2026) {
  const key = [category, latestYear].join('|');
  if (pressureCache.has(key)) return pressureCache.get(key);
  const grouped = new Map();
  for (const series of index.values()) {
    if (series[0].category !== category) continue;
    const rows = historyFor({ ...series[0], year: null }, latestYear);
    for (let i = 0; i < rows.length - 1; i++) {
      const recent = rows[i], older = rows[i + 1];
      if (recent.year - older.year !== 1) continue;
      if (!grouped.has(recent.year)) grouped.set(recent.year, []);
      grouped.get(recent.year).push((recent.score - control(category, recent.year)) - (older.score - control(category, older.year)));
    }
  }
  const changes = [...grouped].filter(([, values]) => values.length >= 5).map(([year, values]) => ({ year, change: median(values), weight: DECAY ** (latestYear - year) }));
  const weight = changes.reduce((sum, sample) => sum + sample.weight, 0);
  const center = weight ? changes.reduce((sum, sample) => sum + sample.change * sample.weight, 0) / weight : 0;
  const variance = weight ? changes.reduce((sum, sample) => sum + (sample.change - center) ** 2 * sample.weight, 0) / weight : 8 ** 2;
  const result = { sigma: round(clamp(Math.sqrt(variance), 4, 15)), years: changes.map(sample => sample.year).sort((a, b) => b - a), basis: 'historical-category-pressure-scenarios', applicants: null };
  pressureCache.set(key, result);
  return result;
}

function historyFor(major, latestYear = 2026) {
  const grouped = new Map();
  for (const row of index.get(identity(major)) || []) {
    if (row.year > latestYear || !comparableYear(major.category, row.year) || control(major.category, row.year) == null) continue;
    if (!grouped.has(row.year)) grouped.set(row.year, []);
    grouped.get(row.year).push(row);
  }
  const rows = [];
  for (const [year, candidates] of grouped) {
    const sourceYear = major.planYear || major.year;
    const exact = year === sourceYear ? candidates.filter(row => row.majorCode === major.majorCode) : [];
    if (exact.length === 1) rows.push(exact[0]);
    else if (new Set(candidates.map(row => row.score)).size === 1) rows.push(candidates[0]);
  }
  return rows.sort((a, b) => b.year - a.year);
}

function historicalVolatility(major, latestYear = 2026) {
  const key = [major.collegeCode, major.category, latestYear].join('|');
  if (volatilityCache.has(key)) return volatilityCache.get(key);
  const samples = [];
  for (const series of index.values()) {
    const first = series[0];
    if (first.category !== major.category) continue;
    const rows = historyFor({ ...first, year: null }, latestYear);
    for (let i = 0; i < rows.length - 1; i++) {
      const recent = rows[i], older = rows[i + 1];
      if (recent.year - older.year !== 1) continue;
      const change = (recent.score - control(major.category, recent.year)) - (older.score - control(major.category, older.year));
      samples.push({ collegeCode: first.collegeCode, series: identity(first), year: recent.year, olderYear: older.year, change, weight: DECAY ** (latestYear - recent.year) });
    }
  }
  const local = samples.filter(sample => sample.collegeCode === major.collegeCode);
  const useLocal = local.length >= 3 && new Set(local.map(sample => sample.series)).size >= 2;
  const selected = useLocal ? local : samples;
  const weight = selected.reduce((sum, sample) => sum + sample.weight, 0);
  const variance = weight ? selected.reduce((sum, sample) => sum + sample.change ** 2 * sample.weight, 0) / weight : 25 ** 2;
  const result = {
    sigma: round(clamp(Math.sqrt(variance + 36), 18, 40)),
    scope: useLocal ? 'college-category' : samples.length ? 'category' : 'default',
    samples: selected.length,
    years: [...new Set(selected.flatMap(sample => [sample.year, sample.olderYear]))].sort((a, b) => b - a),
  };
  volatilityCache.set(key, result);
  return result;
}

function estimate(major, { latestYear = 2026, referenceYear = 2026 } = {}) {
  const rows = historyFor(major, latestYear);
  const province = control(major.category, referenceYear);
  if (province == null || !rows.length) return null;
  const samples = rows.map(row => ({ row, gap: row.score - control(major.category, row.year), weight: DECAY ** (latestYear - row.year) }));
  const weight = samples.reduce((n, s) => n + s.weight, 0);
  const meanGap = samples.reduce((n, s) => n + s.gap * s.weight, 0) / weight;
  const variance = samples.reduce((n, s) => n + (s.gap - meanGap) ** 2 * s.weight, 0) / weight;
  const trend = trendFor(samples);
  const agePenalty = (latestYear - rows[0].year) * 6;
  const missingYearPenalty = rows.length > 1 ? Math.max(0, rows[0].year - rows[1].year - 1) * 4 : 0;
  const volatility = rows.length === 1 ? historicalVolatility(major, latestYear) : null;
  const capacityFactor = major.planYear && (major.planYear <= latestYear || (major.planYear === 2027 && latestYear === 2026 && referenceYear === 2026)) && Number(major.plan) > 0 ? clamp(Math.sqrt(40 / Number(major.plan)), .85, 1.4) : 1;
  return {
    mean: round(clamp(province + meanGap + trend.adjustment, province, 500)),
    sigma: round(clamp(Math.sqrt(variance + (volatility ? volatility.sigma ** 2 : 36) + missingYearPenalty ** 2 + agePenalty ** 2 + trend.adjustment ** 2) * capacityFactor, volatility ? 18 : 10, 45)),
    delta: rows.length > 1 ? rows[0].score - rows[1].score : null, latest: rows[0].score, older: rows[1]?.score ?? null,
    years: rows.map(row => row.year), referenceYear, meanGap: round(meanGap),
    basis: rows.length === 1 ? 'single-year' : 'multi-year', volatility, trend, capacityFactor: round(capacityFactor),
    confidence: rows.length === 1 ? `${rows[0].year} 年参考 · 历年波动估算` : `${rows.length} 年同专业参考`,
  };
}

function provinceModel(category, latestYear = 2026) {
  const years = Object.keys(controlMap.get(category) || {}).map(Number).filter(year => year <= latestYear && comparableYear(category, year)).sort((a, b) => b - a);
  const changes = years.slice(1).map((year, i) => Math.abs(control(category, years[i]) - control(category, year))).sort((a, b) => a - b);
  const median = changes.length ? (changes[Math.floor((changes.length - 1) / 2)] + changes[Math.floor(changes.length / 2)]) / 2 : 0;
  return { mean: control(category, latestYear), sigma: clamp(median * .5, 8, 25) };
}

function admissionReference(results) {
  const candidates = results.filter(row => Number.isFinite(row.orderedProbability) && row.orderedProbability > 0);
  return candidates.reduce((best, row) => !best || row.orderedProbability > best.orderedProbability ? row : best, null);
}

function simulate(profile, ids, { pressure = 'balanced' } = {}) {
  if (!['balanced', 'stable', 'increase', 'decrease'].includes(pressure)) throw new Error('请选择有效的报考压力情景');
  const province = provinceModel(profile.category);
  const competition = { ...competitionModel(profile.category), mode: pressure };
  const simulationProfile = { ...profile, mode: 'total', total: workspace.validateWebProfile(profile).total };
  const report = engine.simulate(simulationProfile, ids, { estimate, province, commonSigma: province.sigma, pressure: competition, version: VERSION });
  report.pressure = competition;
  const reference = admissionReference(report.results);
  report.admissionReference = reference ? { id: reference.id, college: reference.college, major: reference.major, orderedProbability: reference.orderedProbability } : null;
  return report;
}
module.exports = { simulate, estimate, historyFor, historicalVolatility, provinceModel, competitionModel, trendFor, admissionReference, VERSION, DECAY, TREND_DAMPING };
