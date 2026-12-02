// 气候带与节气显示规则：季节判定必须忠于当地事实（海口无冬、南半球翻转、漠河冬季拉长），
// 节气只在当天与前一天亮相，其余日子隐藏。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const context = { window: {}, console };
context.globalThis = context.window;
vm.createContext(context);
for (const f of ['now.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, { filename: f });
const { seasonFor, climateZoneOf, termDisplay } = context.window.PondNow;

const at = (m, d) => new Date(Date.UTC(2026, m - 1, d, 12, 0));

test('气候带按纬度划分', () => {
  assert.equal(climateZoneOf(20.0), 'tropical', '海口');
  assert.equal(climateZoneOf(23.5), 'tropical', '北回归线');
  assert.equal(climateZoneOf(31.2), 'subtropical', '上海');
  assert.equal(climateZoneOf(39.9), 'temperate', '北京');
  assert.equal(climateZoneOf(53.0), 'frigid', '漠河');
  assert.equal(climateZoneOf(-20.0), 'tropical', '南半球同规则');
  assert.equal(climateZoneOf(undefined), 'temperate', '缺纬度按温带兜底');
});

test('热带全年盛夏，不出冬景', () => {
  for (const [m, d] of [[1, 15], [3, 15], [6, 15], [12, 15]]) {
    assert.equal(seasonFor(at(m, d), 20.0), 'summer', `海口 ${m}/${d}`);
  }
});

test('亚热带与温带按四立正常切季', () => {
  assert.equal(seasonFor(at(2, 5), 31.2), 'spring');
  assert.equal(seasonFor(at(12, 15), 39.9), 'winter');
  assert.equal(seasonFor(at(8, 15), 31.2), 'autumn');
});

test('寒温带冬季拉长：寒露到惊蛰前', () => {
  assert.equal(seasonFor(at(10, 15), 53.0), 'winter', '漠河 10 月已入冬');
  assert.equal(seasonFor(at(2, 15), 53.0), 'winter', '漠河 2 月仍是冬');
  assert.equal(seasonFor(at(4, 15), 53.0), 'spring', '漠河 4 月出冬');
  assert.equal(seasonFor(at(7, 15), 53.0), 'summer');
});

test('南半球季节翻转', () => {
  assert.equal(seasonFor(at(12, 15), -33.9), 'summer', '悉尼 12 月是夏天');
  assert.equal(seasonFor(at(6, 15), -33.9), 'winter', '悉尼 6 月是冬天');
});

test('节气显示三态：当天亮相、前一天预告、其余隐藏', () => {
  assert.equal(termDisplay(at(12, 7)).mode, 'term', '大雪当天');
  assert.equal(termDisplay(at(12, 6)).mode, 'eve', '大雪前一天预告');
  assert.equal(termDisplay(at(12, 2)).mode, 'none', '节气之间隐藏');
  assert.equal(termDisplay(at(12, 21)).mode, 'term', '冬至当天');
  assert.equal(termDisplay(at(1, 4)).mode, 'eve', '小寒前一天（跨年）');
  assert.equal(termDisplay(at(1, 5)).mode, 'term', '小寒当天');
});

test('预告日携带下一节气信息', () => {
  const eve = termDisplay(at(12, 6));
  assert.equal(eve.next.name, '大雪');
  assert.equal(eve.next.daysAway, 1);
  const term = termDisplay(at(12, 7));
  assert.equal(term.term.name, '大雪');
  assert.equal(term.next.name, '冬至');
});
