# Volts & Minutes

An EV charging time and cost calculator comparing Level 1, Level 2, and Level 3 DC fast charging across popular electric vehicles. Plain HTML, CSS, and JavaScript; no dependencies, backend, or build step.

[Open the calculator](https://bpdulog.github.io/ev-charge-calculator/) · [Source repository](https://github.com/bpdulog/ev-charge-calculator)

## Preview

Open `index.html` in your browser, or serve locally:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Then visit http://localhost:8000.

## Features

- 39 vehicle presets, including Chevrolet, Tesla, Hyundai, Kia, Ford, Rivian, Nissan, Audi, BMW, Mercedes-Benz, Porsche, Škoda, and Toyota, plus Custom EV.
- Custom start and target state of charge (e.g., `10% → 60%`, `20% → 80%`).
- Eight charger tiers across L1 (120V 12A/16A), L2 (240V 16A/32A/48A), and L3 DC (50/150/350 kW).
- Realistic AC onboard-charger caps, 90–100% AC taper, SoC-dependent DC fast-charge taper curves, and wall-to-battery efficiency losses.
- Interactive bar chart, side-by-side comparison table, and CSV export.
- Eight outside-temperature bands and a separate DC battery-preparation setting.

## Charging data

27 presets use reference curves digitized from published Fastned tests. The source is Hannah Morin, Aeka Chatra, Jay F. Whitacre, and Jeremy Michalek, *Digitized Electric Vehicle Fast-Charging Profiles by Model (Power vs SOC/SOE, CSV Format)*, version 1. The data is licensed under CC BY 4.0. [Figshare dataset](https://doi.org/10.6084/m9.figshare.30570653.v1) · [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/)

The bundled data selects a subset of the profiles, averages points at duplicate charge percentages, and simplifies them to representative points within about 2 kW of the digitized samples. The calculator interpolates between those points. It holds the first observed power down to 0% and, when the test ends below 100%, models a taper to the lesser of the last observed power or 5% of the observed peak. A test for one trim or model year can serve as a reference for a broader preset. The remaining vehicles use modeled curves. New preset AC limits are editable nominal values and may vary by market and equipment.

Temperature bands use shared planning assumptions for power and efficiency. The preconditioned setting restores the mild-weather DC assumptions while AC stays tied to the outside temperature. The bands do not represent vehicle-specific temperature tests.

## Validation

With Node.js installed:

```powershell
node --test tests/calculator.test.cjs
```
