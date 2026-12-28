// 模組 1（三輪選秀・選股機）與 模組 2（個股深度體檢）視圖渲染
import {
  drawRevAndPriceChart,
  drawYoYChart,
  drawMoMAndPriceAvgChart,
  drawMarginsChart,
  drawFcfChart,
} from './charts.js';

function fmtSigned(v, suffix = '%') {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const sign = v > 0 ? '+' : '';
  const cls = v > 0 ? 'num-up' : v < 0 ? 'num-down' : '';
  return `<span class="mono ${cls}">${sign}${v.toFixed(1)}${suffix}</span>`;
}

function templateBadgesHtml(templates, isHeld) {
  const map = {
    S: '<span class="badge badge-S" title="穩定型 (HuodaLife1)">S 穩定</span>',
    L: '<span class="badge badge-L" title="長期強勢型 (HuodaLife2)">L 長強</span>',
    T: '<span class="badge badge-T" title="短期強勢型 (HuodaLife3)">T 短強</span>',
  };
  let out = templates.map(t => map[t]).join('');
  if (isHeld) out += '<span class="badge badge-hold">已持有</span>';
  return out || '<span class="badge badge-muted">觀察池</span>';
}

function smartBarsHtml(sm) {
  const items = [
    { lbl: '成長', v: sm.growth, color: '#f25757' },
    { lbl: '穩定', v: sm.stability, color: '#38bdf8' },
    { lbl: '動能', v: sm.momentum, color: '#f59e0b' },
    { lbl: '安全', v: sm.safety, color: '#a78bfa' },
  ];
  const tip = items.map(x => `${x.lbl} ${x.v}/4`).join(' · ');
  return `
    <div style="display:flex;align-items:center;gap:6px;" title="${tip}">
      <div class="smart-bars">
        ${items.map(x => `
          <div class="smart-bar-col">
            <div class="smart-bar-fill" style="height:${Math.round((x.v / 4) * 100)}%;background:${x.color};"></div>
          </div>
        `).join('')}
      </div>
      <span class="mono" style="font-size:11.5px;color:var(--text-secondary);">${sm.total.toFixed(1)}</span>
    </div>
  `;
}

// =========================================================================
// 模組 1：三輪選秀・選股機
// =========================================================================
export function renderScreenerView(container, state, actions) {
  const { stocks, filters, watchlist, portfolio, pairwisePool } = state;
  const heldSet = new Set(portfolio.map(p => p.id));

  // 統計各範本家數（先不套用次要條件，顯示池子大小）
  const countAll = stocks.length;
  const countS = stocks.filter(s => s.metrics.eligibleS).length;
  const countL = stocks.filter(s => s.metrics.eligibleL).length;
  const countT = stocks.filter(s => s.metrics.eligibleT).length;
  const countWatch = stocks.filter(s => watchlist.has(s.id)).length;

  // 套用第 1 輪篩選條件
  let filtered = stocks.filter(s => {
    const m = s.metrics;
    if (filters.template === 'S' && !m.eligibleS) return false;
    if (filters.template === 'L' && !m.eligibleL) return false;
    if (filters.template === 'T' && !m.eligibleT) return false;
    if (filters.template === 'WATCH' && !watchlist.has(s.id)) return false;

    if (filters.onlyLiquid && !m.passLiquidity) return false;
    if (filters.excludeTripleRed && m.tripleRedCard) return false;
    if (filters.onlyPeBelowGrowth && m.peExceedsGrowth) return false;
    if ((m.cum3Yoy ?? -999) < filters.minCum3Yoy) return false;

    if (filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = `${s.id} ${s.name} ${s.industry} ${s.archetypeTag}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // 排序
  const sortFns = {
    huodaScore: (a, b) => b.metrics.huodaScore - a.metrics.huodaScore,
    wf19_rank1: (a, b) => b.wf19_rank1 - a.wf19_rank1,
    cum3Yoy: (a, b) => (b.metrics.cum3Yoy ?? -999) - (a.metrics.cum3Yoy ?? -999),
    smartScore: (a, b) => b.metrics.smartScore.total - a.metrics.smartScore.total,
    peAsc: (a, b) => (a.metrics.peTTM ?? 999) - (b.metrics.peTTM ?? 999),
  };
  filtered.sort(sortFns[filters.sortBy] || sortFns.huodaScore);

  const highScoreCount = filtered.filter(s => s.metrics.huodaScore >= 85).length;
  const pageSize = 60;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const curPage = Math.min(Math.max(1, filters.page || 1), totalPages);
  const pageSlice = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);
  const meta = state.dataMeta || {};
  const backfillNote = meta.isIncrementalFullMarket
    ? (meta.remainingToBackfill > 0
      ? `全市場增量建庫 ${meta.backfillPct ?? 0}%（待補 ${meta.remainingToBackfill} 檔，雲端每小時自動續抓）`
      : `全市場 ${meta.universeTotal} 檔已完成增量建庫`)
    : `三範本：S穩定 ${countS} · L長強 ${countL} · T短強 ${countT}`;

  const holdingAlertCount = portfolio.filter(h => {
    const st = stocks.find(x => x.id === h.id);
    return st && st.metrics.sellAlerts.some(a => a.severity === 'hard');
  }).length;

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">第 1 輪篩選後候選家數</div>
        <div class="kpi-value num-cyan">${filtered.length} <span style="font-size:13px;color:var(--text-muted);font-weight:500;">/ ${countAll} 檔</span></div>
        <div class="kpi-sub">${backfillNote}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">85分以上高把握優選</div>
        <div class="kpi-value num-up">${highScoreCount} 檔</div>
        <div class="kpi-sub">「穩定型書面門檻 60，實際入選幾乎 90 以上」</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">兩兩比較候選池（第 2–3 輪）</div>
        <div class="kpi-value num-amber">${pairwisePool.size} 檔</div>
        <div class="kpi-sub">點右側按鈕加入，進入「爸爸兩兩比較」決出前 5 名</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">現有 5 檔持股警訊</div>
        <div class="kpi-value ${holdingAlertCount > 0 ? 'num-up' : 'num-down'}">${holdingAlertCount > 0 ? `${holdingAlertCount} 檔轉弱` : '全數穩健'}</div>
        <div class="kpi-sub">${holdingAlertCount > 0 ? '點擊「5檔等成本持股」啟動比較原則換股試算' : '還在心中前 5 名就續抱，無須頻繁換股'}</div>
      </div>
    </div>

    <div class="template-tabs" id="tpl-tabs">
      <button class="tpl-pill ${filters.template === 'ALL' ? 'active' : ''}" data-tpl="ALL">
        全市場候選 <span class="tpl-count">${countAll}</span>
      </button>
      <button class="tpl-pill ${filters.template === 'S' ? 'active' : ''}" data-tpl="S">
        <span class="badge badge-S">S</span> 穩定型 (HuodaLife1) <span class="tpl-count">${countS}</span>
      </button>
      <button class="tpl-pill ${filters.template === 'L' ? 'active' : ''}" data-tpl="L">
        <span class="badge badge-L">L</span> 長期強勢型 (HuodaLife2) <span class="tpl-count">${countL}</span>
      </button>
      <button class="tpl-pill ${filters.template === 'T' ? 'active' : ''}" data-tpl="T">
        <span class="badge badge-T">T</span> 短期強勢型 (HuodaLife3) <span class="tpl-count">${countT}</span>
      </button>
      <button class="tpl-pill ${filters.template === 'WATCH' ? 'active' : ''}" data-tpl="WATCH">
        ★ 自選名單 <span class="tpl-count">${countWatch}</span>
      </button>
      <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-sm" id="btn-open-score-guide" title="查看滿分100扣分細項、原話依據與智慧4維公式">ⓘ 評分與扣分說明</button>
        <button class="btn btn-amber btn-sm" id="btn-send-top-pairwise">送前 6 名進兩兩比較 →</button>
      </div>
    </div>

    <div class="filter-panel">
      <div class="filter-group">
        <label for="f-search">搜尋代號 / 名稱 / 產業</label>
        <input id="f-search" class="input" type="text" placeholder="如：3533、嘉澤、散熱、急單..." value="${escapeHtml(filters.search)}" />
      </div>

      <div class="filter-group">
        <label for="f-sort">排序依據（比較原則 / WF19）</label>
        <select id="f-sort" class="select">
          <option value="huodaScore" ${filters.sortBy === 'huodaScore' ? 'selected' : ''}>豁達扣分制總分（高→低）</option>
          <option value="wf19_rank1" ${filters.sortBy === 'wf19_rank1' ? 'selected' : ''}>WF19 第1名機率（高→低）</option>
          <option value="cum3Yoy" ${filters.sortBy === 'cum3Yoy' ? 'selected' : ''}>3個月累積營收年增（核心）</option>
          <option value="smartScore" ${filters.sortBy === 'smartScore' ? 'selected' : ''}>智慧選股 4 維總分</option>
          <option value="peAsc" ${filters.sortBy === 'peAsc' ? 'selected' : ''}>本益比 TTM（低→高）</option>
        </select>
      </div>

      <div class="filter-group">
        <label for="f-cum3">3M 累積年增門檻：<span class="mono num-amber">${filters.minCum3Yoy}%</span></label>
        <div class="range-wrap">
          <input id="f-cum3" type="range" min="-20" max="80" step="5" value="${filters.minCum3Yoy}" />
        </div>
      </div>

      <div class="filter-group" style="gap:2px;">
        <label class="check-row"><input type="checkbox" id="f-liquid" ${filters.onlyLiquid ? 'checked' : ''} /> 日均成交值 ≥ 1 億</label>
        <label class="check-row"><input type="checkbox" id="f-redcard" ${filters.excludeTripleRed ? 'checked' : ''} /> 排除「老＋高PE＋已大漲」</label>
        <label class="check-row"><input type="checkbox" id="f-peg" ${filters.onlyPeBelowGrowth ? 'checked' : ''} /> 僅看本益比 ≤ 成長率</label>
      </div>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>代號 / 名稱 / 範本</th>
            <th class="num">豁達分</th>
            <th>智慧 4 維</th>
            <th class="num">3M累積YoY</th>
            <th class="num">單月YoY / MoM</th>
            <th>月均價位階 / 6M漲幅</th>
            <th class="num">營益率 / PE</th>
            <th class="num">WF19 模型</th>
            <th>扣分 / 亮點摘要</th>
            <th style="text-align:right;">操作</th>
          </tr>
        </thead>
        <tbody>
          ${pageSlice.length === 0 ? `
            <tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-secondary);">沒有符合目前篩選條件的標的，可放寬滑桿或切換至「全市場候選」。</td></tr>
          ` : pageSlice.map(s => {
            const m = s.metrics;
            const scCls = m.huodaScore >= 85 ? 'score-hi' : m.huodaScore >= 65 ? 'score-mid' : 'score-lo';
            const inPairwise = pairwisePool.has(s.id);
            const isStar = watchlist.has(s.id);
            const topDeduction = m.deductions[0];
            const topHighlight = m.highlights[0];
            return `
              <tr class="${m.tripleRedCard ? 'row-redcard' : ''}" data-open-detail="${s.id}">
                <td>
                  <div class="stock-cell">
                    <div class="stock-cell-top">
                      <span class="stock-id">${s.id}</span>
                      <span class="stock-name">${s.name}</span>
                      <span class="mono" style="font-size:12px;color:var(--text-secondary);">${s.latestClose}</span>
                    </div>
                    <div class="stock-meta">
                      ${templateBadgesHtml(m.templates, heldSet.has(s.id))}
                      <span>${s.industry}</span>
                    </div>
                  </div>
                </td>
                <td class="num">
                  <span class="score-pill ${scCls}">${m.huodaScore}</span>
                </td>
                <td>${smartBarsHtml(m.smartScore)}</td>
                <td class="num">
                  <div style="font-weight:700;">${fmtSigned(m.cum3Yoy)}</div>
                  <div style="font-size:11px;color:var(--text-muted);">連增 ${m.consecYoyPos} 月${m.isNewHighAll ? ' · <span class="num-amber">創高</span>' : ''}</div>
                </td>
                <td class="num">
                  <div>${fmtSigned(m.yoy)}</div>
                  <div style="font-size:11.5px;">MoM ${fmtSigned(m.mom)}</div>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:5px;">
                    ${m.priceAvgCurvingDown
                      ? '<span class="badge badge-critical">月均價下彎</span>'
                      : m.aboveLast6MPriceAvg
                        ? '<span class="badge badge-ok">站上6M月均價</span>'
                        : '<span class="badge badge-muted">區間整理</span>'}
                  </div>
                  <div style="font-size:11.5px;margin-top:3px;">6M漲幅 ${fmtSigned(m.gain6M)}</div>
                </td>
                <td class="num">
                  <div class="mono">${m.latestOpm.toFixed(1)}% <span class="${m.opmDeclining2Q ? 'num-down' : m.opmRising ? 'num-up' : ''}">${m.opmDeclining2Q ? '↓↓' : m.opmRising ? '↑' : '→'}</span></div>
                  <div style="font-size:11.5px;color:${m.peExceedsGrowth ? 'var(--amber)' : 'var(--text-secondary)'};" class="mono">
                    PE ${m.peTTM ?? '—'}x <span style="color:var(--text-muted);">(限${m.fairPeCap}x)</span>
                  </div>
                </td>
                <td class="num">
                  <div class="mono" style="font-weight:700;">R1 ${(s.wf19_rank1 * 100).toFixed(0)}%</div>
                  <div class="mono" style="font-size:11px;color:var(--text-muted);">pE ${(s.wf19_pE * 100).toFixed(0)}%</div>
                </td>
                <td style="max-width:250px;">
                  ${topDeduction
                    ? `<div style="font-size:11.5px;color:${topDeduction.level === 'critical' ? 'var(--up-text)' : 'var(--amber-text)'};">⚠ ${topDeduction.text.slice(0, 34)}${topDeduction.text.length > 34 ? '…' : ''}</div>`
                    : `<div style="font-size:11.5px;color:var(--accent-text);">✓ ${topHighlight ? topHighlight.slice(0, 34) : '結構乾淨無重大扣分'}</div>`}
                  <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                    成交值 ${(s.avgTurnoverM / 100).toFixed(1)}億 · 扣分項 ${m.deductions.length}
                  </div>
                </td>
                <td style="text-align:right;white-space:nowrap;" data-stop-row="1">
                  <button class="btn btn-xs ${inPairwise ? 'btn-amber' : ''}" data-toggle-pairwise="${s.id}" title="加入兩兩比較競技場">${inPairwise ? '✓ 已入比較' : '+ 比較'}</button>
                  <button class="btn btn-xs" data-toggle-watch="${s.id}" title="加入自選名單">${isStar ? '★' : '☆'}</button>
                  <button class="btn btn-xs btn-primary" data-go-detail="${s.id}">體檢</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
    ${totalPages > 1 ? `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;flex-wrap:wrap;">
        <span class="muted">顯示第 ${(curPage - 1) * pageSize + 1}–${Math.min(curPage * pageSize, filtered.length)} 筆，共 ${filtered.length} 檔（每頁 ${pageSize} 筆，支援全市場 ~1,950 檔流暢瀏覽）</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <button class="btn btn-sm" id="btn-page-prev" ${curPage <= 1 ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>◀ 上一頁</button>
          <span class="mono" style="font-size:12.5px;font-weight:700;">第 ${curPage} / ${totalPages} 頁</span>
          <button class="btn btn-sm" id="btn-page-next" ${curPage >= totalPages ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''}>下一頁 ▶</button>
        </div>
      </div>
    ` : ''}
  `;

  // 綁定事件
  container.querySelectorAll('[data-tpl]').forEach(btn => {
    btn.addEventListener('click', () => actions.updateFilter({ template: btn.dataset.tpl }));
  });
  container.querySelector('#f-search').addEventListener('input', e => actions.updateFilter({ search: e.target.value }));
  container.querySelector('#f-sort').addEventListener('change', e => actions.updateFilter({ sortBy: e.target.value }));
  container.querySelector('#f-cum3').addEventListener('input', e => actions.updateFilter({ minCum3Yoy: Number(e.target.value) }));
  container.querySelector('#f-liquid').addEventListener('change', e => actions.updateFilter({ onlyLiquid: e.target.checked }));
  container.querySelector('#f-redcard').addEventListener('change', e => actions.updateFilter({ excludeTripleRed: e.target.checked }));
  container.querySelector('#f-peg').addEventListener('change', e => actions.updateFilter({ onlyPeBelowGrowth: e.target.checked }));

  container.querySelector('#btn-open-score-guide').addEventListener('click', () => actions.openScoreModal());
  container.querySelector('#btn-send-top-pairwise').addEventListener('click', () => {
    const topIds = filtered.slice(0, 6).map(s => s.id);
    if (topIds.length < 2) {
      actions.toast('至少需要 2 檔候選股才能進入兩兩比較');
      return;
    }
    actions.setPairwisePool(topIds);
    actions.switchTab('pairwise');
  });

  container.querySelectorAll('tr[data-open-detail]').forEach(tr => {
    tr.addEventListener('click', e => {
      if (e.target.closest('[data-stop-row]')) return;
      actions.openDetail(tr.dataset.openDetail);
    });
  });

  container.querySelectorAll('[data-go-detail]').forEach(btn => {
    btn.addEventListener('click', () => actions.openDetail(btn.dataset.goDetail));
  });
  container.querySelectorAll('[data-toggle-pairwise]').forEach(btn => {
    btn.addEventListener('click', () => actions.togglePairwise(btn.dataset.togglePairwise));
  });
  container.querySelectorAll('[data-toggle-watch]').forEach(btn => {
    btn.addEventListener('click', () => actions.toggleWatch(btn.dataset.toggleWatch));
  });
  container.querySelector('#btn-page-prev')?.addEventListener('click', () => {
    if (curPage > 1) {
      actions.updateFilter({ page: curPage - 1 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
  container.querySelector('#btn-page-next')?.addEventListener('click', () => {
    if (curPage < totalPages) {
      actions.updateFilter({ page: curPage + 1 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
}

// =========================================================================
// 模組 2：個股深度體檢（嚴格遵循 5 大評比順序）
// =========================================================================
export function renderDetailView(container, state, actions) {
  const { stocks, selectedStockId, watchlist, portfolio, pairwisePool } = state;
  const stock = stocks.find(s => s.id === selectedStockId) || stocks[0];
  if (!stock) return;
  const m = stock.metrics;
  const held = portfolio.some(p => p.id === stock.id);
  const isStar = watchlist.has(stock.id);
  const inPairwise = pairwisePool.has(stock.id);

  const gainLimit = m.eligibleS && !m.eligibleL ? 50 : 100;
  const gainBarPct = Math.min(100, Math.max(4, Math.round((Math.max(0, m.gain6M) / (gainLimit * 1.4)) * 100)));
  const gainOver = m.gain6M > gainLimit;

  const peVal = m.peTTM ?? 0;
  const peMaxBar = Math.max(50, peVal * 1.2, m.fairPeCap * 1.2);
  const peBarPct = Math.min(100, Math.round((peVal / peMaxBar) * 100));
  const capBarPct = Math.min(100, Math.round((m.fairPeCap / peMaxBar) * 100));

  container.innerHTML = `
    <div class="detail-hero">
      <div class="detail-hero-left">
        <div class="detail-title-row">
          <select id="detail-stock-picker" class="select" style="font-weight:700;">
            ${stocks.map(s => `<option value="${s.id}" ${s.id === stock.id ? 'selected' : ''}>${s.id} ${s.name} (${s.metrics.huodaScore}分)</option>`).join('')}
          </select>
          <span class="detail-code">${stock.id}</span>
          <span class="detail-name">${stock.name}</span>
          <span class="detail-price">${stock.latestClose} <span style="font-size:12px;color:var(--text-muted);font-weight:500;">元</span></span>
          ${templateBadgesHtml(m.templates, held)}
          ${m.tripleRedCard ? '<span class="badge badge-critical">🚫 老＋高PE＋已大漲 不買</span>' : ''}
        </div>
        <div class="muted">${stock.market} · ${stock.industry} · 標籤：${stock.archetypeTag} · 日均成交值 <strong class="mono">${(stock.avgTurnoverM / 100).toFixed(2)} 億</strong></div>
        <div style="font-size:12.5px;color:var(--text-primary);margin-top:2px;">備註脈絡：${stock.note}</div>
      </div>

      <div class="detail-hero-right">
        <div class="score-ring" style="border-color:${m.huodaScore >= 85 ? 'var(--up)' : m.huodaScore >= 65 ? 'var(--amber)' : 'var(--text-muted)'}">
          <span class="score-ring-val">${m.huodaScore}</span>
          <span class="score-ring-lbl">豁達評分</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm ${inPairwise ? 'btn-amber' : ''}" id="dt-toggle-pair">${inPairwise ? '✓ 已在比較池' : '+ 加入兩兩比較'}</button>
            <button class="btn btn-sm" id="dt-toggle-watch">${isStar ? '★ 已自選' : '☆ 加入自選'}</button>
          </div>
          <button class="btn btn-sm btn-primary" id="dt-try-switch">以此股啟動換股試算 →</button>
        </div>
      </div>
    </div>

    <!-- 扣分制診斷摘要（缺點是扣分，不是刪除） -->
    <div class="diag-grid">
      <div class="card">
        <div class="card-header">
          <div class="card-title">✓ 系統加分亮點（看得出脈絡）</div>
          <span class="badge badge-ok">${m.highlights.length} 項</span>
        </div>
        <ul class="diag-list">
          ${m.highlights.length ? m.highlights.map(h => `<li class="diag-item ok"><span>${h}</span></li>`).join('')
            : '<li class="diag-item info"><span>目前無突出加分項，屬中性觀察標的。</span></li>'}
        </ul>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">⚠ 扣分與紀律警訊明細（缺點是扣分，不是刪除）</div>
          <span class="badge ${m.deductions.some(d => d.level === 'critical') ? 'badge-critical' : 'badge-warn'}">${m.deductions.length} 項扣分</span>
        </div>
        <ul class="diag-list">
          ${m.deductions.length ? m.deductions.map(d => `
            <li class="diag-item ${d.level}">
              <span><strong>[${d.category}]</strong> ${d.text}</span>
              <span class="mono" style="font-weight:800;white-space:nowrap;">${d.points}</span>
            </li>
          `).join('') : '<li class="diag-item ok"><span>零扣分！營收、月均價、獲利、估值與流動性均達標準。</span></li>'}
        </ul>
      </div>
    </div>

    <!-- 順位 1：三張營收圖（含月均價線） -->
    <section class="priority-section">
      <div class="priority-header">
        <span class="priority-num">順位 1 · 最重要</span>
        <span class="priority-title">三張營收圖（含月均價線）</span>
        <span class="priority-sub">「營收趨勢是系統主軸；月均價＝每個月平均價，不是日K均線」</span>
      </div>
      <div class="charts-3-grid">
        <div class="chart-card">
          <div class="chart-card-head">
            <span class="chart-card-title">圖 1：48M 單月營收 ＋ 3M/12M均 ＋ 月均價線</span>
            <div class="legend-row">
              <span><i class="legend-dot" style="background:rgba(56,189,248,0.5)"></i>營收</span>
              <span><i class="legend-dot" style="background:#f59e0b"></i>3M均</span>
              <span><i class="legend-dot" style="background:#a78bfa"></i>12M均</span>
              <span><i class="legend-dot" style="background:#38bdf8"></i>月均價</span>
            </div>
          </div>
          <div class="chart-box"><canvas id="chart-rev-price"></canvas></div>
          <div class="mini-stat-grid">
            <div class="mini-stat"><div class="mini-stat-lbl">最新月營收</div><div class="mini-stat-val">${m.latestRev.toLocaleString()}M</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">距歷史高</div><div class="mini-stat-val ${m.isNewHighAll ? 'num-amber' : ''}">${m.isNewHighAll ? '創48M高' : m.distFromHighPct + '%'}</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">急單檢核</div><div class="mini-stat-val ${m.isSingleMonthSpike ? 'num-up' : 'num-cyan'}">${m.isSingleMonthSpike ? '⚠ 突兀' : '✓ 延續'}</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">1-2月處理</div><div class="mini-stat-val" style="font-size:12px;">合併累積</div></div>
          </div>
        </div>

        <div class="chart-card">
          <div class="chart-card-head">
            <span class="chart-card-title">圖 2：單月 YoY ＋ 3M 累積 YoY（核心）＋ 12M 累積</span>
            <div class="legend-row">
              <span><i class="legend-dot" style="background:#f25757"></i>單月YoY</span>
              <span><i class="legend-dot" style="background:#f59e0b"></i>3M累積</span>
              <span><i class="legend-dot" style="background:#a78bfa"></i>12M累積</span>
            </div>
          </div>
          <div class="chart-box"><canvas id="chart-yoy"></canvas></div>
          <div class="mini-stat-grid">
            <div class="mini-stat"><div class="mini-stat-lbl">3M累積YoY</div><div class="mini-stat-val">${fmtSigned(m.cum3Yoy)}</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">單月YoY</div><div class="mini-stat-val">${fmtSigned(m.yoy)}</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">連續加速</div><div class="mini-stat-val num-amber">${m.consecCum3Up} 個月</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">趨勢年齡</div><div class="mini-stat-val">${m.consecYoyPos} 個月</div></div>
          </div>
        </div>

        <div class="chart-card">
          <div class="chart-card-head">
            <span class="chart-card-title">圖 3：營收月增 (MoM) ＋ 月均價近 6 個月位階</span>
            <div class="legend-row">
              <span><i class="legend-dot" style="background:#f25757"></i>月增+</span>
              <span><i class="legend-dot" style="background:#22c55e"></i>月減-</span>
              <span><i class="legend-dot" style="background:#38bdf8"></i>月均價</span>
            </div>
          </div>
          <div class="chart-box"><canvas id="chart-mom-price"></canvas></div>
          <div class="mini-stat-grid">
            <div class="mini-stat"><div class="mini-stat-lbl">最新月增</div><div class="mini-stat-val">${fmtSigned(m.mom)}</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">連續月增</div><div class="mini-stat-val">${m.consecMomPos} 個月</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">站上6M月均價</div><div class="mini-stat-val ${m.aboveLast6MPriceAvg ? 'num-up' : 'num-down'}">${m.aboveLast6MPriceAvg ? '是 ✓' : '否'}</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">月均價方向</div><div class="mini-stat-val ${m.priceAvgCurvingDown ? 'num-down' : 'num-up'}">${m.priceAvgCurvingDown ? '下彎 ⚠' : '多頭 ↑'}</div></div>
          </div>
        </div>
      </div>
    </section>

    <!-- 順位 2：獲利指標（營益率最重要） -->
    <section class="priority-section">
      <div class="priority-header">
        <span class="priority-num">順位 2</span>
        <span class="priority-title">獲利指標（單季財報：最新 ${stock.quarterly[stock.quarterly.length - 1].quarter}，嚴守法定公布日）</span>
        <span class="priority-sub">「獲利指標中營益率最重要；營收起來但獲利沒跟上扣分最多」</span>
      </div>
      <div class="charts-2-grid">
        <div class="chart-card">
          <div class="chart-card-head">
            <span class="chart-card-title">近 12 季獲利三率走勢（營益率粗線強調）</span>
            <div class="legend-row">
              <span><i class="legend-dot" style="background:#38bdf8"></i>毛利率</span>
              <span><i class="legend-dot" style="background:#f59e0b"></i>營益率</span>
              <span><i class="legend-dot" style="background:#a78bfa"></i>淨利率</span>
            </div>
          </div>
          <div class="chart-box"><canvas id="chart-margins"></canvas></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">單季財報與財務體質明細（近 6 季）</div>
            <span class="badge ${m.opmDeclining2Q ? 'badge-critical' : 'badge-ok'}">${m.opmDeclining2Q ? '營益率連季下滑' : '營益率穩健向上'}</span>
          </div>
          <div style="overflow-x:auto;">
            <table class="data-table" style="font-size:12px;">
              <thead>
                <tr>
                  <th>季度</th><th class="num">毛利率</th><th class="num">營益率★</th><th class="num">淨利率</th><th class="num">EPS</th><th class="num">ROE</th><th class="num">負債比</th><th class="num">CCC天數</th>
                </tr>
              </thead>
              <tbody>
                ${stock.quarterly.slice(-6).reverse().map(q => `
                  <tr>
                    <td class="mono">${q.quarter}</td>
                    <td class="num mono">${q.gpm.toFixed(1)}%</td>
                    <td class="num mono" style="font-weight:800;color:var(--amber);">${q.opm.toFixed(1)}%</td>
                    <td class="num mono">${q.npm.toFixed(1)}%</td>
                    <td class="num mono">${q.eps.toFixed(2)}</td>
                    <td class="num mono">${q.roe.toFixed(1)}%</td>
                    <td class="num mono">${q.debtRatio.toFixed(1)}%</td>
                    <td class="num mono">${q.cccDays}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- 順位 3 & 4：近 6 月股價漲幅 + 本益比對比成長率 -->
    <section class="priority-section">
      <div class="priority-header">
        <span class="priority-num">順位 3 & 4</span>
        <span class="priority-title">近 6 月股價漲幅 ＆ 本益比對比成長率</span>
        <span class="priority-sub">「本益比只拿來跟成長率相比：成長 20% 給 20 倍、40%+ 給 40 倍；貴的黃金比便宜的石頭好」</span>
      </div>
      <div class="charts-2-grid">
        <div class="card gauge-card">
          <div class="card-header" style="margin-bottom:0;">
            <div class="card-title">順位 3：近 6 月股價漲幅與流動性檢核</div>
            <span class="badge ${gainOver ? 'badge-warn' : 'badge-ok'}">${gainOver ? `超過 ${gainLimit}% 扣分` : `低於 ${gainLimit}% 安全`}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span style="font-size:26px;font-weight:800;" class="mono ${m.gain6M >= 0 ? 'num-up' : 'num-down'}">${m.gain6M > 0 ? '+' : ''}${m.gain6M}%</span>
            <span class="muted">扣分紅線：穩定型 50% / 強勢型 100%</span>
          </div>
          <div class="gauge-bar-track">
            <div class="gauge-bar-fill" style="width:${gainBarPct}%;background:${gainOver ? 'var(--amber)' : 'var(--accent)'};"></div>
          </div>
          <div class="mini-stat-grid" style="grid-template-columns:repeat(3,1fr);">
            <div class="mini-stat"><div class="mini-stat-lbl">近6月最高月均價</div><div class="mini-stat-val">${m.maxPriceAvg6M} 元</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">日均成交值</div><div class="mini-stat-val ${m.passLiquidity ? 'num-cyan' : 'num-up'}">${(stock.avgTurnoverM / 100).toFixed(2)} 億</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">月均價 3M 斜率</div><div class="mini-stat-val">${fmtSigned(m.priceAvgSlope3M)}</div></div>
          </div>
        </div>

        <div class="card gauge-card">
          <div class="card-header" style="margin-bottom:0;">
            <div class="card-title">順位 4：本益比 (PE) 對比成長率上限</div>
            <span class="badge ${m.peExceedsGrowth ? 'badge-warn' : 'badge-ok'}">${m.peExceedsGrowth ? 'PE 高於成長率扣分' : 'PE 具成長性價比'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span style="font-size:26px;font-weight:800;" class="mono">${m.peTTM ?? '—'}x <span style="font-size:13px;color:var(--text-secondary);">TTM</span></span>
            <span class="muted">參考合理上限：<strong class="mono num-amber">${m.fairPeCap}x</strong>（依 3M 累積年增）</span>
          </div>
          <div class="gauge-bar-track">
            <div class="gauge-bar-fill" style="width:${peBarPct}%;background:${m.peExceedsGrowth ? 'var(--up)' : 'var(--down)'};"></div>
            <div style="position:absolute;top:0;bottom:0;left:${capBarPct}%;width:2px;background:#fbbf24;" title="成長率對比合理上限"></div>
          </div>
          <div class="mini-stat-grid" style="grid-template-columns:repeat(3,1fr);">
            <div class="mini-stat"><div class="mini-stat-lbl">近4季 EPS</div><div class="mini-stat-val">${m.epsTTM} 元</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">近1季年化 PE</div><div class="mini-stat-val">${m.peAnnualized ?? '—'}x</div></div>
            <div class="mini-stat"><div class="mini-stat-lbl">WF19 第1名機率</div><div class="mini-stat-val num-up">${(stock.wf19_rank1 * 100).toFixed(1)}%</div></div>
          </div>
        </div>
      </div>
    </section>

    <!-- 順位 5：現金流量與年表 -->
    <section class="priority-section">
      <div class="priority-header">
        <span class="priority-num">順位 5</span>
        <span class="priority-title">現金流量同步性 ＆ 近 5 年年度指標</span>
        <span class="priority-sub">「自由現金流與淨利同步最理想」</span>
      </div>
      <div class="charts-2-grid">
        <div class="chart-card">
          <div class="chart-card-head">
            <span class="chart-card-title">近 8 季 稅後淨利 vs 自由現金流 (百萬)</span>
            <div class="legend-row">
              <span><i class="legend-dot" style="background:#60a5fa"></i>稅後淨利</span>
              <span><i class="legend-dot" style="background:#34d399"></i>自由現金流</span>
              <span class="badge ${m.fcfSyncRatio >= 0.75 ? 'badge-ok' : 'badge-warn'}">近4季同步比 ${Math.round(m.fcfSyncRatio * 100)}%</span>
            </div>
          </div>
          <div class="chart-box"><canvas id="chart-fcf"></canvas></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">近 5 年年表（EPS / 股利 / 配息率 / 殖利率）</div>
          </div>
          <table class="data-table" style="font-size:12.5px;">
            <thead>
              <tr><th>年度</th><th class="num">EPS</th><th class="num">股利</th><th class="num">配息率</th><th class="num">殖利率</th><th class="num">保留盈餘報酬</th></tr>
            </thead>
            <tbody>
              ${[...stock.annual].reverse().map(a => `
                <tr>
                  <td class="mono">${a.year}</td>
                  <td class="num mono" style="font-weight:700;">${a.eps.toFixed(2)}</td>
                  <td class="num mono">${a.dividend.toFixed(2)}</td>
                  <td class="num mono">${a.payoutRatio}%</td>
                  <td class="num mono">${a.yieldPct.toFixed(1)}%</td>
                  <td class="num mono">${a.retainedRoe.toFixed(1)}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;

  // 繪製 5 張互動 Canvas 圖表
  requestAnimationFrame(() => {
    const c1 = container.querySelector('#chart-rev-price');
    const c2 = container.querySelector('#chart-yoy');
    const c3 = container.querySelector('#chart-mom-price');
    const c4 = container.querySelector('#chart-margins');
    const c5 = container.querySelector('#chart-fcf');
    if (c1) drawRevAndPriceChart(c1, stock, { height: 225 });
    if (c2) drawYoYChart(c2, stock, { height: 225 });
    if (c3) drawMoMAndPriceAvgChart(c3, stock, { height: 225 });
    if (c4) drawMarginsChart(c4, stock, { height: 215 });
    if (c5) drawFcfChart(c5, stock, { height: 205 });
  });

  // 綁定互動事件
  container.querySelector('#detail-stock-picker').addEventListener('change', e => {
    actions.openDetail(e.target.value);
  });
  container.querySelector('#dt-toggle-pair').addEventListener('click', () => {
    actions.togglePairwise(stock.id);
  });
  container.querySelector('#dt-toggle-watch').addEventListener('click', () => {
    actions.toggleWatch(stock.id);
  });
  container.querySelector('#dt-try-switch').addEventListener('click', () => {
    actions.startSwitchWithBuy(stock.id);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
