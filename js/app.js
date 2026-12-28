// 達人選股系統 — 主狀態與應用程式控制器
import { createInitialDataset, DEFAULT_PORTFOLIO, TAIEX_MONTHLY } from './data.js';
import { computeStockMetrics } from './engine.js';
import { drawTaiexMacdChart } from './charts.js';
import { renderScreenerView, renderDetailView } from './views-core.js';
import { renderPairwiseView, renderPortfolioView, renderRulesView, getScoreGuideHtml } from './views-advanced.js';

const STORAGE_KEYS = {
  watchlist: 'huoda_watchlist_v1',
  portfolio: 'huoda_portfolio_v1',
  pairwiseVotes: 'huoda_pairwise_votes_v1',
  customDataset: 'huoda_custom_dataset_v1',
  theme: 'huoda_theme_v1',
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // 忽略容量限制
  }
}

function loadStocks() {
  const custom = loadJson(STORAGE_KEYS.customDataset, null);
  const raw = Array.isArray(custom) && custom.length > 0 ? custom : createInitialDataset();
  return raw.map(computeStockMetrics);
}

const initialStocks = loadStocks();
const top6Default = [...initialStocks]
  .sort((a, b) => b.metrics.huodaScore - a.metrics.huodaScore)
  .slice(0, 6)
  .map(s => s.id);

const state = {
  activeTab: 'screener',
  theme: loadJson(STORAGE_KEYS.theme, 'light'),
  stocks: initialStocks,
  taiexMonthly: TAIEX_MONTHLY,
  dataMeta: {
    isRealData: false,
    updatedAt: '內建示範資料',
    latestRevMonth: '2026-11',
    latestPriceDate: '2026-12-10',
    universeTotal: 28,
    dataSourceLabel: '內建 28 檔示範資料（載入真實資料中...）',
  },
  selectedStockId: top6Default[0] || initialStocks[0]?.id,
  watchlist: new Set(loadJson(STORAGE_KEYS.watchlist, ['3533', '6223', '3665', '6805', '3081'])),
  portfolio: loadJson(STORAGE_KEYS.portfolio, DEFAULT_PORTFOLIO),
  pairwisePool: new Set(top6Default),
  pairwiseVotes: loadJson(STORAGE_KEYS.pairwiseVotes, []),
  pairwiseBlind: false,
  currentPair: top6Default.length >= 2 ? [top6Default[0], top6Default[1]] : null,
  simulateBear: false,
  filters: {
    template: 'ALL',
    search: '',
    sortBy: 'huodaScore',
    minCum3Yoy: -20,
    onlyLiquid: false,
    excludeTripleRed: false,
    onlyPeBelowGrowth: false,
    page: 1,
  },
  switchDraft: {
    sellId: null,
    buyId: null,
    extraCash: 0,
  },
};

function showToast(msg) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

function pickSmartPair() {
  const ids = [...state.pairwisePool];
  if (ids.length < 2) {
    state.currentPair = null;
    return;
  }
  // 統計每對比較次數，優先挑還沒比過的組合
  const pairCounts = new Map();
  const keyOf = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  state.pairwiseVotes.forEach(v => {
    const k = keyOf(v.left, v.right);
    pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
  });

  const candidates = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const k = keyOf(ids[i], ids[j]);
      const c = pairCounts.get(k) || 0;
      const isCurrent = state.currentPair && keyOf(state.currentPair[0], state.currentPair[1]) === k;
      candidates.push({ a: ids[i], b: ids[j], count: c + (isCurrent ? 99 : 0) });
    }
  }
  candidates.sort((x, y) => x.count - y.count);
  const minCount = candidates[0].count;
  const tied = candidates.filter(c => c.count === minCount);
  const chosen = tied[Math.floor(Math.random() * tied.length)];
  state.currentPair = Math.random() > 0.5 ? [chosen.a, chosen.b] : [chosen.b, chosen.a];
}

const actions = {
  switchTab(tab) {
    state.activeTab = tab;
    if (tab === 'pairwise' && (!state.currentPair || !state.pairwisePool.has(state.currentPair[0]) || !state.pairwisePool.has(state.currentPair[1]))) {
      pickSmartPair();
    }
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  },
  openDetail(stockId) {
    state.selectedStockId = stockId;
    state.activeTab = 'detail';
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  },
  updateFilter(patch) {
    const resetPage = !('page' in patch);
    state.filters = { ...state.filters, ...patch, ...(resetPage ? { page: 1 } : {}) };
    render();
  },
  toggleWatch(id) {
    if (state.watchlist.has(id)) {
      state.watchlist.delete(id);
      showToast(`已從自選名單移除 ${id}`);
    } else {
      state.watchlist.add(id);
      showToast(`已加入自選名單 ★ ${id}`);
    }
    saveJson(STORAGE_KEYS.watchlist, [...state.watchlist]);
    render();
  },
  togglePairwise(id) {
    if (state.pairwisePool.has(id)) {
      state.pairwisePool.delete(id);
      showToast(`已將 ${id} 移出兩兩比較池`);
    } else {
      state.pairwisePool.add(id);
      showToast(`已將 ${id} 加入兩兩比較池`);
    }
    pickSmartPair();
    render();
  },
  setPairwisePool(ids) {
    state.pairwisePool = new Set(ids);
    pickSmartPair();
    showToast(`已載入 ${ids.length} 檔進入兩兩比較競技場`);
    render();
  },
  setPairwiseBlind(val) {
    state.pairwiseBlind = val;
    render();
  },
  pickNextPair() {
    pickSmartPair();
    render();
  },
  submitPairwiseVote(winnerId) {
    if (!state.currentPair) return;
    const [left, right] = state.currentPair;
    state.pairwiseVotes.push({
      ts: new Date().toISOString(),
      left,
      right,
      winner: winnerId,
    });
    saveJson(STORAGE_KEYS.pairwiseVotes, state.pairwiseVotes);
    pickSmartPair();
    render();
  },
  resetPairwiseVotes() {
    state.pairwiseVotes = [];
    saveJson(STORAGE_KEYS.pairwiseVotes, []);
    showToast('已清除兩兩比較作答紀錄');
    render();
  },
  exportPairwiseJson() {
    downloadJson('dad_pairwise_votes.json', {
      exportedAt: new Date().toISOString(),
      pool: [...state.pairwisePool],
      votes: state.pairwiseVotes,
    });
    showToast('已匯出 dad_pairwise_votes.json');
  },
  startSwitchWithBuy(buyId) {
    state.switchDraft = { ...state.switchDraft, buyId };
    state.activeTab = 'portfolio';
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  },
  updateSwitchDraft(patch) {
    state.switchDraft = { ...state.switchDraft, ...patch };
    render();
  },
  executeSwitch(sim) {
    const today = new Date().toISOString().slice(0, 10);
    const nextPortfolio = sim.adjustments.map(a => ({
      id: a.id,
      buyDate: a.buyDate,
      buyPrice: a.buyPrice,
      shares: a.newShares,
      template: a.template,
    }));
    const buyTpl = sim.buyStock.metrics.templates[0] || 'L';
    nextPortfolio.push({
      id: sim.buyStock.id,
      buyDate: today,
      buyPrice: sim.buyStock.latestClose,
      shares: sim.buyShares,
      template: buyTpl,
    });
    state.portfolio = nextPortfolio;
    state.switchDraft = { sellId: null, buyId: null, extraCash: 0 };
    saveJson(STORAGE_KEYS.portfolio, state.portfolio);
    showToast(`已完成換股：賣出 ${sim.sellHolding.id} → 成本等權買入 ${sim.buyStock.id} (${sim.buyShares.toLocaleString()} 股)`);
    render();
  },
  resetPortfolio() {
    state.portfolio = DEFAULT_PORTFOLIO.map(x => ({ ...x }));
    state.switchDraft = { sellId: null, buyId: null, extraCash: 0 };
    saveJson(STORAGE_KEYS.portfolio, state.portfolio);
    showToast('已還原預設 5 檔示範持股');
    render();
  },
  exportDatasetJson() {
    const raw = state.stocks.map(({ series, metrics, ...rest }) => rest);
    downloadJson('huoda_public_dataset.json', raw);
    showToast('已下載 huoda_public_dataset.json');
  },
  importDatasetFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed) || parsed.length === 0 || !parsed[0].monthly) {
          throw new Error('格式需為包含 monthly 陣列的個股 JSON 陣列');
        }
        state.stocks = parsed.map(computeStockMetrics);
        state.selectedStockId = state.stocks[0].id;
        saveJson(STORAGE_KEYS.customDataset, parsed);
        showToast(`成功匯入 ${state.stocks.length} 檔個股並重算所有指標！`);
        render();
      } catch (err) {
        showToast(`匯入失敗：${err.message}`);
      }
    };
    reader.readAsText(file);
  },
  restoreDemoDataset() {
    localStorage.removeItem(STORAGE_KEYS.customDataset);
    state.stocks = createInitialDataset().map(computeStockMetrics);
    state.taiexMonthly = TAIEX_MONTHLY;
    state.dataMeta = {
      isRealData: false,
      updatedAt: '內建示範資料',
      latestRevMonth: '2026-11',
      latestPriceDate: '2026-12-10',
      universeTotal: 28,
      dataSourceLabel: '內建 28 檔示範資料',
    };
    state.selectedStockId = state.stocks[0].id;
    showToast('已切換為內建 28 檔示範資料庫');
    render();
  },
  async reloadRealDataset() {
    localStorage.removeItem(STORAGE_KEYS.customDataset);
    const ok = await loadRealMarketData(true);
    if (ok) showToast(`已重新載入真實台股資料（${state.stocks.length} 檔 · 更新 ${state.dataMeta.updatedAt}）`);
    else showToast('找不到 data/real_market_data.json，請先執行「更新真實台股資料.bat」');
  },
  openScoreModal() {
    const modal = document.getElementById('score-modal');
    const body = document.getElementById('score-modal-body');
    if (body && !body.dataset.loaded) {
      body.innerHTML = getScoreGuideHtml();
      body.dataset.loaded = '1';
    }
    if (modal) modal.hidden = false;
  },
  toast: showToast,
};

function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function updateTopbarChrome() {
  // 套用淺色／深色主題
  document.documentElement.dataset.theme = state.theme === 'dark' ? 'dark' : 'light';
  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.textContent = state.theme === 'dark' ? '☀️ 淺色' : '🌙 深色';
  }

  // 導覽列 active 狀態
  document.querySelectorAll('#main-nav .nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
  });

  // 持股硬警訊紅點
  const hasHardHoldingAlert = state.portfolio.some(h => {
    const s = state.stocks.find(x => x.id === h.id);
    return s && s.metrics.sellAlerts.some(a => a.severity === 'hard');
  });
  const dot = document.getElementById('nav-portfolio-alert');
  if (dot) dot.hidden = !hasHardHoldingAlert;

  // 決策月與真實資料狀態燈號
  const metaEl = document.getElementById('decision-meta');
  if (metaEl && state.dataMeta) {
    const isReal = state.dataMeta.isRealData;
    metaEl.title = `${state.dataMeta.dataSourceLabel} | 收盤日 ${state.dataMeta.latestPriceDate} | 更新 ${state.dataMeta.updatedAt}`;
    metaEl.innerHTML = `
      <span class="pill-label">${isReal ? '<span style="color:#4ade80;">● 真實資料</span>' : '示範資料'}</span>
      <span class="pill-val">${state.dataMeta.latestRevMonth} 營收</span>
    `;
  }

  // 大盤月線 MACD 狀態燈號（依據真實或模擬 TAIEX 月線計算）
  const gateBtn = document.getElementById('macd-gate-btn');
  const valText = document.getElementById('macd-val-text');
  const banner = document.getElementById('bear-global-banner');
  const toggleBear = document.getElementById('toggle-bear-sim');
  const modalStatus = document.getElementById('macd-modal-status');
  const latestTaiex = state.taiexMonthly[state.taiexMonthly.length - 1] || { osc: 0, close: 0, ym: '' };
  const realOsc = Number(latestTaiex.osc || 0);
  const isBear = state.simulateBear || realOsc < 0;
  const displayOsc = state.simulateBear ? -65 : realOsc;
  const oscSigned = `${displayOsc >= 0 ? '+' : ''}${displayOsc.toFixed(1)}`;

  if (isBear) {
    gateBtn.classList.remove('bull');
    gateBtn.classList.add('bear');
    valText.textContent = `${oscSigned} 轉負整批出場`;
    banner.hidden = false;
    if (modalStatus) {
      modalStatus.innerHTML = `<span class="badge badge-critical" style="font-size:13px;padding:5px 10px;">⚠ 觸發整批出清：MACD-OSC = ${oscSigned}（${state.simulateBear ? '模擬轉負' : '由正轉負'}）</span>`;
    }
  } else {
    gateBtn.classList.remove('bear');
    gateBtn.classList.add('bull');
    valText.textContent = `${oscSigned} 多頭滿倉`;
    banner.hidden = true;
    if (modalStatus) {
      modalStatus.innerHTML = `<span class="badge badge-L" style="font-size:13px;padding:5px 10px;">● 多頭續抱 100% 持股：${latestTaiex.ym} 加權 ${Number(latestTaiex.close).toLocaleString()} · OSC ${oscSigned}</span>`;
    }
  }
  if (toggleBear) toggleBear.checked = state.simulateBear;
}

function render() {
  updateTopbarChrome();
  const main = document.getElementById('main-content');
  if (state.activeTab === 'screener') {
    renderScreenerView(main, state, actions);
  } else if (state.activeTab === 'detail') {
    renderDetailView(main, state, actions);
  } else if (state.activeTab === 'pairwise') {
    renderPairwiseView(main, state, actions);
  } else if (state.activeTab === 'portfolio') {
    renderPortfolioView(main, state, actions);
  } else if (state.activeTab === 'rules') {
    renderRulesView(main, state, actions);
  }
}

// === 全域事件初始化 ===
document.getElementById('brand-home').addEventListener('click', () => actions.switchTab('screener'));
document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveJson(STORAGE_KEYS.theme, state.theme);
  render();
  if (!macdModal.hidden) {
    drawTaiexMacdChart(document.getElementById('taiex-macd-canvas'), state.taiexMonthly, state.simulateBear);
  }
});
document.querySelectorAll('#main-nav .nav-btn').forEach(btn => {
  btn.addEventListener('click', () => actions.switchTab(btn.dataset.tab));
});

// 大盤月線 MACD 彈窗
const macdModal = document.getElementById('macd-modal');
function openMacdModal() {
  macdModal.hidden = false;
  updateTopbarChrome();
  requestAnimationFrame(() => {
    drawTaiexMacdChart(document.getElementById('taiex-macd-canvas'), state.taiexMonthly, state.simulateBear);
  });
}
function closeMacdModal() {
  macdModal.hidden = true;
}

document.getElementById('macd-gate-btn').addEventListener('click', openMacdModal);
document.getElementById('close-macd-modal').addEventListener('click', closeMacdModal);
macdModal.addEventListener('click', e => {
  if (e.target === macdModal) closeMacdModal();
});
document.getElementById('toggle-bear-sim').addEventListener('change', e => {
  state.simulateBear = e.target.checked;
  updateTopbarChrome();
  drawTaiexMacdChart(document.getElementById('taiex-macd-canvas'), state.taiexMonthly, state.simulateBear);
  if (state.activeTab === 'portfolio') render();
});
document.getElementById('btn-reset-bear-sim').addEventListener('click', () => {
  state.simulateBear = false;
  render();
});

// 評分說明彈窗關閉
const scoreModal = document.getElementById('score-modal');
document.getElementById('close-score-modal')?.addEventListener('click', () => {
  if (scoreModal) scoreModal.hidden = true;
});
scoreModal?.addEventListener('click', e => {
  if (e.target === scoreModal) scoreModal.hidden = true;
});

// 兩兩比較鍵盤快捷鍵（← / ↓ / →）
window.addEventListener('keydown', e => {
  if (state.activeTab !== 'pairwise' || !state.currentPair) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    actions.submitPairwiseVote(state.currentPair[0]);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    actions.submitPairwiseVote(state.currentPair[1]);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    actions.submitPairwiseVote('TIE');
  }
});

// 視窗縮放重繪 Canvas 圖表
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (['detail', 'pairwise', 'rules'].includes(state.activeTab)) render();
    if (!macdModal.hidden) {
      drawTaiexMacdChart(document.getElementById('taiex-macd-canvas'), state.taiexMonthly, state.simulateBear);
    }
  }, 160);
});

// 啟動時自動載入真實台股公開資料庫 (data/real_market_data.json)
async function loadRealMarketData(force = false) {
  const hasCustom = !force && Boolean(loadJson(STORAGE_KEYS.customDataset, null));
  if (hasCustom) return false;
  try {
    const resp = await fetch(`./data/real_market_data.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return false;
    const payload = await resp.json();
    if (!payload || !Array.isArray(payload.stocks) || payload.stocks.length === 0) return false;

    state.stocks = payload.stocks.map(computeStockMetrics);
    if (Array.isArray(payload.taiexMonthly) && payload.taiexMonthly.length > 0) {
      state.taiexMonthly = payload.taiexMonthly;
    }
    state.dataMeta = payload.meta || state.dataMeta;

    // 重設候選池與預設聚焦為真實前 6 高分股
    const sorted = [...state.stocks].sort((a, b) => b.metrics.huodaScore - a.metrics.huodaScore);
    state.selectedStockId = sorted[0].id;
    const top6 = sorted.slice(0, 6).map(s => s.id);
    state.pairwisePool = new Set(top6);
    state.currentPair = top6.length >= 2 ? [top6[0], top6[1]] : null;

    // 若使用者尚未手動修改過持股，將預設 5 檔持股成本對齊真實股價（各約 100 萬等成本）
    const savedPf = loadJson(STORAGE_KEYS.portfolio, null);
    if (!savedPf) {
      const byId = new Map(state.stocks.map(s => [s.id, s]));
      const pick5 = ['3533', '6223', '3665', '6805', '2368']
        .map(id => byId.get(id))
        .filter(Boolean);
      while (pick5.length < 5 && sorted.length > pick5.length) {
        const next = sorted.find(s => !pick5.some(p => p.id === s.id));
        if (next) pick5.push(next);
        else break;
      }
      state.portfolio = pick5.map((s, idx) => {
        const buyPrice = Math.round(s.latestClose * (idx === 4 ? 1.06 : 0.88) * 10) / 10;
        const shares = Math.max(100, Math.round(1000000 / Math.max(1, buyPrice)));
        return {
          id: s.id,
          buyDate: '2026-09-11',
          buyPrice,
          shares,
          template: s.metrics.templates[0] || 'L',
        };
      });
    }

    render();
    return true;
  } catch {
    return false;
  }
}

// 啟動渲染並載入真實資料
render();
loadRealMarketData();
