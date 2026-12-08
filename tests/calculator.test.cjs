const test = require('node:test');
const assert = require('node:assert/strict');
const { VEHICLES, CHARGERS, CONDITIONS, calculate, simulateSession, interpolateSessionAt, formatDuration, toCsv } = require('../calculator.js');

test('default Bolt EUV 10% to 60% adds 32.5 kWh and returns all 8 charger tiers', () => {
  const rows = calculate();
  assert.equal(rows.length, 8);
  for (const row of rows) {
    assert.equal(row.energyAddedKwh, 32.5);
    assert.ok(row.minutes > 0);
    assert.ok(row.wallKwh > row.energyAddedKwh);
  }
  const l1 = rows.find(r => r.id === 'l1-12a');
  const l2 = rows.find(r => r.id === 'l2-32a');
  const l3 = rows.find(r => r.id === 'l3-150');
  assert.ok(l1.minutes > l2.minutes);
  assert.ok(l2.minutes > l3.minutes);
  assert.equal(l2.timeDeltaMinutes, 0);
  assert.equal(l2.costDelta, 0);
  // Bolt EUV is capped at 55 kW DC, so 150 kW and 350 kW L3 chargers yield the same time.
  const l3Max = rows.find(r => r.id === 'l3-350');
  assert.equal(l3.minutes, l3Max.minutes);
  assert.equal(l3.vehicleCapped, true);
});

test('onboard AC cap limits L2 charging on lower-AC vehicles like Nissan Leaf Plus', () => {
  const rows = calculate({ vehicleId: 'leaf-plus', startSoc: 20, targetSoc: 80 });
  const l2_32 = rows.find(r => r.id === 'l2-32a');
  const l2_48 = rows.find(r => r.id === 'l2-48a');
  assert.equal(l2_32.vehicleCapped, true);
  assert.equal(l2_48.vehicleCapped, true);
  assert.equal(l2_32.avgPowerKw, 6.6);
  assert.equal(l2_48.avgPowerKw, 6.6);
  assert.equal(l2_32.minutes, l2_48.minutes);
});

test('DC fast charging tapers heavily at high SoC (80-100% slower than 10-30%)', () => {
  const lowBand = calculate({ vehicleId: 'model-3-lr-2023', startSoc: 10, targetSoc: 30 });
  const highBand = calculate({ vehicleId: 'model-3-lr-2023', startSoc: 80, targetSoc: 100 });
  const lowDc = lowBand.find(r => r.id === 'l3-350');
  const highDc = highBand.find(r => r.id === 'l3-350');
  assert.ok(highDc.minutes > lowDc.minutes * 2);
  assert.ok(lowDc.avgPowerKw > highDc.avgPowerKw * 2);
});

test('2027 Bolt (150 kW) charges faster 10-60% on 150 kW DC than 2023 Bolt EUV (55 kW)', () => {
  const bolt2023 = calculate({ vehicleId: 'bolt-euv-2023', startSoc: 10, targetSoc: 60 }).find(r => r.id === 'l3-150');
  const bolt2027 = calculate({ vehicleId: 'bolt-2027', startSoc: 10, targetSoc: 60 }).find(r => r.id === 'l3-150');
  assert.ok(bolt2027.minutes < bolt2023.minutes);
});

test('800V Ioniq 5 charges faster 10-80% on 350 kW DC than 2023 Bolt EUV', () => {
  const ioniq = calculate({ vehicleId: 'ioniq-5-2024', startSoc: 10, targetSoc: 80 }).find(r => r.id === 'l3-350');
  const bolt = calculate({ vehicleId: 'bolt-euv-2023', startSoc: 10, targetSoc: 80 }).find(r => r.id === 'l3-350');
  assert.ok(ioniq.minutes < bolt.minutes);
});

test('temperature conditions slow down charging and increase wall energy in freezing weather', () => {
  const ideal = calculate({ vehicleId: 'ioniq-5-2024', startSoc: 10, targetSoc: 80, conditionId: 'ideal' });
  const cold = calculate({ vehicleId: 'ioniq-5-2024', startSoc: 10, targetSoc: 80, conditionId: 'cold' });
  const idealDc = ideal.find(r => r.id === 'l3-350');
  const coldDc = cold.find(r => r.id === 'l3-350');
  const idealL1 = ideal.find(r => r.id === 'l1-12a');
  const coldL1 = cold.find(r => r.id === 'l1-12a');
  assert.ok(coldDc.minutes > idealDc.minutes * 1.5);
  assert.ok(coldL1.minutes > idealL1.minutes);
  assert.ok(coldDc.wallKwh > idealDc.wallKwh);
  assert.ok(CONDITIONS.length >= 4);
});

test('simulateSession and interpolateSessionAt track energy added over elapsed time', () => {
  const sim = simulateSession({ vehicleId: 'bolt-euv-2023', startSoc: 10, targetSoc: 60 }, 'l3-50');
  assert.equal(sim.totalEnergyKwh, 32.5);
  assert.ok(sim.points.length > 10);
  const mid = interpolateSessionAt(sim.points, 20);
  const later = interpolateSessionAt(sim.points, 25);
  assert.ok(mid.energyAddedKwh > 0 && mid.energyAddedKwh < later.energyAddedKwh);
  assert.ok(later.energyAddedKwh < sim.totalEnergyKwh);
  assert.ok(later.soc > mid.soc);
});

test('every baseline id produces zero delta on its own row', () => {
  for (const charger of CHARGERS) {
    const rows = calculate({ baselineId: charger.id });
    const base = rows.find(r => r.id === charger.id);
    assert.equal(base.timeDeltaMinutes, 0);
    assert.equal(base.costDelta, 0);
  }
});

test('invalid inputs throw RangeError', () => {
  const badCases = [
    { batteryKwh: 5 },
    { batteryKwh: 350 },
    { maxAcKw: 0.5 },
    { maxDcKw: 5 },
    { startSoc: -1 },
    { startSoc: 100 },
    { startSoc: 60, targetSoc: 60 },
    { startSoc: 70, targetSoc: 50 },
    { targetSoc: 101 },
    { homeRate: -0.1 },
    { dcRate: NaN },
    { baselineId: 'nonexistent' },
    { dcCurve: 'unknown' },
    { conditionId: 'blizzard' }
  ];
  for (const inputs of badCases) {
    assert.throws(() => calculate(inputs), RangeError);
  }
});

test('formatDuration and toCsv produce expected output', () => {
  assert.equal(formatDuration(36), '36m');
  assert.equal(formatDuration(125), '2h 05m');
  const csv = toCsv(calculate());
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 9);
  assert.ok(lines[0].startsWith('Level,Charger,'));
  assert.ok(VEHICLES.length >= 7);
});
