"use client";

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Database, Upload } from "lucide-react";
import { DatasetChartDialog } from "./dataset-chart";
import { api } from "@/lib/api";
import { keys, useDatasets } from "@/lib/queries";
import { Dialog, Empty, ErrorNotice, formatDate, Loading, PageHeading } from "./ui";

const symbols = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"];
const frames = ["M1", "M5", "M15", "H1", "H4", "D1"];

export function MarketData() {
  const datasets = useDatasets();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [symbol, setSymbol] = useState("EURUSD");
  const [frame, setFrame] = useState("M15");
  const [zone, setZone] = useState("UTC");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !file.name.toLowerCase().endsWith(".csv") || file.size > 10_000_000 || !zone.trim()) {
      setError(new Error("Choose a CSV up to 10 MB and enter its source timezone.")); return;
    }
    setBusy(true); setError(null);
    try {
      const data = new FormData();
      data.set("file", file); data.set("symbol", symbol); data.set("timeframe", frame); data.set("source_timezone", zone.trim());
      await api.uploadDataset(data);
      await client.invalidateQueries({ queryKey: keys.datasets });
      setOpen(false); setFile(null); setSaved(true);
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <>
    <PageHeading eyebrow="RESEARCH DATA" title="Market data" description="Manage private historical candles used in your backtests."
      action={<button className="button primary" onClick={() => { setError(null); setSaved(false); setOpen(true); }}><Upload size={16} /> Upload CSV</button>} />
    {saved && <div className="notice success" role="status">Dataset imported and validated.</div>}
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">PRIVATE DATA</div><h2>Datasets</h2></div></div>
      {datasets.isPending ? <Loading /> : datasets.isError ? <ErrorNotice error={datasets.error} retry={() => void datasets.refetch()} /> :
        !datasets.data.length ? <Empty icon={<Database size={22} />} title="No datasets yet">Upload a CSV of historical candles to start a backtest.</Empty> :
        <div className="list">{datasets.data.map(d => <div className="list-row" key={d.id}>
          <span className="row-icon"><Database size={18} /></span><span className="row-main"><strong>{d.symbol} · {d.timeframe}</strong>
            <small>{d.row_count.toLocaleString()} candles · {formatDate(d.start)} to {formatDate(d.end)} · {d.source_timezone}</small>
            {!!d.metadata?.gap_examples?.length && <small className="warning-text">Intervals with gaps detected. Check session breaks before running.</small>}
            <small>Checksum {d.checksum.slice(0, 12)}</small></span><span className="pill">Private</span>
          <button className="button secondary small" onClick={() => setPreview(d.id)}>View candles</button>
        </div>)}</div>}
    </section>
    {open && <Dialog title="Upload historical candles" description="Use a UTF-8 CSV with timestamp, open, high, low, close and volume columns. Rows must be in chronological order." close={() => { if (!busy) setOpen(false); }}>
      <form className="form-stack" onSubmit={upload}>
        <label className="field">CSV file<input type="file" accept=".csv,text/csv" required onChange={e => setFile(e.target.files?.[0] || null)} /><small className="muted">Maximum 10 MB and 100,000 rows.</small></label>
        <div className="field-grid"><label className="field">Instrument<select value={symbol} onChange={e => setSymbol(e.target.value)}>{symbols.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className="field">Timeframe<select value={frame} onChange={e => setFrame(e.target.value)}>{frames.map(s => <option key={s}>{s}</option>)}</select></label></div>
        <label className="field">Source timezone<input value={zone} required maxLength={64} onChange={e => setZone(e.target.value)} /><small className="muted">Used for timestamps without an offset, for example UTC.</small></label>
        {error ? <ErrorNotice error={error} /> : null}
        <div className="dialog-actions"><button className="button primary" disabled={busy}>{busy ? "Validating and uploading…" : "Upload and validate"}</button></div>
      </form>
    </Dialog>}
    {preview && (() => { const d = datasets.data?.find(item => item.id === preview); return d
      ? <DatasetChartDialog dataset={d} close={() => setPreview(null)} /> : null; })()}
  </>;
}
