"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AreaSeries, CandlestickSeries, HistogramSeries, LineSeries, createChart, createSeriesMarkers,
  type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import type { Candle, Marker, SeriesPoint, Indicators, Trade } from "@/lib/types";

const time = (value: number) => value as UTCTimestamp;

export function ResearchChart({ title, points, candles, markers, indicators, mode, currency = "USD", symbol = "EURUSD", trades = [], tradeOffset = 0, drawdownUnit = "percent" }: {
  title: string; points?: SeriesPoint[]; candles?: Candle[]; markers?: Marker[]; indicators?: Indicators;
  mode: "equity" | "drawdown" | "candles"; currency?: string; symbol?: string; trades?: Trade[]; tradeOffset?: number;
  drawdownUnit?: "percent" | "amount";
}) {
  const container = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
  const indicatorSeriesRef = useRef<ISeriesApi<"Line">[]>([]);
  const [selectedIndicators, setSelectedIndicators] = useState<string[] | null>(null);
  const [hovered, setHovered] = useState<{ time: number; close?: number; equity?: number; drawdown?: number } | null>(null);
  const available = useMemo(() => indicators?.series.map(s => s.name) || [], [indicators]);
  const tradeByTime = useMemo(() => {
    const map = new Map<number, Trade[]>();
    const stamp = (s: string) => Math.floor(new Date(s.endsWith("Z") ? s : `${s}Z`).getTime() / 1000);
    for (const trade of trades) for (const value of [trade.entry_time, trade.exit_time]) {
      const key = stamp(value);
      map.set(key, [...(map.get(key) || []), trade]);
    }
    return map;
  }, [trades]);
  const formatPrice = useMemo(() => {
    const precision = symbol === "USDJPY" ? 3 : symbol === "XAUUSD" ? 2 : 5;
    return (value: number) => new Intl.NumberFormat("en", { maximumFractionDigits: precision }).format(value);
  }, [symbol]);
  const candleTimes = useMemo(() => new Set(candles?.map(c => c.time) || []), [candles]);
  useEffect(() => {
    if (!container.current) return;
    const chart = createChart(container.current, {
      autoSize: true, height: mode === "candles" ? 360 : 250,
      layout: { background: { color: "#131b24" }, textColor: "#a5b5c4" },
      localization: { priceFormatter: (value: number) => mode === "candles"
        ? formatPrice(value)
        : new Intl.NumberFormat("en", { style: "currency", currency,
        maximumFractionDigits: currency === "JPY" ? 0 : 2 }).format(value) },
      grid: { vertLines: { color: "#202c37" }, horzLines: { color: "#202c37" } },
      timeScale: { timeVisible: true, secondsVisible: false },
    });
    chartRef.current = chart;
    if (mode === "candles" && candles) {
      if (!candles.length) { chart.remove(); chartRef.current = null; return; }
      const precision = symbol === "USDJPY" ? 3 : symbol === "XAUUSD" ? 2 : 5;
      const series = chart.addSeries(CandlestickSeries, { upColor: "#46d4b0", downColor: "#e37575", borderVisible: false,
        wickUpColor: "#46d4b0", wickDownColor: "#e37575", priceFormat: { type: "price", precision, minMove: 1 / 10 ** precision } });
      series.setData(candles.map(c => ({ time: time(c.time), open: c.open, high: c.high, low: c.low, close: c.close })));
      const volume = candles.filter(c => c.volume !== null);
      if (volume.length) {
        const bars = chart.addSeries(HistogramSeries, { priceScaleId: "volume", priceFormat: { type: "volume" } });
        chart.priceScale("volume").applyOptions({ scaleMargins: { top: .8, bottom: 0 }, borderVisible: false });
        bars.setData(volume.map(c => ({ time: time(c.time), value: c.volume || 0,
          color: c.close >= c.open ? "#46d4b077" : "#e3757577" })));
      }
      if (markers?.length) createSeriesMarkers(series, markers.filter(m => candleTimes.has(m.time)).map(m => ({
        time: time(m.time), position: m.position, shape: m.shape, color: m.color,
        text: (() => {
          const trade = trades[m.sequence - tradeOffset];
          if (!trade) return `${m.text} · trade #${m.sequence + 1}`;
          const entry = m.text.toLowerCase().includes("entry");
          const side = entry ? trade.side : trade.side === "long" ? "short" : "long";
          return `${side === "long" ? "BUY" : "SELL"} ${entry ? "entry" : `exit · ${m.text}`} · trade #${m.sequence + 1}`;
        })(),
      })));
    } else if (points?.length) {
      const drawdown = mode === "drawdown";
      const series = chart.addSeries(AreaSeries, { lineColor: drawdown ? "#e37575" : "#46d4b0",
        topColor: drawdown ? "#e3757544" : "#46d4b044", bottomColor: "#131b2400" });
      series.setData(points.map(p => ({ time: time(p.time), value: drawdown
        ? drawdownUnit === "percent" ? p.drawdown_pct : p.drawdown_amount : p.equity })));
    }
    chart.subscribeCrosshairMove(param => {
      const t = param.time && typeof param.time === "number" ? param.time : null;
      if (t === null) { setHovered(null); return; }
      const point = points?.find(p => p.time === t);
      const candle = candles?.find(c => c.time === t);
      setHovered({ time: t, close: candle?.close, equity: point?.equity,
        drawdown: point ? drawdownUnit === "percent" ? point.drawdown_pct : point.drawdown_amount : undefined });
    });
    chart.timeScale().fitContent();
    return () => { indicatorSeriesRef.current = []; chartRef.current = null; chart.remove(); };
  }, [points, candles, markers, trades, tradeOffset, mode, currency, symbol, tradeByTime, formatPrice, candleTimes, drawdownUnit]);
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || mode !== "candles" || !indicators || !candles) return;
    for (const series of indicatorSeriesRef.current) chart.removeSeries(series);
    indicatorSeriesRef.current = [];
    const colors = ["#e5b66f", "#9b9cf0", "#76bbec", "#dc91be", "#83d9b1", "#e89472", "#77cdde", "#b9a1e2"];
    const active = new Set(selectedIndicators ?? available);
    indicators.series.forEach((s, i) => {
      const line = chart.addSeries(LineSeries, { color: colors[i % colors.length], lineWidth: 1, title: s.name,
        ...(s.name.startsWith("rsi:") ? { priceScaleId: "rsi" } : {}) });
      indicatorSeriesRef.current.push(line);
      if (s.name.startsWith("rsi:")) chart.priceScale("rsi").applyOptions({ scaleMargins: { top: .75, bottom: 0 } });
      line.setData(active.has(s.name) ? s.values.map(v => ({ time: time(v.time), value: v.value })) : []);
    });
  }, [selectedIndicators, indicators, candles, mode, available]);
  const wheelPage = (direction: number) => {
    const scale = chartRef.current?.timeScale();
    if (!scale) return;
    const range = scale.getVisibleLogicalRange();
    if (!range) return;
    scale.setVisibleLogicalRange({ from: range.from + direction * 12, to: range.to + direction * 12 });
  };
  const activeTrades = hovered ? tradeByTime.get(hovered.time) || [] : [];
  return <section className="panel chart-panel"><div className="panel-heading"><h2>{title}</h2></div>
    {mode === "candles" && candles?.some(c => c.volume !== null) && <div className="chart-legend">Volume · backend CSV volume</div>}
    {mode === "candles" && available.length > 0 && <div className="indicator-controls" aria-label="Indicator overlays">
      {available.map(name => <label key={name}><input type="checkbox" checked={selectedIndicators === null || selectedIndicators.includes(name)}
        onChange={e => setSelectedIndicators(current => {
          const next = new Set(current ?? available);
          if (e.target.checked) next.add(name); else next.delete(name);
          return [...next];
        })} />{name}</label>)}
    </div>}
    {hovered && <div className="chart-tooltip" role="status"><span>{new Date(hovered.time * 1000).toISOString().replace("T", " ").slice(0, 16)} UTC</span>
      {hovered.close !== undefined && <span>Close {formatPrice(hovered.close)}</span>}{hovered.equity !== undefined && <span>Equity {number(hovered.equity, currency)}</span>}
      {hovered.drawdown !== undefined && <span>Drawdown {drawdownUnit === "percent" ? `${hovered.drawdown.toFixed(2)}%` : number(hovered.drawdown, currency)}</span>}
      {activeTrades.map((t, i) => <span key={i}>{t.side.toUpperCase()} · {t.lots} lots · entry {t.entry_price} · exit {t.exit_price} · {number(t.net_pnl, currency)} net · {t.reason}</span>)}</div>}
    <div className="chart-shell" onWheel={e => { if (e.shiftKey) { e.preventDefault(); wheelPage(e.deltaY > 0 ? 1 : -1); } }}>
      <div ref={container} className={mode === "candles" ? "chart-candles" : "chart-standard"} aria-label={title} />
    </div>
  </section>;
}
const number = (value: number, currency: string) => new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
