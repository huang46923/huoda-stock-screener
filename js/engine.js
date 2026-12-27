// 達人選股系統 — 核心計算、三範本篩選、扣分制診斷、換股警訊引擎
// 嚴格對應 PDF（原話與紀錄摘要）與資料基礎文件之定義

export function computeStockMetrics(stock) {
  const m = stock.monthly;
  const n = m.length;

  // 逐月衍生計算：3M均、12M均、單月YoY、3M累計YoY、12M累計YoY、單月MoM、1-2月合併年增
  const series = m.map((row, i) => {
    const rev = row.rev;
    const ma3 = i >= 2 ? (m[i].rev + m[i - 1].rev + m[i - 2].rev) / 3 : null;
    const ma12 = i >= 11 ? m.slice(i - 11, i + 1).reduce((s, x) => s + x.rev, 0) / 12 : null;
    const yoy = i >= 12 && m[i - 12].rev > 0 ? ((rev - m[i - 12].rev) / m[i - 12].rev) * 100 : null;
    const mom = i >= 1 && m[i - 1].rev > 0 ? ((rev - m[i - 1].rev) / m[i - 1].rev) * 100 : null;

    let cum3Yoy = null;
    if (i >= 14) {
      const cur3 = m[i].rev + m[i - 1].rev + m[i - 2].rev;
      const prev3 = m[i - 12].rev + m[i - 13].rev + m[i - 14].rev;
      if (prev3 > 0) cum3Yoy = ((cur3 - prev3) / prev3) * 100;
    }

    let cum12Yoy = null;
    if (i >= 23) {
      const cur12 = m.slice(i - 11, i + 1).reduce((s, x) => s + x.rev, 0);
      const prev12 = m.slice(i - 23, i - 11).reduce((s, x) => s + x.rev, 0);
      if (prev12 > 0) cum12Yoy = ((cur12 - prev12) / prev12) * 100;
    }

    // 農曆年 1、2 月合併年增率（2月時自動計算 1+2 月）
    let lnyCombinedYoy = null;
    const monthNum = Number(row.ym.split('-')[1]);
    if (monthNum === 2 && i >= 13) {
      const cur = m[i].rev + m[i - 1].rev;
      const prev = m[i - 12].rev + m[i - 13].rev;
      if (prev > 0) lnyCombinedYoy = ((cur - prev) / prev) * 100;
    }

    return {
      ...row,
      ma3: ma3 !== null ? round1(ma3) : null,
      ma12: ma12 !== null ? round1(ma12) : null,
      yoy: yoy !== null ? round1(yoy) : null,
      mom: mom !== null ? round1(mom) : null,
      cum3Yoy: cum3Yoy !== null ? round1(cum3Yoy) : null,
      cum12Yoy: cum12Yoy !== null ? round1(cum12Yoy) : null,
      lnyCombinedYoy: lnyCombinedYoy !== null ? round1(lnyCombinedYoy) : null,
    };
  });

  const last = series[n - 1];
  const prev = series[n - 2];
  const prev2 = series[n - 3];

  // 歷史最高營收 / 近12月高
  const maxRevAll = Math.max(...series.map(x => x.rev));
  const maxRevPrev47 = Math.max(...series.slice(0, n - 1).map(x => x.rev));
  const maxRev12 = Math.max(...series.slice(n - 12).map(x => x.rev));
  const isNewHighAll = last.rev >= maxRevAll * 0.999;
  const isNewHigh12 = last.rev >= maxRev12 * 0.999;
  const prevMonthWasHigh = prev.rev >= Math.max(...series.slice(0, n - 2).map(x => x.rev)) * 0.999;
  const noNewHighLast2M = !isNewHighAll && !prevMonthWasHigh;
  const distFromHighPct = round1(((last.rev - maxRevAll) / maxRevAll) * 100);

  // 連續年增為正的月數（趨勢年齡）
  let consecYoyPos = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (series[i].yoy !== null && series[i].yoy > 0) consecYoyPos++;
    else break;
  }

  // 連續月增為正的月數（短期強勢新鮮度）
  let consecMomPos = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (series[i].mom !== null && series[i].mom > 0) consecMomPos++;
    else break;
  }

  // 3 個月累積年增連續成長月數（核心指標）
  let consecCum3Up = 0;
  for (let i = n - 1; i >= 1; i--) {
    if (series[i].cum3Yoy !== null && series[i - 1].cum3Yoy !== null && series[i].cum3Yoy > series[i - 1].cum3Yoy) {
      consecCum3Up++;
    } else break;
  }

  // 急單檢核：「拿掉最新一個月仍有成長，才不是急單」
  const prevCum3Yoy = prev.cum3Yoy ?? 0;
  const prevYoy = prev.yoy ?? 0;
  const isSingleMonthSpike =
    (last.yoy !== null && last.yoy > 35 && prevYoy < 8 && prevCum3Yoy < 8) ||
    Boolean(stock.revNote && /集中|急單|併購/.test(stock.revNote));

  // 年增率是否跌到近 7 個月最低，或連 2 月低於 40%
  const last7YoYs = series.slice(n - 7).map(x => x.yoy ?? 0);
  const yoyIs7MLow = last.yoy !== null && last.yoy <= Math.min(...last7YoYs) + 0.05;
  const yoyUnder40For2M = (last.yoy ?? 0) < 40 && (prev.yoy ?? 0) < 40;

  // 月均價分析（每個月的平均價，不是日K均線）
  const last6PriceAvgs = series.slice(n - 6).map(x => x.priceAvg);
  const maxPriceAvg6M = Math.max(...last6PriceAvgs);
  const aboveLast6MPriceAvg = stock.latestClose > maxPriceAvg6M;
  const priceAvgSlope1M = round1(((last.priceAvg - prev.priceAvg) / prev.priceAvg) * 100);
  const priceAvgSlope3M = round1(((last.priceAvg - series[n - 4].priceAvg) / series[n - 4].priceAvg) * 100);
  const priceAvgCurvingDown = last.priceAvg < prev.priceAvg * 0.992 || (last.priceAvg <= prev.priceAvg && prev.priceAvg < prev2.priceAvg);
  const priceAvgFlat = Math.abs(priceAvgSlope1M) < 1.0 && priceAvgSlope3M < 3;

  // 近 6 個月股價漲幅
  const price6MAgo = series[n - 7].priceAvg;
  const gain6M = round1(((stock.latestClose - price6MAgo) / price6MAgo) * 100);

  // 季報獲利與現金流
  const q = stock.quarterly;
  const qn = q.length;
  const latestQ = q[qn - 1];
  const prevQ = q[qn - 2] || latestQ;
  const prev2Q = q[qn - 3] || prevQ;
  const last4Q = q.slice(Math.max(0, qn - 4));
  const epsTTM = round2(last4Q.reduce((s, x) => s + x.eps, 0));
  const epsAnnualized1Q = round2(latestQ.eps * 4);
  const peTTM = epsTTM > 0
    ? round1(stock.latestClose / epsTTM)
    : (stock.officialPe > 0 ? round1(stock.officialPe) : null);
  const peAnnualized = epsAnnualized1Q > 0 ? round1(stock.latestClose / epsAnnualized1Q) : null;

  // 營益率趨勢（是否一季比一季差）
  const opmDeclining2Q = latestQ.opm < prevQ.opm && prevQ.opm < prev2Q.opm;
  const opmRising = latestQ.opm >= prevQ.opm;
  const opmHighWarning = latestQ.opm >= 20;

  // 自由現金流與淨利同步性（近4季）
  const sumNetIncome4Q = last4Q.reduce((s, x) => s + x.netIncome, 0);
  const sumFcf4Q = last4Q.reduce((s, x) => s + x.fcf, 0);
  const fcfSyncRatio = sumNetIncome4Q > 0 ? round2(sumFcf4Q / sumNetIncome4Q) : 0;

  // 本益比對比成長率（成長 20% 給 20 倍、40%+ 給 40 倍）
  const growthRef = Math.max(0, last.cum3Yoy ?? last.yoy ?? 0);
  const fairPeCap = growthRef >= 40 ? Math.min(45, growthRef) : Math.max(10, growthRef);
  const peExceedsGrowth = peTTM !== null && peTTM > Math.max(fairPeCap, 15);

  // === 三張官方範本資格（S 穩定型 / L 長期強勢型 / T 短期強勢型） ===
  const passLiquidity = stock.avgTurnoverM >= 100; // 日均成交值 >= 1 億
  const isMegaCap = stock.avgTurnoverM > 20000; // 超大型權值股提示

  // S 穩定型：3M累計年增 >= 25%、單月年增 >= 20%、營益率穩定向上、PE合理
  const eligibleS =
    (last.cum3Yoy ?? 0) >= 25 &&
    (last.yoy ?? 0) >= 20 &&
    !opmDeclining2Q &&
    latestQ.opm >= 6 &&
    !isSingleMonthSpike;

  // L 長期強勢型：營收創高(或距高點3%內) + 最新股價高於近6個月月均價 + 3M累計年增 > 15%
  const eligibleL =
    (isNewHigh12 || distFromHighPct > -3) &&
    aboveLast6MPriceAvg &&
    (last.cum3Yoy ?? 0) >= 15 &&
    !priceAvgCurvingDown;

  // T 短期強勢型：連續月增 >= 1 且 <= 6、月均價向上、非過老長期多頭
  const eligibleT =
    consecMomPos >= 1 &&
    consecMomPos <= 6 &&
    (last.mom ?? 0) > 3 &&
    priceAvgSlope1M > 0 &&
    !isSingleMonthSpike;

  const templates = [];
  if (eligibleS) templates.push('S');
  if (eligibleL) templates.push('L');
  if (eligibleT) templates.push('T');

  // === 智慧選股分數 (0-4 分：成長 / 穩定 / 動能 / 安全) ===
  const scoreGrowth = clamp(
    ((last.cum3Yoy ?? 0) >= 50 ? 2 : (last.cum3Yoy ?? 0) >= 25 ? 1.5 : (last.cum3Yoy ?? 0) >= 10 ? 0.8 : 0) +
    (consecCum3Up >= 3 ? 1.2 : consecCum3Up >= 1 ? 0.6 : 0) +
    (isNewHighAll ? 0.8 : isNewHigh12 ? 0.4 : 0),
    0, 4
  );
  const scoreStability = clamp(
    (isSingleMonthSpike ? 0.3 : 1.5) +
    (opmRising ? 1.3 : opmDeclining2Q ? 0.2 : 0.7) +
    (fcfSyncRatio >= 0.75 ? 1.2 : fcfSyncRatio >= 0.5 ? 0.7 : 0.2),
    0, 4
  );
  const scoreMomentum = clamp(
    (aboveLast6MPriceAvg ? 1.6 : 0.4) +
    (priceAvgSlope1M > 2 ? 1.2 : priceAvgSlope1M > 0 ? 0.7 : 0) +
    (priceAvgSlope3M > 8 ? 1.2 : priceAvgSlope3M > 2 ? 0.7 : 0.2),
    0, 4
  );
  const scoreSafety = clamp(
    (!peExceedsGrowth ? 1.5 : 0.4) +
    (gain6M < 50 ? 1.2 : gain6M < 100 ? 0.7 : 0.1) +
    (latestQ.debtRatio < 55 ? 0.7 : 0.3) +
    (passLiquidity ? 0.6 : 0),
    0, 4
  );

  // === 豁達扣分制診斷（缺點是扣分，不是刪除）===
  // 滿分 100，依 5 大優先順序（營收 > 獲利 > 6M漲幅 > 本益比對比成長 > 現金流）扣分
  let huodaScore = 100;
  const deductions = [];
  const highlights = [];

  // 1. 營收主軸檢核
  if (isSingleMonthSpike) {
    huodaScore -= 28;
    deductions.push({ level: 'critical', category: '營收', points: -28, text: '營收突兀（單月急單/集中認列/併購），拿掉最新月幾無成長' });
  }
  if ((last.cum3Yoy ?? 0) < 15) {
    huodaScore -= 18;
    deductions.push({ level: 'warn', category: '營收', points: -18, text: `3個月累積年增僅 ${last.cum3Yoy ?? 0}%，欠缺成長加速切入點` });
  } else if (consecCum3Up >= 3) {
    highlights.push(`3個月累積營收年增連續 ${consecCum3Up} 個月加速（核心指標）`);
  }
  if (isNewHighAll) {
    highlights.push('單月營收創 48 個月歷史新高');
  } else if ((last.mom ?? 0) < -5 && !prevMonthWasHigh) {
    huodaScore -= 16;
    deductions.push({ level: 'critical', category: '營收', points: -16, text: `未創高且單月月減 ${last.mom}%（沒創高的月減不可忍）` });
  }

  // 趨勢新鮮度 / 過老檢核
  const isOldTrend = (eligibleL && consecYoyPos > 12) || (!eligibleL && consecYoyPos > 18);
  const isSlightlyOld = (eligibleL && consecYoyPos > 6 && consecYoyPos <= 12) || (eligibleS && consecYoyPos > 12 && consecYoyPos <= 18);
  if (isOldTrend) {
    huodaScore -= 14;
    deductions.push({ level: 'warn', category: '營收', points: -14, text: `年增連續為正已達 ${consecYoyPos} 個月（趨勢滿老，台灣公司加速極限約1~2年）` });
  } else if (isSlightlyOld) {
    huodaScore -= 6;
    deductions.push({ level: 'info', category: '營收', points: -6, text: `年增連續為正 ${consecYoyPos} 個月（趨勢偏老）` });
  }
  if (eligibleT && !eligibleL && !eligibleS) {
    if (consecMomPos === 1) {
      huodaScore -= 10;
      deductions.push({ level: 'warn', category: '營收', points: -10, text: '短期強勢連續月增僅 1 個月太新鮮，建議再等一個月' });
    } else if (consecMomPos >= 2 && consecMomPos <= 3) {
      highlights.push(`短期強勢連 ${consecMomPos} 個月月增，處於 2~3 月黃金新鮮期`);
    }
  }

  // 2. 月均價與技術位階
  if (priceAvgCurvingDown) {
    huodaScore -= 18;
    deductions.push({ level: 'critical', category: '月均價', points: -18, text: `月均價線下彎（月變動 ${priceAvgSlope1M}%），強勢股轉弱警訊` });
  } else if (aboveLast6MPriceAvg) {
    highlights.push('最新股價站穩近 6 個月月均價之上（長期強勢多頭結構）');
  }

  // 3. 獲利指標（營益率最重要）
  if (opmDeclining2Q) {
    huodaScore -= 22;
    deductions.push({ level: 'critical', category: '獲利', points: -22, text: `營收成長但營益率連季下滑（${prev2Q.opm}% → ${prevQ.opm}% → ${latestQ.opm}%），扣分最多` });
  } else if (opmRising) {
    highlights.push(`營益率持續擴張（最新 ${latestQ.opm}%），獲利跟上營收`);
  }
  if (opmHighWarning && latestQ.opm > 30) {
    huodaScore -= 4;
    deductions.push({ level: 'info', category: '獲利', points: -4, text: `營益率已達 ${latestQ.opm}%（逾20%公司僅約10%，再翻倍上升空間有限）` });
  } else if ((eligibleL || eligibleT) && latestQ.opm >= 6 && latestQ.opm <= 16 && opmRising) {
    highlights.push(`營益率 ${latestQ.opm}% 處低中基期且向上，具翻倍期望值`);
  }

  // 4. 近 6 月漲幅
  if (eligibleS && !eligibleL && gain6M > 50) {
    huodaScore -= 10;
    deductions.push({ level: 'warn', category: '漲幅', points: -10, text: `穩定型近 6 月漲幅 ${gain6M}% 超過 50% 門檻` });
  } else if (gain6M > 100) {
    huodaScore -= 14;
    deductions.push({ level: 'warn', category: '漲幅', points: -14, text: `近 6 月股價漲幅 ${gain6M}% 超過 100%，追高風險增` });
  }

  // 5. 本益比對比成長率
  if (peTTM === null) {
    huodaScore -= 15;
    deductions.push({ level: 'warn', category: '本益比', points: -15, text: '近四季 EPS 非正，無法以本益比評價' });
  } else {
    if (peExceedsGrowth) {
      huodaScore -= 11;
      deductions.push({ level: 'warn', category: '本益比', points: -11, text: `本益比 ${peTTM}x 高於參考成長率上限（${round1(fairPeCap)}x）` });
    } else {
      highlights.push(`本益比 ${peTTM}x 低於成長率（${round1(growthRef)}%），估值具優勢`);
    }
    if (eligibleS && !eligibleL && peTTM > 30) {
      huodaScore -= 8;
      deductions.push({ level: 'warn', category: '本益比', points: -8, text: `穩定型本益比 ${peTTM}x > 30（歷史賺錢案例幾乎都在 27 倍以下）` });
    }
  }

  // 6. 現金流同步性
  if (fcfSyncRatio < 0.5) {
    huodaScore -= 8;
    deductions.push({ level: 'warn', category: '現金流', points: -8, text: `近 4 季自由現金流 / 淨利僅 ${Math.round(fcfSyncRatio * 100)}%，現金品質落後` });
  } else if (fcfSyncRatio >= 0.85) {
    highlights.push(`自由現金流與淨利高度同步（${Math.round(fcfSyncRatio * 100)}%）`);
  }

  // 7. 流動性與三合一不買紅牌
  if (!passLiquidity) {
    huodaScore -= 25;
    deductions.push({ level: 'critical', category: '流動性', points: -25, text: `日均成交值 ${(stock.avgTurnoverM / 100).toFixed(2)} 億元，低於 1 億不買紅線` });
  }
  if (isMegaCap) {
    huodaScore -= 10;
    deductions.push({ level: 'info', category: '規模', points: -10, text: '超大型權值股與大盤高度連動，系統歷史勝率偏低' });
  }

  const tripleRedCard = isOldTrend && peExceedsGrowth && gain6M > 100;
  if (tripleRedCard) {
    huodaScore -= 15;
    deductions.push({ level: 'critical', category: '紀律紅牌', points: -15, text: '「老＋高本益比＋已漲一大段」三者齊聚 → 依影片紀律不買！' });
  }

  huodaScore = Math.max(0, Math.min(100, Math.round(huodaScore)));

  // === 持股賣出警訊檢核（依 PDF 第 2–3 頁賣出與換股規則） ===
  const sellAlerts = [];
  // 穩定型硬規則：年增率轉負立即賣
  if ((last.yoy ?? 0) < 0) {
    sellAlerts.push({ severity: 'hard', type: 'S', text: `單月年增率轉負 (${last.yoy}%) → 穩定型硬規則立即賣出` });
  }
  if (yoyIs7MLow || yoyUnder40For2M) {
    sellAlerts.push({
      severity: 'warn',
      type: 'S',
      text: `${yoyIs7MLow ? '年增率跌至近 7 個月最低' : ''}${yoyIs7MLow && yoyUnder40For2M ? '且' : ''}${yoyUnder40For2M ? '連 2 月低於 40%' : ''} → 穩定型依比較原則評估換股`,
    });
  }
  // 強勢型賣出條件（必須搭配月均價下彎）
  if ((last.mom ?? 0) < -10 && priceAvgCurvingDown) {
    sellAlerts.push({ severity: 'hard', type: 'L/T', text: `近 1 月月增 ${last.mom}% < -10% 且月均價下彎 → 觸發強勢型賣出條件` });
  }
  if (noNewHighLast2M && priceAvgCurvingDown) {
    sellAlerts.push({ severity: 'hard', type: 'L/T', text: '近 2 月營收未創新高且月均價下彎 → 觸發強勢型賣出條件' });
  }
  if ((last.mom ?? 0) < -5 && !priceAvgCurvingDown && priceAvgFlat) {
    sellAlerts.push({ severity: 'warn', type: 'L/T', text: '營收轉弱且月均價走平 → 不再給一個月，依比較原則直接換' });
  } else if ((last.mom ?? 0) < -5 && !priceAvgCurvingDown) {
    sellAlerts.push({ severity: 'watch', type: 'L/T', text: '營收轉弱但月均價仍強 → 可再給一個月觀察（勿因雜訊把大魚腰斬）' });
  }

  return {
    ...stock,
    series,
    metrics: {
      latestRev: last.rev,
      yoy: last.yoy,
      mom: last.mom,
      cum3Yoy: last.cum3Yoy,
      cum12Yoy: last.cum12Yoy,
      ma3: last.ma3,
      ma12: last.ma12,
      isNewHighAll,
      isNewHigh12,
      distFromHighPct,
      consecYoyPos,
      consecMomPos,
      consecCum3Up,
      isSingleMonthSpike,
      yoyIs7MLow,
      yoyUnder40For2M,
      aboveLast6MPriceAvg,
      maxPriceAvg6M: round1(maxPriceAvg6M),
      priceAvgSlope1M,
      priceAvgSlope3M,
      priceAvgCurvingDown,
      priceAvgFlat,
      gain6M,
      latestOpm: latestQ.opm,
      latestGpm: latestQ.gpm,
      latestNpm: latestQ.npm,
      latestRoe: latestQ.roe,
      latestDebtRatio: latestQ.debtRatio,
      opmDeclining2Q,
      opmRising,
      epsTTM,
      epsAnnualized1Q,
      peTTM,
      peAnnualized,
      fairPeCap: round1(fairPeCap),
      peExceedsGrowth,
      fcfSyncRatio,
      passLiquidity,
      isMegaCap,
      tripleRedCard,
      templates,
      eligibleS,
      eligibleL,
      eligibleT,
      smartScore: {
        growth: round1(scoreGrowth),
        stability: round1(scoreStability),
        momentum: round1(scoreMomentum),
        safety: round1(scoreSafety),
        total: round1(scoreGrowth + scoreStability + scoreMomentum + scoreSafety),
      },
      huodaScore,
      deductions,
      highlights,
      sellAlerts,
    },
  };
}

export function round1(v) {
  return Math.round(v * 10) / 10;
}
export function round2(v) {
  return Math.round(v * 100) / 100;
}
export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// === 5檔持股「以成本平均」換股再平衡計算器 ===
// 豁達核心資金規則：「以成本平均，不以市值平均；換股時賣一點原持股補到新股票，讓每家成本一樣。」
export function calculateEqualCostSwitch(holdings, stocksMap, sellId, buyId, extraCash = 0) {
  const enriched = holdings.map(h => {
    const s = stocksMap.get(h.id);
    const price = s ? s.latestClose : h.buyPrice;
    const costBasis = Math.round(h.shares * h.buyPrice);
    const marketValue = Math.round(h.shares * price);
    const pnl = marketValue - costBasis;
    const pnlPct = costBasis > 0 ? round1((pnl / costBasis) * 100) : 0;
    return { ...h, name: s?.name || h.id, price, costBasis, marketValue, pnl, pnlPct };
  });

  const sellHolding = enriched.find(h => h.id === sellId);
  const buyStock = stocksMap.get(buyId);
  if (!sellHolding || !buyStock) return null;

  const remaining = enriched.filter(h => h.id !== sellId);
  // 賣出舊股所得現金 + 額外投入資金
  const cashFromSale = sellHolding.marketValue + Number(extraCash || 0);
  // 剩餘 4 檔目前總成本 + 新買進資金，分攤成 5 份等成本（依原規則：保留高市值飆股不以市值平均，僅調整成本使 5 檔投入成本相同）
  const remainingCostSum = remaining.reduce((s, h) => s + h.costBasis, 0);
  const totalCapitalAfterSwitch = remainingCostSum + cashFromSale;
  const targetCostPerStock = Math.round(totalCapitalAfterSwitch / (remaining.length + 1));

  // 若舊股賣出金額不足 targetCostPerStock，從剩餘持股按比例微幅賣出補齊成本差額
  const shortfall = targetCostPerStock - cashFromSale;
  const adjustments = remaining.map(h => {
    const costDiff = h.costBasis - targetCostPerStock; // >0 表示原成本高於新目標成本，應微幅減碼補新股
    const trimAmount = Math.max(0, Math.round(costDiff));
    const trimShares = h.price > 0 ? Math.floor(trimAmount / h.price) : 0;
    const actualTrimCash = Math.round(trimShares * h.price);
    const newShares = Math.max(0, h.shares - trimShares);
    // 按比例降低成本基準
    const newCostBasis = h.shares > 0 ? Math.round(h.costBasis * (newShares / h.shares)) : 0;
    return {
      ...h,
      trimShares,
      actualTrimCash,
      newShares,
      newCostBasis,
      newMarketValue: Math.round(newShares * h.price),
      action: trimShares > 0 ? `微幅減碼 ${trimShares.toLocaleString()} 股（補新股成本）` : '原持股不動（保留飆股市值）',
    };
  });

  const totalTrimCash = adjustments.reduce((s, a) => s + a.actualTrimCash, 0);
  const buyBudget = cashFromSale + totalTrimCash;
  const buyShares = buyStock.latestClose > 0 ? Math.floor(buyBudget / buyStock.latestClose) : 0;
  const buyCost = Math.round(buyShares * buyStock.latestClose);
  const leftoverCash = buyBudget - buyCost;

  return {
    sellHolding,
    buyStock,
    targetCostPerStock,
    cashFromSale,
    shortfall,
    totalTrimCash,
    buyBudget,
    buyShares,
    buyCost,
    leftoverCash,
    adjustments,
  };
}
