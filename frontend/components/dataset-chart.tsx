"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { api } from "@/lib/api";
import { ResearchChart } from "./research-charts";
import { ErrorNotice, Loading } from "./ui";

const SIZE = 2000;

export function DatasetChart({ id, symbol, timeframe, total }: { id: string; symbol: string; timeframe: string; total: number }) {
  const [offset, setOffset] = useState(Math.max(0, total - SIZE));
  const candles = useQuery({ queryKey: ["dataset-candles", id, offset], queryFn: ({ signal }) => api.datasetCandles(id, offset, SIZE, signal) });
  return <section className="panel dataset-chart"><div className="panel-heading"><div><div className="eyebrow">HISTORICAL MARKET DATA</div>
    <h2>{symbol} · {timeframe}</h2></div><span className="pill">{total.toLocaleString()} candles</span></div>
    {candles.isPending ? <Loading label="Loading candles" /> : candles.isError ? <ErrorNotice error={candles.error} retry={() => void candles.refetch()} /> :
      !candles.data.items.length ? <div className="empty"><strong>No candle data</strong><p>The backend returned an empty candle page.</p></div> :
        <><ResearchChart title="OHLC candles" mode="candles" candles={candles.data.items} />
          <div className="pagination"><span>Showing {offset + 1}–{Math.min(offset + candles.data.items.length, total)} of {total.toLocaleString()}</span>
            <button className="button secondary small" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - SIZE))}><ChevronLeft size={14} /> Earlier</button>
            <button className="button secondary small" disabled={candles.data.next_offset === null} onClick={() => setOffset(candles.data.next_offset ?? offset)}><ChevronRight size={14} /> Later</button>
            <small className="muted">Shift + mouse wheel pans candle pages.</small></div></>}
  </section>;
}

export function DatasetChartDialog({ dataset, close }: { dataset: { id: string; symbol: string; timeframe: string; row_count: number }; close: () => void }) {
  return <div className="chart-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="chart-modal" role="dialog" aria-modal="true" aria-label={`${dataset.symbol} candle chart`}>
      <div className="panel-heading"><h2><Eye size={17} /> Historical candles</h2><button className="button secondary small" onClick={close}>Close</button></div>
      <DatasetChart id={dataset.id} symbol={dataset.symbol} timeframe={dataset.timeframe} total={dataset.row_count} />
    </div>
  </div>;
}
