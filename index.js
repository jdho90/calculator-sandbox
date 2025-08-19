import React, { useMemo, useState } from "react";

// —— Utility helpers ——
const fmt = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(
    isFinite(n) ? n : 0
  );
const fmtKWh = (n: number) => `${Math.round(isFinite(n) ? n : 0).toLocaleString()} kWh/yr`;
const clampNum = (v: any, fallback = 0) => (Number.isFinite(+v) ? +v : fallback);

// —— Types ——
interface Baseline {
  supplyCapacityKVA: number; // current available electrical supply capacity
  peakDemandKVA: number; // current peak electrical demand incl. IR system (edit to suit)
  annualElecKWh: number; // current annual electricity use
  elecUnitRateGBP: number; // £/kWh (import)
  elecStandingGBP: number; // £/yr
  annualGasKWh: number; // current annual gas use
  gasUnitRateGBP: number; // £/kWh
  gasStandingGBP: number; // £/yr
  vatRate: number; // e.g. 0.2
}

interface EnergyOption {
  id: string;
  name: string;
  // Costs
  capexGBP: number; // pre-VAT capex for this option (you can add ICP etc. via additionalCapexGBP)
  vatRate: number; // VAT applied to capex
  additionalCapexGBP?: number; // extra capital (e.g. ICP contestable works)
  annualMaintOpexGBP: number; // fixed maintenance/servicing
  // Supply & demand effects
  supplyCapacityTargetKVA: number; // 0 = no change; otherwise sets site capacity to this kVA
  peakDemandDeltaKVA: number; // +ve increases peak demand; -ve reduces
  // Energy usage under this option (absolute annual figures)
  annualElecKWh: number; // imported electricity BEFORE self-gen offset
  annualGasKWh: number;
  pvSelfGenKWh: number; // on-site gen offsetting imported electricity (not exported)
  // Notes
  notes?: string;
  needsICP?: boolean; // UI hint only
}

// —— Initial data (edit freely) ——
const initialBaseline: Baseline = {
  supplyCapacityKVA: 60, // placeholder – edit to your current fuse/capacity
  peakDemandKVA: 90, // placeholder – current demand incl. IR system → shows "insufficient" by default
  annualElecKWh: 30000,
  elecUnitRateGBP: 0.30, // 30p/kWh assumption – edit
  elecStandingGBP: 300,
  annualGasKWh: 50000,
  gasUnitRateGBP: 0.08, // 8p/kWh assumption – edit
  gasStandingGBP: 120,
  vatRate: 0.2,
};

const seedOptions: EnergyOption[] = [
  {
    id: crypto.randomUUID(),
    name: "ENWL Option 1 – New 138 kVA (200A 3φ) service + disconnect existing",
    capexGBP: 17031.51, // from quotation (pre‑VAT)
    vatRate: 0.2,
    additionalCapexGBP: 0,
    annualMaintOpexGBP: 0,
    supplyCapacityTargetKVA: 138, // sets capacity to 138 kVA
    peakDemandDeltaKVA: 0,
    annualElecKWh: initialBaseline.annualElecKWh,
    annualGasKWh: initialBaseline.annualGasKWh,
    pvSelfGenKWh: 0,
    notes:
      "Direct-from-DNO statutory works. Customer provides ducts; existing service disconnected after energisation.",
  },
  {
    id: crypto.randomUUID(),
    name: "ENWL Option 2 – ENWL non‑contestable only (add ICP cost to realise supply)",
    capexGBP: 3340.0, // ENWL non-contestable portion (pre‑VAT)
    vatRate: 0.2,
    additionalCapexGBP: 0, // ← enter ICP quote to complete this option
    annualMaintOpexGBP: 0,
    supplyCapacityTargetKVA: 138, // achievable only with ICP works – we still model 138 here but warn if ICP cost is 0
    peakDemandDeltaKVA: 0,
    annualElecKWh: initialBaseline.annualElecKWh,
    annualGasKWh: initialBaseline.annualGasKWh,
    pvSelfGenKWh: 0,
    needsICP: true,
    notes:
      "Requires accredited ICP to carry out contestable works. Enter additional ICP capex so totals reflect reality.",
  },
  {
    id: crypto.randomUUID(),
    name: "Template – Demand reduction + supplemental heat (edit numbers)",
    capexGBP: 0,
    vatRate: 0.2,
    additionalCapexGBP: 0,
    annualMaintOpexGBP: 0,
    supplyCapacityTargetKVA: 0, // no change by default
    peakDemandDeltaKVA: -20, // example: reduce peak by 20 kVA (EDIT)
    annualElecKWh: initialBaseline.annualElecKWh - 5000, // EDIT
    annualGasKWh: initialBaseline.annualGasKWh + 20000, // EDIT (e.g., add gas radiant)
    pvSelfGenKWh: 0,
    notes:
      "Illustrative template showing reduced electric demand with some heat provided by gas. Adjust to your design.",
  },
];

export default function ChurchEnergyOptionsApp() {
  const [baseline, setBaseline] = useState<Baseline>(initialBaseline);
  const [options, setOptions] = useState<EnergyOption[]>(seedOptions);
  const [selectedId, setSelectedId] = useState<string>(seedOptions[0].id);
  const selected = options.find((o) => o.id === selectedId)!;

  // —— Derived calculations ——
  const derived = useMemo(() => {
    const capexPreVAT = (selected.capexGBP || 0) + (selected.additionalCapexGBP || 0);
    const capexIncVAT = capexPreVAT * (1 + (selected.vatRate ?? baseline.vatRate));

    const effectiveCapacityKVA = selected.supplyCapacityTargetKVA > 0
      ? selected.supplyCapacityTargetKVA
      : baseline.supplyCapacityKVA;

    const newPeakDemandKVA = Math.max(0, baseline.peakDemandKVA + (selected.peakDemandDeltaKVA || 0));
    const capacityOK = effectiveCapacityKVA >= newPeakDemandKVA;

    const elecImportKWh = Math.max(0, (selected.annualElecKWh || 0) - (selected.pvSelfGenKWh || 0));
    const gasKWh = Math.max(0, selected.annualGasKWh || 0);

    const elecOpex = elecImportKWh * baseline.elecUnitRateGBP + baseline.elecStandingGBP;
    const gasOpex = gasKWh * baseline.gasUnitRateGBP + baseline.gasStandingGBP;
    const maint = selected.annualMaintOpexGBP || 0;
    const totalOpex = elecOpex + gasOpex + maint;

    return {
      capexPreVAT,
      capexIncVAT,
      effectiveCapacityKVA,
      newPeakDemandKVA,
      capacityOK,
      elecImportKWh,
      gasKWh,
      elecOpex,
      gasOpex,
      maint,
      totalOpex,
    } as const;
  }, [baseline, selected]);

  // —— Handlers ——
  const updateSelected = (patch: Partial<EnergyOption>) => {
    setOptions((prev) => prev.map((o) => (o.id === selected.id ? { ...o, ...patch } : o)));
  };

  const addOption = () => {
    const copyOfBaseline: EnergyOption = {
      id: crypto.randomUUID(),
      name: "New option",
      capexGBP: 0,
      vatRate: baseline.vatRate,
      additionalCapexGBP: 0,
      annualMaintOpexGBP: 0,
      supplyCapacityTargetKVA: 0,
      peakDemandDeltaKVA: 0,
      annualElecKWh: baseline.annualElecKWh,
      annualGasKWh: baseline.annualGasKWh,
      pvSelfGenKWh: 0,
      notes: "Describe what this option does and the reasoning behind your inputs.",
    };
    setOptions((prev) => [...prev, copyOfBaseline]);
    setSelectedId(copyOfBaseline.id);
  };

  const duplicateSelected = () => {
    const dup = { ...selected, id: crypto.randomUUID(), name: selected.name + " (copy)" };
    setOptions((prev) => [...prev, dup]);
    setSelectedId(dup.id);
  };

  const deleteSelected = () => {
    if (!confirm(`Delete option: ${selected.name}?`)) return;
    const remaining = options.filter((o) => o.id !== selected.id);
    setOptions(remaining);
    if (remaining.length) setSelectedId(remaining[0].id);
  };

  // —— UI pieces ——
  const Label: React.FC<{ title: string; hint?: string; className?: string }> = ({ title, hint, className }) => (
    <div className={`text-xs font-semibold text-slate-600 ${className || ""}`}>
      {title} {hint ? <span className="text-slate-400">{hint}</span> : null}
    </div>
  );

  const NumberInput: React.FC<{
    value: number;
    onChange: (n: number) => void;
    step?: number;
    min?: number;
  }> = ({ value, onChange, step = 1, min = 0 }) => (
    <input
      className="w-full rounded-xl border px-3 py-2 text-sm"
      type="number"
      step={step}
      min={min}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(clampNum(e.target.value, 0))}
    />
  );

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Church Energy Options – CAPEX/OPEX & Supply Model</h1>
          <p className="text-sm text-slate-600">
            Pick an option, review the assumptions, and see capital + annual operating costs and whether the electrical
            supply is sufficient for the demand.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={addOption} className="rounded-2xl border px-3 py-2 text-sm shadow">
            + Add option
          </button>
          <button onClick={duplicateSelected} className="rounded-2xl border px-3 py-2 text-sm shadow">
            Duplicate
          </button>
          <button onClick={deleteSelected} className="rounded-2xl border px-3 py-2 text-sm shadow">
            Delete
          </button>
        </div>
      </header>

      {/* Baseline inputs */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border bg-white p-4 shadow sm:grid-cols-2">
        <div>
          <h2 className="mb-2 text-lg font-semibold">Baseline (editable)</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Label title="Current supply capacity" hint="kVA" />
            <NumberInput
              value={baseline.supplyCapacityKVA}
              onChange={(n) => setBaseline({ ...baseline, supplyCapacityKVA: n })}
            />

            <Label title="Current peak demand" hint="kVA (incl. IR system)" />
            <NumberInput value={baseline.peakDemandKVA} onChange={(n) => setBaseline({ ...baseline, peakDemandKVA: n })} />

            <Label title="Annual electricity use" hint="kWh/yr" />
            <NumberInput value={baseline.annualElecKWh} onChange={(n) => setBaseline({ ...baseline, annualElecKWh: n })} />

            <Label title="Electricity unit rate" hint="£/kWh" />
            <NumberInput
              step={0.01}
              value={baseline.elecUnitRateGBP}
              onChange={(n) => setBaseline({ ...baseline, elecUnitRateGBP: n })}
            />

            <Label title="Electricity standing" hint="£/yr" />
            <NumberInput value={baseline.elecStandingGBP} onChange={(n) => setBaseline({ ...baseline, elecStandingGBP: n })} />

            <Label title="Annual gas use" hint="kWh/yr" />
            <NumberInput value={baseline.annualGasKWh} onChange={(n) => setBaseline({ ...baseline, annualGasKWh: n })} />

            <Label title="Gas unit rate" hint="£/kWh" />
            <NumberInput step={0.01} value={baseline.gasUnitRateGBP} onChange={(n) => setBaseline({ ...baseline, gasUnitRateGBP: n })} />

            <Label title="Gas standing" hint="£/yr" />
            <NumberInput value={baseline.gasStandingGBP} onChange={(n) => setBaseline({ ...baseline, gasStandingGBP: n })} />

            <Label title="VAT (capex)" hint="0–1" />
            <NumberInput step={0.01} value={baseline.vatRate} onChange={(n) => setBaseline({ ...baseline, vatRate: n })} />
          </div>
        </div>
        <div>
          <h2 className="mb-2 text-lg font-semibold">Select an option</h2>
          <select
            className="mb-4 w-full rounded-xl border bg-white p-2 text-sm shadow"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>

          {/* Option editor */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Label title="Name" />
            <input
              className="w-full rounded-xl border px-3 py-2 text-sm"
              value={selected.name}
              onChange={(e) => updateSelected({ name: e.target.value })}
            />

            <Label title="Capex (pre‑VAT)" hint="£" />
            <NumberInput value={selected.capexGBP} onChange={(n) => updateSelected({ capexGBP: n })} />

            <Label title="Additional capex" hint="£ (ICP, extras)" />
            <NumberInput value={selected.additionalCapexGBP || 0} onChange={(n) => updateSelected({ additionalCapexGBP: n })} />

            <Label title="VAT (capex)" hint="0–1" />
            <NumberInput step={0.01} value={selected.vatRate} onChange={(n) => updateSelected({ vatRate: n })} />

            <Label title="Annual maintenance" hint="£/yr" />
            <NumberInput value={selected.annualMaintOpexGBP} onChange={(n) => updateSelected({ annualMaintOpexGBP: n })} />

            <Label title="Set capacity to" hint="kVA (0 = no change)" />
            <NumberInput value={selected.supplyCapacityTargetKVA} onChange={(n) => updateSelected({ supplyCapacityTargetKVA: n })} />

            <Label title="Peak demand change" hint="kVA (− reduces)" />
            <NumberInput value={selected.peakDemandDeltaKVA} onChange={(n) => updateSelected({ peakDemandDeltaKVA: n })} />

            <Label title="Annual electricity" hint="kWh/yr (before PV)" />
            <NumberInput value={selected.annualElecKWh} onChange={(n) => updateSelected({ annualElecKWh: n })} />

            <Label title="On‑site self‑gen (PV etc.)" hint="kWh/yr offset" />
            <NumberInput value={selected.pvSelfGenKWh} onChange={(n) => updateSelected({ pvSelfGenKWh: n })} />

            <Label title="Annual gas" hint="kWh/yr" />
            <NumberInput value={selected.annualGasKWh} onChange={(n) => updateSelected({ annualGasKWh: n })} />
          </div>

          <textarea
            className="mt-3 h-24 w-full rounded-xl border p-2 text-sm"
            placeholder="Notes & reasoning behind your inputs (what changes, why, risks, dependencies)"
            value={selected.notes || ""}
            onChange={(e) => updateSelected({ notes: e.target.value })}
          />

          {selected.needsICP && (selected.additionalCapexGBP ?? 0) <= 0 && (
            <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
              ENWL Option 2 requires accredited ICP contestable works. Enter an ICP capex to reflect a complete scheme.
            </div>
          )}
        </div>
      </section>

      {/* Results */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-4 shadow">
          <div className="text-xs uppercase tracking-wide text-slate-500">Capex</div>
          <div className="mt-2 text-3xl font-bold">{fmt(derived.capexIncVAT)}</div>
          <div className="mt-1 text-xs text-slate-500">(pre‑VAT {fmt(derived.capexPreVAT)})</div>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow">
          <div className="text-xs uppercase tracking-wide text-slate-500">Annual Opex</div>
          <div className="mt-2 text-3xl font-bold">{fmt(derived.totalOpex)}</div>
          <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-600">
            <div>Electricity</div>
            <div className="text-right">{fmt(derived.elecOpex)}</div>
            <div>Gas</div>
            <div className="text-right">{fmt(derived.gasOpex)}</div>
            <div>Maintenance</div>
            <div className="text-right">{fmt(derived.maint)}</div>
          </div>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow">
          <div className="text-xs uppercase tracking-wide text-slate-500">Supply vs Demand</div>
          <div className="mt-2 flex items-baseline justify-between">
            <div>
              <div className="text-sm text-slate-600">Capacity</div>
              <div className="text-xl font-semibold">{derived.effectiveCapacityKVA} kVA</div>
            </div>
            <div className="text-right">
              <div className="text-sm text-slate-600">Peak demand</div>
              <div className="text-xl font-semibold">{derived.newPeakDemandKVA} kVA</div>
            </div>
          </div>
          <div className={`mt-3 rounded-xl px-3 py-2 text-sm ${
              derived.capacityOK ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
            }`}
          >
            {derived.capacityOK ? "Sufficient electrical capacity under this option." : "Insufficient electrical capacity under this option."}
          </div>
        </div>
      </section>

      {/* Energy deltas */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border bg-white p-4 shadow">
          <h3 className="mb-2 text-lg font-semibold">Electricity (annual)</h3>
          <div className="grid grid-cols-2 text-sm">
            <div className="text-slate-600">Baseline import</div>
            <div className="text-right">{fmtKWh(baseline.annualElecKWh)}</div>
            <div className="text-slate-600">Option import (after self‑gen)</div>
            <div className="text-right">{fmtKWh(derived.elecImportKWh)}</div>
          </div>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow">
          <h3 className="mb-2 text-lg font-semibold">Gas (annual)</h3>
          <div className="grid grid-cols-2 text-sm">
            <div className="text-slate-600">Baseline</div>
            <div className="text-right">{fmtKWh(baseline.annualGasKWh)}</div>
            <div className="text-slate-600">Option</div>
            <div className="text-right">{fmtKWh(derived.gasKWh)}</div>
          </div>
        </div>
      </section>

      {/* About & assumptions */}
      <section className="rounded-2xl border bg-white p-4 shadow">
        <h3 className="mb-2 text-lg font-semibold">About & assumptions</h3>
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
          <li>
            <strong>CAPEX includes VAT</strong> at the option-level VAT rate. Add any third‑party/ICP costs in
            <em> Additional capex</em> so totals reflect reality.
          </li>
          <li>
            <strong>OPEX</strong> = imported electricity (£/kWh × kWh + standing) + gas (£/kWh × kWh + standing) + maintenance. Edit the
            baseline tariffs to your latest contracts.
          </li>
          <li>
            <strong>Supply adequacy</strong> compares the option's <em>effective capacity</em> (either unchanged or set to the option's kVA target)
            against the option's peak demand (baseline peak ± option change). If capacity ≥ demand ➜ "Sufficient".
          </li>
          <li>
            <strong>Self‑generation</strong> (PV/battery/CHP) offsets imported electricity up to the option's annual electricity figure.
            Exports are ignored here for simplicity.
          </li>
          <li>
            Seeded ENWL options reflect a 138 kVA (200A 3‑phase) new service and the availability of a non‑contestable‑only
            route with an ICP completing contestable works. Update numbers if your quotation changes.
          </li>
          <li>
            Use the notes box on each option to record your engineering rationale (e.g., IR zoning, fabric upgrades, controls,
            PV sizing basis, gas safety considerations, metering arrangements, etc.).
          </li>
        </ul>
      </section>

      <footer className="pb-12 text-center text-xs text-slate-500">
        Built for rapid what‑if comparisons. Tweak the baseline, adjust each option, or add your own.
      </footer>
    </div>
  );
}
