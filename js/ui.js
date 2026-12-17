// ===== UI 渲染模块 =====

/**
 * 将Markdown文本转换为HTML（简化版，支持表格、标题、列表等）
 */
function markdownToHtml(md) {
  if (!md) return '';
  
  // 先提取表格块，避免被后续处理破坏
  let tables = [];
  let html = md.replace(/\|(.+)\|[\s\S]*?(?=\n\n|\n###|\n##|\n\*\*|---\n|$)/g, function(match) {
    let lines = match.trim().split('\n');
    // 找到表头和分隔行
    let headerIdx = -1, sepIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('|') && !lines[i].includes('---') && headerIdx < 0) headerIdx = i;
      if (lines[i].includes('---')) sepIdx = i;
    }
    if (headerIdx < 0 || sepIdx < 0) return match;
    
    let headers = lines[headerIdx].split('|').filter(c => c.trim()).map(c => c.trim());
    let rows = [];
    for (let i = sepIdx + 1; i < lines.length; i++) {
      if (!lines[i].includes('|')) continue;
      let cols = lines[i].split('|').filter(c => true).map(c => c.trim());
      // 去掉首尾空元素
      if (cols[0] === '') cols.shift();
      if (cols[cols.length-1] === '') cols.pop();
      if (cols.length > 0) rows.push(cols);
    }
    
    let tableHtml = '<table class="ai-table"><thead><tr>';
    headers.forEach(h => { tableHtml += `<th>${h}</th>`; });
    tableHtml += '</tr></thead><tbody>';
    rows.forEach(row => {
      tableHtml += '<tr>';
      row.forEach(cell => { tableHtml += `<td>${cell}</td>`; });
      tableHtml += '</tr>';
    });
    tableHtml += '</tbody></table>';
    
    let idx = tables.length;
    tables.push(tableHtml);
    return '%%TABLE_' + idx + '%%';
  });

  // 转换标题
  html = html.replace(/###\s*(.+)/g, '<h4 class="ai-section-title">$1</h4>');
  html = html.replace(/##\s*(.+)/g, '<h3 class="ai-main-title">$1</h3>');

  // 转换粗体
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  // 转换列表项（连续的行）
  html = html.replace(/(?:^|\n)([-•]\s*.+)(?:\n([-•]\s*.+))*/gm, function(match) {
    let items = match.split('\n').filter(l => l.match(/^[-•]\s/));
    let listItems = items.map(l => '<li>' + l.replace(/^[-•]\s*/, '') + '</li>').join('');
    return '<ul class="ai-list">' + listItems + '</ul>';
  });

  // 转换引用块
  html = html.replace(/^>\s*(.+)$/gm, '<blockquote class="ai-quote">$1</blockquote>');

  // 转换分隔线
  html = html.replace(/^---$/gm, '<hr class="ai-divider">');

  // 恢复表格
  html = html.replace(/%%TABLE_(\d+)%%/g, function(m, idx) {
    return tables[parseInt(idx)] || '';
  });

  // 最后转换换行
  html = html.replace(/\n+/g, '<br>');

  // 清理多余的空br标签
  html = html.replace(/(<br>\s*)+/g, '<br>');

  return html;
}

// SVG 图标（内联以简化依赖）
const ICONS = {
  chart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  briefcase: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  edit: `✏️`,
  move: `📦`,
  delete: `🗑️`,
  back: `←`,
  plus: `+`,
  refresh: `🔄`,
  empty: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`
};

/**
 * 渲染底部导航栏
 */
function renderBottomNav(activeTab) {
  let tabs = [
    { id: 'watchlist', icon: ICONS.chart, label: '自选股' },
    { id: 'holdings', icon: ICONS.briefcase, label: '持仓股' },
    { id: 'upload', icon: ICONS.upload, label: '上传文件' },
    { id: 'settings', icon: ICONS.settings, label: '设置' }
  ];

  return `
    <nav class="bottom-nav">
      ${tabs.map(t => `
        <button class="nav-item ${t.id === activeTab ? 'active' : ''}" data-tab="${t.id}">
          ${t.icon}
          <span>${t.label}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

// ===== Tab 1 & 2: 股票卡片列表 =====

function renderPageHeader(title, subtitle, extraButtons = '') {
  return `
    <div class="page-header">
      <div>
        <div class="page-title">${title}</div>
        ${subtitle ? `<div class="page-subtitle" id="page-subtitle">${subtitle}</div>` : ''}
      </div>
      <div class="header-actions">${extraButtons}</div>
    </div>
  `;
}

// ===== 当日超额基准（基本盘概念等权 / 三级行业等权） =====
let BENCH = { map: null, live: null };

function benchmarkOf(code) {
  // 本地股票代码可能带 .SH/.SZ 后缀，基准表统一按 6 位数字索引
  let key = typeof extractDigits === 'function' ? extractDigits(code) : code;
  let item = BENCH.map && (BENCH.map[key] || BENCH.map[code]);
  if (!item) return null;
  let kind = item[0], name = item[1];
  let pack = kind === 'C' ? (BENCH.live && BENCH.live.concepts) : (BENCH.live && BENCH.live.industries);
  let pct = pack && typeof pack[name] === 'number' ? pack[name] : null;
  return { kind: kind, name: name, pct: pct };
}

/* 当日超额 = 个股涨幅 - 基准等权涨幅 */
function excessOf(quote) {
  if (!quote || quote.px_change_rate == null) return null;
  let bench = benchmarkOf(quote.code);
  if (!bench || bench.pct == null) return null;
  return { value: quote.px_change_rate - bench.pct, name: bench.name, pct: bench.pct, kind: bench.kind };
}

/* 换手率统一走自有口径：官方换手（按流通股）× 流通股 ÷ 自由流通股。
   行情层已换算时带 turnover_own 标记，这里不重复换算。 */
function ownTurnoverValue(quote) {
  if (!quote) return null;
  const raw = quote.turnover_ratio;
  if (quote.turnover_own) return raw;
  const shares = window.FREE_FLOAT_SHARES || window.__FF_SHARES;
  // 自选股里可能存的是 sh600519 这类带前缀的代码，取 6 位数字再查股本
  const digits = String(quote.code || '').match(/\d{6}/);
  const free = shares && digits ? shares[digits[0]] : null;
  const floatShares = quote.float_mv > 0 && quote.last_px > 0
    ? quote.float_mv * 1e8 / quote.last_px : null;
  if (!(raw > 0) || !free || !floatShares) return raw;
  return Math.round(raw * floatShares / free * 100) / 100;
}

/* 股本表异步就绪后回填卡片换手率，避免首屏拿到官方值。 */
async function hydrateOwnTurnover(container, quotes) {
  const cards = Array.from((container || document).querySelectorAll('.stock-card'));
  if (!cards.length) return;
  let shares = window.FREE_FLOAT_SHARES || window.__FF_SHARES || null;
  if (!shares && typeof loadFreeFloatShares === 'function') {
    try {
      shares = await loadFreeFloatShares();
      window.__FF_SHARES = shares;
    } catch (error) {
      shares = null;
    }
  }
  if (!shares) return;
  const quoteMap = new Map((quotes || []).map((q) => [q.code, q]));
  cards.forEach((card) => {
    const quote = quoteMap.get(card.dataset.stockCode);
    const el = card.querySelector('.turnover-value');
    if (!quote || !el) return;
    const value = ownTurnoverValue(quote);
    if (value == null) return;
    el.textContent = value.toFixed(2) + '%';
  });
}

function renderStockCard(stock, quote, index, total, isHoldings) {
  let price = quote?.last_px;
  let changeRate = quote?.px_change_rate;
  let turnover = ownTurnoverValue(quote);
  let changeClass = 'zero';
  let changeColor = '';

  if (changeRate != null) {
    if (changeRate > 0) { changeClass = 'up'; changeColor = 'color:var(--up-color)'; }
    else if (changeRate < 0) { changeClass = 'down'; changeColor = 'color:var(--down-color)'; }
  }

  // 当日超额：基本盘内对标所属概念等权涨幅，否则对标三级行业等权涨幅
  const excess = isHoldings ? excessOf(quote) : null;
  const excessTitle = excess
    ? `对标${excess.kind === 'C' ? '概念' : '三级行业'} ${excess.name} ${excess.pct > 0 ? '+' : ''}${excess.pct.toFixed(2)}%`
    : '暂无基准数据';

  let confirmClass = '';
  if (stock._confirmDelete) confirmClass = 'confirming-delete';
  if (stock._confirmMove) confirmClass = 'confirming-move';

  // 备注 - 支持点击弹窗
  let noteText = stock.personal_note || '';
  let noteDisplay = noteText.length > 18 ? noteText.slice(0, 18) + '...' : noteText;
  let noteHtml = noteText ? `<span class="stock-note" data-action="show-note" data-note="${escapeHtml(noteText).replace(/"/g, '&quot;')}" title="点击查看全部">${escapeHtml(noteDisplay)}</span>` : '';

  // 买入时间
  let timeHtml = stock.buy_time ? `<span class="stock-time">${ICONS.clock} ${escapeHtml(stock.buy_time)}</span>` : '';

  // 构建数据行
  let dataRowHtml = '';
  if (isHoldings) {
    dataRowHtml = `
      <div class="stock-data-row">
        <div class="data-col">
          <span class="data-label">实时价格</span>
          <span class="data-value bold" style="${changeColor}">${formatPrice(price)}</span>
        </div>
        <div class="data-col">
          <span class="data-label">实时量比</span>
          <span class="data-value bold volume-ratio">--</span>
        </div>
        <div class="data-col" title="${escapeHtml(excessTitle)}">
          <span class="data-label">当日超额</span>
          <span class="data-value bold" style="color:${excess && excess.value > 0 ? 'var(--up-color)' : excess && excess.value < 0 ? 'var(--down-color)' : 'var(--text)'}">${excess ? (excess.value > 0 ? '+' : '') + excess.value.toFixed(2) + '%' : '--'}</span>
        </div>
        <div class="data-col">
          <span class="data-label">换手率</span>
          <span class="data-value bold turnover-value">${turnover != null ? turnover.toFixed(2) + '%' : '--'}</span>
        </div>
      </div>
    `;
  } else {
    dataRowHtml = `
      <div class="stock-data-row">
        <div class="data-col">
          <span class="data-label">实时价格</span>
          <span class="data-value bold" style="${changeColor}">${formatPrice(price)}</span>
        </div>
        <div class="data-col">
          <span class="data-label">实时量比</span>
          <span class="data-value bold volume-ratio">--</span>
        </div>
        <div class="data-col">
          <span class="data-label">换手率</span>
          <span class="data-value bold turnover-value">${turnover != null ? turnover.toFixed(2) + '%' : '--'}</span>
        </div>
        <div class="data-col">
          <span class="data-label">买入价</span>
          <span class="data-value bold">${stock.buy_price ? formatPrice(stock.buy_price) : '--'}</span>
        </div>
      </div>
    `;
  }

  return `
    <div class="stock-card ${confirmClass}" data-stock-id="${stock.id}" data-stock-code="${stock.code}"
      data-dbg="${quote ? [quote.code, quote.turnover_ratio, quote.last_px, quote.float_mv, quote.turnover_own ? 1 : 0].join('|') : 'noquote'}">
      <div class="card-main">
        <div class="card-left">
          <div class="stock-info-main">
            <span class="stock-name" data-action="detail">${escapeHtml(stock.name)}</span>
            <span class="stock-code">${extractDigits(stock.code)}</span>
          </div>
        </div>
        <div class="card-right">
          <span class="change-text ${changeClass}">${formatPercent(changeRate)}</span>
          <div class="card-actions">
            <button data-action="edit" title="编辑">${ICONS.edit}</button>
            ${isHoldings ? '' : `<button data-action="move-to-holdings" title="移至持仓">${ICONS.move}</button>`}
            <button data-action="delete" title="删除">${ICONS.delete}</button>
          </div>
        </div>
      </div>
      ${typeof renderStockTags === 'function' ? renderStockTags(stock.code, 'card') : ''}
      ${dataRowHtml}
      <div class="stock-data-row">
        <div class="data-col">
          <span class="data-label">近5日最大涨幅</span>
          <span class="data-value bold range-max" data-days="5">--</span>
        </div>
        <div class="data-col">
          <span class="data-label">近10日最大涨幅</span>
          <span class="data-value bold range-max" data-days="10">--</span>
        </div>
        <div class="data-col">
          <span class="data-label">近20日最大涨幅</span>
          <span class="data-value bold range-max" data-days="20">--</span>
        </div>
      </div>
      <div class="card-footer-compact">
        ${timeHtml}
        ${noteHtml}
      </div>
      ${quote?.error ? `<div class="error-text">${escapeHtml(quote.error)}</div>` : ''}
    </div>
  `;
}

function renderStockList(stocks, quotes, isHoldings) {
  if (!stocks || stocks.length === 0) {
    let typeName = '自选股';
    return `
      <div class="empty-state">
        ${ICONS.empty}
        <p>暂无${typeName}<br>点击添加</p>
      </div>
    `;
  }

  return stocks.map((stock, i) => {
    let quote = quotes ? quotes.find(q => q.code === stock.code) : null;
    return renderStockCard(stock, quote, i + 1, stocks.length, isHoldings);
  }).join('');
}

// ===== 模态弹窗 =====

function renderModal(title, content) {
  return `
    <div class="modal-overlay show" id="modal-overlay" onclick="closeModal(event)">
      <div class="modal" onclick="event.stopPropagation()">
        <h3>${title}</h3>
        ${content}
      </div>
    </div>
  `;
}

function showAddStockModal(isHoldings) {
  let title = '添加自选股';
  let html = renderModal(title, `
    <div class="form-group">
      <label>股票代码或名称</label>
      <input type="text" id="add-query" placeholder="如 600519 / 贵州茅台 / 茅台（任一即可）" autocomplete="off">
      <div class="lookup-hint" id="add-query-hint">输入 6 位代码或股票名称，自动匹配；名称模糊输入会给出候选</div>
      <div class="lookup-list" id="add-query-list"></div>
    </div>
    <div class="form-group">
      <label>买入价格（可选）</label>
      <input type="number" id="add-price" placeholder="买入价（元）" step="0.01">
    </div>
    <div class="form-group">
      <label>买入时间（可选）</label>
      <input type="text" id="add-time" placeholder="如 今天、2024-01">
    </div>
    <div class="form-group">
      <label>个人备注（可选）</label>
      <input type="text" id="add-note" placeholder="备注信息">
    </div>
    ${isHoldings ? `
    <div class="form-group">
      <label>目标价格（可选）</label>
      <input type="number" id="add-target" placeholder="目标价（元）" step="0.01">
    </div>
    ` : ''}
    <div class="form-actions">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" id="btn-confirm-add">确认添加</button>
    </div>
  `);
  document.getElementById('app').insertAdjacentHTML('beforeend', html);

  bindStockQueryInput(document.getElementById('add-query'));

  document.getElementById('btn-confirm-add').addEventListener('click', async () => {
    const queryEl = document.getElementById('add-query');
    const confirmBtn = document.getElementById('btn-confirm-add');
    let query = (queryEl ? queryEl.value : '').trim();
    // 下拉里选中的项优先（用户点了候选但没改输入框内容的情况）
    if (!query && _pickedStock) query = _pickedStock.code;
    if (!query) { showToast('请输入股票代码或名称', 'error'); return; }

    confirmBtn.disabled = true;
    const oldText = confirmBtn.textContent;
    confirmBtn.textContent = '解析中…';
    let res = (typeof stockLookupResolve === 'function') ? await stockLookupResolve(query) : null;
    // 输入框里就是刚选中的代码时，直接用选中项，免去重复解析
    if ((!res || !res.ok) && _pickedStock && extractDigits(_pickedStock.code) === extractDigits(query)) {
      res = { ok: true, code: _pickedStock.code, name: _pickedStock.name };
    }
    confirmBtn.disabled = false;
    confirmBtn.textContent = oldText;

    if (!res || !res.ok) {
      if (res && res.reason === 'ambiguous' && res.candidates && res.candidates.length) {
        renderStockQueryList(document.getElementById('add-query-list'), res.candidates);
      }
      showToast((typeof stockLookupErrorText === 'function') ? stockLookupErrorText(res) : '添加失败', 'error');
      return;
    }

    let stock = {
      code: normalizeCode(res.code),
      name: res.name,
      buy_price: parseFloat(document.getElementById('add-price').value) || null,
      buy_time: document.getElementById('add-time').value.trim() || null,
      personal_note: document.getElementById('add-note').value.trim() || null,
      stock_type: isHoldings ? 'holdings' : 'watchlist',
      target_price: isHoldings ? (parseFloat(document.getElementById('add-target')?.value) || null) : null
    };

    _pickedStock = null;
    closeModal();
    if (typeof onAddStock === 'function') {
      onAddStock(stock);
    }
  });
}

// ===== 添加股票：代码/名称 单一输入框的联想与选中 =====

let _pickedStock = null;        // 下拉中选中的股票
let _lookupTimer = null;

function bindStockQueryInput(inputEl) {
  if (!inputEl) return;
  const listEl = document.getElementById('add-query-list');
  const hintEl = document.getElementById('add-query-hint');
  inputEl.focus();

  const setHint = (text, color) => {
    if (!hintEl) return;
    hintEl.textContent = text;
    hintEl.style.color = color || 'var(--text-muted)';
  };

  inputEl.addEventListener('input', () => {
    _pickedStock = null;
    if (listEl) listEl.innerHTML = '';
    const q = inputEl.value.trim();
    if (!q) { setHint('输入 6 位代码或股票名称，自动匹配；名称模糊输入会给出候选'); return; }
    if (_lookupTimer) clearTimeout(_lookupTimer);
    _lookupTimer = setTimeout(async () => {
      if (typeof stockLookupSearch !== 'function') return;
      if (!stockNameIndexReady()) {
        setHint('正在加载股票名录…');
        await loadStockNameIndex();
      }
      if (inputEl.value.trim() !== q) return;
      const hits = stockLookupSearch(q);
      // 唯一命中 -> 直接提示已匹配，无需下拉
      if (hits.length === 1) {
        _pickedStock = hits[0];
        setHint('已匹配：' + hits[0].code + ' ' + hits[0].name, 'var(--accent)');
        return;
      }
      if (!hits.length) {
        _pickedStock = null;
        setHint('未找到匹配股票，请检查输入', 'var(--warning)');
        return;
      }
      setHint('匹配到 ' + hits.length + ' 只，点击选择：');
      renderStockQueryList(listEl, hits);
    }, 140);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (listEl && listEl.firstChild && !_pickedStock) {
        listEl.firstChild.click();       // 回车选中第一个候选
      } else {
        document.getElementById('btn-confirm-add')?.click();
      }
    }
  });
}

function renderStockQueryList(listEl, items) {
  if (!listEl) return;
  listEl.innerHTML = items.map(it =>
    `<div class="lookup-item" data-code="${escapeHtml(it.code)}" data-name="${escapeHtml(it.name)}">` +
    `<span class="lookup-code">${escapeHtml(it.code)}</span>` +
    `<span class="lookup-name">${escapeHtml(it.name)}</span></div>`
  ).join('');
  listEl.querySelectorAll('.lookup-item').forEach(node => {
    node.addEventListener('click', () => {
      const code = node.dataset.code, name = node.dataset.name;
      _pickedStock = { code: code, name: name };
      const inputEl = document.getElementById('add-query');
      if (inputEl) inputEl.value = code;
      listEl.innerHTML = '';
      const hintEl = document.getElementById('add-query-hint');
      if (hintEl) {
        hintEl.textContent = '已选择：' + code + ' ' + name;
        hintEl.style.color = 'var(--accent)';
      }
    });
  });
}


function showEditStockModal(stock, isHoldings) {
  let title = '编辑股票信息';
  let html = renderModal(title, `
    <div class="form-group">
      <label>股票代码</label>
      <input type="text" id="edit-code" value="${escapeHtml(extractDigits(stock.code))}" readonly style="opacity:0.7">
    </div>
    <div class="form-group">
      <label>股票名称</label>
      <input type="text" id="edit-name" value="${escapeHtml(stock.name)}">
    </div>
    <div class="form-group">
      <label>买入价格（元）</label>
      <input type="number" id="edit-price" value="${stock.buy_price || ''}" step="0.01">
    </div>
    <div class="form-group">
      <label>买入时间</label>
      <input type="text" id="edit-time" value="${escapeHtml(stock.buy_time || '')}" placeholder="如 今天、2024-01">
    </div>
    <div class="form-group">
      <label>个人备注</label>
      <input type="text" id="edit-note" value="${escapeHtml(stock.personal_note || '')}">
    </div>
    ${isHoldings ? `
    <div class="form-group">
      <label>目标价格（元）</label>
      <input type="number" id="edit-target" value="${stock.target_price || ''}" step="0.01">
    </div>
    ` : ''}
    <div class="form-actions">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" id="btn-confirm-edit">保存修改</button>
    </div>
  `);
  document.getElementById('app').insertAdjacentHTML('beforeend', html);

  document.getElementById('btn-confirm-edit').addEventListener('click', () => {
    let updates = {
      name: document.getElementById('edit-name').value.trim(),
      buy_price: parseFloat(document.getElementById('edit-price').value) || null,
      buy_time: document.getElementById('edit-time').value.trim() || null,
      personal_note: document.getElementById('edit-note').value.trim() || null
    };
    if (isHoldings) {
      updates.target_price = parseFloat(document.getElementById('edit-target')?.value) || null;
    }
    if (!updates.name) { showToast('股票名称不能为空', 'error'); return; }
    closeModal();
    if (typeof onEditStock === 'function') {
      onEditStock(stock.id, updates);
    }
  });
}

// ===== 个股详情页 =====

function showDetailPage(stock, quote) {
  let priceColor = 'var(--text)';
  let changeText = '--';
  let changeColor = 'var(--text-secondary)';
  if (quote && !quote.error && quote.last_px) {
    priceColor = quote.px_change_rate >= 0 ? 'var(--up-color)' : 'var(--down-color)';
    changeColor = priceColor;
    let sign = quote.px_change_rate >= 0 ? '+' : '';
    changeText = sign + quote.px_change_rate.toFixed(2) + '%';
  }

  let html = `
    <div class="detail-page show" id="detail-page">
      <div class="detail-header">
        <button class="back-btn" id="detail-back">${ICONS.back}</button>
        <div class="stock-info">
          <div class="name">${escapeHtml(stock.name)}</div>
          <div class="code">${escapeHtml(stock.code)}</div>
        </div>
        <div class="header-price" id="header-price">
          <div class="header-price-value" style="color:${priceColor}">${quote && !quote.error ? formatPrice(quote.last_px) : '--'}</div>
          <div class="header-price-change" style="color:${changeColor}">${changeText}</div>
        </div>
      </div>
      <div class="detail-body">
        ${typeof renderStockTags === 'function' ? renderStockTags(stock.code, 'detail') : ''}
        <div class="chart-before">
          <div class="minute-section">
            <div class="minute-info" id="minute-info">
              <div class="minute-info-loading"><span class="spinner"></span> 加载分时数据...</div>
            </div>
            <div class="minute-chart" id="minute-chart"></div>
          </div>
          <div class="chart-top-bar">
            <div class="indicator-panel" id="indicator-panel">
              <span class="ind-item">加载中...</span>
            </div>
          </div>
          <div class="chart-container" id="kline-chart"></div>
          <div class="chart-bottom-bar">
            <span class="zoom-lock-badge" id="zoom-lock-badge" title="点击切换锁定/解锁滑块">🔓 未锁定</span>
            <span class="chart-hint">点击此处切换锁定</span>
          </div>
        </div>
        <div class="ai-section">
          <h4>🔬 三维共振分析</h4>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">宏观(大盘+资金) · 中观(板块方向) · 微观(资金+技术) → 买入价调整建议</div>
          <button class="btn btn-primary btn-sm" id="btn-analysis" style="margin-bottom:10px">开始分析</button>
          <div class="ai-result" id="analysis-result"></div>
          <div class="ai-loading" id="analysis-loading" style="display:none">
            <span class="spinner"></span> 三维共振分析中（获取指数K线+北向资金+涨跌比+板块对标+个股资金+四维技术...请稍候）
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('app').insertAdjacentHTML('beforeend', html);

  // 回填个股标签（母线-一级簇-二级簇-二级簇属性，一行一条）
  if (typeof hydrateStockTags === 'function') hydrateStockTags(document.getElementById('detail-page'));

  // 绑定事件
  document.getElementById('detail-back').addEventListener('click', () => {
    document.getElementById('detail-page').remove();
    if (typeof onDetailClose === 'function') onDetailClose();
  });

  // 加载分时图
  if (typeof renderMinuteChart === 'function') {
    renderMinuteChart(stock.code, quote);
  }

  // 加载K线图
  if (typeof renderKLineChart === 'function') {
    renderKLineChart(stock.code);
  }

  // 三维共振分析按钮
  let analysisBtn = document.getElementById('btn-analysis');
  if (analysisBtn && typeof runAnalysisAndRender === 'function') {
    analysisBtn.addEventListener('click', () => {
      runAnalysisAndRender(stock, quote);
    });
  }
}

// ===== Tab 3: 大盘 =====

function renderMarketPage(records, realtimeQuote, loading, custom, latestRecord) {
  let count = records ? records.length : 0;
  let html = ''; // 页头由 buildMarketSubNav 统一渲染

  html += '<div class="page-content" style="padding-top:4px" id="market-content">';

  if (loading) {
    html += '<div class="loading-indicator"><span class="spinner"></span> 正在加载大盘数据（首次需从网络获取3年历史K线并计算衍生指标，约需1-2分钟）...</div>';
  } else if (!records || records.length === 0) {
    html += '<div class="empty-state">暂无大盘数据，点击刷新获取</div>';
  } else {
    // 盘中实时数据行
    if (realtimeQuote) {
      let rtColor = realtimeQuote.change_pct >= 0 ? 'var(--up-color)' : 'var(--down-color)';
      let rtSign = realtimeQuote.change_pct >= 0 ? '+' : '';
      html += `
        <div class="realtime-bar" style="background:var(--bg-card);border:1px solid var(--accent);border-radius:8px;padding:10px 12px;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <div>
            <span style="font-weight:700;font-size:15px;">🔴 盘中实时</span>
            <span style="font-size:11px;color:var(--text-muted);margin-left:8px;">${realtimeQuote.name || '上证指数'}</span>
          </div>
          <div style="text-align:right;">
            <span style="font-weight:700;font-size:18px;color:${rtColor};">${formatPrice(realtimeQuote.last_px)}</span>
            <span style="font-size:13px;color:${rtColor};margin-left:6px;">${rtSign}${realtimeQuote.change_pct.toFixed(2)}%</span>
          </div>
          <div style="width:100%;display:flex;gap:10px;font-size:11px;color:var(--text-secondary);">
            <span>开 ${formatPrice(realtimeQuote.open_px)}</span>
            <span>高 ${formatPrice(realtimeQuote.high_px)}</span>
            <span>低 ${formatPrice(realtimeQuote.low_px)}</span>
            <span>昨收 ${formatPrice(realtimeQuote.prev_close)}</span>
            <span>额 ${(realtimeQuote.amount / 1e8).toFixed(1)}亿</span>
          </div>
        </div>`;
    }

    // ===== 用户自定义区域 =====
    html += renderMarketCustomSection(custom, latestRecord, realtimeQuote);

    // 历史数据表格
    html += '<div class="market-table-wrap" style="overflow-x:auto;-webkit-overflow-scrolling:touch;">';
    html += '<table class="market-table" style="width:100%;border-collapse:collapse;font-size:11px;white-space:nowrap;">';
    html += '<thead><tr style="background:var(--bg-input);">';
    let headers = ['日期', '收盘', '开盘', '最高', '最低', '换手%', 'MA20乖离', 'MA60乖离', 'MA20趋势%', 'MA120趋势%', '筹码0-10%', '成本倍数', '40%获利', '150%获利', '300%获利'];
    headers.forEach(h => html += `<th style="padding:6px 8px;text-align:right;position:sticky;top:0;background:var(--bg-input);z-index:1;">${h}</th>`);
    html += '</tr></thead><tbody>';

    for (let r of records) {
      let isToday = r.date === new Date().toISOString().slice(0, 10);
      let rowStyle = isToday ? 'background:rgba(0,196,140,0.08);' : '';
      html += `<tr style="${rowStyle}">`;
      html += `<td style="padding:5px 8px;font-weight:${isToday?'700':'400'};color:${isToday?'var(--accent)':'var(--text)'};">${r.date.slice(5)}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${formatPrice(r.close)}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${formatPrice(r.open)}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${formatPrice(r.high)}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${formatPrice(r.low)}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.turnover_rate ? r.turnover_rate.toFixed(2) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.ma20_deviation != null ? r.ma20_deviation.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.ma60_deviation != null ? r.ma60_deviation.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.ma20_trend_chg != null ? r.ma20_trend_chg.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.ma120_trend_chg != null ? r.ma120_trend_chg.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.cheapest_10_cost != null ? r.cheapest_10_cost.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.cheapest_10_multiple != null ? r.cheapest_10_multiple.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.profit_ratio_40 != null ? r.profit_ratio_40.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.profit_ratio_150 != null ? r.profit_ratio_150.toFixed(4) : '--'}</td>`;
      html += `<td style="padding:5px 8px;text-align:right;">${r.profit_ratio_300 != null ? r.profit_ratio_300.toFixed(4) : '--'}</td>`;
      html += '</tr>';
    }
    html += '</tbody></table></div>';
  }

  html += '</div>'; // market-content
  return html;
}

// 渲染自定义区域：阶段描述 + 周期指标表格
function renderMarketCustomSection(custom, latestRecord, realtimeQuote) {
  if (!custom) custom = defaultMarketCustom();
  if (!latestRecord) return '<div style="padding:8px;font-size:11px;color:var(--text-muted);">加载数据后显示自定义指标…</div>';

  let html = '';

  // --- 1) 周期阶段描述卡片 ---
  let desc = (custom.stage_description || '').trim();
  if (desc) {
    // 把换行转成 <br>，支持简单格式
    let descHtml = escapeHtml(desc).replace(/\n/g, '<br>');
    html += `
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:10px;">
        <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">📝 周期阶段描述</div>
        <div style="font-size:13px;line-height:1.7;color:var(--text);white-space:pre-wrap;">${descHtml}</div>
      </div>`;
  }

  // --- 2) 周期提示指标表格 ---
  let indicators = custom.indicators || [];
  if (!indicators.length) return html;

  html += `
    <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:10px;overflow:hidden;margin-bottom:10px;">
      <div style="font-size:11px;color:var(--text-muted);padding:8px 10px 4px;">📊 周期提示指标</div>
      <table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed;">
        <thead>
          <tr style="background:var(--bg-input);">
            <th style="width:18%;padding:6px 8px;text-align:left;font-weight:600;color:var(--text);border-bottom:2px solid var(--border);">指标</th>
            <th style="width:18%;padding:6px 8px;text-align:left;font-weight:600;color:var(--text);border-bottom:2px solid var(--border);">现值</th>
            <th style="width:20%;padding:6px 8px;text-align:left;font-weight:600;color:var(--text);border-bottom:2px solid var(--border);">下限</th>
            <th style="width:21%;padding:6px 8px;text-align:left;font-weight:600;color:var(--text);border-bottom:2px solid var(--border);">上限</th>
            <th style="width:23%;padding:6px 8px;text-align:left;font-weight:600;color:var(--text);border-bottom:2px solid var(--border);">说明</th>
          </tr>
        </thead>
        <tbody>`;

  for (let i = 0; i < indicators.length; i++) {
    let item = indicators[i];
    let def = getIndicatorDef(item.field);
    if (!def) continue;

    let rawVal = computeRealtimeIndicatorValue(item.field, latestRecord, realtimeQuote);
    let valStr = rawVal != null ? rawVal.toFixed(def.fmt) : '--';
    let unit = def.unit;
    let display = valStr === '--' ? '--' : valStr + (unit ? unit : '');

    let lowerMin = parseFloat(item.lower_min), lowerMax = parseFloat(item.lower_max);
    let upperMin = parseFloat(item.upper_min), upperMax = parseFloat(item.upper_max);
    let color = '';
    if (rawVal != null && !isNaN(lowerMax)) {
      if (rawVal <= lowerMax) color = 'color:var(--down-color);font-weight:700;';
    }
    if (!color && rawVal != null && !isNaN(upperMin)) {
      if (rawVal >= upperMin) color = 'color:var(--up-color);font-weight:700;';
    }

    let lowerStr = (item.lower_min || '') + ' ~ ' + (item.lower_max || '');
    let upperStr = (item.upper_min || '') + ' ~ ' + (item.upper_max || '');
    let noteText = (item.note || '').replace(/\n/g, '<br>');
    let rowBg = i % 2 === 0 ? '' : 'background:var(--bg-input);';

    html += `
          <tr style="border-bottom:1px solid var(--border);${rowBg}">
            <td style="padding:6px 8px;font-weight:600;font-size:11px;">${escapeHtml(def.name)}</td>
            <td style="padding:6px 8px;font-size:11px;${color}">${display}</td>
            <td style="padding:6px 8px;color:var(--text-secondary);font-size:11px;">${lowerStr || '-'}</td>
            <td style="padding:6px 8px;color:var(--text-secondary);font-size:11px;">${upperStr || '-'}</td>
            <td style="padding:6px 8px;font-size:10px;line-height:1.4;color:var(--text-muted);word-break:break-all;">${noteText || '-'}</td>
          </tr>`;
  }
  html += `</tbody></table></div>`;

  return html;
}

// 编辑自定义内容弹窗
function showMarketEditModal(custom, onSave) {
  if (!custom) custom = defaultMarketCustom();
  // 深拷贝防止意外修改
  custom = JSON.parse(JSON.stringify(custom));
  if (!custom.indicators) custom.indicators = [];

  let indicatorRowsHtml = custom.indicators.map((item, idx) => {
    let opts = INDICATOR_DEFS.map(d =>
      `<option value="${d.field}" ${item.field === d.field ? 'selected' : ''}>${d.name}</option>`
    ).join('');
    return `
      <div class="indicator-edit-row" data-idx="${idx}" style="display:flex;align-items:center;gap:3px;padding:6px 0;border-bottom:1px solid var(--border);flex-wrap:wrap;">
        <select class="ind-field" style="flex:0 0 auto;width:105px;font-size:11px;padding:3px;">${opts}</select>
        <input type="number" class="ind-lower-min" value="${item.lower_min || ''}" placeholder="下限起" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
        <span style="font-size:9px;color:var(--text-muted);">~</span>
        <input type="number" class="ind-lower-max" value="${item.lower_max || ''}" placeholder="下限止" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
        <input type="number" class="ind-upper-min" value="${item.upper_min || ''}" placeholder="上限起" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
        <span style="font-size:9px;color:var(--text-muted);">~</span>
        <input type="number" class="ind-upper-max" value="${item.upper_max || ''}" placeholder="上限止" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
        <input type="text" class="ind-note" value="${escapeHtml(item.note || '')}" placeholder="说明" style="flex:1;min-width:70px;font-size:11px;padding:3px;">
        <button class="btn btn-sm btn-danger ind-del" style="padding:1px 5px;font-size:10px;">×</button>
      </div>`;
  }).join('');

  let html = renderModal('编辑自定义内容', `
    <div style="margin-bottom:12px;">
      <label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px;">📝 周期阶段描述</label>
      <textarea id="edit-stage-desc" rows="3" placeholder="描述当前大盘所处的周期阶段…" style="width:100%;resize:none;font-size:13px;padding:8px;border-radius:6px;border:1px solid var(--border);background:var(--bg-input);color:var(--text);">${escapeHtml(custom.stage_description || '')}</textarea>
    </div>
    <div style="margin-bottom:12px;">
      <label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:4px;">📊 周期提示指标</label>
      <div id="indicator-list" style="max-height:280px;overflow-y:auto;">${indicatorRowsHtml}</div>
      <button class="btn btn-sm" id="btn-add-indicator" style="margin-top:6px;">＋ 添加指标</button>
      <div style="font-size:10px;color:var(--text-muted);margin-top:4px;">现值 ≤ 下限最高值显示绿色，现值 ≥ 上限最低值显示红色</div>
    </div>
    <div class="form-actions">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" id="btn-save-custom">保存</button>
    </div>
  `);
  document.getElementById('app').insertAdjacentHTML('beforeend', html);

  // 绑定添加指标
  document.getElementById('btn-add-indicator').addEventListener('click', () => {
    let list = document.getElementById('indicator-list');
    let idx = list.querySelectorAll('.indicator-edit-row').length;
    let opts = INDICATOR_DEFS.map(d => `<option value="${d.field}">${d.name}</option>`).join('');
    let row = document.createElement('div');
    row.className = 'indicator-edit-row';
    row.setAttribute('data-idx', idx);
    row.style.cssText = 'display:flex;align-items:center;gap:3px;padding:6px 0;border-bottom:1px solid var(--border);flex-wrap:wrap;';
    row.innerHTML = `
      <select class="ind-field" style="flex:0 0 auto;width:105px;font-size:11px;padding:3px;">${opts}</select>
      <input type="number" class="ind-lower-min" placeholder="下限起" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
      <span style="font-size:9px;color:var(--text-muted);">~</span>
      <input type="number" class="ind-lower-max" placeholder="下限止" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
      <input type="number" class="ind-upper-min" placeholder="上限起" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
      <span style="font-size:9px;color:var(--text-muted);">~</span>
      <input type="number" class="ind-upper-max" placeholder="上限止" step="0.01" style="width:44px;font-size:11px;padding:3px;text-align:center;">
      <input type="text" class="ind-note" placeholder="说明" style="flex:1;min-width:70px;font-size:11px;padding:3px;">
      <button class="btn btn-sm btn-danger ind-del" style="padding:1px 5px;font-size:10px;">×</button>`;
    list.appendChild(row);
    bindDelBtn(row);
  });

  // 绑定删除
  function bindDelBtn(row) {
    let delBtn = row.querySelector('.ind-del');
    if (delBtn) {
      delBtn.addEventListener('click', () => row.remove());
    }
  }
  document.querySelectorAll('#indicator-list .indicator-edit-row').forEach(r => bindDelBtn(r));

  // 保存
  document.getElementById('btn-save-custom').addEventListener('click', async () => {
    let stageDesc = document.getElementById('edit-stage-desc').value.trim();
    let rows = document.querySelectorAll('#indicator-list .indicator-edit-row');
    let indicators = [];
    rows.forEach(row => {
      let field = row.querySelector('.ind-field').value;
      let lower_min = row.querySelector('.ind-lower-min').value.trim();
      let lower_max = row.querySelector('.ind-lower-max').value.trim();
      let upper_min = row.querySelector('.ind-upper-min').value.trim();
      let upper_max = row.querySelector('.ind-upper-max').value.trim();
      let note = row.querySelector('.ind-note').value.trim();
      if (field) indicators.push({ field, lower_min, lower_max, upper_min, upper_max, note });
    });
    let newCustom = { stage_description: stageDesc, indicators };
    await saveMarketCustomSettings(newCustom);
    closeModal();
    if (typeof onSave === 'function') onSave(newCustom);
    showToast('自定义内容已保存');
  });
}

// ===== 老三板子页面（大盘Tab内） =====

function renderThirdBoardUI(rows, dates, selectedDate, loading) {
  let html = `<div style="padding:0 14px 14px;">`;

  // 日期选择器
  html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">`;
  html += `<span style="font-size:12px;color:var(--text-muted);">交易日期:</span>`;
  html += `<select id="tb-date-select" style="flex:1;min-width:140px;padding:6px 10px;font-size:12px;border:1px solid var(--border);border-radius:6px;background:var(--bg-input);color:var(--text);">`;
  if (loading) {
    html += `<option>加载中…</option>`;
  } else if (!dates.length) {
    html += `<option>暂无数据</option>`;
  } else {
    dates.forEach(d => {
      let sel = d === selectedDate ? ' selected' : '';
      html += `<option value="${d}"${sel}>${d}</option>`;
    });
  }
  html += `</select>`;
  html += `<button class="btn btn-sm btn-primary" id="btn-tb-export-csv">📥 导出CSV</button>`;
  html += `</div>`;

  // 汇总统计
  if (rows && rows.length) {
    let source = window._tbSource || '';
    let count5 = rows.filter(r => r.name && r.name.endsWith('5')).length;
    let count3 = rows.filter(r => r.name && r.name.endsWith('3')).length;
    let count1 = rows.filter(r => r.name && r.name.endsWith('1')).length;
    let upCount = rows.filter(r => r.change_pct > 0).length;
    let downCount = rows.filter(r => r.change_pct < 0).length;
    html += `<div style="display:flex;gap:12px;font-size:11px;color:var(--text-secondary);margin-bottom:8px;flex-wrap:wrap;align-items:center;">`;
    html += `<span>共 ${rows.length} 只</span>`;
    html += `<span style="color:var(--up-color);">涨 ${upCount}</span>`;
    html += `<span style="color:var(--down-color);">跌 ${downCount}</span>`;
    html += `<span>5系:${count5}</span><span>3系:${count3}</span><span>1系:${count1}</span>`;
    if (source) html += `<span style="margin-left:auto;background:var(--bg-input);padding:2px 8px;border-radius:10px;font-size:10px;">${source}</span>`;
    let history = window._tbHistory || [];
    if (history.length > 0) {
      html += `<span style="background:var(--bg-input);padding:2px 8px;border-radius:10px;font-size:10px;">📥 +${history.length}天</span>`;
    }
    html += `</div>`;
  }

  if (loading) {
    html += '<div class="loading-indicator"><span class="spinner"></span> 加载老三板数据中…</div>';
  } else if (!rows || !rows.length) {
    html += '<div class="empty-state">该日期暂无老三板数据</div>';
  } else {
    html += '<div style="overflow-x:auto;-webkit-overflow-scrolling:touch;">';
    html += '<table style="width:100%;border-collapse:collapse;font-size:10px;white-space:nowrap;table-layout:auto;">';
    html += '<thead><tr style="background:var(--bg-input);">';
    let hdrs = ['代码','名称','收盘','涨跌%','开盘','最高','最低','成交量','买量','卖量','流通市值','总市值'];
    hdrs.forEach(h => html += `<th style="padding:5px 4px;text-align:right;position:sticky;top:0;background:var(--bg-input);z-index:1;">${h}</th>`);
    html += '</tr></thead><tbody>';

    for (let i = 0; i < rows.length; i++) {
      let r = rows[i];
      let chgColor = r.change_pct > 0 ? 'color:var(--up-color);' : r.change_pct < 0 ? 'color:var(--down-color);' : '';
      let rowBg = i % 2 === 0 ? '' : 'background:var(--bg-input);';
      let volStr = r.volume ? (r.volume >= 10000 ? (r.volume / 10000).toFixed(1) + '万' : r.volume) : '0';
      let buyStr = r.buy_vol ? (r.buy_vol >= 10000 ? (r.buy_vol / 10000).toFixed(1) + '万' : r.buy_vol) : '--';
      let sellStr = r.sell_vol ? (r.sell_vol >= 10000 ? (r.sell_vol / 10000).toFixed(1) + '万' : r.sell_vol) : '--';
      let mcapF = r.mktcap_float ? (r.mktcap_float >= 1e8 ? (r.mktcap_float / 1e8).toFixed(1) + '亿' : (r.mktcap_float / 1e4).toFixed(0) + '万') : '--';
      let mcapT = r.mktcap_total ? (r.mktcap_total >= 1e8 ? (r.mktcap_total / 1e8).toFixed(1) + '亿' : (r.mktcap_total / 1e4).toFixed(0) + '万') : '--';

      html += `<tr style="border-bottom:1px solid var(--border);${rowBg}">`;
      html += `<td style="padding:3px 4px;text-align:right;">${r.code}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;font-weight:600;max-width:50px;overflow:hidden;text-overflow:ellipsis;">${r.name || r.code}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${r.close ? r.close.toFixed(3) : '0'}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;${chgColor}">${r.change_pct ? (r.change_pct > 0 ? '+' : '') + r.change_pct.toFixed(2) + '%' : '0%'}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${r.open > 0 ? r.open.toFixed(3) : '0'}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${r.high > 0 ? r.high.toFixed(3) : '0'}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${r.low > 0 ? r.low.toFixed(3) : '0'}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${volStr}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${buyStr}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${sellStr}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${mcapF}</td>`;
      html += `<td style="padding:3px 4px;text-align:right;">${mcapT}</td>`;
      html += '</tr>';
    }
    html += '</tbody></table></div>';
  }
  html += '</div>';
  return html;
}

// ===== Tab 4: CSV 上传页 =====

function renderCSVPage(watchlistCount, holdingsCount) {
  return `
    ${renderPageHeader('上传文件', '导入CSV自选股数据')}
    <div class="page-content" style="padding-top:8px">
      <div class="csv-info" style="text-align:center; padding:16px; background:var(--bg-card); border-radius:var(--card-radius); border:1px solid var(--border); margin-bottom:16px;">
        <div style="font-size:14px; margin-bottom:8px;">
          当前已有 <strong>${watchlistCount}</strong> 只自选股，<strong>${holdingsCount}</strong> 只持仓股
        </div>
      </div>

      <div style="text-align:center; margin:20px 0;">
        <button class="btn btn-primary" id="btn-select-csv" style="padding:12px 24px; font-size:16px;">
          📁 选择 CSV 文件
        </button>
        <input type="file" id="csv-file-input" accept=".csv" style="display:none">
      </div>

      <div id="csv-preview-area" style="display:none">
        <div class="csv-preview">
          <h4 style="margin-bottom:8px">预览结果</h4>
          <div id="csv-preview-table"></div>
          <div id="csv-import-stats" class="import-stats"></div>
        </div>
        <div style="text-align:center; margin:16px 0;">
          <button class="btn btn-primary" id="btn-import-csv">确认导入（将替换现有自选股）</button>
        </div>
      </div>

      <div style="margin-top:24px; padding:16px; background:var(--bg-card); border-radius:var(--card-radius); border:1px solid var(--border);">
        <h4 style="margin-bottom:8px; font-size:14px;">CSV 格式说明</h4>
        <div style="font-size:12px; color:var(--text-secondary); line-height:1.8;">
          <p><strong>必需列：</strong>code（股票代码）、name（股票名称）</p>
          <p><strong>可选列：</strong>buy_price（买入价）、buy_time（买入时间）、personal_note（个人评价）</p>
          <p><strong>编码：</strong>UTF-8（支持带BOM）</p>
          <p><strong>代码格式：</strong>支持 600519 或 000001.SZ（自动补零识别市场）</p>
        </div>
      </div>
    </div>
  `;
}

// ===== Tab 4: 设置页 =====

function renderSettingsPage(settings) {
  let times = [];
  try {
    times = JSON.parse(settings.schedule_times || '[]');
  } catch(e) {
    times = [];
  }

  return `
    ${renderPageHeader('设置', '推送配置 · 阈值 · 主题')}

    <!-- 推送配置 -->
    <div class="settings-section">
      <h4>📲 推送配置</h4>
      <div class="settings-item">
        <span class="label">企业微信机器人 Webhook</span>
        <input type="text" id="setting-webhook-url" value="${escapeHtml(settings.webhook_url || '')}" placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxx">
      </div>
      <div style="padding:6px 0;">
        <button class="btn btn-sm btn-primary" id="btn-save-webhook">保存 Webhook</button>
        <span style="font-size:11px;color:var(--text-muted);margin-left:8px;">在群聊中添加机器人获取地址</span>
      </div>
      <div class="settings-item">
        <span class="label">浏览器推送状态</span>
        <span class="value" id="push-status">${settings.jpush_reg_id ? '✅ 已注册' : '❌ 未注册'}</span>
      </div>
      ${settings.jpush_reg_id ? `<div class="settings-item">
        <span class="label">Registration ID</span>
        <span class="value" style="font-size:11px;word-break:break-all">${escapeHtml(settings.jpush_reg_id)}</span>
      </div>` : ''}
      <div style="padding:10px 0; display:flex; gap:8px;">
        <button class="btn btn-sm" id="btn-register-push">注册推送</button>
        <button class="btn btn-sm" id="btn-manual-check">手动触发推送检查</button>
      </div>
      <div id="push-result"></div>
    </div>

    <!-- 推送阈值 -->
    <div class="settings-section">
      <h4>⚙️ 推送阈值</h4>
      <div class="settings-item">
        <span class="label">自选股推送阈值（实时倍数 ≤ 此值推送）</span>
        <input type="number" id="setting-watchlist-threshold" value="${settings.watchlist_multiple_threshold}" step="0.01" min="0" max="10">
      </div>
      <div class="settings-item">
        <span class="label">持仓股目标达成率阈值（≥ 此值推送）</span>
        <input type="number" id="setting-holdings-rate" value="${settings.holdings_rate_threshold}" step="0.01" min="0" max="10">
      </div>
      <div class="settings-item">
        <span class="label">持仓股买入倍数阈值（≤ 此值推送）</span>
        <input type="number" id="setting-holdings-buy" value="${settings.holdings_buy_ratio_threshold}" step="0.01" min="0" max="10">
      </div>
      <div style="padding:10px 0;">
        <button class="btn btn-primary btn-sm" id="btn-save-thresholds">保存阈值</button>
      </div>
    </div>

    <!-- 执行时间 -->
    <div class="settings-section">
      <h4>⏰ 自动检查时间</h4>
      <div class="time-chips" id="time-chips">
        ${times.map(t => `
          <span class="time-chip">
            ${escapeHtml(t)}
            <span class="remove-time" data-time="${escapeHtml(t)}">×</span>
          </span>
        `).join('')}
      </div>
      <div class="add-time-row">
        <input type="number" id="add-hour" placeholder="时" min="0" max="23" style="width:50px">
        <span>:</span>
        <input type="number" id="add-minute" placeholder="分" min="0" max="59" style="width:50px">
        <button class="btn btn-sm" id="btn-add-time">+ 添加</button>
      </div>
      <div style="padding:10px 0;">
        <button class="btn btn-primary btn-sm" id="btn-save-times">保存时间</button>
      </div>
    </div>

    <!-- 主题 -->
    <div class="settings-section">
      <h4>🎨 主题</h4>
      <div class="settings-item">
        <span class="label">深色模式</span>
        <div class="toggle ${settings.theme === 'dark' ? 'active' : ''}" id="theme-toggle"></div>
      </div>
    </div>

    <!-- GitHub Actions 自动同步 -->
    <div class="settings-section">
      <h4>🔄 同步到 GitHub Actions</h4>
      <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">
        设置 GitHub Token 后，一键同步股票列表和阈值到定时监控
      </div>
      <div class="settings-item">
        <span class="label">GitHub Token</span>
        <input type="password" id="setting-github-token" value="${escapeHtml(settings.github_token || '')}" placeholder="ghp_xxxxxxxxxxxx" autocomplete="off">
      </div>
      <div style="font-size:10px;color:var(--text-muted);margin-bottom:8px;">
        <a href="https://github.com/settings/tokens/new?scopes=repo&description=stock-pwa-sync" target="_blank" style="color:var(--accent);">点此创建Token</a>（勾选 repo 权限，不设过期）
      </div>
      <button class="btn btn-primary" id="btn-sync-config" style="width:100%;">🔄 一键同步到 GitHub</button>
      <div id="sync-result" style="margin-top:6px;font-size:12px;"></div>
    </div>

    <!-- 日志 -->
    <div class="settings-section">
      <h4>📋 近期推送日志</h4>
      <div id="push-logs">
        <div style="text-align:center; color:var(--text-muted); padding:10px;">加载中...</div>
      </div>
    </div>
  `;
}

function renderLogs(logs) {
  if (!logs || logs.length === 0) {
    return '<div style="text-align:center; color:var(--text-muted); padding:10px;">暂无推送日志</div>';
  }
  return logs.map(log => {
    let statusIcon = log.status === 'success' ? '✅' : log.status === 'failed' ? '❌' : '⏳';
    return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); font-size:12px;">
        <div style="display:flex; justify-content:space-between;">
          <span>${statusIcon} ${log.trigger_type === 'manual' ? '手动' : '自动'}</span>
          <span style="color:var(--text-muted)">${formatTime(log.triggered_at)}</span>
        </div>
        ${log.summary ? `<div style="margin-top:2px; color:var(--text-secondary)">${escapeHtml(log.summary)}</div>` : ''}
        ${log.error_msg ? `<div style="color:var(--danger)">${escapeHtml(log.error_msg)}</div>` : ''}
      </div>
    `;
  }).join('');
}

function closeModal(event) {
  if (event && event.target !== document.getElementById('modal-overlay')) return;
  let overlay = document.getElementById('modal-overlay');
  if (overlay) overlay.remove();
}

function escapeHtml(str) {
  if (!str) return '';
  str = String(str);
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ===== 近 N 日最大涨幅（交易日口径，含当日） =====
// 规则：区间内取最高价与最低价；最高价在前 → (低-高)/高（负），最低价在前 → (高-低)/低（正）。
const RANGE_DAYS = [5, 10, 20];
const RANGE_CACHE = new Map();
const RANGE_TTL = 10 * 60 * 1000;

function shanghaiDay(date) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date || new Date());
}

/* 把当日实时价并入日线最后一根（高/低取当日已出现的极值）。 */
function withLiveBar(candles, quote) {
  if (!candles || !candles.length || !quote || quote.error || !(quote.last_px > 0)) return candles;
  const day = shanghaiDay();
  // 行情还是上一交易日（盘前/停牌）时，不能把它当成今日 K 线
  if (quote.trade_date && quote.trade_date !== day.replace(/-/g, '')) return candles;
  const last = candles[candles.length - 1];
  const high = quote.high > 0 ? quote.high : quote.last_px;
  const low = quote.low > 0 ? quote.low : quote.last_px;
  if (last.date === day) {
    return candles.slice(0, -1).concat([{
      ...last,
      close: quote.last_px,
      high: Math.max(last.high || 0, high),
      low: Math.min(last.low || Infinity, low)
    }]);
  }
  const traded = quote.volume > 0 || (high > 0 && low > 0 && high !== low);
  if (last.date < day && traded) {
    return candles.concat([{
      date: day,
      open: quote.open > 0 ? quote.open : quote.last_px,
      close: quote.last_px, high, low
    }]);
  }
  return candles;
}

function rangeMaxReturn(candles, days) {
  const list = (candles || []).slice(-days);
  if (list.length < 2) return null;
  let hi = 0;
  let lo = 0;
  list.forEach((candle, i) => {
    if (candle.high > list[hi].high) hi = i;
    if (candle.low < list[lo].low) lo = i;
  });
  const high = list[hi].high;
  const low = list[lo].low;
  if (!(high > 0) || !(low > 0)) return null;
  return hi < lo ? (low - high) / high * 100 : (high - low) / low * 100;
}

/* 北交所日K：腾讯无历史数据，改用新浪 JSONP（script 标签加载，天然免 CORS）。 */
function fetchSinaDaily(code, count) {
  return new Promise((resolve, reject) => {
    const tcode = typeof stdToTencent === 'function' ? stdToTencent(code) : String(code);
    const cb = 'sina_k_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
    const url = 'https://quotes.sina.cn/cn/api/jsonp_v2.php/var%20' + cb
      + '=/CN_MarketData.getKLineData?symbol=' + tcode + '&scale=240&ma=no&datalen=' + (count || 30);
    const script = document.createElement('script');
    let done = false;
    let timer = null;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      script.remove();
      try { delete window[cb]; } catch (e) { window[cb] = undefined; }
      fn(value);
    };
    timer = setTimeout(() => finish(reject, new Error('新浪K线超时')), 12000);
    script.src = url;
    script.referrerPolicy = 'no-referrer';
    script.onload = () => {
      const rows = window[cb];
      if (!Array.isArray(rows) || !rows.length) { finish(reject, new Error('新浪K线为空')); return; }
      finish(resolve, rows.map((row) => ({
        date: row.day,
        open: parseFloat(row.open),
        close: parseFloat(row.close),
        high: parseFloat(row.high),
        low: parseFloat(row.low),
        volume: parseFloat(row.volume) || 0
      })));
    };
    script.onerror = () => finish(reject, new Error('新浪K线加载失败'));
    document.head.appendChild(script);
  });
}

async function fetchDailyCandles(code, count) {
  const tcode = typeof stdToTencent === 'function' ? stdToTencent(code) : String(code);
  if (tcode.indexOf('bj') === 0) return fetchSinaDaily(code, count);
  const result = await fetchKLine(code, count);
  return (result && result.candles) || [];
}

function fillRangeMax(card, candles) {
  RANGE_DAYS.forEach((days) => {
    const el = card.querySelector(`.range-max[data-days="${days}"]`);
    if (!el) return;
    const value = rangeMaxReturn(candles, days);
    if (value === null) { el.textContent = '--'; el.style.color = ''; return; }
    el.textContent = `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
    el.style.color = value > 0 ? 'var(--up-color)'
      : value < 0 ? 'var(--down-color)' : 'var(--text-secondary)';
  });
}

/* 卡片渲染后异步补算，K线按 10 分钟缓存，失败不打断其它卡片。 */
async function hydrateRangeMax(container, quotes) {
  const cards = Array.from((container || document).querySelectorAll('.stock-card'));
  if (!cards.length) return;
  const quoteMap = new Map((quotes || []).map((q) => [q.code, q]));
  let cursor = 0;
  const worker = async () => {
    while (cursor < cards.length) {
      const card = cards[cursor++];
      const code = card.dataset.stockCode;
      if (!code) continue;
      try {
        let entry = RANGE_CACHE.get(code);
        if (!entry || Date.now() - entry.at > RANGE_TTL) {
          const candles = await fetchDailyCandles(code, 30);
          entry = { at: Date.now(), candles };
          RANGE_CACHE.set(code, entry);
        }
        if (!entry.candles.length) continue;
        fillRangeMax(card, withLiveBar(entry.candles, quoteMap.get(code) || null));
      } catch (error) {
        /* 保留占位 -- */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, cards.length) }, worker));
}

// ===== 实时量比（开盘至今成交量 ÷ 昨日同期成交量） =====
const VOLUME_CACHE = new Map();
const VOLUME_TTL = 10 * 60 * 1000;

function shanghaiMinutes(date) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(date || new Date()).map((p) => [p.type, p.value]));
  return parseInt(parts.hour, 10) * 60 + parseInt(parts.minute, 10);
}

/* 取与当前时刻可比的分时截止分钟：午休按 11:30，收盘后按 15:00，开盘前返回 null。 */
function volumeCutoff(date) {
  const minutes = shanghaiMinutes(date);
  if (minutes < 570) return null;
  if (minutes <= 690) return minutes;
  if (minutes < 780) return 690;
  return Math.min(minutes, 900);
}

function cumulativeVolume(lines, cutoff) {
  let volume = null;
  (lines || []).forEach((line) => {
    const parts = String(line).split(' ');
    if (parts.length < 3) return;
    const hm = parts[0];
    const minute = parseInt(hm.slice(0, 2), 10) * 60 + parseInt(hm.slice(2, 4), 10);
    if (minute > cutoff) return;
    const value = parseFloat(parts[2]);
    if (Number.isFinite(value)) volume = value;
  });
  return volume;
}

/* 腾讯近 5 个交易日分时（每行：时间 价格 累计成交量(手) 累计成交额），失败切换域名重试。 */
async function fetchDayMinutes(tcode) {
  const hosts = ['https://ifzq.gtimg.cn', 'https://web.ifzq.gtimg.cn'];
  let lastError = null;
  for (const host of hosts) {
    try {
      const response = await fetch(host + '/appstock/app/day/query?code=' + tcode,
        { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const text = await response.text();
      if (text.indexOf('waf.tencent.com') >= 0 || text.trim().charAt(0) !== '{') throw new Error('被WAF拦截');
      const json = JSON.parse(text);
      const days = (json.data && json.data[tcode] && json.data[tcode].data) || [];
      if (!days.length) throw new Error('无分时数据');
      return days;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('分时获取失败');
}

function fillVolumeRatio(card, ratio) {
  const el = card.querySelector('.volume-ratio');
  if (!el) return;
  if (!Number.isFinite(ratio)) { el.textContent = '--'; el.style.color = ''; return; }
  el.textContent = ratio.toFixed(2);
  el.style.color = ratio >= 1 ? 'var(--up-color)' : 'var(--down-color)';
}

/* 卡片渲染后异步补算，分时按 10 分钟缓存；开盘前不计算。 */
async function hydrateVolumeRatio(container, quotes) {
  const cards = Array.from((container || document).querySelectorAll('.stock-card'));
  if (!cards.length) return;
  const cutoff = volumeCutoff(new Date());
  if (cutoff === null) {
    cards.forEach((card) => fillVolumeRatio(card, null));
    return;
  }
  const quoteMap = new Map((quotes || []).map((q) => [q.code, q]));
  const todayKey = shanghaiDay().replace(/-/g, '');
  let cursor = 0;
  const worker = async () => {
    while (cursor < cards.length) {
      const card = cards[cursor++];
      const code = card.dataset.stockCode;
      const quote = quoteMap.get(code);
      if (!code || !quote || quote.error || !(quote.volume > 0)) continue;
      try {
        let entry = VOLUME_CACHE.get(code);
        if (!entry || Date.now() - entry.at > VOLUME_TTL) {
          const tcode = typeof stdToTencent === 'function' ? stdToTencent(code) : code;
          entry = { at: Date.now(), days: await fetchDayMinutes(tcode) };
          VOLUME_CACHE.set(code, entry);
        }
        const days = entry.days || [];
        const previous = days
          .filter((day) => day.date < todayKey)
          .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
        if (!previous) continue;
        const base = cumulativeVolume(previous.data, cutoff);
        if (!(base > 0)) continue;
        fillVolumeRatio(card, quote.volume / base);
      } catch (error) {
        /* 保留占位 -- */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, cards.length) }, worker));
}
