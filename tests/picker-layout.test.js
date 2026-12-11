const test = require('node:test');
const assert = require('node:assert/strict');
const { pickerPosition } = require('../web/picker-layout.cjs');
const anchor = { left: 48, top: 540, bottom: 584, width: 280 };
test('手机选择框在键盘缩短可视区后保持在可视范围内', () => {
  for (const height of [844, 480, 320]) {
    const p = pickerPosition(anchor, 'college', { width: 390, height, top: 0 });
    assert.ok(p.top >= 0);
    assert.ok(p.top + p.maxHeight <= height);
    assert.ok(p.left + p.width <= 390);
  }
  const scrolled = pickerPosition(anchor, 'major', { width: 390, height: 320, top: 150 });
  assert.ok(scrolled.top >= 150 && scrolled.top + scrolled.maxHeight <= 470);
});
test('桌面选择框可向上展开且不会超出左右边界', () => {
  const p = pickerPosition({ ...anchor, left: 1100 }, 'major', { width: 1280, height: 720 });
  assert.ok(p.top < anchor.top);
  assert.ok(p.left >= 16 && p.left + p.width <= 1264);
});
