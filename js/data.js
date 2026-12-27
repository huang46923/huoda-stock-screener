// 達人選股系統 — 示範市場資料庫 (48個月營收/月均價 + 12季財報 + 5年年報 + 大盤月線MACD)
// 採確定性生成器，所有衍生指標（3M/12M均線、累計年增、月均價斜率、扣分診斷）皆由 engine.js 即時重算。

export const MARKET_META = {
  decisionDate: '2026-12-10',
  latestRevMonth: '2026-11',
  latestQuarter: '2026Q3', // 遵守法定截止日：Q3 於 11/15 後可用
  dataSourceLabel: '內建 28 檔台股模擬資料庫（支援匯入 build_public.py JSON）',
  universeCount: 1932,
};

// 產生 48 個月份標籤：2022-12 ~ 2026-11
export function generateMonths(endYM = '2026-11', count = 48) {
  const [endY, endM] = endYM.split('-').map(Number);
  const months = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(endY, endM - 1 - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    months.push(`${y}-${m}`);
  }
  return months;
}

export const MONTHS_48 = generateMonths('2026-11', 48);
export const QUARTERS_12 = [
  '2023Q4', '2024Q1', '2024Q2', '2024Q3', '2024Q4',
  '2025Q1', '2025Q2', '2025Q3', '2025Q4',
  '2026Q1', '2026Q2', '2026Q3',
];
export const YEARS_5 = ['2021', '2022', '2023', '2024', '2025'];

// 大盤月線 MACD-OSC（近 24 個月，2024-12 ~ 2026-11）
export const TAIEX_MONTHLY = [
  { ym: '2024-12', close: 23035, dif: 1120, dea: 980, osc: 140 },
  { ym: '2025-01', close: 23525, dif: 1185, dea: 1021, osc: 164 },
  { ym: '2025-02', close: 23053, dif: 1162, dea: 1049, osc: 113 },
  { ym: '2025-03', close: 21298, dif: 998, dea: 1039, osc: -41 },
  { ym: '2025-04', close: 20580, dif: 810, dea: 993, osc: -183 },
  { ym: '2025-05', close: 21840, dif: 785, dea: 951, osc: -166 },
  { ym: '2025-06', close: 22610, dif: 830, dea: 927, osc: -97 },
  { ym: '2025-07', close: 23190, dif: 912, dea: 924, osc: -12 },
  { ym: '2025-08', close: 23780, dif: 1015, dea: 942, osc: 73 },
  { ym: '2025-09', close: 24120, dif: 1108, dea: 975, osc: 133 },
  { ym: '2025-10', close: 24560, dif: 1205, dea: 1021, osc: 184 },
  { ym: '2025-11', close: 24310, dif: 1244, dea: 1066, osc: 178 },
  { ym: '2025-12', close: 24890, dif: 1310, dea: 1115, osc: 195 },
  { ym: '2026-01', close: 25340, dif: 1388, dea: 1169, osc: 219 },
  { ym: '2026-02', close: 25120, dif: 1412, dea: 1218, osc: 194 },
  { ym: '2026-03', close: 25680, dif: 1470, dea: 1268, osc: 202 },
  { ym: '2026-04', close: 26110, dif: 1538, dea: 1322, osc: 216 },
  { ym: '2026-05', close: 25890, dif: 1555, dea: 1369, osc: 186 },
  { ym: '2026-06', close: 26420, dif: 1612, dea: 1417, osc: 195 },
  { ym: '2026-07', close: 26950, dif: 1689, dea: 1472, osc: 217 },
  { ym: '2026-08', close: 27180, dif: 1748, dea: 1527, osc: 221 },
  { ym: '2026-09', close: 26840, dif: 1742, dea: 1570, osc: 172 },
  { ym: '2026-10', close: 27490, dif: 1796, dea: 1615, osc: 181 },
  { ym: '2026-11', close: 28120, dif: 1882, dea: 1669, osc: 213 },
];

// 歷史年度報酬表（PDF 第 4 頁）
export const HISTORICAL_RETURNS = [
  { year: 2013, ret: 55.0, note: '12M累積年增趨勢、持股5~7家' },
  { year: 2014, ret: 42.0, note: '純營收趨勢核心期' },
  { year: 2015, ret: 33.0, note: '加入週、日 MACD 判斷賣出' },
  { year: 2016, ret: 0.0, note: '盤整年微幅打平' },
  { year: 2017, ret: 46.4, note: '改以3M累積年增為核心；牧德+508%' },
  { year: 2018, ret: 21.3, note: '加入大盤月線MACD；衝刺型改強勢型' },
  { year: 2019, ret: 61.6, note: '強勢型營收創新高＋月均價發威' },
  { year: 2020, ret: 29.4, note: '明確強勢型賣出條件；月均價佔一半' },
  { year: 2021, ret: 134.1, note: '大行情爆發，只選強勢不選底部' },
  { year: 2022, ret: -2.3, note: '2022-04 大盤月線MACD轉負整批出場；新增倒V賣出' },
  { year: 2023, ret: 132.1, note: '強勢型拆成長期/短期名單；倒V分前後段' },
  { year: 2024, ret: 57.6, note: '多頭延續，AI供應鏈強勢輪動' },
  { year: 2025, ret: 21.0, note: '降低過度換股頻率，留住大魚' },
];

// 確定性偽亂數
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 依據各原型生成真實感 48 個月營收與月均價
function buildStockProfile(spec) {
  const rand = mulberry32(spec.seed);
  const rev = [];
  const priceAvg = [];
  const priceHigh = [];
  const priceLow = [];

  for (let i = 0; i < 48; i++) {
    const ym = MONTHS_48[i];
    const m = Number(ym.split('-')[1]);
    // 農曆年季節性（1、2月微幅波動）
    const lnyFactor = m === 2 ? 0.86 : m === 1 ? 1.04 : 1.0;
    const noise = 1 + (rand() - 0.5) * spec.revNoise;

    let r = spec.baseRev;
    let p = spec.basePrice;

    if (spec.archetype === 'S_PRIME') {
      // 穩定型優等生：過去 6~10 個月穩步加速，YoY 45%~85%，脈絡極乾淨
      const ramp = i < 34 ? 1 + i * 0.006 : 1.2 + Math.pow((i - 33) / 14, 1.35) * spec.growthAmp;
      r = spec.baseRev * ramp * lnyFactor * noise;
      const pRamp = i < 36 ? 1 + i * 0.005 : 1.18 + ((i - 35) / 12) * spec.priceAmp;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.04);
    } else if (spec.archetype === 'L_PRIME') {
      // 長期強勢型優等生：盤整打底後 5~8 個月連續創歷史高，月均價整齊多頭排列
      let ramp;
      if (i < 32) ramp = 0.92 + Math.sin(i / 4) * 0.06 + i * 0.003;
      else ramp = 1.05 + Math.pow((i - 31) / 16, 1.45) * spec.growthAmp;
      r = spec.baseRev * ramp * lnyFactor * noise;
      let pRamp;
      if (i < 35) pRamp = 0.95 + Math.sin(i / 5) * 0.08;
      else pRamp = 1.02 + Math.pow((i - 34) / 13, 1.25) * spec.priceAmp;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.045);
    } else if (spec.archetype === 'T_FRESH') {
      // 短期強勢型黃金新鮮期：長期低檔打底，近 2~3 個月連續月增剛轉強、月均價剛站上翻揚
      let ramp;
      if (i < 42) ramp = 0.88 + Math.sin(i / 6) * 0.07;
      else if (i < 45) ramp = 0.94 + (i - 41) * 0.05;
      else ramp = 1.12 + (i - 44) * spec.growthAmp * 0.24;
      r = spec.baseRev * ramp * lnyFactor * noise;
      let pRamp;
      if (i < 43) pRamp = 0.9 + Math.sin(i / 5) * 0.06;
      else pRamp = 0.98 + (i - 42) * spec.priceAmp * 0.14;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.04);
    } else if (spec.archetype === 'T_TOO_FRESH') {
      // 短期強勢型太新鮮（只連 1 個月月增，需再觀察一個月）
      let ramp = i < 47 ? 0.9 + Math.sin(i / 5) * 0.06 : 1.38;
      r = spec.baseRev * ramp * lnyFactor * noise;
      let pRamp = i < 46 ? 0.92 + Math.sin(i / 6) * 0.05 : 1.0 + (i - 45) * 0.09;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.04);
    } else if (spec.archetype === 'SPIKE_TRAP') {
      // 急單突兀型（只靠最後一根暴衝，拿掉最新月沒成長 -> 大扣分）
      let ramp = i < 47 ? 0.95 + Math.sin(i / 4) * 0.08 : 1.95;
      r = spec.baseRev * ramp * lnyFactor * noise;
      let pRamp = i < 46 ? 0.98 + Math.sin(i / 4) * 0.07 : 1.22;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.05);
    } else if (spec.archetype === 'OLD_EXPENSIVE') {
      // 「老＋高本益比＋已漲一大段」三者齊聚不買示範（趨勢已跑 22 個月、近6月漲超125%）
      const ramp = i < 24 ? 0.8 + i * 0.008 : 1.0 + (i - 23) * 0.065;
      r = spec.baseRev * ramp * lnyFactor * noise;
      const pRamp = i < 28 ? 0.85 + i * 0.01 : 1.15 + Math.pow((i - 27) / 20, 1.7) * 2.9;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.04);
    } else if (spec.archetype === 'WEAKENING_HOLD') {
      // 持股轉弱警戒型（前高後連 2 月未創高、最新月減 -12%、月均價開始下彎）
      let ramp;
      if (i < 34) ramp = 0.95 + i * 0.005;
      else if (i <= 44) ramp = 1.12 + (i - 33) * 0.075;
      else if (i === 45) ramp = 1.88;
      else if (i === 46) ramp = 1.72;
      else ramp = 1.49; // 月減約 -13%
      r = spec.baseRev * ramp * lnyFactor * (1 + (rand() - 0.5) * 0.02);
      let pRamp;
      if (i < 35) pRamp = 0.95 + i * 0.005;
      else if (i <= 45) pRamp = 1.12 + (i - 34) * 0.07;
      else if (i === 46) pRamp = 1.86;
      else pRamp = 1.69; // 月均價明顯下彎
      p = spec.basePrice * pRamp;
    } else if (spec.archetype === 'MARATHON') {
      // 馬拉松型：長期穩定 12%~16% 但完全不加速（沒有切入點）
      const ramp = 1 + i * 0.011;
      r = spec.baseRev * ramp * lnyFactor * (1 + (rand() - 0.5) * 0.025);
      const pRamp = 1 + i * 0.009;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.03);
    } else if (spec.archetype === 'LOW_LIQUIDITY') {
      // 營收很美但日均成交值 < 1 億（流動性不足不買）
      const ramp = i < 36 ? 0.95 + i * 0.004 : 1.1 + (i - 35) * 0.085;
      r = spec.baseRev * ramp * lnyFactor * noise;
      const pRamp = i < 38 ? 0.96 : 1.0 + (i - 37) * 0.06;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.03);
    } else if (spec.archetype === 'PROFIT_LAG') {
      // 營收起來但獲利(營益率)一季比一季差（扣分最多）
      const ramp = i < 36 ? 0.95 + i * 0.004 : 1.1 + (i - 35) * 0.095;
      r = spec.baseRev * ramp * lnyFactor * noise;
      const pRamp = i < 38 ? 0.95 : 1.0 + (i - 37) * 0.055;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.04);
    } else {
      // 下彎復甦後打底回升（從高處掉下再打底）
      let ramp;
      if (i < 16) ramp = 1.45 - i * 0.02;
      else if (i < 38) ramp = 0.82 + Math.sin(i / 4) * 0.05;
      else ramp = 0.9 + (i - 37) * 0.09;
      r = spec.baseRev * ramp * lnyFactor * noise;
      let pRamp;
      if (i < 16) pRamp = 1.65 - i * 0.04;
      else if (i < 39) pRamp = 0.72 + Math.sin(i / 5) * 0.06;
      else pRamp = 0.8 + (i - 38) * 0.11;
      p = spec.basePrice * pRamp * (1 + (rand() - 0.5) * 0.04);
    }

    const rRound = Math.max(10, Math.round(r * 10) / 10); // 單位：百萬元
    const pRound = Math.max(8, Math.round(p * 10) / 10);
    rev.push(rRound);
    priceAvg.push(pRound);
    priceHigh.push(Math.round(pRound * (1.06 + rand() * 0.06) * 10) / 10);
    priceLow.push(Math.round(pRound * (0.93 - rand() * 0.05) * 10) / 10);
  }

  // 生成 12 季財報（含三率、EPS、ROE、ROA、負債比、流動比、速動比、現金循環天數、淨利與自由現金流）
  const quarterly = QUARTERS_12.map((q, idx) => {
    const progress = idx / 11;
    let opm = spec.opmStart + (spec.opmEnd - spec.opmStart) * progress + (rand() - 0.5) * 1.1;
    let gpm = opm + spec.gpmSpread + (rand() - 0.5) * 1.2;
    let npm = opm * 0.82 + (rand() - 0.5) * 0.8;
    const revIdx = Math.min(47, 14 + idx * 3);
    const qRev = rev[revIdx] + rev[revIdx - 1] + rev[revIdx - 2]; // 單季營收 (百萬)
    const netIncome = Math.round(qRev * (npm / 100) * 10) / 10;
    const fcfRatio = spec.fcfSync + (rand() - 0.5) * 0.28;
    const fcf = Math.round(netIncome * fcfRatio * 10) / 10;
    const eps = Math.round((netIncome / spec.sharesM) * 100) / 100;
    const roe = Math.round(Math.max(-5, opm * 1.15 + spec.roeBias + (rand() - 0.5) * 1.8) * 10) / 10;
    const roa = Math.round((roe * (1 - spec.debtRatio / 100)) * 10) / 10;
    return {
      quarter: q,
      gpm: Math.round(gpm * 10) / 10,
      opm: Math.round(opm * 10) / 10,
      npm: Math.round(npm * 10) / 10,
      eps,
      netIncome,
      fcf,
      roe,
      roa,
      debtRatio: Math.round((spec.debtRatio + (rand() - 0.5) * 3) * 10) / 10,
      currentRatio: Math.round((spec.currentRatio + (rand() - 0.5) * 15)),
      quickRatio: Math.round((spec.currentRatio * 0.72 + (rand() - 0.5) * 12)),
      cccDays: Math.round(spec.cccDays + (rand() - 0.5) * 8),
    };
  });

  // 近 5 年年表
  const annual = YEARS_5.map((y, idx) => {
    const scale = 0.55 + idx * 0.14 + (rand() - 0.5) * 0.08;
    const last4Eps = quarterly.slice(-4).reduce((s, q) => s + q.eps, 0);
    const eps = Math.round(Math.max(0.4, last4Eps * scale) * 100) / 100;
    const payout = Math.round((spec.payoutRatio + (rand() - 0.5) * 8));
    const div = Math.round(eps * (payout / 100) * 100) / 100;
    const yieldPct = Math.round((div / priceAvg[priceAvg.length - 1]) * 1000) / 10;
    return {
      year: y,
      eps,
      dividend: div,
      payoutRatio: Math.min(95, Math.max(15, payout)),
      yieldPct,
      retainedRoe: Math.round((12 + idx * 1.5 + (rand() - 0.5) * 4) * 10) / 10,
    };
  });

  const latestClose = Math.round(priceAvg[47] * (spec.latestCloseMult || 1.03) * 10) / 10;

  return {
    id: spec.id,
    name: spec.name,
    market: spec.market,
    industry: spec.industry,
    archetypeTag: spec.archetypeTag,
    note: spec.note,
    latestClose,
    avgTurnoverM: spec.avgTurnoverM, // 日均成交值 (百萬元，100 = 1億元)
    dadScore: spec.dadScore, // 爸爸第一層分數 (0~100)
    wf19_pE: spec.wf19_pE, // WF19 進名單機率 (0~1)
    wf19_rank1: spec.wf19_rank1, // WF19 第1名機率 (0~1)
    revNote: spec.revNote || '',
    monthly: MONTHS_48.map((ym, i) => ({
      ym,
      rev: rev[i],
      priceAvg: priceAvg[i],
      priceHigh: priceHigh[i],
      priceLow: priceLow[i],
    })),
    quarterly,
    annual,
  };
}

const STOCK_SPECS = [
  // === 穩定型 (S) 核心候選 ===
  {
    id: '3665', name: '貿聯-KY', market: '上市', industry: '連接器與AI線束', seed: 101,
    archetype: 'S_PRIME', archetypeTag: '穩定成長加速',
    baseRev: 4200, basePrice: 360, growthAmp: 0.72, priceAmp: 0.34, revNoise: 0.04,
    opmStart: 10.2, opmEnd: 15.8, gpmSpread: 13.5, fcfSync: 0.95, sharesM: 185,
    roeBias: 2.5, debtRatio: 44, currentRatio: 210, cccDays: 68, payoutRatio: 52,
    avgTurnoverM: 2850, dadScore: 91, wf19_pE: 0.88, wf19_rank1: 0.24, latestCloseMult: 1.03,
    note: '3M累積營收年增連7月加速，營益率由10%階梯升至15.8%，本益比遠低於成長率。',
  },
  {
    id: '2059', name: '川湖', market: '上市', industry: 'AI伺服器滑軌', seed: 102,
    archetype: 'S_PRIME', archetypeTag: '高毛利穩定型',
    baseRev: 680, basePrice: 1080, growthAmp: 0.88, priceAmp: 0.38, revNoise: 0.04,
    opmStart: 48.0, opmEnd: 58.5, gpmSpread: 11.0, fcfSync: 1.05, sharesM: 95,
    roeBias: -24.0, debtRatio: 21, currentRatio: 410, cccDays: 72, payoutRatio: 50,
    avgTurnoverM: 1920, dadScore: 86, wf19_pE: 0.84, wf19_rank1: 0.19, latestCloseMult: 1.02,
    note: '營收脈絡極穩，自由現金流與淨利高度同步；惟營益率已逾50%（高檔空間略受限）。',
  },
  {
    id: '3017', name: '奇鋐', market: '上市', industry: '散熱模組', seed: 103,
    archetype: 'S_PRIME', archetypeTag: '穩定型主軸',
    baseRev: 5100, basePrice: 480, growthAmp: 0.78, priceAmp: 0.36, revNoise: 0.045,
    opmStart: 12.0, opmEnd: 17.6, gpmSpread: 9.5, fcfSync: 0.92, sharesM: 388,
    roeBias: 5.0, debtRatio: 52, currentRatio: 168, cccDays: 55, payoutRatio: 48,
    avgTurnoverM: 4620, dadScore: 88, wf19_pE: 0.82, wf19_rank1: 0.17, latestCloseMult: 1.04,
    note: '水冷出貨帶動月營收穩步上階梯，獲利與營收同步擴張，近6月漲幅克制。',
  },
  {
    id: '6669', name: '緯穎', market: '上市', industry: '雲端伺服器', seed: 104,
    archetype: 'S_PRIME', archetypeTag: '高成長穩定型',
    baseRev: 24000, basePrice: 1780, growthAmp: 0.95, priceAmp: 0.32, revNoise: 0.06,
    opmStart: 6.4, opmEnd: 8.9, gpmSpread: 2.8, fcfSync: 0.88, sharesM: 186,
    roeBias: 18.0, debtRatio: 58, currentRatio: 175, cccDays: 42, payoutRatio: 55,
    avgTurnoverM: 3740, dadScore: 84, wf19_pE: 0.79, wf19_rank1: 0.15, latestCloseMult: 1.03,
    note: '低營益率基期（8.9%）搭配高成長，本益比不到20倍，具備高性價比。',
  },
  {
    id: '2383', name: '台光電', market: '上市', industry: '高速銅箔基板', seed: 105,
    archetype: 'S_PRIME', archetypeTag: '穩定型優等生',
    baseRev: 3900, basePrice: 410, growthAmp: 0.68, priceAmp: 0.42, revNoise: 0.04,
    opmStart: 16.5, opmEnd: 21.8, gpmSpread: 9.2, fcfSync: 0.96, sharesM: 344,
    roeBias: 3.5, debtRatio: 46, currentRatio: 192, cccDays: 64, payoutRatio: 58,
    avgTurnoverM: 3180, dadScore: 89, wf19_pE: 0.86, wf19_rank1: 0.21, latestCloseMult: 1.04,
    note: '營收年增連9月站穩40%以上，三率逐季走升，月均價穩步沿軌道向上。',
  },
  {
    id: '6223', name: '旺矽', market: '上櫃', industry: '半導體探針卡', seed: 106,
    archetype: 'S_PRIME', archetypeTag: '穩定創高型',
    baseRev: 720, basePrice: 520, growthAmp: 0.74, priceAmp: 0.46, revNoise: 0.035,
    opmStart: 18.2, opmEnd: 25.4, gpmSpread: 26.0, fcfSync: 0.91, sharesM: 94,
    roeBias: 0.5, debtRatio: 33, currentRatio: 245, cccDays: 88, payoutRatio: 52,
    avgTurnoverM: 1650, dadScore: 93, wf19_pE: 0.90, wf19_rank1: 0.28, latestCloseMult: 1.04,
    note: '月營收斜率筆直，無急單突兀感，毛利率逾50%，現金流穩健。',
  },

  // === 長期強勢型 (L) 核心候選 ===
  {
    id: '3533', name: '嘉澤', market: '上市', industry: '高速插槽連接器', seed: 201,
    archetype: 'L_PRIME', archetypeTag: '長期強勢領頭',
    baseRev: 2250, basePrice: 1220, growthAmp: 1.15, priceAmp: 0.58, revNoise: 0.04,
    opmStart: 24.0, opmEnd: 31.2, gpmSpread: 18.0, fcfSync: 1.02, sharesM: 112,
    roeBias: -4.0, debtRatio: 26, currentRatio: 320, cccDays: 75, payoutRatio: 46,
    avgTurnoverM: 2240, dadScore: 95, wf19_pE: 0.92, wf19_rank1: 0.34, latestCloseMult: 1.05,
    note: '盤整打底後連續6個月創歷史新高，月均價整齊發散多頭，爸爸模型評分極高。',
  },
  {
    id: '3324', name: '雙鴻', market: '上櫃', industry: '液冷散熱', seed: 202,
    archetype: 'L_PRIME', archetypeTag: '長期強勢型',
    baseRev: 1200, basePrice: 540, growthAmp: 1.25, priceAmp: 0.64, revNoise: 0.05,
    opmStart: 10.5, opmEnd: 16.4, gpmSpread: 11.5, fcfSync: 0.85, sharesM: 90,
    roeBias: 5.5, debtRatio: 49, currentRatio: 185, cccDays: 60, payoutRatio: 42,
    avgTurnoverM: 2980, dadScore: 90, wf19_pE: 0.87, wf19_rank1: 0.26, latestCloseMult: 1.06,
    note: '最新股價明顯高於近6個月月均價，營收創歷史新高且營益率具備倍增彈性。',
  },
  {
    id: '6805', name: '富世達', market: '上市', industry: '伺服器軸承與水冷', seed: 203,
    archetype: 'L_PRIME', archetypeTag: '強勢加速大棒',
    baseRev: 560, basePrice: 610, growthAmp: 1.48, priceAmp: 0.76, revNoise: 0.05,
    opmStart: 14.0, opmEnd: 20.5, gpmSpread: 10.2, fcfSync: 0.89, sharesM: 68,
    roeBias: 7.0, debtRatio: 41, currentRatio: 215, cccDays: 58, payoutRatio: 45,
    avgTurnoverM: 1860, dadScore: 92, wf19_pE: 0.91, wf19_rank1: 0.31, latestCloseMult: 1.05,
    note: '營收創48月新高、3M累計年增陡峭向上，月均價打底整齊起漲，典型大魚型候選。',
  },
  {
    id: '2404', name: '漢唐', market: '上市', industry: '半導體無塵室工程', seed: 204,
    archetype: 'L_PRIME', archetypeTag: '長期強勢工程股',
    baseRev: 4800, basePrice: 310, growthAmp: 0.92, priceAmp: 0.48, revNoise: 0.07,
    opmStart: 9.8, opmEnd: 14.2, gpmSpread: 4.5, fcfSync: 1.12, sharesM: 188,
    roeBias: 16.0, debtRatio: 64, currentRatio: 142, cccDays: 22, payoutRatio: 78,
    avgTurnoverM: 1420, dadScore: 85, wf19_pE: 0.80, wf19_rank1: 0.16, latestCloseMult: 1.04,
    note: '低本益比＋高現金流，營收突破長期平台創新高，月均價線穩步墊高。',
  },
  {
    id: '3131', name: '弘塑', market: '上櫃', industry: '先進封裝濕製程設備', seed: 205,
    archetype: 'L_PRIME', archetypeTag: '設備強勢創高',
    baseRev: 320, basePrice: 1120, growthAmp: 1.32, priceAmp: 0.68, revNoise: 0.06,
    opmStart: 18.0, opmEnd: 24.8, gpmSpread: 21.0, fcfSync: 0.94, sharesM: 29,
    roeBias: 6.0, debtRatio: 39, currentRatio: 228, cccDays: 92, payoutRatio: 62,
    avgTurnoverM: 1580, dadScore: 89, wf19_pE: 0.85, wf19_rank1: 0.22, latestCloseMult: 1.04,
    note: 'CoWoS 設備認列加速，月營收連創歷史新高，月均價沿趨勢線上推。',
  },
  {
    id: '5274', name: '信驊', market: '上櫃', industry: '伺服器管理晶片', seed: 206,
    archetype: 'L_PRIME', archetypeTag: '股王長期強勢',
    baseRev: 440, basePrice: 3250, growthAmp: 1.18, priceAmp: 0.55, revNoise: 0.04,
    opmStart: 42.0, opmEnd: 51.5, gpmSpread: 14.5, fcfSync: 1.08, sharesM: 38,
    roeBias: -15.0, debtRatio: 18, currentRatio: 480, cccDays: 66, payoutRatio: 72,
    avgTurnoverM: 2410, dadScore: 87, wf19_pE: 0.83, wf19_rank1: 0.18, latestCloseMult: 1.03,
    note: '營收創歷史新高、產業龍頭地位穩固；惟營益率51%已高，本益比偏高需比較成長率。',
  },
  {
    id: '6515', name: '穎崴', market: '上市', industry: '測試座與老化測試', seed: 207,
    archetype: 'REBOUND_BASE', archetypeTag: '高處掉下打底回升',
    baseRev: 410, basePrice: 920, growthAmp: 1.1, priceAmp: 0.65, revNoise: 0.05,
    opmStart: 14.5, opmEnd: 22.0, gpmSpread: 21.0, fcfSync: 0.90, sharesM: 35,
    roeBias: 3.0, debtRatio: 29, currentRatio: 265, cccDays: 84, payoutRatio: 55,
    avgTurnoverM: 1290, dadScore: 88, wf19_pE: 0.81, wf19_rank1: 0.20, latestCloseMult: 1.06,
    note: '從高處回落整理近兩年後打底重新起漲（影片強調：打底回升比在天上的漲幅更佳）。',
  },

  // === 短期強勢型 (T) 黃金新鮮度（連 2~3 個月月增） ===
  {
    id: '3081', name: '聯亞', market: '上櫃', industry: '光通訊磊晶片', seed: 301,
    archetype: 'T_FRESH', archetypeTag: '短期強勢黃金期',
    baseRev: 145, basePrice: 195, growthAmp: 1.35, priceAmp: 0.62, revNoise: 0.04,
    opmStart: 4.5, opmEnd: 11.8, gpmSpread: 22.0, fcfSync: 0.84, sharesM: 92,
    roeBias: 1.0, debtRatio: 22, currentRatio: 360, cccDays: 78, payoutRatio: 35,
    avgTurnoverM: 1740, dadScore: 86, wf19_pE: 0.84, wf19_rank1: 0.25, latestCloseMult: 1.07,
    note: '低檔整齊打底後連續3個月月增、營收剛轉強，營益率由4.5%翻升至11.8%期望值高。',
  },
  {
    id: '4979', name: '華星光', market: '上櫃', industry: '矽光子與光收發模組', seed: 302,
    archetype: 'T_FRESH', archetypeTag: '短期強勢轉強',
    baseRev: 260, basePrice: 148, growthAmp: 1.28, priceAmp: 0.58, revNoise: 0.045,
    opmStart: 6.2, opmEnd: 13.4, gpmSpread: 9.5, fcfSync: 0.82, sharesM: 141,
    roeBias: 2.5, debtRatio: 34, currentRatio: 235, cccDays: 65, payoutRatio: 40,
    avgTurnoverM: 2150, dadScore: 83, wf19_pE: 0.81, wf19_rank1: 0.21, latestCloseMult: 1.06,
    note: '月營收連續3個月增溫，月均價線結束橫盤開始上彎，符合短期強勢新鮮度2~3月區間。',
  },
  {
    id: '6187', name: '萬潤', market: '上櫃', industry: '自動化與封裝設備', seed: 303,
    archetype: 'T_FRESH', archetypeTag: '短期強勢新星',
    baseRev: 340, basePrice: 285, growthAmp: 1.42, priceAmp: 0.66, revNoise: 0.045,
    opmStart: 8.4, opmEnd: 16.5, gpmSpread: 23.0, fcfSync: 0.88, sharesM: 86,
    roeBias: 3.0, debtRatio: 37, currentRatio: 220, cccDays: 82, payoutRatio: 48,
    avgTurnoverM: 1920, dadScore: 87, wf19_pE: 0.85, wf19_rank1: 0.23, latestCloseMult: 1.06,
    note: '拿掉最新一個月仍具明顯成長（非單月急單），低基期營益率爆發力佳。',
  },
  {
    id: '8996', name: '高力', market: '上市', industry: '熱能與液冷板式熱交換器', seed: 304,
    archetype: 'T_FRESH', archetypeTag: '短期打底突破',
    baseRev: 360, basePrice: 310, growthAmp: 1.22, priceAmp: 0.54, revNoise: 0.04,
    opmStart: 12.0, opmEnd: 17.5, gpmSpread: 14.0, fcfSync: 0.90, sharesM: 89,
    roeBias: 2.0, debtRatio: 43, currentRatio: 195, cccDays: 76, payoutRatio: 50,
    avgTurnoverM: 1380, dadScore: 81, wf19_pE: 0.76, wf19_rank1: 0.14, latestCloseMult: 1.05,
    note: '盤整結束後近3個月營收逐月墊高，月均價線打底整齊剛轉強。',
  },
  {
    id: '2455', name: '全新', market: '上市', industry: '化合物半導體磊晶', seed: 305,
    archetype: 'T_FRESH', archetypeTag: '短期轉強低基期',
    baseRev: 240, basePrice: 142, growthAmp: 1.18, priceAmp: 0.48, revNoise: 0.04,
    opmStart: 16.0, opmEnd: 21.0, gpmSpread: 20.0, fcfSync: 0.95, sharesM: 185,
    roeBias: -2.0, debtRatio: 25, currentRatio: 310, cccDays: 70, payoutRatio: 65,
    avgTurnoverM: 1120, dadScore: 79, wf19_pE: 0.74, wf19_rank1: 0.12, latestCloseMult: 1.04,
    note: '近3月營收動能復甦，6個月股價尚未大漲，具安全邊際與動能起點。',
  },
  {
    id: '3363', name: '上詮', market: '上櫃', industry: 'CPO光纖陣列', seed: 306,
    archetype: 'T_TOO_FRESH', archetypeTag: '太新鮮（等一個月）',
    baseRev: 130, basePrice: 182, growthAmp: 1.0, priceAmp: 0.5, revNoise: 0.04,
    opmStart: 3.5, opmEnd: 7.2, gpmSpread: 14.0, fcfSync: 0.72, sharesM: 99,
    roeBias: 1.0, debtRatio: 31, currentRatio: 260, cccDays: 74, payoutRatio: 30,
    avgTurnoverM: 1680, dadScore: 68, wf19_pE: 0.58, wf19_rank1: 0.06, latestCloseMult: 1.06,
    note: '連續月增僅 1 個月（太新鮮），按影片紀律建議「再等一個月確認延續性」。',
  },

  // === 經典警訊 / 扣分 / 換股教材股 ===
  {
    id: '1519', name: '華城', market: '上市', industry: '重電變壓器', seed: 401,
    archetype: 'OLD_EXPENSIVE', archetypeTag: '老＋高PE＋已大漲',
    baseRev: 1150, basePrice: 360, growthAmp: 1.0, priceAmp: 1.2, revNoise: 0.05,
    opmStart: 17.0, opmEnd: 22.5, gpmSpread: 13.0, fcfSync: 0.85, sharesM: 287,
    roeBias: 5.0, debtRatio: 56, currentRatio: 162, cccDays: 85, payoutRatio: 55,
    avgTurnoverM: 3450, dadScore: 62, wf19_pE: 0.48, wf19_rank1: 0.04, latestCloseMult: 1.02,
    note: '趨勢已延續近2年偏老＋本益比遠高於成長率＋近6月漲幅超100%，觸發「三者都有就不買」。',
  },
  {
    id: '2368', name: '金像電', market: '上市', industry: 'AI伺服器PCB', seed: 402,
    archetype: 'WEAKENING_HOLD', archetypeTag: '持股轉弱警訊',
    baseRev: 2700, basePrice: 175, growthAmp: 0.9, priceAmp: 0.6, revNoise: 0.03,
    opmStart: 16.0, opmEnd: 19.5, gpmSpread: 10.0, fcfSync: 0.92, sharesM: 492,
    roeBias: 4.0, debtRatio: 44, currentRatio: 198, cccDays: 66, payoutRatio: 52,
    avgTurnoverM: 2560, dadScore: 54, wf19_pE: 0.35, wf19_rank1: 0.02, latestCloseMult: 0.96,
    note: '示範現有持股轉弱：近2月營收未創新高、最新月減逾10%且月均價線下彎，應啟動比較原則換股。',
  },
  {
    id: '3443', name: '創意', market: '上市', industry: 'ASIC設計服務', seed: 403,
    archetype: 'SPIKE_TRAP', archetypeTag: '單月急單突兀',
    baseRev: 2150, basePrice: 1180, growthAmp: 1.0, priceAmp: 0.4, revNoise: 0.05,
    opmStart: 14.0, opmEnd: 15.8, gpmSpread: 16.0, fcfSync: 0.95, sharesM: 134,
    roeBias: 5.0, debtRatio: 42, currentRatio: 205, cccDays: 48, payoutRatio: 58,
    avgTurnoverM: 2890, dadScore: 47, wf19_pE: 0.39, wf19_rank1: 0.03, latestCloseMult: 1.04,
    revNote: '單月 NRE 集中認列',
    note: '靠單月集中認列暴衝一根，拿掉最新一個月幾無成長（急單大扣分，成功不多）。',
  },
  {
    id: '6414', name: '樺漢', market: '上市', industry: '工業電腦', seed: 404,
    archetype: 'PROFIT_LAG', archetypeTag: '營收起但獲利落後',
    baseRev: 9800, basePrice: 270, growthAmp: 0.95, priceAmp: 0.45, revNoise: 0.05,
    opmStart: 6.8, opmEnd: 3.9, gpmSpread: 14.5, fcfSync: 0.42, sharesM: 137,
    roeBias: 2.0, debtRatio: 67, currentRatio: 138, cccDays: 74, payoutRatio: 55,
    avgTurnoverM: 640, dadScore: 58, wf19_pE: 0.44, wf19_rank1: 0.03, latestCloseMult: 1.01,
    note: '營收雖成長但營益率一季比一季滑落（6.8%→3.9%），且自由現金流跟不上淨利，扣分最多。',
  },
  {
    id: '2395', name: '研華', market: '上市', industry: '工業電腦龍頭', seed: 405,
    archetype: 'MARATHON', archetypeTag: '馬拉松型不加速',
    baseRev: 5400, basePrice: 345, growthAmp: 0.3, priceAmp: 0.2, revNoise: 0.02,
    opmStart: 17.5, opmEnd: 18.2, gpmSpread: 21.5, fcfSync: 1.04, sharesM: 862,
    roeBias: 2.0, debtRatio: 28, currentRatio: 280, cccDays: 80, payoutRatio: 74,
    avgTurnoverM: 920, dadScore: 52, wf19_pE: 0.28, wf19_rank1: 0.01, latestCloseMult: 1.00,
    note: '體質優良但屬長期穩定不加速的「馬拉松型」，缺少成長加速切入點。',
  },
  {
    id: '6788', name: '華景電', market: '上櫃', industry: '微污染防治設備', seed: 406,
    archetype: 'LOW_LIQUIDITY', archetypeTag: '流動性不足(<1億)',
    baseRev: 165, basePrice: 188, growthAmp: 1.0, priceAmp: 0.5, revNoise: 0.04,
    opmStart: 22.0, opmEnd: 27.5, gpmSpread: 26.0, fcfSync: 0.96, sharesM: 36,
    roeBias: 1.0, debtRatio: 24, currentRatio: 340, cccDays: 62, payoutRatio: 56,
    avgTurnoverM: 58, dadScore: 84, wf19_pE: 0.72, wf19_rank1: 0.11, latestCloseMult: 1.03,
    note: '營收與獲利圖形皆優，但日均成交值僅 0.58 億元（低於 1 億不買原則）。',
  },
  {
    id: '2330', name: '台積電', market: '上市', industry: '晶圓代工（大型權值）', seed: 407,
    archetype: 'S_PRIME', archetypeTag: '大型權值股',
    baseRev: 215000, basePrice: 820, growthAmp: 0.52, priceAmp: 0.30, revNoise: 0.035,
    opmStart: 42.0, opmEnd: 46.8, gpmSpread: 11.0, fcfSync: 0.98, sharesM: 25932,
    roeBias: -14.0, debtRatio: 36, currentRatio: 240, cccDays: 45, payoutRatio: 44,
    avgTurnoverM: 38500, dadScore: 76, wf19_pE: 0.55, wf19_rank1: 0.05, latestCloseMult: 1.02,
    note: '基本面頂尖但屬超大型權值股，與大盤連動度高（影片提醒：大型股勝率較低）。',
  },
  {
    id: '3036', name: '文曄', market: '上市', industry: 'IC通路併購', seed: 408,
    archetype: 'SPIKE_TRAP', archetypeTag: '併購突兀警訊',
    baseRev: 54000, basePrice: 112, growthAmp: 1.0, priceAmp: 0.3, revNoise: 0.04,
    opmStart: 1.8, opmEnd: 1.6, gpmSpread: 2.3, fcfSync: 0.35, sharesM: 1110,
    roeBias: 8.0, debtRatio: 74, currentRatio: 132, cccDays: 68, payoutRatio: 45,
    avgTurnoverM: 1210, dadScore: 41, wf19_pE: 0.25, wf19_rank1: 0.01, latestCloseMult: 0.99,
    revNote: '含併購認列影響',
    note: '營收因併購大幅跳升但屬非有機成長（突兀扣分），營益率低且無顯著改善。',
  },
  {
    id: '3653', name: '健策', market: '上市', industry: '均熱片與導線架', seed: 409,
    archetype: 'L_PRIME', archetypeTag: '高價長期強勢',
    baseRev: 1080, basePrice: 1180, growthAmp: 1.05, priceAmp: 0.52, revNoise: 0.04,
    opmStart: 22.0, opmEnd: 28.5, gpmSpread: 14.0, fcfSync: 1.01, sharesM: 142,
    roeBias: -2.0, debtRatio: 27, currentRatio: 350, cccDays: 71, payoutRatio: 52,
    avgTurnoverM: 2180, dadScore: 91, wf19_pE: 0.89, wf19_rank1: 0.27, latestCloseMult: 1.04,
    note: '營收創48月新高、月均價線穩健多頭，自由現金流同步淨利，近6月漲幅尚在合理區間。',
  },
];

export function createInitialDataset() {
  return STOCK_SPECS.map(buildStockProfile);
}

// 預設 5 檔現有持股（以成本等權各 100 萬，總成本 500 萬）
// 刻意放入一檔「2368 金像電（持股轉弱）」讓使用者一打開就能體驗比較原則換股試算！
export const DEFAULT_PORTFOLIO = [
  { id: '3533', buyDate: '2026-07-13', buyPrice: 1480, shares: 676, template: 'L' },
  { id: '6223', buyDate: '2026-08-12', buyPrice: 695, shares: 1439, template: 'S' },
  { id: '3665', buyDate: '2026-09-11', buyPrice: 465, shares: 2151, template: 'S' },
  { id: '6805', buyDate: '2026-10-12', buyPrice: 825, shares: 1212, template: 'L' },
  { id: '2368', buyDate: '2026-06-11', buyPrice: 285, shares: 3509, template: 'L' },
];
