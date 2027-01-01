import { Activity, ArrowDownRight, ArrowUpRight, Braces, Check, ChevronDown, CircleDot, Clock3, Database, GitBranch, Layers3, Play, SlidersHorizontal } from "lucide-react";

const closes = [38,40,39,43,42,45,47,46,44,48,50,49,52,55,53,56,58,56,54,57,60,62,61,64,63,59,61,65,67,66,69,71,70,68,72,74,73,76,78,75,77,80,82,79,81,85,83,86,88,86,89,91];
const y = (v: number) => 208 - (v - 35) * 2.8;

export function CandleChart() {
  return <svg className="lp-candles" viewBox="0 0 620 225" role="img" aria-label="Illustrative candlestick chart with entry and exit markers">
    {[28,68,108,148,188].map(v => <line key={v} x1="0" x2="570" y1={v} y2={v} stroke="#26332f" strokeWidth=".8" />)}
    {[45,125,205,285,365,445,525].map(v => <line key={v} x1={v} x2={v} y1="8" y2="207" stroke="#26332f" strokeWidth=".8" />)}
    {closes.map((c,i) => {
      const o = i ? closes[i-1] : 36;
      const x = 8+i*10.8;
      const color = c >= o ? "#55c8a1" : "#d67872";
      return <g key={i} stroke={color} fill={color}>
        <line x1={x} x2={x} y1={y(Math.max(c,o)+1+(i%3))} y2={y(Math.min(c,o)-1-(i%2))} strokeWidth="1.2" />
        <rect x={x-3} y={Math.min(y(c),y(o))} width="6" height={Math.max(2,Math.abs(y(c)-y(o)))} rx=".6" stroke="none" />
      </g>;
    })}
    {[{i:12,label:"Entry",up:true},{i:24,label:"Exit",up:false},{i:35,label:"Entry",up:true}].map(m => {
      const x=8+m.i*10.8, yy=y(closes[m.i])+(m.up?15:-17);
      return <g key={m.i}><path d={m.up ? `M${x-4} ${yy+4} l4 -7 4 7Z` : `M${x-4} ${yy-4} l4 7 4 -7Z`} fill={m.up?"#77dfb7":"#e69a89"}/><text x={x} y={yy+(m.up?16:-9)} textAnchor="middle" fill={m.up?"#77dfb7":"#e69a89"} fontSize="9">{m.label}</text></g>;
    })}
    {["72","68","64","60","56"].map((v,i)=><text key={v} x="582" y={31+i*40} fill="#81918a" fontSize="10">{v}</text>)}
    {["Jan","Feb","Mar","Apr","May","Jun"].map((v,i)=><text key={v} x={15+i*98} y="222" fill="#81918a" fontSize="10">{v}</text>)}
  </svg>;
}

export function EquityChart() {
  const pts = "0,75 18,72 32,76 50,61 66,64 84,54 99,59 115,48 132,51 148,39 165,43 180,30 198,34 216,20 235,23 250,12 270,8";
  return <svg viewBox="0 0 270 90" preserveAspectRatio="none" className="lp-equity" role="img" aria-label="Illustrative equity curve">
    <defs><linearGradient id="lp-equity-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#55c8a1" stopOpacity=".22"/><stop offset="1" stopColor="#55c8a1" stopOpacity="0"/></linearGradient></defs>
    {[20,45,70].map(v=><line key={v} x1="0" x2="270" y1={v} y2={v} stroke="#26332f" strokeWidth="1"/>)}
    <polygon points={`0,90 ${pts} 270,90`} fill="url(#lp-equity-fill)"/>
    <polyline points={pts} fill="none" stroke="#65d5af" strokeWidth="2" strokeLinejoin="round"/>
  </svg>;
}

export function ProductPreview() {
  return <div className="lp-product" aria-label="Illustrative Liquidity workspace preview">
    <div className="lp-windowbar"><span className="lp-windowdots"><i/><i/><i/></span><span>Liquidity workspace</span><span className="lp-windowicon"><Layers3 size={13}/></span></div>
    <div className="lp-product-body">
      <div className="lp-chart-panel">
        <div className="lp-panel-top"><div><span className="lp-micro">BACKTEST WORKSPACE</span><h3>Market chart</h3></div><span className="lp-chip">1D <ChevronDown size={11}/></span></div>
        <CandleChart/>
        <div className="lp-chart-legend"><span><i/> Entry</span><span><i/> Exit</span><span className="lp-legend-end">Historical data</span></div>
      </div>
      <div className="lp-config"><div className="lp-config-title"><SlidersHorizontal size={15}/> Strategy rules</div>
        {["Indicators","Entry conditions","Exit conditions","Risk rules"].map((v,i)=><div className="lp-rule" key={v}><span className="lp-rule-number">0{i+1}</span>{v}<ChevronDown size={12}/></div>)}
      </div>
      <div className="lp-equity-panel"><div className="lp-small-heading"><Activity size={15}/> Equity curve</div><EquityChart/></div>
      <div className="lp-metrics"><div className="lp-small-heading">Performance metrics</div><div><span>Win rate</span><span>—</span></div><div><span>Max drawdown</span><span>—</span></div><div><span>Profit factor</span><span>—</span></div></div>
    </div>
    <div className="lp-preview-note"><CircleDot size={12}/> Illustrative interface · Simulated chart data</div>
  </div>;
}

export function MiniPreview({kind}: {kind: number}) {
  const labels = [
    ["Indicators","Entry conditions","Exit conditions","Risk rules"],
    ["Historical dataset","Strategy version","Backtest settings"],
    ["Equity curve","Drawdown","Trade analysis"],
    ["Strategy version","Compare changes","Previous experiments"],
    ["Private repository","Version history","Contributors"],
  ];
  const icons = [Braces, Database, Activity, GitBranch, Layers3];
  const Icon = icons[kind];
  return <div className="lp-mini" aria-hidden="true">
    {kind===2 ? <><div className="lp-mini-title"><Icon size={14}/> Performance analytics</div><EquityChart/></> :
    <><div className="lp-mini-title"><Icon size={14}/> {["Strategy Lab","Backtesting Workspace","","Version comparison","Repositories"][kind]}</div>
    {labels[kind].map((v,i)=><div className="lp-mini-row" key={v}><span>0{i+1}</span>{v}{i===0?<Check size={13}/>:<ChevronDown size={13}/>}</div>)}</>}
  </div>;
}

export const workflowIcons = [Braces, Database, SlidersHorizontal, Play, ArrowUpRight];
export const audienceIcons = [CircleDot, Activity, Clock3, Braces];
export const featureIcons = [Braces, Database, Activity, GitBranch, Layers3];
export const previewIcons = [SlidersHorizontal, Play, Activity, ArrowDownRight];

export function ShowcasePreview({kind}: {kind: number}) {
  if (kind === 2) return <div className="lp-show-ui" aria-label="Illustrative performance analytics">
    <div className="lp-show-toolbar"><Activity size={15}/> Performance analytics <span>Preview</span></div>
    <div className="lp-show-analytics"><div><div className="lp-mini-title">Equity curve</div><EquityChart/></div>
    <div><div className="lp-mini-title">Monthly performance</div><div className="lp-bars">{[42,65,30,78,50,87,60,38,70,53,82,46].map((h,i)=><i key={i} style={{height: h+"%"}}/>)}</div></div></div>
    <div className="lp-drawdown">Drawdown <svg viewBox="0 0 270 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,3 22,5 35,18 49,8 62,12 80,4 98,7 110,22 129,8 150,5 170,17 190,6 220,10 240,4 270,5" fill="none" stroke="#d88f83" strokeWidth="2"/></svg></div>
  </div>;
  if (kind === 3) return <div className="lp-show-ui" aria-label="Illustrative strategy repository">
    <div className="lp-show-toolbar"><Layers3 size={15}/> Private repository <span>Preview</span></div>
    <div className="lp-repo-tree"><div><GitBranch size={15}/> Version history</div>{["Current version","Previous version","Initial version"].map((v,i)=><p key={v}><i/> {v} <span>v{3-i}</span></p>)}</div>
    <div className="lp-drawdown">Contributors <span>Invite members</span></div>
  </div>;
  if (kind === 1) return <div className="lp-show-ui" aria-label="Illustrative backtest configuration">
    <div className="lp-show-toolbar"><Database size={15}/> Backtest configuration <span>Preview</span></div>
    {["Historical dataset","Strategy version","Execution settings"].map((v,i)=><div className="lp-show-field" key={v}><small>0{i+1} / {v}</small><div>Select {v.toLowerCase()} <ChevronDown size={13}/></div></div>)}
    <div className="lp-show-run"><Play size={13}/> Run backtest</div>
  </div>;
  return <div className="lp-show-ui" aria-label="Illustrative strategy lab">
    <div className="lp-show-toolbar"><SlidersHorizontal size={15}/> Strategy Lab <span>Preview</span></div>
    {["Indicator configuration","Entry conditions","Exit conditions","Risk rules"].map((v,i)=><div className="lp-show-field" key={v}><div><span className="lp-rule-number">0{i+1}</span> {v} <ChevronDown size={13}/></div></div>)}
  </div>;
}
