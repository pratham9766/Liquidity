const content=document.querySelector('#content'), notice=document.querySelector('#notice');
let page='overview';
async function api(path, options={}) {
 const r=await fetch('/api/'+path,options); const data=await r.json();
 if(!r.ok) throw Error(typeof data.detail==='string'?data.detail:'Request validation failed');
 return data;
}
function element(tag, text, cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e}
function heading(title,sub){content.append(element('h1',title),element('p',sub))}
function form(fields, label, submit){const f=document.createElement('form');for(const [name,title,type,values] of fields){const l=element('label',title);l.htmlFor=name;const i=document.createElement(values?'select':'input');i.id=name;i.name=name;i.required=true;if(values){for(const v of values)i.add(new Option(v,v))}else{i.type=type||'text'}f.append(l,i)}const b=element('button',label,'primary');f.append(b);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;notice.textContent='';try{await submit(new FormData(f));await render()}catch(err){notice.textContent=err.message}finally{b.disabled=false}};content.append(f);return f}
async function post(path,body){return api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
async function render(){content.replaceChildren();document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
 try{
 if(page==='overview'){heading('Research overview','Your local strategy research workspace.');const [d,s,r]=await Promise.all(['datasets','strategies','backtests'].map(x=>api(x)));const g=element('div','','grid');for(const [label,n] of [['Datasets',d.length],['Strategy versions',s.length],['Backtests',r.length]]){const c=element('div','','card');c.append(element('p',label),element('div',n,'number'));g.append(c)}content.append(g);const b=element('button','Import market data','primary');b.onclick=()=>go('data');content.append(element('p','Start by importing a timestamped CSV dataset.'),b)}
 if(page==='data'){heading('Market data','Import UTC timestamped OHLC candles. CSV columns must include timestamp, open, high, low, close.');form([['symbol','Instrument','', ['EURUSD','GBPUSD','USDJPY','XAUUSD']],['timeframe','Timeframe','',['M15','M1','M5','H1','H4','D1']],['file','CSV file','file']],'Validate and import',f=>api('datasets',{method:'POST',body:f}));for(const d of await api('datasets'))content.append(element('div',d.symbol+' · '+d.timeframe+' · '+d.rows+' candles · '+d.start+' to '+d.end,'card'))}
 if(page==='strategy'){heading('Strategies','Create a long-only EMA crossover strategy. Each save creates an immutable version.');form([['name','Strategy name'],['fast','Fast EMA period','number'],['slow','Slow EMA period','number']],'Save strategy',f=>post('strategies',{name:f.get('name'),fast:Number(f.get('fast')),slow:Number(f.get('slow'))}));for(const s of await api('strategies'))content.append(element('div',s.name+' · EMA '+s.fast+'/'+s.slow,'card'))}
 if(page==='runs'){heading('Backtests','Run a deterministic next-open EMA crossover simulation. Fees are charged per order.');const [ds,ss]=await Promise.all([api('datasets'),api('strategies')]);if(ds.length&&ss.length){const f=form([['dataset_id','Dataset','',['placeholder']],['version_id','Strategy','',['placeholder']],['capital','Starting capital','number'],['fee_bps','Fee per order (basis points)','number']],'Run backtest',fd=>post('backtests',{dataset_id:fd.get('dataset_id'),version_id:fd.get('version_id'),capital:Number(fd.get('capital')),fee_bps:Number(fd.get('fee_bps'))}));for(const [name,items] of [['dataset_id',ds],['version_id',ss]]){const sel=f.elements[name];sel.replaceChildren(...items.map(x=>new Option(x.name||x.symbol+' '+x.timeframe,x.id)))}f.elements.capital.value=10000;f.elements.fee_bps.value=2}else content.append(element('p','Import a dataset and save a strategy to run a backtest.'));
 for(const r of await api('backtests'))content.append(element('div','Return '+r.result.return_pct+'% · Max drawdown '+r.result.max_drawdown_pct+'% · Equity '+r.result.final_equity,'card'))}
 }catch(e){notice.textContent='Workspace unavailable: '+e.message}
}
function go(p){page=p;notice.textContent='';render()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.page));
api('health').then(()=>document.querySelector('#status').textContent='API online').catch(()=>document.querySelector('#status').textContent='Offline');render();

