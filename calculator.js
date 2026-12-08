/* Pure EV charging calculation module: usable in the browser and in Node tests. */
(function (root, vehicleData) {
  'use strict';

  const VEHICLES = Object.freeze([
    { id: 'bolt-euv-2023', make: 'Chevrolet', model: 'Bolt EUV', year: '2023', name: '2023 Chevrolet Bolt EUV', batteryKwh: 65, maxAcKw: 11.5, maxDcKw: 55, dcCurve: 'bolt-2023' },
    { id: 'bolt-euv-2022', make: 'Chevrolet', model: 'Bolt EUV', year: '2022', name: '2022 Chevrolet Bolt EUV', batteryKwh: 65, maxAcKw: 11.5, maxDcKw: 55, dcCurve: 'bolt-2023' },
    { id: 'bolt-ev-2023', make: 'Chevrolet', model: 'Bolt EV', year: '2022–2023', name: '2022–2023 Chevrolet Bolt EV', batteryKwh: 65, maxAcKw: 11.5, maxDcKw: 55, dcCurve: 'bolt-2023' },
    { id: 'bolt-ev-2021', make: 'Chevrolet', model: 'Bolt EV', year: '2020–2021', name: '2020–2021 Chevrolet Bolt EV', batteryKwh: 66, maxAcKw: 7.2, maxDcKw: 55, dcCurve: 'bolt-2023' },
    { id: 'bolt-2027', make: 'Chevrolet', model: 'Bolt (LFP)', year: '2027', name: '2027 Chevrolet Bolt (LFP)', batteryKwh: 65, maxAcKw: 11.5, maxDcKw: 150, dcCurve: 'bolt-2027' },
    { id: 'equinox-ev', make: 'Chevrolet', model: 'Equinox EV', year: '2024–2026', name: '2024–2026 Chevrolet Equinox EV', batteryKwh: 85, maxAcKw: 11.5, maxDcKw: 150, dcCurve: 'moderate' },
    { id: 'model-3-lr-2023', make: 'Tesla', model: 'Model 3 Long Range', year: '2021–2023', name: '2021–2023 Tesla Model 3 Long Range', batteryKwh: 75, maxAcKw: 11.5, maxDcKw: 250, dcCurve: 'model-3-lr' },
    { id: 'model-3-lr-2025', make: 'Tesla', model: 'Model 3 Long Range', year: '2024–2026', name: '2024–2026 Tesla Model 3 Long Range', batteryKwh: 79, maxAcKw: 11.5, maxDcKw: 250, dcCurve: 'model-3-lr' },
    { id: 'model-y-lr', make: 'Tesla', model: 'Model Y Long Range', year: '2021–2026', name: '2021–2026 Tesla Model Y Long Range', batteryKwh: 75, maxAcKw: 11.5, maxDcKw: 250, dcCurve: 'model-y-2023-test' },
    { id: 'ioniq-5-2024', make: 'Hyundai', model: 'Ioniq 5 Long Range', year: '2022–2024', name: '2022–2024 Hyundai Ioniq 5 Long Range', batteryKwh: 77.4, maxAcKw: 11.0, maxDcKw: 235, dcCurve: 'ioniq-5' },
    { id: 'ioniq-5-2025', make: 'Hyundai', model: 'Ioniq 5 Long Range', year: '2025–2026', name: '2025–2026 Hyundai Ioniq 5 Long Range', batteryKwh: 80, maxAcKw: 11.0, maxDcKw: 260, dcCurve: 'ioniq-5-84-test' },
    { id: 'ev6-2024', make: 'Kia', model: 'EV6 Long Range', year: '2022–2024', name: '2022–2024 Kia EV6 Long Range', batteryKwh: 74, maxAcKw: 11.0, maxDcKw: 241, dcCurve: 'ev6-77-test' },
    { id: 'ev6-2025', make: 'Kia', model: 'EV6 Long Range', year: '2025–2026', name: '2025–2026 Kia EV6 Long Range', batteryKwh: 80, maxAcKw: 11.0, maxDcKw: 264, dcCurve: 'ev6-84-test' },
    { id: 'mach-e', make: 'Ford', model: 'Mustang Mach-E Ext.', year: '2021–2025', name: '2021–2025 Ford Mustang Mach-E Ext.', batteryKwh: 91, maxAcKw: 10.5, maxDcKw: 152, dcCurve: 'mach-e-2024-test' },
    { id: 'rivian-r1-gen1', make: 'Rivian', model: 'R1S / R1T Large', year: '2022–2024', name: '2022–2024 Rivian R1S / R1T Large', batteryKwh: 131, maxAcKw: 11.5, maxDcKw: 210, dcCurve: 'rivian-r1' },
    { id: 'rivian-r1-gen2', make: 'Rivian', model: 'R1S / R1T Large', year: '2025–2026', name: '2025–2026 Rivian R1S / R1T Large', batteryKwh: 109.4, maxAcKw: 11.5, maxDcKw: 210, dcCurve: 'rivian-r1' },
    { id: 'leaf-plus', make: 'Nissan', model: 'Leaf SV Plus', year: '2019–2025', name: '2019–2025 Nissan Leaf SV Plus', batteryKwh: 60, maxAcKw: 6.6, maxDcKw: 100, dcCurve: 'leaf-plus' },
    ...vehicleData.vehicles,
    { id: 'custom', make: 'Custom', model: 'Custom EV', year: 'Custom', name: 'Custom EV', batteryKwh: 75, maxAcKw: 11.5, maxDcKw: 150, dcCurve: 'moderate' }
  ]);

  const CHARGERS = Object.freeze([
    { id: 'l1-12a', level: 'L1', shortLabel: 'L1 1.4', name: 'Level 1 (120V / 12A)', kw: 1.44, isDc: false, efficiency: 0.85 },
    { id: 'l1-16a', level: 'L1', shortLabel: 'L1 1.9', name: 'Level 1 (120V / 16A)', kw: 1.92, isDc: false, efficiency: 0.87 },
    { id: 'l2-16a', level: 'L2', shortLabel: 'L2 3.8', name: 'Level 2 (240V / 16A)', kw: 3.84, isDc: false, efficiency: 0.90 },
    { id: 'l2-32a', level: 'L2', shortLabel: 'L2 7.7', name: 'Level 2 (240V / 32A)', kw: 7.68, isDc: false, efficiency: 0.91 },
    { id: 'l2-48a', level: 'L2', shortLabel: 'L2 11.5', name: 'Level 2 (240V / 48A)', kw: 11.52, isDc: false, efficiency: 0.92 },
    { id: 'l3-50', level: 'L3', shortLabel: 'L3 50', name: 'Level 3 DC (50 kW)', kw: 50, isDc: true, efficiency: 0.93 },
    { id: 'l3-150', level: 'L3', shortLabel: 'L3 150', name: 'Level 3 DC (150 kW)', kw: 150, isDc: true, efficiency: 0.93 },
    { id: 'l3-350', level: 'L3', shortLabel: 'L3 350', name: 'Level 3 DC (350 kW)', kw: 350, isDc: true, efficiency: 0.93 }
  ]);

  // Estimated DC power as a fraction of the vehicle's peak, by state of charge.
  const DC_CURVES = Object.freeze({
    'bolt-2023': [
      [0, 0.85], [10, 1.00], [50, 0.98], [55, 0.70], [68, 0.65], [72, 0.45], [80, 0.36], [90, 0.20], [100, 0.08]
    ],
    'bolt-2027': [
      [0, 0.80], [10, 1.00], [45, 0.95], [60, 0.75], [75, 0.55], [85, 0.35], [95, 0.18], [100, 0.08]
    ],
    'model-3-lr': [
      [0, 0.75], [8, 1.00], [18, 0.98], [30, 0.76], [50, 0.54], [70, 0.34], [80, 0.23], [90, 0.12], [100, 0.05]
    ],
    'model-y-lr': [
      [0, 0.75], [8, 1.00], [18, 0.98], [30, 0.76], [50, 0.54], [70, 0.34], [80, 0.23], [90, 0.12], [100, 0.05]
    ],
    'ioniq-5': [
      [0, 0.82], [10, 1.00], [50, 0.98], [60, 0.85], [75, 0.70], [80, 0.53], [90, 0.21], [100, 0.09]
    ],
    'mach-e': [
      [0, 0.80], [10, 1.00], [25, 0.96], [35, 0.77], [55, 0.73], [70, 0.53], [80, 0.30], [83, 0.14], [90, 0.11], [100, 0.06]
    ],
    'rivian-r1': [
      [0, 0.80], [10, 1.00], [40, 0.96], [55, 0.79], [70, 0.57], [80, 0.36], [90, 0.17], [100, 0.07]
    ],
    'leaf-plus': [
      [0, 0.75], [10, 0.95], [25, 0.80], [45, 0.65], [65, 0.45], [80, 0.28], [90, 0.12], [100, 0.05]
    ],
    'moderate': [
      [0, 0.80], [10, 1.00], [45, 0.92], [65, 0.65], [80, 0.38], [90, 0.20], [100, 0.08]
    ]
  });

  const SOURCED_CURVES = Object.freeze(Object.fromEntries(Object.entries(vehicleData.curves).map(([id, curve]) => {
    const points = curve.points;
    const [firstSoc, firstKw] = points[0];
    const [lastSoc, lastKw] = points[points.length - 1];
    const peakKw = Math.max(...points.map(point => point[1]));
    // Extend an incomplete test to 0% using its first point and to 100% with a modeled taper.
    const extendedPoints = [...points];
    if (firstSoc > 0) extendedPoints.unshift([0, firstKw]);
    if (lastSoc < 100) extendedPoints.push([100, Math.min(lastKw, peakKw * 0.05)]);
    return [id, { ...curve, extendedPoints, peakKw }];
  })));

  // Planning assumptions for batteries that start near ambient temperature.
  const CONDITIONS = Object.freeze([
    { id: 'deep-freeze', name: 'Deep freeze (below 0°F)', dcFactor: 0.28, acFactor: 0.82, acOverheadKw: 0.75, efficiencyDelta: -0.06 },
    { id: 'very-cold', name: 'Very cold (0–19°F)', dcFactor: 0.40, acFactor: 0.86, acOverheadKw: 0.60, efficiencyDelta: -0.04 },
    { id: 'cold', name: 'Freezing (20–31°F)', dcFactor: 0.55, acFactor: 0.90, acOverheadKw: 0.45, efficiencyDelta: -0.03 },
    { id: 'cool', name: 'Cool (32–54°F)', dcFactor: 0.82, acFactor: 0.96, acOverheadKw: 0.15, efficiencyDelta: -0.01 },
    { id: 'ideal', name: 'Mild (55–79°F)', dcFactor: 1.00, acFactor: 1.00, acOverheadKw: 0.00, efficiencyDelta: 0.00 },
    { id: 'warm', name: 'Warm (80–94°F)', dcFactor: 0.97, acFactor: 0.99, acOverheadKw: 0.05, efficiencyDelta: 0.00 },
    { id: 'hot', name: 'Hot (95–104°F)', dcFactor: 0.80, acFactor: 0.95, acOverheadKw: 0.15, efficiencyDelta: -0.01 },
    { id: 'very-hot', name: 'Extreme heat (105°F and up)', dcFactor: 0.68, acFactor: 0.90, acOverheadKw: 0.30, efficiencyDelta: -0.03 }
  ]);

  const DEFAULTS = Object.freeze({
    vehicleId: 'bolt-euv-2023',
    batteryKwh: 65,
    maxAcKw: 11.5,
    maxDcKw: 55,
    dcCurve: 'bolt-2023',
    conditionId: 'ideal',
    batteryState: 'ambient',
    startSoc: 10,
    targetSoc: 60,
    homeRate: 0.16,
    dcRate: 0.45,
    baselineId: 'l2-32a'
  });

  function round(value, digits) {
    const scale = 10 ** digits;
    return Math.round((value + Number.EPSILON) * scale) / scale || 0;
  }

  function formatDuration(totalMinutes) {
    const roundedMin = Math.round(totalMinutes);
    const hours = Math.floor(roundedMin / 60);
    const mins = roundedMin % 60;
    if (hours === 0) return `${mins}m`;
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }

  function interpolateCurve(points, soc) {
    if (soc <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      if (soc <= x1) {
        const t = (soc - x0) / (x1 - x0);
        return y0 + t * (y1 - y0);
      }
    }
    return points[points.length - 1][1];
  }

  function acCurveFactor(soc) {
    if (soc <= 90) return 1.0;
    return Math.max(0.2, 1.0 - ((soc - 90) / 10) * 0.8);
  }

  function resolveInputs(options = {}) {
    const preset = options.vehicleId
      ? VEHICLES.find(v => v.id === options.vehicleId)
      : null;
    const inputs = {
      ...DEFAULTS,
      ...(preset ? {
        batteryKwh: preset.batteryKwh,
        maxAcKw: preset.maxAcKw,
        maxDcKw: preset.maxDcKw,
        dcCurve: preset.dcCurve
      } : {}),
      ...options
    };
    validate(inputs);
    return inputs;
  }

  function validate(inputs) {
    const { batteryKwh, maxAcKw, maxDcKw, startSoc, targetSoc, homeRate, dcRate, baselineId, dcCurve, conditionId, batteryState } = inputs;
    if (!Number.isFinite(batteryKwh) || batteryKwh < 10 || batteryKwh > 300) {
      throw new RangeError('Enter a usable battery capacity between 10 and 300 kWh.');
    }
    if (!Number.isFinite(maxAcKw) || maxAcKw < 1 || maxAcKw > 50) {
      throw new RangeError('Enter a max AC onboard charger power between 1 and 50 kW.');
    }
    if (!Number.isFinite(maxDcKw) || maxDcKw < 10 || maxDcKw > 500) {
      throw new RangeError('Enter a peak DC fast-charge power between 10 and 500 kW.');
    }
    if (!Number.isFinite(startSoc) || startSoc < 0 || startSoc > 99) {
      throw new RangeError('Enter a start charge between 0% and 99%.');
    }
    if (!Number.isFinite(targetSoc) || targetSoc < 1 || targetSoc > 100 || targetSoc <= startSoc) {
      throw new RangeError('Target charge must be greater than start charge (up to 100%).');
    }
    if (!Number.isFinite(homeRate) || homeRate < 0 || homeRate > 5) {
      throw new RangeError('Enter a home electricity rate between $0 and $5.00/kWh.');
    }
    if (!Number.isFinite(dcRate) || dcRate < 0 || dcRate > 5) {
      throw new RangeError('Enter a DC fast-charging rate between $0 and $5.00/kWh.');
    }
    if (!CHARGERS.some(c => c.id === baselineId)) {
      throw new RangeError('Select a valid baseline charger.');
    }
    if (!Object.hasOwn(DC_CURVES, dcCurve) && !Object.hasOwn(SOURCED_CURVES, dcCurve)) {
      throw new RangeError('Select a valid DC charging curve profile.');
    }
    if (!CONDITIONS.some(c => c.id === conditionId)) {
      throw new RangeError('Select a valid temperature condition.');
    }
    if (batteryState !== 'ambient' && batteryState !== 'ready') {
      throw new RangeError('Select a valid DC battery preparation setting.');
    }
  }

  function stepPowerKw(charger, inputs, condition, soc) {
    if (charger.isDc) {
      const sourced = SOURCED_CURVES[inputs.dcCurve];
      const curveKw = sourced
        ? interpolateCurve(sourced.extendedPoints, soc)
        : inputs.maxDcKw * interpolateCurve(DC_CURVES[inputs.dcCurve], soc);
      const dcFactor = inputs.batteryState === 'ready' ? 1 : condition.dcFactor;
      const vehicleAllowedKw = Math.min(inputs.maxDcKw, curveKw) * dcFactor;
      return Math.max(0.5, Math.min(charger.kw, vehicleAllowedKw));
    }
    const vehicleAllowedKw = inputs.maxAcKw * acCurveFactor(soc);
    const rawAcKw = Math.min(charger.kw, vehicleAllowedKw) * condition.acFactor;
    return Math.max(0.6, rawAcKw - condition.acOverheadKw);
  }

  function runIntegration(charger, inputs, condition, collectPoints) {
    const { batteryKwh, startSoc, targetSoc } = inputs;
    const stepSoc = 0.5;
    let totalMinutes = 0;
    let energyAddedKwh = 0;
    const points = collectPoints
      ? [{ minute: 0, soc: startSoc, powerKw: round(stepPowerKw(charger, inputs, condition, startSoc), 1), energyAddedKwh: 0 }]
      : null;

    for (let soc = startSoc; soc < targetSoc - 1e-9; soc += stepSoc) {
      const span = Math.min(stepSoc, targetSoc - soc);
      const midSoc = soc + span / 2;
      const chunkKwh = batteryKwh * (span / 100);
      const powerKw = stepPowerKw(charger, inputs, condition, midSoc);
      totalMinutes += (chunkKwh / powerKw) * 60;
      energyAddedKwh += chunkKwh;
      if (points) {
        points.push({
          minute: round(totalMinutes, 2),
          soc: round(soc + span, 1),
          powerKw: round(powerKw, 1),
          energyAddedKwh: round(energyAddedKwh, 2)
        });
      }
    }

    return { totalMinutes, points };
  }

  function interpolateSessionAt(points, minute) {
    if (!points || points.length === 0) return null;
    if (minute <= 0) return points[0];
    const last = points[points.length - 1];
    if (minute >= last.minute) return last;

    for (let i = 1; i < points.length; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      if (minute <= p1.minute) {
        const span = p1.minute - p0.minute;
        const t = span > 0 ? (minute - p0.minute) / span : 0;
        return {
          minute: round(minute, 1),
          soc: round(p0.soc + t * (p1.soc - p0.soc), 1),
          powerKw: round(p0.powerKw + t * (p1.powerKw - p0.powerKw), 1),
          energyAddedKwh: round(p0.energyAddedKwh + t * (p1.energyAddedKwh - p0.energyAddedKwh), 2)
        };
      }
    }
    return last;
  }

  function simulateSession(options = {}, chargerId = 'l3-50') {
    const inputs = resolveInputs(options);
    const charger = CHARGERS.find(c => c.id === chargerId);
    if (!charger) throw new RangeError('Select a valid charger.');
    const condition = CONDITIONS.find(c => c.id === inputs.conditionId);
    const { totalMinutes, points } = runIntegration(charger, inputs, condition, true);
    const totalEnergyKwh = round(inputs.batteryKwh * ((inputs.targetSoc - inputs.startSoc) / 100), 2);
    return {
      charger,
      totalMinutes: round(totalMinutes, 1),
      totalEnergyKwh,
      points
    };
  }

  function calculate(options = {}) {
    const inputs = resolveInputs(options);
    const condition = CONDITIONS.find(c => c.id === inputs.conditionId);
    const energyAddedKwh = inputs.batteryKwh * ((inputs.targetSoc - inputs.startSoc) / 100);

    const dcPeakKw = Math.min(inputs.maxDcKw, SOURCED_CURVES[inputs.dcCurve]?.peakKw ?? inputs.maxDcKw);
    const rawRows = CHARGERS.map(charger => {
      const { totalMinutes: minutes } = runIntegration(charger, inputs, condition, false);
      const avgPowerKw = energyAddedKwh / (minutes / 60);
      const isReadyDc = charger.isDc && inputs.batteryState === 'ready';
      const eff = Math.max(0.7, charger.efficiency + (isReadyDc ? 0 : condition.efficiencyDelta));
      const wallKwh = energyAddedKwh / eff;
      const rate = charger.isDc ? inputs.dcRate : inputs.homeRate;
      const cost = wallKwh * rate;
      const vehicleCapped = charger.isDc
        ? charger.kw > dcPeakKw * (isReadyDc ? 1 : condition.dcFactor)
        : charger.kw > inputs.maxAcKw;

      return {
        id: charger.id,
        level: charger.level,
        shortLabel: charger.shortLabel,
        name: charger.name,
        chargerKw: charger.kw,
        isDc: charger.isDc,
        vehicleCapped,
        avgPowerKw: round(avgPowerKw, 1),
        minutes: round(minutes, 1),
        duration: formatDuration(minutes),
        energyAddedKwh: round(energyAddedKwh, 2),
        wallKwh: round(wallKwh, 2),
        cost: round(cost, 2)
      };
    });

    const base = rawRows.find(r => r.id === inputs.baselineId);
    return rawRows.map(row => ({
      ...row,
      timeDeltaMinutes: round(row.minutes - base.minutes, 1),
      costDelta: round(row.cost - base.cost, 2)
    }));
  }

  function toCsv(rows) {
    const header = [
      'Level', 'Charger', 'Charger Power (kW)', 'Avg Power Delivered (kW)',
      'Charge Time (formatted)', 'Charge Time (min)', 'Energy Added (kWh)',
      'Wall Energy Drawn (kWh)', 'Est. Cost ($)', 'Time vs Baseline (min)', 'Cost vs Baseline ($)'
    ];
    const lines = rows.map(r => [
      r.level,
      `"${r.name}"`,
      r.chargerKw.toFixed(2),
      r.avgPowerKw.toFixed(1),
      r.duration,
      r.minutes.toFixed(1),
      r.energyAddedKwh.toFixed(2),
      r.wallKwh.toFixed(2),
      r.cost.toFixed(2),
      r.timeDeltaMinutes.toFixed(1),
      r.costDelta.toFixed(2)
    ].join(','));
    return [header.join(','), ...lines].join('\r\n') + '\r\n';
  }

  const api = Object.freeze({
    VEHICLES,
    CHARGERS,
    DC_CURVES,
    SOURCED_CURVES,
    CURVE_SOURCE_URL: vehicleData.sourceUrl,
    CONDITIONS,
    DEFAULTS,
    formatDuration,
    calculate,
    simulateSession,
    interpolateSessionAt,
    toCsv
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EvChargeCalculator = api;
})(typeof globalThis !== 'undefined' ? globalThis : this,
  typeof module !== 'undefined' && module.exports ? require('./vehicle-data.js') : globalThis.EvChargeVehicleData);
