const content = document.querySelector('#content');
const notice = document.querySelector('#notice');
let page = 'overview';
let renderVersion = 0;

async function api(path, options = {}) {
  const response = await fetch('/api/' + path, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Request validation failed');
  }
  return data;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function heading(title, description) {
  content.append(element('h1', title), element('p', description));
}

async function post(path, body) {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function form(fields, label, submit) {
  const node = document.createElement('form');
  for (const [name, title, type, values] of fields) {
    const caption = element('label', title);
    caption.htmlFor = name;
    const input = document.createElement(values ? 'select' : 'input');
    input.id = name;
    input.name = name;
    input.required = true;
    if (values) {
      for (const value of values) input.add(new Option(value, value));
    } else {
      input.type = type || 'text';
    }
    node.append(caption, input);
  }
  const button = element('button', label, 'primary');
  node.append(button);
  node.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    notice.textContent = '';
    try {
      await submit(new FormData(node));
      await render();
    } catch (error) {
      notice.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  content.append(node);
  return node;
}

async function overview() {
  const current = renderVersion;
  heading('Research overview', 'Your local strategy research workspace.');
  const [datasets, strategies, runs] = await Promise.all(
    ['datasets', 'strategies', 'backtests'].map((path) => api(path)),
  );
  if (current !== renderVersion) return;
  const grid = element('div', '', 'grid');
  for (const [label, count] of [
    ['Datasets', datasets.length],
    ['Strategy versions', strategies.length],
    ['Backtests', runs.length],
  ]) {
    const card = element('div', '', 'card');
    card.append(element('p', label), element('div', count, 'number'));
    grid.append(card);
  }
  const button = element('button', 'Import market data', 'primary');
  button.onclick = () => go('data');
  content.append(grid, element('p', 'Start by importing a timestamped CSV dataset.'), button);
}

async function marketData() {
  const current = renderVersion;
  heading('Market data', 'Import UTC timestamped OHLC candles from a CSV file.');
  form([
    ['symbol', 'Instrument', '', ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD']],
    ['timeframe', 'Timeframe', '', ['M15', 'M1', 'M5', 'H1', 'H4', 'D1']],
    ['file', 'CSV file', 'file'],
  ], 'Validate and import', (data) => api('datasets', { method: 'POST', body: data }));
  const datasets = await api('datasets');
  if (current !== renderVersion) return;
  for (const dataset of datasets) {
    content.append(element('div',
      dataset.symbol + ' · ' + dataset.timeframe + ' · ' + dataset.rows +
      ' candles · ' + dataset.start + ' to ' + dataset.end, 'card'));
  }
}

async function strategies() {
  const current = renderVersion;
  heading('Strategies', 'Create a long-only EMA crossover strategy.');
  form([
    ['name', 'Strategy name'],
    ['fast', 'Fast EMA period', 'number'],
    ['slow', 'Slow EMA period', 'number'],
  ], 'Save strategy', (data) => post('strategies', {
    name: data.get('name'),
    fast: Number(data.get('fast')),
    slow: Number(data.get('slow')),
  }));
  const strategies = await api('strategies');
  if (current !== renderVersion) return;
  for (const strategy of strategies) {
    content.append(element('div', strategy.name + ' · EMA ' + strategy.fast + '/' + strategy.slow, 'card'));
  }
}

async function backtests() {
  const current = renderVersion;
  heading('Backtests', 'Run a deterministic next-open EMA crossover simulation.');
  const [datasets, strategies] = await Promise.all([api('datasets'), api('strategies')]);
  if (current !== renderVersion) return;
  if (datasets.length && strategies.length) {
    const node = form([
      ['dataset_id', 'Dataset', '', []],
      ['version_id', 'Strategy', '', []],
      ['capital', 'Starting capital', 'number'],
      ['fee_bps', 'Fee per order (basis points)', 'number'],
    ], 'Run backtest', (data) => post('backtests', {
      dataset_id: data.get('dataset_id'),
      version_id: data.get('version_id'),
      capital: Number(data.get('capital')),
      fee_bps: Number(data.get('fee_bps')),
    }));
    for (const [name, items] of [['dataset_id', datasets], ['version_id', strategies]]) {
      for (const item of items) {
        node.elements[name].add(new Option(item.name || item.symbol + ' ' + item.timeframe, item.id));
      }
    }
    node.elements.capital.value = 10000;
    node.elements.fee_bps.value = 2;
    node.elements.capital.step = 'any';
    node.elements.fee_bps.step = 'any';
  } else {
    content.append(element('p', 'Import a dataset and save a strategy to run a backtest.'));
  }
  const runs = await api('backtests');
  if (current !== renderVersion) return;
  for (const run of runs) {
    content.append(element('div',
      'Return ' + run.result.return_pct + '% · Max drawdown ' +
      run.result.max_drawdown_pct + '% · Equity ' + run.result.final_equity, 'card'));
  }
}

const pages = { overview, data: marketData, strategy: strategies, runs: backtests };

async function render() {
  const current = ++renderVersion;
  content.replaceChildren();
  document.querySelectorAll('nav button').forEach((button) => {
    button.classList.toggle('active', button.dataset.page === page);
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  try {
    await pages[page]();
  } catch (error) {
    if (current === renderVersion) notice.textContent = 'Workspace unavailable: ' + error.message;
  }
}

function go(destination) {
  page = destination;
  notice.textContent = '';
  render();
}

document.querySelectorAll('nav button').forEach((button) => {
  button.onclick = () => go(button.dataset.page);
});
api('health/ready')
  .then(() => { document.querySelector('#status').textContent = 'Workspace ready'; })
  .catch(() => { document.querySelector('#status').textContent = 'Database unavailable'; });
render();
