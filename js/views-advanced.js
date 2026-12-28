// 模組 3（兩兩比較競技場）、模組 4（5檔等成本持股與換股試算）、模組 5（系統紀律與資料中心）
import {
  drawRevAndPriceChart,
  drawYoYChart,
  drawHistoricalReturnsChart,
} from './charts.js';
import { calculateEqualCostSwitch } from './engine.js';
import { HISTORICAL_RETURNS } from './data.js';

function fmtSigned(v, suffix = '%') {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const sign = v > 0 ? '+' : '';
  const cls = v > 0 ? 'num-up' : v < 0 ? 'num-down' : '';
  return `<span class="mono ${cls}">${sign}${v.toFixed(1)}${suffix}</span>`;
}

function fmtMoney(v) {
  return Math.round(v).toLocaleString('zh-TW');
}

// =========================================================================
// 模組 3：兩兩比較競技場（第 2–3 輪比較原則 / 爸爸看圖兩兩比較）
// =========================================================================
export function renderPairwiseView(container, state, actions) {
  const { stocks, pairwisePool, pairwiseVotes, pairwiseBlind, currentPair } = state;
  const poolStocks = stocks.filter(s => pairwisePool.has(s.id));

  // 計算 Elo 排名分數
  const elo = new Map();
  const stats = new Map();
  poolStocks.forEach(s => {
    elo.set(s.id, 1500);
    stats.set(s.id, { wins: 0, losses: 0, ties: 0 });
  });

  pairwiseVotes.forEach(v => {
    if (!elo.has(v.left) || !elo.has(v.right)) return;
    const ra = elo.get(v.left);
    const rb = elo.get(v.right);
    const ea = 1 / (1 + Math.pow(10, (rb - ra) / 400));
    const eb = 1 - ea;
    const K = 32;
    const sa = v.winner === v.left ? 1 : v.winner === 'TIE' ? 0.5 : 0;
    const sb = 1 - sa;
    elo.set(v.left, Math.round(ra + K * (sa - ea)));
    elo.set(v.right, Math.round(rb + K * (sb - eb)));

    if (v.winner === v.left) {
      stats.get(v.left).wins++;
      stats.get(v.right).losses++;
    } else if (v.winner === v.right) {
      stats.get(v.right).wins++;
      stats.get(v.left).losses++;
    } else {
      stats.get(v.left).ties++;
      stats.get(v.right).ties++;
    }
  });

  const ranked = [...poolStocks].sort((a, b) => {
    const diff = (elo.get(b.id) || 1500) - (elo.get(a.id) || 1500);
    return diff !== 0 ? diff : b.metrics.huodaScore - a.metrics.huodaScore;
  });

  const leftStock = currentPair ? stocks.find(s => s.id === currentPair[0]) : null;
  const rightStock = currentPair ? stocks.find(s => s.id === currentPair[1]) : null;

  container.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header" style="margin-bottom:8px;">
        <div>
          <div class="card-title">⚔ 兩兩比較競技場（比較原則 / 爸爸看圖模型 huoda/dad_pairwise）</div>
          <p class="muted">不看新聞、籌碼與未來預估，只看「三張營收與月均價圖＋核心指標」兩兩對決，快速排定心中前 5 名。</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <label class="toggle-switch" title="隱藏股名與代號，純看圖表脈絡避免錨定偏誤">
            <input type="checkbox" id="toggle-blind-mode" ${pairwiseBlind ? 'checked' : ''} />
            <span class="toggle-track"></span>
            <span>純看圖盲測模式</span>
          </label>
          <button class="btn btn-sm" id="btn-next-pair">換一組對決</button>
          <button class="btn btn-sm" id="btn-export-pairwise">匯出 dad_pairwise JSON</button>
          <button class="btn btn-sm btn-danger" id="btn-reset-votes">清除作答</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary);">
        <span>目前候選池（${poolStocks.length} 檔）：</span>
        ${poolStocks.map(s => `
          <span class="badge badge-muted" style="gap:6px;">
            ${s.id} ${s.name}
            <button data-rm-pair="${s.id}" style="background:none;border:none;color:#94a3b8;cursor:pointer;padding:0;font-size:11px;" title="移出候選池">✕</button>
          </span>
        `).join('')}
        <select id="add-pair-select" class="select" style="padding:3px 8px;font-size:12px;">
          <option value="">＋ 加入其他候選股...</option>
          ${stocks.filter(s => !pairwisePool.has(s.id)).map(s => `<option value="${s.id}">${s.id} ${s.name} (${s.metrics.huodaScore}分)</option>`).join('')}
        </select>
      </div>
    </div>

    ${(!leftStock || !rightStock) ? `
      <div class="card" style="text-align:center;padding:40px;">
        <p style="font-size:15px;">候選池至少需要 2 檔股票才能開始兩兩比較。</p>
        <button class="btn btn-primary" id="btn-load-top6">載入系統前 6 高分候選</button>
      </div>
    ` : `
      <div class="arena-grid">
        ${renderArenaSide(leftStock, 'A', pairwiseBlind, 'left')}
        ${renderArenaSide(rightStock, 'B', pairwiseBlind, 'right')}
      </div>

      <div class="arena-vote-bar">
        <button class="btn btn-primary" id="vote-left" style="min-width:210px;padding:11px 18px;">
          <span class="kbd">←</span> 選左邊（${pairwiseBlind ? '候選 A' : leftStock.id + ' ' + leftStock.name}）較強
        </button>
        <button class="btn" id="vote-tie" style="padding:11px 16px;">
          <span class="kbd">↓</span> 難分高下（平手）
        </button>
        <button class="btn btn-amber" id="vote-right" style="min-width:210px;padding:11px 18px;">
          選右邊（${pairwiseBlind ? '候選 B' : rightStock.id + ' ' + rightStock.name}）較強 <span class="kbd">→</span>
        </button>
      </div>
    `}

    <!-- 即時 Elo 排行榜 -->
    <div class="card">
      <div class="card-header">
        <div class="card-title">🏆 即時比較原則排行榜（已完成 ${pairwiseVotes.length} 次兩兩作答）</div>
        <span class="muted">前 5 名標示為建議持股席次（歷史實證：買進前 2 名佔 84–93%）</span>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>名次</th>
              <th>代號 / 名稱</th>
              <th class="num">Elo 評分</th>
              <th class="num">勝 / 敗 / 平</th>
              <th class="num">豁達系統分</th>
              <th class="num">3M累積YoY</th>
              <th class="num">營益率 / PE</th>
              <th style="text-align:right;">動作</th>
            </tr>
          </thead>
          <tbody>
            ${ranked.map((s, idx) => {
              const st = stats.get(s.id) || { wins: 0, losses: 0, ties: 0 };
              const m = s.metrics;
              return `
                <tr>
                  <td>
                    <span class="badge ${idx === 0 ? 'badge-L' : idx < 5 ? 'badge-S' : 'badge-muted'}">
                      #${idx + 1}${idx === 0 ? ' 首選' : idx < 5 ? ' 前5' : ''}
                    </span>
                  </td>
                  <td><strong class="stock-id">${s.id}</strong> <strong>${s.name}</strong> <span class="muted">${s.industry}</span></td>
                  <td class="num mono" style="font-weight:800;font-size:14px;color:var(--amber);">${elo.get(s.id)}</td>
                  <td class="num mono">${st.wins}勝 / ${st.losses}敗 / ${st.ties}平</td>
                  <td class="num mono">${m.huodaScore}</td>
                  <td class="num">${fmtSigned(m.cum3Yoy)}</td>
                  <td class="num mono">${m.latestOpm.toFixed(1)}% / ${m.peTTM ?? '—'}x</td>
                  <td style="text-align:right;">
                    <button class="btn btn-xs" data-pair-detail="${s.id}">體檢</button>
                    <button class="btn btn-xs btn-primary" data-pair-switch="${s.id}">換入持股</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // 繪製左右兩側圖表
  if (leftStock && rightStock) {
    requestAnimationFrame(() => {
      const l1 = container.querySelector('#arena-left-c1');
      const l2 = container.querySelector('#arena-left-c2');
      const r1 = container.querySelector('#arena-right-c1');
      const r2 = container.querySelector('#arena-right-c2');
      if (l1) drawRevAndPriceChart(l1, leftStock, { height: 185, months: 36 });
      if (l2) drawYoYChart(l2, leftStock, { height: 165, months: 24 });
      if (r1) drawRevAndPriceChart(r1, rightStock, { height: 185, months: 36 });
      if (r2) drawYoYChart(r2, rightStock, { height: 165, months: 24 });
    });

    container.querySelector('#vote-left').addEventListener('click', () => actions.submitPairwiseVote(leftStock.id));
    container.querySelector('#vote-tie').addEventListener('click', () => actions.submitPairwiseVote('TIE'));
    container.querySelector('#vote-right').addEventListener('click', () => actions.submitPairwiseVote(rightStock.id));
  }

  container.querySelector('#toggle-blind-mode')?.addEventListener('change', e => actions.setPairwiseBlind(e.target.checked));
  container.querySelector('#btn-next-pair')?.addEventListener('click', () => actions.pickNextPair());
  container.querySelector('#btn-reset-votes')?.addEventListener('click', () => actions.resetPairwiseVotes());
  container.querySelector('#btn-export-pairwise')?.addEventListener('click', () => actions.exportPairwiseJson());
  container.querySelector('#btn-load-top6')?.addEventListener('click', () => {
    const top6 = [...stocks].sort((a, b) => b.metrics.huodaScore - a.metrics.huodaScore).slice(0, 6).map(s => s.id);
    actions.setPairwisePool(top6);
  });

  container.querySelector('#add-pair-select')?.addEventListener('change', e => {
    if (e.target.value) actions.togglePairwise(e.target.value);
  });
  container.querySelectorAll('[data-rm-pair]').forEach(btn => {
    btn.addEventListener('click', () => actions.togglePairwise(btn.dataset.rmPair));
  });
  container.querySelectorAll('[data-pair-detail]').forEach(btn => {
    btn.addEventListener('click', () => actions.openDetail(btn.dataset.pairDetail));
  });
  container.querySelectorAll('[data-pair-switch]').forEach(btn => {
    btn.addEventListener('click', () => actions.startSwitchWithBuy(btn.dataset.pairSwitch));
  });
}

function renderArenaSide(stock, label, blind, side) {
  const m = stock.metrics;
  const title = blind ? `候選 ${label}（盲測中）` : `${stock.id} ${stock.name}`;
  const sub = blind ? `範本：${m.templates.join(' / ') || '觀察'} · 成交值 ${(stock.avgTurnoverM / 100).toFixed(1)}億`
    : `${stock.industry} · 現價 ${stock.latestClose} 元 · 豁達分 ${m.huodaScore}`;

  return `
    <div class="arena-card">
      <div class="card-header" style="margin-bottom:10px;">
        <div>
          <div class="card-title" style="font-size:17px;">
            <span class="badge ${side === 'left' ? 'badge-S' : 'badge-T'}">${label}</span>
            ${title}
          </div>
          <div class="muted">${sub}</div>
        </div>
        <div style="text-align:right;">
          <div class="mono" style="font-size:12px;">趨勢年齡 <strong>${m.consecYoyPos}月</strong> · 6M漲 ${fmtSigned(m.gain6M)}</div>
          <div class="mono" style="font-size:12px;">營益率 <strong>${m.latestOpm.toFixed(1)}%</strong> · PE <strong>${m.peTTM ?? '—'}x</strong></div>
        </div>
      </div>

      <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:4px;">36M 單月營收（柱）＋ 3M/12M均 ＋ 月均價線（青）</div>
      <div class="chart-box" style="margin-bottom:10px;"><canvas id="arena-${side}-c1"></canvas></div>

      <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:4px;">24M 單月YoY（紅/綠柱）＋ 3M累積YoY核心（琥珀線）</div>
      <div class="chart-box" style="margin-bottom:10px;"><canvas id="arena-${side}-c2"></canvas></div>

      <div class="mini-stat-grid">
        <div class="mini-stat"><div class="mini-stat-lbl">3M累積YoY</div><div class="mini-stat-val">${fmtSigned(m.cum3Yoy)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">單月MoM</div><div class="mini-stat-val">${fmtSigned(m.mom)}</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">FCF/淨利</div><div class="mini-stat-val">${Math.round(m.fcfSyncRatio * 100)}%</div></div>
        <div class="mini-stat"><div class="mini-stat-lbl">扣分項</div><div class="mini-stat-val ${m.deductions.length > 0 ? 'num-amber' : 'num-cyan'}">${m.deductions.length} 項</div></div>
      </div>
    </div>
  `;
}

// =========================================================================
// 模組 4：5 檔等成本持股與換股試算器
// =========================================================================
export function renderPortfolioView(container, state, actions) {
  const { stocks, portfolio, switchDraft, simulateBear } = state;
  const stocksMap = new Map(stocks.map(s => [s.id, s]));
  const heldSet = new Set(portfolio.map(p => p.id));

  let totalCost = 0;
  let totalMV = 0;
  const enriched = portfolio.map(h => {
    const s = stocksMap.get(h.id);
    const price = s ? s.latestClose : h.buyPrice;
    const cost = Math.round(h.shares * h.buyPrice);
    const mv = Math.round(h.shares * price);
    const pnl = mv - cost;
    const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
    totalCost += cost;
    totalMV += mv;
    return { ...h, stock: s, price, cost, mv, pnl, pnlPct };
  });

  const totalPnl = totalMV - totalCost;
  const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;

  // 預設要賣出的持股（優先選有 hard 警訊的）
  const defaultSell =
    (switchDraft.sellId && heldSet.has(switchDraft.sellId) && switchDraft.sellId) ||
    enriched.find(e => e.stock?.metrics.sellAlerts.some(a => a.severity === 'hard'))?.id ||
    enriched[enriched.length - 1]?.id;

  const nonHeldSorted = stocks
    .filter(s => !heldSet.has(s.id) && s.metrics.passLiquidity && !s.metrics.tripleRedCard)
    .sort((a, b) => b.metrics.huodaScore - a.metrics.huodaScore);

  const defaultBuy =
    (switchDraft.buyId && !heldSet.has(switchDraft.buyId) && switchDraft.buyId) ||
    nonHeldSorted[0]?.id;

  const sim = defaultSell && defaultBuy
    ? calculateEqualCostSwitch(portfolio, stocksMap, defaultSell, defaultBuy, switchDraft.extraCash || 0)
    : null;

  container.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">總投入成本（5 檔成本等權）</div>
        <div class="kpi-value mono">\$${fmtMoney(totalCost)}</div>
        <div class="kpi-sub">單檔平均成本 \$${fmtMoney(totalCost / Math.max(1, portfolio.length))}（不依市值再平衡）</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">目前總市值（100% 持股）</div>
        <div class="kpi-value mono num-cyan">\$${fmtMoney(totalMV)}</div>
        <div class="kpi-sub">${simulateBear ? '⚠ 大盤月線 MACD 轉負模擬中：建議整批轉現金' : '大盤月線 MACD 為正：維持 100% 持股'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">未實現損益（讓飆股奔跑）</div>
        <div class="kpi-value mono ${totalPnl >= 0 ? 'num-up' : 'num-down'}">${totalPnl >= 0 ? '+' : ''}\$${fmtMoney(totalPnl)}</div>
        <div class="kpi-sub">報酬率 ${fmtSigned(totalPnlPct)} · 錯了快換、對了抱著</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">持股紀律提醒</div>
        <div class="kpi-value" style="font-size:16px;padding-top:4px;">沒有停損，換股就是停損</div>
        <div class="kpi-sub">還在心中前 5 名就續抱，有明顯更強的才換</div>
      </div>
    </div>

    <div class="portfolio-layout">
      <!-- 左側：5 檔持股健康掃描 -->
      <div>
        <div class="card-header">
          <div class="card-title">📋 現有 5 檔持股與賣出警訊自動掃描</div>
          <button class="btn btn-xs" id="btn-reset-portfolio">還原預設 5 檔示範持股</button>
        </div>

        ${enriched.map(h => {
          const s = h.stock;
          const m = s?.metrics;
          const alerts = m?.sellAlerts || [];
          const hasHard = alerts.some(a => a.severity === 'hard');
          const costWeight = totalCost > 0 ? ((h.cost / totalCost) * 100).toFixed(1) : '0';
          const mvWeight = totalMV > 0 ? ((h.mv / totalMV) * 100).toFixed(1) : '0';
          return `
            <div class="holding-card ${hasHard ? 'has-hard-alert' : ''}">
              <div class="holding-top">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong class="stock-id" style="font-size:16px;">${h.id}</strong>
                  <strong style="font-size:16px;">${s?.name || h.id}</strong>
                  <span class="badge badge-${h.template}">${h.template} 類型買進</span>
                  <span class="muted">買進日 ${h.buyDate} · 豁達分 <strong class="mono">${m?.huodaScore ?? '—'}</strong></span>
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-xs" data-pf-detail="${h.id}">看三張圖</button>
                  <button class="btn btn-xs ${hasHard ? 'btn-danger' : ''}" data-pf-sell="${h.id}">設為待換出</button>
                </div>
              </div>

              <div class="holding-metrics">
                <div class="mini-stat">
                  <div class="mini-stat-lbl">成本 / 現價</div>
                  <div class="mini-stat-val">${h.buyPrice} → ${h.price}</div>
                </div>
                <div class="mini-stat">
                  <div class="mini-stat-lbl">持有股數</div>
                  <div class="mini-stat-val">${h.shares.toLocaleString()}</div>
                </div>
                <div class="mini-stat">
                  <div class="mini-stat-lbl">投入成本（佔比）</div>
                  <div class="mini-stat-val">\$${fmtMoney(h.cost)} <span style="font-size:11px;color:var(--text-muted);">(${costWeight}%)</span></div>
                </div>
                <div class="mini-stat">
                  <div class="mini-stat-lbl">目前市值（佔比）</div>
                  <div class="mini-stat-val">\$${fmtMoney(h.mv)} <span style="font-size:11px;color:var(--text-muted);">(${mvWeight}%)</span></div>
                </div>
                <div class="mini-stat">
                  <div class="mini-stat-lbl">未實現損益</div>
                  <div class="mini-stat-val">${fmtSigned(h.pnlPct)}</div>
                </div>
              </div>

              ${alerts.length > 0 ? alerts.map(a => `
                <div class="alert-strip ${a.severity}">
                  <span><strong>[${a.type} 警訊]</strong> ${a.text}</span>
                  ${a.severity === 'hard' ? '<span class="badge badge-critical">建議比較原則換股</span>' : ''}
                </div>
              `).join('') : `
                <div style="margin-top:8px;font-size:12px;color:var(--down-text);">
                  ✓ 營收趨勢與月均價皆正常（3M累積YoY ${fmtSigned(m?.cum3Yoy)} · 單月MoM ${fmtSigned(m?.mom)}）→ 續抱
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>

      <!-- 右側：比較原則「以成本平均」換股試算器 -->
      <div class="card" style="position:sticky;top:76px;">
        <div class="card-header">
          <div>
            <div class="card-title">🔄 比較原則換股・成本等權試算器</div>
            <p class="muted">「換股時賣一點原持股補到新股票，讓每家成本一樣；不依市值再平衡，避免削弱飆股。」</p>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
          <div class="filter-group">
            <label for="sw-sell">賣出原持股</label>
            <select id="sw-sell" class="select">
              ${enriched.map(h => `<option value="${h.id}" ${h.id === defaultSell ? 'selected' : ''}>${h.id} ${h.stock?.name} (${h.pnlPct >= 0 ? '+' : ''}${h.pnlPct.toFixed(1)}%)</option>`).join('')}
            </select>
          </div>
          <div class="filter-group">
            <label for="sw-buy">換入新強勢候選</label>
            <select id="sw-buy" class="select">
              ${stocks.filter(s => !heldSet.has(s.id)).sort((a, b) => b.metrics.huodaScore - a.metrics.huodaScore).map(s => `
                <option value="${s.id}" ${s.id === defaultBuy ? 'selected' : ''}>${s.id} ${s.name} (${s.metrics.huodaScore}分 · ${s.latestClose}元)</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="filter-group" style="margin-bottom:14px;">
          <label for="sw-cash">本次額外加減碼現金（元，正數為加碼、0 為純換股）</label>
          <input id="sw-cash" class="input mono" type="number" step="50000" value="${switchDraft.extraCash || 0}" />
        </div>

        ${sim ? `
          <div style="background:var(--bg-canvas);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px;margin-bottom:12px;">
            <div class="tt-row" style="margin-bottom:5px;">
              <span class="muted">賣出 ${sim.sellHolding.id} ${sim.sellHolding.name} 回收現金</span>
              <strong class="mono">\$${fmtMoney(sim.cashFromSale)}</strong>
            </div>
            <div class="tt-row" style="margin-bottom:5px;">
              <span class="muted">換股後每檔目標等成本</span>
              <strong class="mono num-amber">\$${fmtMoney(sim.targetCostPerStock)}</strong>
            </div>
            <div class="tt-row" style="margin-bottom:5px;">
              <span class="muted">原持股微幅減碼補貼總額</span>
              <strong class="mono">\$${fmtMoney(sim.totalTrimCash)}</strong>
            </div>
            <div class="tt-row" style="border-top:1px solid var(--border);padding-top:6px;margin-top:6px;">
              <span>買入 <strong class="num-cyan">${sim.buyStock.id} ${sim.buyStock.name}</strong></span>
              <strong class="mono num-up">${sim.buyShares.toLocaleString()} 股（\$${fmtMoney(sim.buyCost)}）</strong>
            </div>
          </div>

          <div style="font-size:12px;font-weight:700;margin-bottom:6px;color:var(--text-secondary);">其餘 4 檔原持股成本平衡指令：</div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px;">
            ${sim.adjustments.map(a => `
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;background:rgba(148,163,184,0.06);padding:7px 9px;border-radius:6px;">
                <span><strong>${a.id} ${a.name}</strong></span>
                <span class="${a.trimShares > 0 ? 'num-amber' : 'muted'}">${a.action}</span>
              </div>
            `).join('')}
          </div>

          <button class="btn btn-primary" id="btn-execute-switch" style="width:100%;padding:10px;">
            ✓ 確認執行比較原則換股（賣 ${sim.sellHolding.id} → 買 ${sim.buyStock.id}）
          </button>
        ` : ''}
      </div>
    </div>
  `;

  container.querySelector('#btn-reset-portfolio').addEventListener('click', () => actions.resetPortfolio());
  container.querySelectorAll('[data-pf-detail]').forEach(btn => {
    btn.addEventListener('click', () => actions.openDetail(btn.dataset.pfDetail));
  });
  container.querySelectorAll('[data-pf-sell]').forEach(btn => {
    btn.addEventListener('click', () => actions.updateSwitchDraft({ sellId: btn.dataset.pfSell }));
  });
  container.querySelector('#sw-sell')?.addEventListener('change', e => actions.updateSwitchDraft({ sellId: e.target.value }));
  container.querySelector('#sw-buy')?.addEventListener('change', e => actions.updateSwitchDraft({ buyId: e.target.value }));
  container.querySelector('#sw-cash')?.addEventListener('change', e => actions.updateSwitchDraft({ extraCash: Number(e.target.value) || 0 }));
  container.querySelector('#btn-execute-switch')?.addEventListener('click', () => {
    if (sim) actions.executeSwitch(sim);
  });
}

export function getScoreGuideHtml() {
  return `
    <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);font-size:12.5px;margin-bottom:14px;line-height:1.65;">
      <strong>扣分依據說明：</strong>
      所有「篩選條件、紅線門檻與輕重順位」皆直接取自《原話與紀錄摘要》（整理自 6,581 則留言、52 支選股影片、259 筆交易紀錄），嚴守「<strong>營收趨勢＞月均價＞獲利指標（營益率）＞近 6 月漲幅＞本益比對比成長率＞現金流量</strong>」與「<strong>缺點是扣分，不是刪除</strong>」。
      由於原系統第 3 輪是採看圖主觀相對比較（未公開固定公式），本系統將原話語氣（如「幾乎扣光」、「大扣分」、「扣分最多」、「不買」）量化為 <strong>100 分起扣的參考權重</strong>，方便初篩排序；最終入選前 5 名仍建議搭配「兩兩比較競技場」執行比較原則。
    </div>

    <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">一、綜合評分（0～100 分｜從 100 分起扣）</div>
    <div style="overflow-x:auto;margin-bottom:16px;">
      <table class="data-table" style="font-size:12px;">
        <thead>
          <tr>
            <th>順位 / 類別</th>
            <th>系統觸發條件</th>
            <th class="num">扣分</th>
            <th>原話依據（來自摘要與影片）</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><strong>1. 營收主軸</strong></td><td>單月急單／集中認列／併購突兀（最新 YoY > 35% 但前月無成長，或備註含急單／併購）</td><td class="num mono num-up" style="font-weight:800;">-28</td><td>「營收突兀（集中出貨、急單、併購）大扣分」、「拿掉最新一個月仍有成長才不是急單」</td></tr>
          <tr><td><strong>1. 營收主軸</strong></td><td>3 個月累積營收年增 &lt; 15%</td><td class="num mono num-up" style="font-weight:800;">-18</td><td>「3 個月累積營收年增率連續成長是選股核心指標」、「成長加速才是切入點」</td></tr>
          <tr><td><strong>1. 營收主軸</strong></td><td>未創 48 個月高且單月月減 &lt; -5%</td><td class="num mono num-up" style="font-weight:800;">-16</td><td>「創新高後的月減可以忍，沒創高的月減不行」</td></tr>
          <tr><td><strong>1. 營收主軸</strong></td><td>年增連續為正過久（強勢型 &gt; 12 月；其他 &gt; 18 月）</td><td class="num mono num-amber" style="font-weight:700;">-14</td><td>「強勢型超過 1 年滿老、穩定型 1 年半滿老；台灣公司加速極限約 1～2 年」</td></tr>
          <tr><td><strong>1. 營收主軸</strong></td><td>短期強勢連續月增僅 1 個月</td><td class="num mono num-amber" style="font-weight:700;">-10</td><td>「連續月增只 1 個月太新鮮（等一個月），2～3 個月最好」</td></tr>
          <tr><td><strong>1. 營收主軸</strong></td><td>趨勢偏老（強勢型 7～12 月；穩定型 13～18 月）</td><td class="num mono">-6</td><td>「穩定型超過 1 年偏老；強勢型超過半年偏老」</td></tr>
          <tr><td><strong>1. 月均價</strong></td><td>月均價線下彎（月均價回落或連 2 月走低）</td><td class="num mono num-up" style="font-weight:800;">-18</td><td>「強勢型月均價線參考佔一半」、「強勢型賣出必須搭配月均價下彎」</td></tr>
          <tr><td><strong>2. 獲利指標</strong></td><td>營益率連 2 季下滑（營收起但獲利沒跟上）</td><td class="num mono num-up" style="font-weight:800;">-22</td><td>「獲利指標中營益率最重要」、「營收起來但獲利沒跟上，扣分最多」</td></tr>
          <tr><td><strong>2. 獲利指標</strong></td><td>營益率 &gt; 30%</td><td class="num mono">-4</td><td>「營益率 20% 以上公司僅約 10%，數值太高反而是缺點（上升空間小）」</td></tr>
          <tr><td><strong>3. 近6月漲幅</strong></td><td>強勢型／一般近 6 月漲幅 &gt; 100%</td><td class="num mono num-amber" style="font-weight:700;">-14</td><td>「近 6 月漲幅：強勢型超過 100% 扣分」</td></tr>
          <tr><td><strong>3. 近6月漲幅</strong></td><td>穩定型近 6 月漲幅 &gt; 50%</td><td class="num mono num-amber" style="font-weight:700;">-10</td><td>「近 6 月漲幅：穩定型超過 50% 扣分」</td></tr>
          <tr><td><strong>4. 本益比</strong></td><td>近四季 EPS ≤ 0（無本益比）</td><td class="num mono num-amber" style="font-weight:700;">-15</td><td>缺乏獲利支撐，無法以本益比對比成長率</td></tr>
          <tr><td><strong>4. 本益比</strong></td><td>本益比 &gt; 成長率參考上限（20% 給 20x、40%+ 上限 45x）</td><td class="num mono num-amber" style="font-weight:700;">-11</td><td>「本益比只拿來跟成長率相比：成長 20% 給 20 倍、40% 以上給 40 倍；大於成長率扣分」</td></tr>
          <tr><td><strong>4. 本益比</strong></td><td>穩定型本益比 &gt; 30 倍</td><td class="num mono num-amber" style="font-weight:700;">-8</td><td>「穩定型本益比 30 以上幾乎沒有明顯賺過，賺錢的都 27 以下」</td></tr>
          <tr><td><strong>5. 現金流</strong></td><td>近 4 季自由現金流 / 淨利 &lt; 50%</td><td class="num mono">-8</td><td>「自由現金流與淨利同步最理想」</td></tr>
          <tr><td><strong>流動性紅線</strong></td><td>日均成交值 &lt; 1 億元</td><td class="num mono num-up" style="font-weight:800;">-25</td><td>「流動性：日均成交值低於 1 億不買」</td></tr>
          <tr><td><strong>紀律紅牌</strong></td><td>「趨勢老＋高本益比＋近 6 月漲超 100%」三者齊聚</td><td class="num mono num-up" style="font-weight:800;">-15</td><td>「『老＋高本益比＋已漲一大段』三者都有就不買」</td></tr>
          <tr><td><strong>規模提醒</strong></td><td>超大型權值股（日成交值 &gt; 200 億）</td><td class="num mono">-10</td><td>「大型股跟大盤連動高，勝率很低」</td></tr>
        </tbody>
      </table>
    </div>

    <div class="rules-grid" style="gap:12px;">
      <div style="background:var(--bg-canvas);border:1px solid var(--border);border-radius:10px;padding:12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:6px;">二、智慧選股 4 維度（每項 0～4 分，總分 16 分）</div>
        <ul class="rule-list" style="font-size:12px;">
          <li><strong>成長（紅）</strong>：3M 累積年增（≥50% 得 2 / ≥25% 得 1.5 / ≥10% 得 0.8）＋連續加速月數（≥3 月 +1.2）＋營收創新高（48M +0.8）。</li>
          <li><strong>穩定（藍）</strong>：非急單突兀（1.5）＋營益率向上（1.3）＋近 4 季 FCF/淨利 ≥ 75%（1.2）。</li>
          <li><strong>動能（橘）</strong>：收盤站上近 6 月月均價（1.6）＋月均價 1M 斜率（+1.2）＋3M 斜率（+1.2）。</li>
          <li><strong>安全（紫）</strong>：本益比未超成長率（1.5）＋6M 漲幅 &lt; 50%（1.2）＋負債比 &lt; 55%（0.7）＋日成交值 ≥ 1 億（0.6）。</li>
        </ul>
      </div>
      <div style="background:var(--bg-canvas);border:1px solid var(--border);border-radius:10px;padding:12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:6px;">三、兩兩比較競技場（Elo 評分）</div>
        <ul class="rule-list" style="font-size:12px;">
          <li>所有候選股起始皆為 <strong>1500 分</strong>，採標準 Elo 演算法（<code>K = 32</code>）。</li>
          <li>您每完成一次看圖兩兩對決（<code>←</code> 勝 / <code>↓</code> 平 / <code>→</code> 勝），勝者加分、敗者扣分，即時換算個人心中的前 5 名排序。</li>
          <li>此分數完全來自您的主觀比較原則，不額外受到系統扣分表干擾。</li>
        </ul>
      </div>
    </div>
  `;
}

// =========================================================================
// 模組 5：系統紀律、歷史實證與 JSON 資料中心
// =========================================================================
export function renderRulesView(container, state, actions) {
  container.innerHTML = `
    <div class="quote-box">
      <div style="font-size:16px;font-weight:800;margin-bottom:6px;color:var(--text-quote-title);">
        「我們是大棒型選手：賭大的，勝率本來就不高，上下幅度大。沒有大魚就賭安全，有大魚賭大魚。我不預測未來，只賭現在。」
      </div>
      <div style="font-size:13px;color:var(--text-secondary);">
        評比順序：<strong>三張營收圖（含月均價線）＞ 獲利指標（營益率最重要）＞ 近 6 月股價漲幅 ＞ 本益比對比成長率 ＞ 現金流量</strong>。不看新聞、產業前景、籌碼、日 K 型態與未來 EPS 預估。
      </div>
    </div>

    <!-- 2013-2025 歷史年度報酬圖 -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <div class="card-title">📈 豁達人生 2013–2025 年度報酬與系統演進（2016–2025 年化 43.7%）</div>
          <p class="muted">滑鼠移至各年份柱狀可查看當年方法演變（資料來源：部落格年度回顧與 259 筆完整進出場紀錄）。</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <span class="badge badge-L">買進第1名 65–73%</span>
          <span class="badge badge-S">勝率 46–48%</span>
          <span class="badge badge-T">虧均 -10% (1.7月) / 賺均 +30~47% (4月)</span>
        </div>
      </div>
      <div class="chart-box"><canvas id="chart-hist-returns"></canvas></div>
    </div>

    <div class="rules-grid" style="margin-bottom:16px;">
      <div class="card">
        <div class="card-header">
          <div class="card-title">📜 52 支影片整理：換股 8 條核心紀律</div>
        </div>
        <ol class="rule-list">
          <li>持股營收轉弱時，只有<strong>月均價仍強</strong>才再給一個月；月均價也走平就直接換。</li>
          <li>強勢型賣出<strong>必須搭配月均價下彎</strong>（近1月月增 &lt; -10% 或近2月沒創高，皆須搭配月均價下彎）。</li>
          <li>穩定型：年增率轉負立即賣（硬規則）；跌到近 7 個月最低，或連 2 月低於 40%，就依比較原則換。</li>
          <li>季報公布前、候選和持股差距小時，等季報出來再比（嚴守法定公布日：Q1 5/16、Q2 8/15、Q3 11/15、年報 4/1）。</li>
          <li>名單很強時可以提早換掉還沒破線的持股；名單弱時，到了可替換條件也可以留。</li>
          <li>大盤恐慌、全面回檔時，不因月線這種小事換股（唯一整批出場為大盤月線 MACD-OSC 由正轉負）。</li>
          <li>要換掉強勢持股，候選必須明顯更強（例如一根直接拉過前高、創新高）。</li>
          <li>「現在不會買但會繼續持有」是完全允許的，避免頻繁轉換把大魚腰斬。</li>
        </ol>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">📊 各時期實際賣出理由統計（比較原則為主）</div>
        </div>
        <table class="data-table" style="font-size:12.5px;margin-bottom:14px;">
          <thead>
            <tr><th>時期</th><th class="num">賣出筆數</th><th class="num">比較原則轉換</th><th class="num">營收轉弱</th><th class="num">技術面(MACD/月均價)</th></tr>
          </thead>
          <tbody>
            <tr><td class="mono">2012～2015</td><td class="num mono">48</td><td class="num mono">54%</td><td class="num mono">75%</td><td class="num mono">2%</td></tr>
            <tr><td class="mono">2016～2019</td><td class="num mono">84</td><td class="num mono">96%</td><td class="num mono">76%</td><td class="num mono">12%</td></tr>
            <tr><td class="mono">2020～2023</td><td class="num mono">81</td><td class="num mono">94%</td><td class="num mono">67%</td><td class="num mono">32%</td></tr>
            <tr><td class="mono">2024～2026/01</td><td class="num mono">44</td><td class="num mono num-up" style="font-weight:800;">100%</td><td class="num mono">86%</td><td class="num mono">55%</td></tr>
          </tbody>
        </table>
        <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.65;">
          <strong>三層資料架構對接說明：</strong>
          本網頁選股機對應「第 0 層公開市場資料（鉅亨/Yahoo/FinMind/觀測站/官方 OpenAPI）→ <code>build_public.py</code> → 網頁 ← 爸爸兩兩比較模型」。內建 28 檔涵蓋 S/L/T 優等生與急單、過老、流動性不足等典型案例，您也可於下方匯入自己的 JSON 檔案即時切換真實全市場資料。
        </div>
      </div>
    </div>

    <!-- 評分計算方式與扣分依據總表 -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-header">
        <div>
          <div class="card-title">📐 評分計算方式與扣分依據總表</div>
          <p class="muted">所有評分條件與輕重順序皆對應原話摘要，透明公開每條扣分原因。</p>
        </div>
      </div>
      ${getScoreGuideHtml()}
    </div>

    <!-- JSON 匯入 / 匯出資料中心 -->
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">
            💾 資料中心（支援 build_public.py JSON 匯入與即時真實資料）
            ${state.dataMeta?.isRealData
              ? '<span class="badge badge-ok">● 真實台股資料運作中</span>'
              : '<span class="badge badge-warn">示範資料</span>'}
          </div>
          <p class="muted">
            目前載入：<strong>${state.stocks.length} 檔</strong>深度個股（自全市場 ${state.dataMeta?.universeTotal || state.stocks.length} 檔上市櫃篩出） ·
            最新月營收 <span class="mono">${state.dataMeta?.latestRevMonth || '—'}</span> ·
            收盤日 <span class="mono">${state.dataMeta?.latestPriceDate || '—'}</span> ·
            更新時間 <span class="mono">${state.dataMeta?.updatedAt || '—'}</span>
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-amber" id="btn-reload-real">🔄 重新載入真實台股資料</button>
          <button class="btn btn-sm" id="btn-dl-json">⬇ 下載目前資料庫 JSON</button>
          <label class="btn btn-sm btn-primary" style="cursor:pointer;">
            ⬆ 匯入自訂 JSON 資料庫
            <input type="file" id="input-import-json" accept=".json" hidden />
          </label>
          <button class="btn btn-sm btn-danger" id="btn-restore-demo">切換內建 28 檔示範資料</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--text-secondary);">
        ${state.dataMeta?.isIncrementalFullMarket ? `
          <div style="margin-bottom:10px;padding:10px 12px;border-radius:8px;background:var(--bg-canvas);border:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">
              <strong>全市場增量歷史建庫進度：${state.dataMeta.backfillPct ?? 0}%</strong>
              <span class="mono">已建庫 ${state.dataMeta.deepStockCount} 檔 · 略過未滿2年上市 ${state.dataMeta.skippedShortHistory ?? 0} 檔 · 待補 ${state.dataMeta.remainingToBackfill ?? 0} 檔 / 全市場 ${state.dataMeta.universeTotal} 檔</span>
            </div>
            <div class="gauge-bar-track">
              <div class="gauge-bar-fill" style="width:${Math.min(100, state.dataMeta.backfillPct ?? 0)}%;background:var(--accent);"></div>
            </div>
            <div style="margin-top:6px;font-size:11.5px;color:var(--text-muted);">
              雲端 GitHub Actions 每小時自動補齊下一批（約 170 檔/小時，不撞 FinMind 限速），100% 建庫完成後轉為每個工作日 21:00 自動增量更新（約 15 秒）。
            </div>
          </div>
        ` : ''}
        本機更新真實資料：雙擊專案內的 <code>更新真實台股資料.bat</code>，即會自動抓取最新證交所／櫃買 OpenAPI、FinMind 與 Yahoo 加權指數月線 MACD，更新 <code>data/real_market_data.json</code> 後點上方「重新載入真實台股資料」即可。
      </div>
    </div>
  `;

  requestAnimationFrame(() => {
    const c = container.querySelector('#chart-hist-returns');
    if (c) drawHistoricalReturnsChart(c, HISTORICAL_RETURNS);
  });

  container.querySelector('#btn-reload-real').addEventListener('click', () => actions.reloadRealDataset());
  container.querySelector('#btn-dl-json').addEventListener('click', () => actions.exportDatasetJson());
  container.querySelector('#btn-restore-demo').addEventListener('click', () => actions.restoreDemoDataset());
  container.querySelector('#input-import-json').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (file) actions.importDatasetFile(file);
  });
}
