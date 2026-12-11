const store = require('../../utils/storage');
const ui = require('../../utils/ui');
const rules = require('../../config/rules');
const manifest = require('../../data/manifest');

function recentSimulation(records) {
  const times = records.map(record => Number(record.report.createdAt))
    .filter(time => Number.isFinite(time) && time > 0 && !Number.isNaN(new Date(time).getTime()));
  if (!times.length) return { text: '—', label: '暂无模拟记录' };
  const date = new Date(Math.max.apply(null, times));
  const pad = value => String(value).padStart(2, '0');
  const day = pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  const time = pad(date.getHours()) + ':' + pad(date.getMinutes());
  return { text: day + ' ' + time, label: date.getFullYear() + '-' + day + ' ' + time };
}

Page({
  data: {
    years: [rules.targetYear + '年模拟'],
    cutoffYears: manifest.cutoffYears.slice().sort((a, b) => b - a),
    totalMax: rules.totalMax,
    yearIndex: 0,
    preferenceCount: 0,
    maxPreferences: rules.maxPreferences,
    recordCount: 0,
    recentText: '—',
    recentLabel: '暂无模拟记录',
  },
  onShow() {
    ui.tab(this, 0);
    const state = store.read();
    const records = state.records.filter(record => record && record.report && Array.isArray(record.report.results));
    const recent = recentSimulation(records);
    this.setData({
      preferenceCount: state.preferences.length,
      recordCount: records.length,
      recentText: recent.text,
      recentLabel: recent.label,
    });
  },
  onYearChange(event) {
    const index = Number(event.detail.value);
    if (Number.isInteger(index) && index >= 0 && index < this.data.years.length) {
      this.setData({ yearIndex: index });
    }
  },
  start() { ui.nav('/pages/score/index'); },
  cet() { ui.nav('/pages/score/index'); },
  controls() {
    getApp().globalData.lineSection = 'controls';
    wx.switchTab({ url: '/pages/colleges/index' });
  },
  lines() {
    getApp().globalData.lineSection = 'colleges';
    wx.switchTab({ url: '/pages/colleges/index' });
  },
  records() { wx.switchTab({ url: '/pages/records/index' }); },
});
