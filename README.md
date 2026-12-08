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

- Preset profiles for popular EVs (Chevrolet Bolt EUV, Tesla Model 3/Y LR, Hyundai Ioniq 5 / Kia EV6 LR, Ford Mustang Mach-E Ext., Rivian R1S/R1T Large, Nissan Leaf SV Plus) plus Custom EV.
- Custom start and target state of charge (e.g., `10% → 60%`, `20% → 80%`).
- Eight charger tiers across L1 (120V 12A/16A), L2 (240V 16A/32A/48A), and L3 DC (50/150/350 kW).
- Realistic AC onboard-charger caps, 90–100% AC taper, SoC-dependent DC fast-charge taper curves, and wall-to-battery efficiency losses.
- Interactive bar chart, side-by-side comparison table, and CSV export.

## Validation

With Node.js installed:

```powershell
node --test tests/calculator.test.cjs
```
