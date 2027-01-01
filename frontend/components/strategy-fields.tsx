"use client";

import { Plus, Trash2 } from "lucide-react";
import { conditionLabel, defaultCondition, makeOperand, operandKinds, operators, operatorLabels, type Condition, type Operand, type OperandKind } from "@/lib/strategy-schema";

const kindLabels: Record<OperandKind, string> = {
  close: "Close price", open: "Open price", high: "High price", low: "Low price",
  constant: "Fixed value", ema: "EMA", sma: "SMA", rsi: "RSI",
};

function OperandField({ label, value, change }: { label: string; value: Operand; change: (value: Operand) => void }) {
  return <div className="operand-field">
    <label className="field">{label}<select value={value.kind} onChange={e => change(makeOperand(e.target.value as OperandKind))}>
      {operandKinds.map(kind => <option value={kind} key={kind}>{kindLabels[kind]}</option>)}
    </select></label>
    {"period" in value && <label className="field">Periods<input type="number" min={2} max={500} step={1} value={Number.isFinite(value.period) ? value.period : ""}
      onChange={e => change({ ...value, period: e.target.valueAsNumber })} /></label>}
    {"value" in value && <label className="field">Value<input type="number" step="any" value={Number.isFinite(value.value) ? value.value : ""}
      onChange={e => change({ ...value, value: e.target.valueAsNumber })} /></label>}
  </div>;
}

export function ConditionsEditor({ values, change, exit = false }: { values: Condition[]; change: (v: Condition[]) => void; exit?: boolean }) {
  function update(index: number, value: Condition) { change(values.map((v, i) => i === index ? value : v)); }
  return <div className="condition-stack">
    <p className="muted">All conditions must be true on a completed candle. Crossovers compare the previous and current candle. RSI uses rolling simple gains and losses.</p>
    {!values.length && <div className="compact-empty">No indicator exits. Stop loss, take profit and end-of-data exits still apply.</div>}
    {values.map((value, index) => <div className="condition-card" key={index}>
      <div className="condition-heading"><strong>Condition {index + 1}</strong>
        <button type="button" className="icon-button" aria-label={`Remove condition ${index + 1}`} disabled={!exit && values.length === 1}
          onClick={() => change(values.filter((_, i) => i !== index))}><Trash2 size={16} /></button></div>
      <div className="condition-fields">
        <OperandField label="Left side" value={value.left} change={left => update(index, { ...value, left })} />
        <label className="field">Comparison<select value={value.operator} onChange={e => update(index, { ...value, operator: e.target.value as Condition["operator"] })}>
          {operators.map(op => <option key={op} value={op}>{operatorLabels[op]}</option>)}</select></label>
        <OperandField label="Right side" value={value.right} change={right => update(index, { ...value, right })} />
      </div>
      <div className="condition-summary">{conditionLabel(value)}</div>
    </div>)}
    <button className="button secondary" type="button" disabled={values.length >= 10} onClick={() => change([...values, defaultCondition()])}>
      <Plus size={16} /> Add {exit ? "exit" : "entry"} condition
    </button>
  </div>;
}
