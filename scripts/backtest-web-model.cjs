const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const history = require('../web/data/historical-cutoffs.json');
const model = require('../web/model.cjs');
const mean = values => values.reduce((n, v) => n + v, 0) / values.length;
const rounded = value => Math.round(value * 100) / 100;

function evaluate() {
  const cases = [];
  const sparseCases = [];
  for (const year of [2025, 2026]) for (const major of history[year]) {
    const prior = model.historyFor(major, year - 1);
    if (prior.length === 1) {
      const forecast = model.estimate(major, { latestYear: year - 1, referenceYear: year });
      assert.ok(forecast.years.every(y => y < year));
      assert.ok(forecast.volatility.years.every(y => y < year));
      sparseCases.push({ year, modelError: Math.abs(major.score - forecast.mean), intervalCovered: Math.abs(major.score - forecast.mean) <= 1.645 * forecast.sigma });
    }
    if (prior.length < 2 || prior[0].year !== year - 1 || prior[1].year !== year - 2) continue;
    assert.ok(prior.every(row => row.year < year), 'Held-out cutoff must not enter training');
    const forecast = model.estimate(major, { latestYear: year - 1, referenceYear: year });
    assert.ok(forecast.years.every(y => y < year));
    const baseline = prior[0].score * .65 + prior[1].score * .35;
    cases.push({ year, category: major.category, baselineError: Math.abs(major.score - baseline), modelError: Math.abs(major.score - forecast.mean) });
  }
  const summarize = rows => ({ records: rows.length, baselineMAE: rounded(mean(rows.map(r => r.baselineError))), modelMAE: rounded(mean(rows.map(r => r.modelError))) });
  return {
    version: model.VERSION,
    method: 'Rolling historical holdout: predict 2025 from 2022–2024 and 2026 from 2022–2025; both preceding years required for a common comparison set.',
    conditioning: 'The held-out year province control line is supplied as a known reference. No held-out school cutoff is used for training.',
    metric: 'Mean absolute error of the school cutoff reference, in points. This does not measure actual admission probabilities.',
    ...summarize(cases),
    byYear: Object.fromEntries([2025, 2026].map(year => [year, summarize(cases.filter(r => r.year === year))])),
    singleYearHoldout: {
      records: sparseCases.length,
      modelMAE: rounded(mean(sparseCases.map(row => row.modelError))),
      referenceIntervalCoverage: rounded(mean(sparseCases.map(row => Number(row.intervalCovered))) * 100),
      interval: 'Reference estimate ± 1.645 × private sigma; held-out province control supplied. This measures cutoff references, not admission rates.',
    },
  };
}
if (require.main === module) {
  const report = evaluate();
  fs.writeFileSync(path.join(__dirname, '../docs/model-backtest.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
module.exports = { evaluate };
