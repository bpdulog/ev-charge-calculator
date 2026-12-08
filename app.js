'use strict';
(() => {
  const {
    VEHICLES, CHARGERS, CONDITIONS, DEFAULTS, SOURCED_CURVES, CURVE_SOURCE_URL,
    formatDuration, calculate, simulateSession, interpolateSessionAt, toCsv
  } = window.EvChargeCalculator;
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  const number = (value, digits = 1) => new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);

  let selectedChargerId = 'l3-50';
  let baselineId = DEFAULTS.baselineId;
  let activeDcCurve = DEFAULTS.dcCurve;
  let rows = [];
  let session = null;
  let scrubMinute = null;
  let valid = false;

  const unique = arr => [...new Set(arr)];

  function populateSelect(selectEl, items, selectedValue) {
    selectEl.innerHTML = '';
    items.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item;
      opt.textContent = item;
      if (item === selectedValue) opt.selected = true;
      selectEl.append(opt);
    });
  }

  function syncModelOptions(preferredModel) {
    const make = $('make').value;
    const models = unique(VEHICLES.filter(v => v.make === make).map(v => v.model));
    const chosenModel = models.includes(preferredModel) ? preferredModel : models[0];
    populateSelect($('model'), models, chosenModel);
    return chosenModel;
  }

  function syncYearOptions(preferredYear) {
    const make = $('make').value;
    const model = $('model').value;
    const years = unique(VEHICLES.filter(v => v.make === make && v.model === model).map(v => v.year));
    const chosenYear = years.includes(preferredYear) ? preferredYear : years[0];
    populateSelect($('year'), years, chosenYear);
    return chosenYear;
  }

  function applySelectedVehicle() {
    const make = $('make').value;
    const model = $('model').value;
    const year = $('year').value;
    const preset = VEHICLES.find(v => v.make === make && v.model === model && v.year === year);
    if (preset) {
      activeDcCurve = preset.dcCurve;
      scrubMinute = null;
    }
    if (preset && preset.id !== 'custom') {
      $('batteryKwh').value = preset.batteryKwh;
      $('maxAcKw').value = preset.maxAcKw;
      $('maxDcKw').value = preset.maxDcKw;
      if (selectedChargerId.startsWith('l3-')) {
        const peakKw = SOURCED_CURVES[preset.dcCurve]?.peakKw ?? preset.maxDcKw;
        selectedChargerId = peakKw > 150 ? 'l3-350' : peakKw > 60 ? 'l3-150' : 'l3-50';
      }
    }
  }

  const defaultVehicle = VEHICLES.find(v => v.id === DEFAULTS.vehicleId);
  const makes = unique(VEHICLES.filter(v => v.id !== 'custom').map(v => v.make)).sort((a, b) => a.localeCompare(b));
  makes.push('Custom');
  populateSelect($('make'), makes, defaultVehicle.make);
  syncModelOptions(defaultVehicle.model);
  syncYearOptions(defaultVehicle.year);

  CHARGERS.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    opt.defaultSelected = c.id === DEFAULTS.baselineId;
    $('baseline').append(opt);
  });

  CONDITIONS.forEach(cond => {
    const opt = document.createElement('option');
    opt.value = cond.id;
    opt.textContent = cond.name;
    opt.defaultSelected = cond.id === DEFAULTS.conditionId;
    $('condition').append(opt);
  });

  const chargerButtons = CHARGERS.map(c => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'speed-button';
    button.innerHTML = `${c.level}<small>${c.kw >= 10 ? Math.round(c.kw) : c.kw.toFixed(1)} kW</small>`;
    button.setAttribute('aria-label', `Compare ${c.name}`);
    button.addEventListener('click', () => {
      selectedChargerId = c.id;
      scrubMinute = null;
      refreshSessionAndRender();
    });
    $('charger-buttons').append(button);
    return button;
  });

  function currentInputs() {
    return {
      batteryKwh: $('batteryKwh').valueAsNumber,
      maxAcKw: $('maxAcKw').valueAsNumber,
      maxDcKw: $('maxDcKw').valueAsNumber,
      dcCurve: activeDcCurve,
      conditionId: $('condition').value,
      batteryState: $('batteryState').value,
      startSoc: $('startSoc').valueAsNumber,
      targetSoc: $('targetSoc').valueAsNumber,
      homeRate: $('homeRate').valueAsNumber,
      dcRate: $('dcRate').valueAsNumber,
      baselineId
    };
  }

  function drawChart() {
    const width = 680, height = 220;
    const left = 52, right = 18, top = 28, bottom = 42;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxMinutes = Math.max(...rows.map(r => r.minutes), 1);
    const barSlot = plotWidth / rows.length;
    const barWidth = Math.min(44, barSlot * 0.62);

    const grid = Array.from({ length: 4 }, (_, index) => {
      const mins = (maxMinutes * index) / 3;
      const yPos = top + plotHeight - (mins / maxMinutes) * plotHeight;
      const label = mins >= 120 ? `${Math.round(mins / 60)}h` : `${Math.round(mins)}m`;
      return `<line x1="${left}" y1="${yPos}" x2="${width - right}" y2="${yPos}" stroke="#000" stroke-opacity="0.18" stroke-dasharray="4 4"/><text x="${left - 8}" y="${yPos + 4}" text-anchor="end">${label}</text>`;
    }).join('');

    const bars = rows.map((row, idx) => {
      const cx = left + idx * barSlot + barSlot / 2;
      const barH = Math.max(6, (row.minutes / maxMinutes) * plotHeight);
      const yPos = top + plotHeight - barH;
      const isSelected = row.id === selectedChargerId;
      const isBaseline = row.id === baselineId;
      const fill = isSelected ? '#ff90e8' : isBaseline ? '#ffc900' : '#90e8ff';
      const labelClass = isSelected ? 'point-label' : '';
      return `
        <g class="chart-bar" data-id="${row.id}" style="cursor:pointer">
          <rect x="${cx - barWidth / 2 + 3}" y="${yPos + 3}" width="${barWidth}" height="${barH}" rx="4" fill="#000"/>
          <rect x="${cx - barWidth / 2}" y="${yPos}" width="${barWidth}" height="${barH}" rx="4" fill="${fill}" stroke="#000" stroke-width="2"/>
          <text class="${labelClass}" x="${cx}" y="${yPos - 8}" text-anchor="middle">${row.duration}</text>
          <text x="${cx}" y="${height - 22}" text-anchor="middle">${row.level}</text>
          <text x="${cx}" y="${height - 9}" text-anchor="middle" style="font-size:9px">${row.chargerKw >= 10 ? Math.round(row.chargerKw) : row.chargerKw.toFixed(1)} kW</text>
        </g>`;
    }).join('');

    const selected = rows.find(r => r.id === selectedChargerId);
    $('chart').innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chart-title chart-desc">
        <title id="chart-title">Estimated charging time by charger tier</title>
        <desc id="chart-desc">${selected.name} takes ${selected.duration} (${selected.minutes} minutes).</desc>
        ${grid}
        ${bars}
      </svg>`;
  }

  function drawCurveChart() {
    if (!session || !session.points.length) return;
    const { points, totalMinutes, totalEnergyKwh, charger } = session;
    const width = 680, height = 220;
    const left = 52, right = 52, top = 22, bottom = 36;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxMin = Math.max(totalMinutes, 1);
    const maxKwh = Math.max(totalEnergyKwh, 1);
    const maxKw = Math.max(...points.map(p => p.powerKw), 1) * 1.1;

    const x = min => left + (min / maxMin) * plotWidth;
    const yKwh = kwh => top + plotHeight - (kwh / maxKwh) * plotHeight;
    const yKw = kw => top + plotHeight - (kw / maxKw) * plotHeight;

    const grid = Array.from({ length: 4 }, (_, i) => {
      const frac = i / 3;
      const yPos = top + plotHeight - frac * plotHeight;
      const kwhLabel = `${number(maxKwh * frac, 0)} kWh`;
      const kwLabel = `${number(maxKw * frac, 0)} kW`;
      return `
        <line x1="${left}" y1="${yPos}" x2="${width - right}" y2="${yPos}" stroke="#000" stroke-opacity="0.16" stroke-dasharray="4 4"/>
        <text x="${left - 8}" y="${yPos + 4}" text-anchor="end">${kwhLabel}</text>
        <text x="${width - right + 8}" y="${yPos + 4}" text-anchor="start">${kwLabel}</text>`;
    }).join('');

    const xTicks = Array.from({ length: 5 }, (_, i) => {
      const m = (maxMin * i) / 4;
      return `<text x="${x(m)}" y="${height - 12}" text-anchor="middle">${formatDuration(m)}</text>`;
    }).join('');

    const energyPoly = points.map(p => `${x(p.minute).toFixed(1)},${yKwh(p.energyAddedKwh).toFixed(1)}`).join(' ');
    const powerPoly = points.map(p => `${x(p.minute).toFixed(1)},${yKw(p.powerKw).toFixed(1)}`).join(' ');
    const areaPoly = `${left},${top + plotHeight} ${energyPoly} ${x(points[points.length - 1].minute).toFixed(1)},${top + plotHeight}`;

    const activeMin = scrubMinute == null ? totalMinutes / 2 : Math.min(Math.max(scrubMinute, 0), totalMinutes);
    const pt = interpolateSessionAt(points, activeMin);
    const cx = x(pt.minute);
    const cyEnergy = yKwh(pt.energyAddedKwh);
    const cyPower = yKw(pt.powerKw);

    $('curve-subtitle').textContent = `${charger.name} · ${formatDuration(totalMinutes)} total (+${totalEnergyKwh.toFixed(1)} kWh)`;
    $('curve-chart').innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Charging power and energy added over time">
        ${grid}
        <polygon points="${areaPoly}" fill="#ff90e8" fill-opacity="0.35"/>
        <polyline points="${energyPoly}" fill="none" stroke="#ff90e8" stroke-width="4" stroke-linejoin="round"/>
        <polyline points="${energyPoly}" fill="none" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/>
        <polyline points="${powerPoly}" fill="none" stroke="#000" stroke-width="2.5" stroke-dasharray="6 4" stroke-linejoin="round"/>
        <line x1="${cx}" y1="${top}" x2="${cx}" y2="${top + plotHeight}" stroke="#000" stroke-width="2"/>
        <circle cx="${cx}" cy="${cyEnergy}" r="5.5" fill="#ff90e8" stroke="#000" stroke-width="2"/>
        <circle cx="${cx}" cy="${cyPower}" r="5" fill="#d8f865" stroke="#000" stroke-width="2"/>
        ${xTicks}
      </svg>`;

    $('scrub-readout').textContent = `${formatDuration(pt.minute)} → +${pt.energyAddedKwh.toFixed(1)} kWh (${pt.soc.toFixed(0)}% SoC · ${pt.powerKw.toFixed(1)} kW)`;

    const speedHeight = 180;
    const sTop = 18, sBottom = 32;
    const sPlotH = speedHeight - sTop - sBottom;
    const ySpeed = kw => sTop + sPlotH - (kw / maxKw) * sPlotH;
    const speedGrid = Array.from({ length: 4 }, (_, i) => {
      const frac = i / 3;
      const yPos = sTop + sPlotH - frac * sPlotH;
      const kwLabel = `${number(maxKw * frac, 0)} kW`;
      return `
        <line x1="${left}" y1="${yPos}" x2="${width - right}" y2="${yPos}" stroke="#000" stroke-opacity="0.16" stroke-dasharray="4 4"/>
        <text x="${left - 8}" y="${yPos + 4}" text-anchor="end">${kwLabel}</text>`;
    }).join('');
    const speedTicks = Array.from({ length: 5 }, (_, i) => {
      const m = (maxMin * i) / 4;
      return `<text x="${x(m)}" y="${speedHeight - 10}" text-anchor="middle">${formatDuration(m)}</text>`;
    }).join('');
    const speedPoly = points.map(p => `${x(p.minute).toFixed(1)},${ySpeed(p.powerKw).toFixed(1)}`).join(' ');
    const speedArea = `${left},${sTop + sPlotH} ${speedPoly} ${x(points[points.length - 1].minute).toFixed(1)},${sTop + sPlotH}`;
    const cySpeed = ySpeed(pt.powerKw);

    $('speed-curve-subtitle').textContent = `${charger.name} · Peak ${Math.max(...points.map(p => p.powerKw)).toFixed(1)} kW → ${points[points.length - 1].powerKw.toFixed(1)} kW at ${$('targetSoc').value}%`;
    $('speed-chart').innerHTML = `
      <svg viewBox="0 0 ${width} ${speedHeight}" role="img" aria-label="Charging speed in kW over time">
        ${speedGrid}
        <polygon points="${speedArea}" fill="#d8f865" fill-opacity="0.55"/>
        <polyline points="${speedPoly}" fill="none" stroke="#000" stroke-width="2.8" stroke-linejoin="round"/>
        <line x1="${cx}" y1="${sTop}" x2="${cx}" y2="${sTop + sPlotH}" stroke="#000" stroke-width="2"/>
        <circle cx="${cx}" cy="${cySpeed}" r="5.5" fill="#ffc900" stroke="#000" stroke-width="2"/>
        ${speedTicks}
      </svg>`;
  }

  function renderMilestones() {
    if (!session) return;
    const { points, totalMinutes } = session;
    const fractions = [0.25, 0.5, 0.75, 1.0];
    $('milestones').innerHTML = fractions.map(f => {
      const m = totalMinutes * f;
      const pt = interpolateSessionAt(points, m);
      return `<button type="button" class="milestone-btn" data-minute="${pt.minute}">${formatDuration(pt.minute)}: +${pt.energyAddedKwh.toFixed(1)} kWh (${pt.soc.toFixed(0)}%)</button>`;
    }).join('');
  }

  function render() {
    if (!valid) return;
    const selected = rows.find(r => r.id === selectedChargerId);
    const baseline = rows.find(r => r.id === baselineId);

    $('session-kwh').textContent = `+${number(selected.energyAddedKwh, 1)} kWh`;
    $('session-soc').textContent = `${$('startSoc').value}% → ${$('targetSoc').value}%`;
    $('baseline-detail').textContent = `Baseline (${baseline.shortLabel} kW): ${baseline.duration} · ${money(baseline.cost)}`;

    $('selected-name').textContent = selected.name;
    const capLabel = selected.isDc
      ? `Vehicle-capped (${$('maxDcKw').value} kW peak)`
      : `Vehicle-capped (${$('maxAcKw').value} kW AC)`;
    $('charger-tag').textContent = selected.id === baselineId
      ? 'Your baseline'
      : selected.vehicleCapped ? `${selected.level} · ${capLabel}` : `${selected.level} · Full charger rate`;

    chargerButtons.forEach((btn, idx) => {
      btn.setAttribute('aria-pressed', String(CHARGERS[idx].id === selectedChargerId));
    });

    $('selected-duration').textContent = selected.duration;
    $('selected-power').textContent = `${selected.avgPowerKw.toFixed(1)} kW avg delivered`;

    const faster = selected.timeDeltaMinutes < 0;
    const slower = selected.timeDeltaMinutes > 0;
    $('time-label').textContent = faster ? 'Time saved vs baseline' : slower ? 'Extra time vs baseline' : 'Time vs baseline';
    $('time-delta').textContent = selected.timeDeltaMinutes === 0 ? '0m' : formatDuration(Math.abs(selected.timeDeltaMinutes));
    $('time-delta').className = faster ? 'positive' : slower ? 'negative' : '';
    $('selected-baseline-ref').textContent = `vs ${baseline.shortLabel} kW (${baseline.duration})`;

    $('selected-cost').textContent = money(selected.cost);
    $('selected-wall').textContent = `${selected.wallKwh.toFixed(1)} kWh from wall`;

    $('insight').textContent = faster
      ? `${selected.name} finishes ${formatDuration(-selected.timeDeltaMinutes)} faster than ${baseline.name} and costs ${money(selected.cost)} (${selected.costDelta >= 0 ? '+' : '−'}${money(Math.abs(selected.costDelta))}).`
      : slower
      ? `${selected.name} takes ${formatDuration(selected.timeDeltaMinutes)} longer than ${baseline.name} and costs ${money(selected.cost)}.`
      : `This is your baseline: ${selected.duration} to add ${number(selected.energyAddedKwh, 1)} kWh at an estimated ${money(selected.cost)}.`;

    $('table-baseline').textContent = baseline.name;
    $('results-table').innerHTML = rows.map(row => `
      <tr class="${row.id === selectedChargerId ? 'selected' : ''}">
        <td>
          <span class="level-pill ${row.isDc ? 'l3' : ''}">${row.level}</span>
          <button class="row-speed" type="button" data-id="${row.id}" aria-label="Compare ${row.name}" aria-pressed="${row.id === selectedChargerId}">${row.name}</button>
          ${row.id === baselineId ? '<span class="row-tag">BASE</span>' : ''}
        </td>
        <td>${row.chargerKw >= 10 ? row.chargerKw.toFixed(0) : row.chargerKw.toFixed(2)} kW</td>
        <td>${row.avgPowerKw.toFixed(1)} kW${row.vehicleCapped ? ' *' : ''}</td>
        <td><strong>${row.duration}</strong></td>
        <td>${row.energyAddedKwh.toFixed(1)} kWh</td>
        <td>${row.wallKwh.toFixed(1)} kWh</td>
        <td>${money(row.cost)}</td>
        <td class="${row.timeDeltaMinutes < 0 ? 'positive' : row.timeDeltaMinutes > 0 ? 'negative' : ''}">${row.timeDeltaMinutes === 0 ? '—' : `${row.timeDeltaMinutes > 0 ? '+' : '−'}${formatDuration(Math.abs(row.timeDeltaMinutes))}`}</td>
      </tr>
    `).join('');

    drawChart();
    drawCurveChart();
  }

  function refreshSessionAndRender() {
    if (!valid) return;
    session = simulateSession(currentInputs(), selectedChargerId);
    const slider = $('time-scrub');
    slider.max = String(session.totalMinutes);
    if (scrubMinute == null || scrubMinute > session.totalMinutes) {
      scrubMinute = Math.round(session.totalMinutes * 0.5 * 2) / 2;
    }
    slider.value = String(scrubMinute);
    renderMilestones();
    render();
  }

  function update() {
    const sourced = SOURCED_CURVES[activeDcCurve];
    const curveNote = $('dc-curve-source');
    curveNote.textContent = 'DC curve uses an estimated charging profile.';
    if (sourced) {
      const sourceLink = document.createElement('a');
      sourceLink.href = CURVE_SOURCE_URL;
      sourceLink.textContent = 'Digitized Fastned curve';
      sourceLink.title = sourced.reference;
      const firstSoc = sourced.points[0][0];
      const lastSoc = sourced.points[sourced.points.length - 1][0];
      curveNote.replaceChildren(sourceLink, ` · Published data ${number(firstSoc)}–${number(lastSoc)}%`);
    }
    try {
      baselineId = $('baseline').value;
      const inputs = currentInputs();
      rows = calculate(inputs);
      valid = true;
      $('input-error').hidden = true;
      $('export').disabled = false;
      refreshSessionAndRender();
    } catch (err) {
      valid = false;
      $('input-error').textContent = err.message;
      $('input-error').hidden = false;
      $('export').disabled = true;
    }
  }

  $('make').addEventListener('change', () => {
    syncModelOptions();
    syncYearOptions();
    applySelectedVehicle();
    update();
  });

  $('model').addEventListener('change', () => {
    syncYearOptions();
    applySelectedVehicle();
    update();
  });

  $('year').addEventListener('change', () => {
    applySelectedVehicle();
    update();
  });

  ['batteryKwh', 'maxAcKw', 'maxDcKw'].forEach(id => {
    $(id).addEventListener('input', () => {
      $('make').value = 'Custom';
      syncModelOptions('Custom EV');
      syncYearOptions('Custom');
      update();
    });
  });

  ['startSoc', 'targetSoc', 'homeRate', 'dcRate', 'baseline', 'condition', 'batteryState'].forEach(id => {
    $(id).addEventListener('input', update);
    $(id).addEventListener('change', update);
  });

  $('time-scrub').addEventListener('input', e => {
    scrubMinute = Number(e.target.value);
    drawCurveChart();
  });

  $('milestones').addEventListener('click', e => {
    const btn = e.target.closest('.milestone-btn');
    if (!btn) return;
    scrubMinute = Number(btn.dataset.minute);
    $('time-scrub').value = String(scrubMinute);
    drawCurveChart();
  });

  $('charge-form').addEventListener('reset', () => {
    requestAnimationFrame(() => {
      populateSelect($('make'), makes, defaultVehicle.make);
      syncModelOptions(defaultVehicle.model);
      syncYearOptions(defaultVehicle.year);
      activeDcCurve = DEFAULTS.dcCurve;
      selectedChargerId = 'l3-50';
      scrubMinute = null;
      update();
    });
  });

  $('results-table').addEventListener('click', e => {
    const btn = e.target.closest('.row-speed');
    if (btn) {
      selectedChargerId = btn.dataset.id;
      scrubMinute = null;
      refreshSessionAndRender();
    }
  });

  $('chart').addEventListener('click', e => {
    const bar = e.target.closest('.chart-bar');
    if (bar) {
      selectedChargerId = bar.dataset.id;
      scrubMinute = null;
      refreshSessionAndRender();
    }
  });

  $('export').addEventListener('click', () => {
    if (!valid) return;
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ev-charging-times.csv';
    a.click();
    URL.revokeObjectURL(url);
  });

  update();
})();
