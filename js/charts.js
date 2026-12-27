// 達人選股系統 — HiDPI 互動財經圖表繪製引擎 (純 HTML5 Canvas，零外部 CDN 依賴)
// 遵循台灣股市紅漲綠跌慣例：紅/珊瑚色為正向/上漲，翠綠色為負向/下跌

const DARK_COLORS = {
  bg: '#0e1523',
  grid: 'rgba(148, 163, 184, 0.12)',
  gridZero: 'rgba(148, 163, 184, 0.35)',
  axisText: '#8ea0bc',
  red: '#f25757',       // 台灣紅（正成長/漲）
  redSoft: 'rgba(242, 87, 87, 0.42)',
  green: '#22c55e',     // 台灣綠（負成長/跌）
  greenSoft: 'rgba(34, 197, 94, 0.42)',
  cyan: '#38bdf8',      // 月均價線 / 3M 均線
  amber: '#f59e0b',     // 核心指標：3M 累積年增 / 創高標記
  purple: '#a78bfa',    // 12M 均線 / 12M 累積年增
  blueBar: 'rgba(56, 189, 248, 0.32)',
  blueBarHi: 'rgba(245, 158, 11, 0.72)',
  crosshair: 'rgba(226, 232, 240, 0.45)',
  textLight: '#e2e8f0',
  tagBg: 'rgba(15, 23, 42, 0.90)',
  tagBorder: 'rgba(148, 163, 184, 0.25)',
};

const LIGHT_COLORS = {
  bg: '#ffffff',
  grid: 'rgba(15, 23, 42, 0.08)',
  gridZero: 'rgba(15, 23, 42, 0.28)',
  axisText: '#475569',
  red: '#dc2626',
  redSoft: 'rgba(220, 38, 38, 0.42)',
  green: '#16a34a',
  greenSoft: 'rgba(22, 163, 74, 0.40)',
  cyan: '#0284c7',
  amber: '#d97706',
  purple: '#7c3aed',
  blueBar: 'rgba(2, 132, 199, 0.24)',
  blueBarHi: 'rgba(217, 119, 6, 0.62)',
  crosshair: 'rgba(15, 23, 42, 0.35)',
  textLight: '#0f172a',
  tagBg: 'rgba(255, 255, 255, 0.94)',
  tagBorder: 'rgba(15, 23, 42, 0.16)',
};

const COLORS = new Proxy({}, {
  get(_, prop) {
    const isDark = document.documentElement.dataset.theme === 'dark';
    return (isDark ? DARK_COLORS : LIGHT_COLORS)[prop];
  },
});

function setupCanvas(canvas, heightPx = 230) {
  const parent = canvas.parentElement;
  const width = Math.max(300, (parent ? parent.clientWidth : 600) - 2);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = width + 'px';
  canvas.style.height = heightPx + 'px';
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(heightPx * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height: heightPx };
}

function attachHover(canvas, config, drawFn) {
  // 清除舊監聽器
  if (canvas._huodaCleanup) canvas._huodaCleanup();

  let hoverIdx = -1;
  const tooltip = getOrCreateTooltip();

  const onMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const { padL, plotW, count } = config;
    if (x < padL || x > padL + plotW || count <= 0) {
      if (hoverIdx !== -1) {
        hoverIdx = -1;
        drawFn(-1);
      }
      tooltip.style.display = 'none';
      return;
    }
    const idx = Math.max(0, Math.min(count - 1, Math.floor(((x - padL) / plotW) * count)));
    if (idx !== hoverIdx) {
      hoverIdx = idx;
      drawFn(hoverIdx);
    }
    const html = config.formatTooltip(idx);
    if (html) {
      tooltip.innerHTML = html;
      tooltip.style.display = 'block';
      const tw = tooltip.offsetWidth;
      const th = tooltip.offsetHeight;
      let tx = e.clientX + 14;
      let ty = e.clientY - th - 12;
      if (tx + tw > window.innerWidth - 12) tx = e.clientX - tw - 14;
      if (ty < 12) ty = e.clientY + 14;
      tooltip.style.left = tx + 'px';
      tooltip.style.top = ty + 'px';
    }
  };

  const onLeave = () => {
    hoverIdx = -1;
    drawFn(-1);
    tooltip.style.display = 'none';
  };

  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseleave', onLeave);
  canvas._huodaCleanup = () => {
    canvas.removeEventListener('mousemove', onMove);
    canvas.removeEventListener('mouseleave', onLeave);
  };
}

function getOrCreateTooltip() {
  let el = document.getElementById('huoda-chart-tooltip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'huoda-chart-tooltip';
    el.className = 'chart-tooltip';
    document.body.appendChild(el);
  }
  return el;
}

function fmtNum(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return Number(v).toLocaleString('zh-TW', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtSigned(v, suffix = '%') {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const sign = v > 0 ? '+' : '';
  const cls = v > 0 ? 'num-up' : v < 0 ? 'num-down' : '';
  return `<span class="${cls}">${sign}${fmtNum(v, 1)}${suffix}</span>`;
}

// =========================================================================
// 圖 1：48 個月單月營收（柱狀）＋ 3M/12M 均線 ＋ 月均價線（右軸）
// =========================================================================
export function drawRevAndPriceChart(canvas, stock, opts = {}) {
  const height = opts.height || 235;
  const series = opts.months ? stock.series.slice(-opts.months) : stock.series;
  const n = series.length;
  const padL = 54, padR = 52, padT = 22, padB = 28;
  const maxRev = Math.max(...series.map(d => d.rev)) * 1.14;
  const minRev = 0;
  const prices = series.map(d => d.priceAvg);
  const maxP = Math.max(...prices, stock.latestClose) * 1.08;
  const minP = Math.min(...prices) * 0.90;
  const allTimeMaxRev = Math.max(...stock.series.map(d => d.rev));

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;

    const xOf = i => padL + (i + 0.5) * step;
    const yRev = v => padT + plotH - ((v - minRev) / (maxRev - minRev)) * plotH;
    const yPrice = v => padT + plotH - ((v - minP) / Math.max(1, maxP - minP)) * plotH;

    // 格線與左右軸文字
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let g = 0; g <= 4; g++) {
      const y = padT + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();

      const revVal = maxRev - (maxRev * g) / 4;
      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(revVal >= 10000 ? (revVal / 1000).toFixed(0) + 'K' : Math.round(revVal).toString(), padL - 6, y + 4);

      const pVal = maxP - ((maxP - minP) * g) / 4;
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.cyan;
      ctx.fillText(Math.round(pVal).toString(), width - padR + 6, y + 4);
    }

    // 單月營收柱狀
    const barW = Math.max(3, step * 0.64);
    series.forEach((d, i) => {
      const isHi = d.rev >= allTimeMaxRev * 0.999;
      const x = xOf(i) - barW / 2;
      const y = yRev(d.rev);
      const h = padT + plotH - y;
      ctx.fillStyle = i === hoverIdx ? '#fbbf24' : isHi ? COLORS.blueBarHi : COLORS.blueBar;
      ctx.fillRect(x, y, barW, h);
      if (isHi) {
        ctx.fillStyle = COLORS.amber;
        ctx.fillRect(x, y, barW, 2.5);
      }
    });

    // 12M 營收均線（紫）
    drawLine(ctx, series, d => d.ma12, xOf, yRev, COLORS.purple, 1.5, [4, 3]);
    // 3M 營收均線（橘）
    drawLine(ctx, series, d => d.ma3, xOf, yRev, COLORS.amber, 2.0);
    // 月均價線（亮青色實線）
    drawLine(ctx, series, d => d.priceAvg, xOf, yPrice, COLORS.cyan, 2.4);

    // 最新收盤價點（標註與月均價相對位置）
    const lastX = xOf(n - 1);
    const closeY = yPrice(stock.latestClose);
    ctx.beginPath();
    ctx.arc(lastX, closeY, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 2;
    ctx.stroke();

    // X 軸月份刻度
    drawXAxis(ctx, series, xOf, height - 10, n > 30 ? 8 : 6);

    // Hover 十字線
    if (hoverIdx >= 0) {
      drawCrosshair(ctx, xOf(hoverIdx), padT, padT + plotH);
    }
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const d = series[i];
      const hiTag = d.rev >= allTimeMaxRev * 0.999 ? ' <span class="badge-mini badge-gold">創48月高</span>' : '';
      return `
        <div class="tt-title">${d.ym}${hiTag}</div>
        <div class="tt-row"><span>單月營收</span><b>${fmtNum(d.rev, 1)} 百萬</b></div>
        <div class="tt-row"><span>3M / 12M 均</span><span>${fmtNum(d.ma3, 1)} / ${fmtNum(d.ma12, 1)}</span></div>
        <div class="tt-row"><span style="color:${COLORS.cyan}">月均價</span><b style="color:${COLORS.cyan}">${fmtNum(d.priceAvg, 1)} 元</b></div>
        <div class="tt-row"><span>單月年增 / 月增</span><span>${fmtSigned(d.yoy)} / ${fmtSigned(d.mom)}</span></div>
        ${d.lnyCombinedYoy !== null ? `<div class="tt-row"><span>1-2月合併年增</span>${fmtSigned(d.lnyCombinedYoy)}</div>` : ''}
      `;
    },
  }, draw);
}

// =========================================================================
// 圖 2：營收年增率 (YoY%) ＋ 3M 累積年增（核心指標）＋ 12M 累積年增
// =========================================================================
export function drawYoYChart(canvas, stock, opts = {}) {
  const height = opts.height || 225;
  // 只取有 YoY 的近 36 個月
  const full = stock.series.filter(d => d.yoy !== null);
  const series = opts.months ? full.slice(-opts.months) : full;
  const n = series.length;
  const padL = 54, padR = 20, padT = 22, padB = 28;

  const vals = [];
  series.forEach(d => {
    if (d.yoy !== null) vals.push(d.yoy);
    if (d.cum3Yoy !== null) vals.push(d.cum3Yoy);
    if (d.cum12Yoy !== null) vals.push(d.cum12Yoy);
  });
  const maxV = Math.max(50, ...vals) * 1.12;
  const minV = Math.min(-15, ...vals) * 1.12;

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;

    const xOf = i => padL + (i + 0.5) * step;
    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;

    // 水平格線
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let g = 0; g <= 4; g++) {
      const val = maxV - ((maxV - minV) * g) / 4;
      const y = yOf(val);
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();

      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(val) + '%', padL - 6, y + 4);
    }

    // 0% 軸線
    const y0 = yOf(0);
    ctx.strokeStyle = COLORS.gridZero;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(width - padR, y0);
    ctx.stroke();

    // 穩定型 40% 參考門檻虛線
    if (40 >= minV && 40 <= maxV) {
      const y40 = yOf(40);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, y40);
      ctx.lineTo(width - padR, y40);
      ctx.stroke();
      ctx.fillStyle = COLORS.amber;
      ctx.textAlign = 'left';
      ctx.fillText('穩定型參考 40%', padL + 6, y40 - 4);
      ctx.restore();
    }

    // 單月 YoY 柱狀（紅漲綠跌）
    const barW = Math.max(3, step * 0.58);
    series.forEach((d, i) => {
      const x = xOf(i) - barW / 2;
      const y = yOf(d.yoy);
      const top = Math.min(y, y0);
      const h = Math.max(1, Math.abs(y0 - y));
      const isUp = d.yoy >= 0;
      ctx.fillStyle = i === hoverIdx
        ? (isUp ? COLORS.red : COLORS.green)
        : (isUp ? COLORS.redSoft : COLORS.greenSoft);
      ctx.fillRect(x, top, barW, h);
    });

    // 12M 累積年增（紫虛線）
    drawLine(ctx, series, d => d.cum12Yoy, xOf, yOf, COLORS.purple, 1.6, [4, 3]);
    // 3M 累積年增（核心指標，亮琥珀色粗實線）
    drawLine(ctx, series, d => d.cum3Yoy, xOf, yOf, COLORS.amber, 2.6);

    drawXAxis(ctx, series, xOf, height - 10, 6);
    if (hoverIdx >= 0) drawCrosshair(ctx, xOf(hoverIdx), padT, padT + plotH);
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const d = series[i];
      return `
        <div class="tt-title">${d.ym} 年增趨勢</div>
        <div class="tt-row"><span>單月營收 YoY</span><b>${fmtSigned(d.yoy)}</b></div>
        <div class="tt-row"><span style="color:${COLORS.amber}">3M 累積 YoY（核心）</span><b>${fmtSigned(d.cum3Yoy)}</b></div>
        <div class="tt-row"><span style="color:${COLORS.purple}">12M 累積 YoY</span><span>${fmtSigned(d.cum12Yoy)}</span></div>
        ${d.lnyCombinedYoy !== null ? `<div class="tt-row"><span>農曆年 1-2 月合併</span><b>${fmtSigned(d.lnyCombinedYoy)}</b></div>` : ''}
      `;
    },
  }, draw);
}

// =========================================================================
// 圖 3：營收月增率 (MoM%) ＋ 月均價線與近 6 個月月均價位階
// =========================================================================
export function drawMoMAndPriceAvgChart(canvas, stock, opts = {}) {
  const height = opts.height || 225;
  const series = stock.series.slice(-24);
  const n = series.length;
  const padL = 54, padR = 52, padT = 22, padB = 28;

  const moms = series.map(d => d.mom ?? 0);
  const maxM = Math.max(25, ...moms) * 1.15;
  const minM = Math.min(-20, ...moms) * 1.15;
  const prices = series.map(d => d.priceAvg);
  const maxP = Math.max(...prices, stock.latestClose) * 1.07;
  const minP = Math.min(...prices) * 0.92;
  const max6MPriceAvg = stock.metrics.maxPriceAvg6M;

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;

    const xOf = i => padL + (i + 0.5) * step;
    const yMom = v => padT + plotH - ((v - minM) / (maxM - minM)) * plotH;
    const yPrice = v => padT + plotH - ((v - minP) / Math.max(1, maxP - minP)) * plotH;

    // 標示近 6 個月區間背景
    const x6Start = xOf(Math.max(0, n - 6)) - step / 2;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.fillRect(x6Start, padT, width - padR - x6Start, plotH);

    // 格線
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let g = 0; g <= 4; g++) {
      const y = padT + (plotH * g) / 4;
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();

      const mv = maxM - ((maxM - minM) * g) / 4;
      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(mv) + '%', padL - 6, y + 4);

      const pv = maxP - ((maxP - minP) * g) / 4;
      ctx.fillStyle = COLORS.cyan;
      ctx.textAlign = 'left';
      ctx.fillText(Math.round(pv).toString(), width - padR + 6, y + 4);
    }

    // 0% 軸與 -10% 強勢型警戒線
    const y0 = yMom(0);
    ctx.strokeStyle = COLORS.gridZero;
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(width - padR, y0);
    ctx.stroke();

    if (-10 >= minM) {
      const yWarn = yMom(-10);
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.55)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, yWarn);
      ctx.lineTo(width - padR, yWarn);
      ctx.stroke();
      ctx.fillStyle = COLORS.green;
      ctx.textAlign = 'left';
      ctx.fillText('月增 -10% 警戒', padL + 6, yWarn - 4);
      ctx.restore();
    }

    // 近 6 個月最高月均價水平線（驗證最新收盤價是否突破）
    const y6Max = yPrice(max6MPriceAvg);
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x6Start, y6Max);
    ctx.lineTo(width - padR, y6Max);
    ctx.stroke();
    ctx.restore();

    // MoM 柱狀
    const barW = Math.max(4, step * 0.55);
    series.forEach((d, i) => {
      const v = d.mom ?? 0;
      const x = xOf(i) - barW / 2;
      const y = yMom(v);
      const top = Math.min(y, y0);
      const h = Math.max(1, Math.abs(y0 - y));
      const isUp = v >= 0;
      ctx.fillStyle = i === hoverIdx
        ? (isUp ? COLORS.red : COLORS.green)
        : (isUp ? COLORS.redSoft : COLORS.greenSoft);
      ctx.fillRect(x, top, barW, h);
    });

    // 月均價線
    drawLine(ctx, series, d => d.priceAvg, xOf, yPrice, COLORS.cyan, 2.5);
    // 節點
    series.forEach((d, i) => {
      if (i >= n - 6) {
        ctx.beginPath();
        ctx.arc(xOf(i), yPrice(d.priceAvg), 2.8, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.cyan;
        ctx.fill();
      }
    });

    // 最新收盤價標點
    const lx = xOf(n - 1);
    const ly = yPrice(stock.latestClose);
    ctx.beginPath();
    ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = stock.metrics.aboveLast6MPriceAvg ? COLORS.red : COLORS.green;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawXAxis(ctx, series, xOf, height - 10, 6);
    if (hoverIdx >= 0) drawCrosshair(ctx, xOf(hoverIdx), padT, padT + plotH);
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const d = series[i];
      return `
        <div class="tt-title">${d.ym} 月增與月均價</div>
        <div class="tt-row"><span>營收月增 (MoM)</span><b>${fmtSigned(d.mom)}</b></div>
        <div class="tt-row"><span style="color:${COLORS.cyan}">月均價</span><b>${fmtNum(d.priceAvg, 1)} 元</b></div>
        <div class="tt-row"><span>月最高 / 最低</span><span>${fmtNum(d.priceHigh, 1)} / ${fmtNum(d.priceLow, 1)}</span></div>
        <div class="tt-row"><span>近6月月均價高點</span><span>${fmtNum(max6MPriceAvg, 1)} 元</span></div>
      `;
    },
  }, draw);
}

// =========================================================================
// 圖 4：單季獲利三率（毛利率 / 營益率最重要 / 淨利率）
// =========================================================================
export function drawMarginsChart(canvas, stock, opts = {}) {
  const height = opts.height || 215;
  const q = stock.quarterly;
  const n = q.length;
  const padL = 48, padR = 18, padT = 22, padB = 28;
  const vals = q.flatMap(x => [x.gpm, x.opm, x.npm]);
  const maxV = Math.max(25, ...vals) * 1.12;
  const minV = Math.min(0, ...vals) - 2;

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;
    const xOf = i => padL + (i + 0.5) * step;
    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let g = 0; g <= 4; g++) {
      const v = maxV - ((maxV - minV) * g) / 4;
      const y = yOf(v);
      ctx.strokeStyle = COLORS.grid;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(v) + '%', padL - 6, y + 4);
    }

    // 20% 營益率參考線
    const show20Line = 20 >= minV && 20 <= maxV;
    if (show20Line) {
      const y20 = yOf(20);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, y20);
      ctx.lineTo(width - padR, y20);
      ctx.stroke();
      ctx.restore();
    }

    drawLine(ctx, q, d => d.gpm, xOf, yOf, COLORS.cyan, 1.8);
    drawLine(ctx, q, d => d.npm, xOf, yOf, COLORS.purple, 1.8);
    // 營益率（最重要：粗線 + 圓點）
    drawLine(ctx, q, d => d.opm, xOf, yOf, COLORS.amber, 2.8);
    q.forEach((d, i) => {
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(d.opm), i === hoverIdx ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.amber;
      ctx.fill();
    });
    if (show20Line) {
      drawRefTag(ctx, '營益率 20% 高檔線', width - padR - 4, yOf(20) - 5, COLORS.amber, 'right');
    }

    // X 軸季度
    ctx.fillStyle = COLORS.axisText;
    ctx.textAlign = 'center';
    q.forEach((d, i) => {
      if (i % 2 === 0 || i === n - 1) {
        ctx.fillText(d.quarter.slice(2), xOf(i), height - 10);
      }
    });
    if (hoverIdx >= 0) drawCrosshair(ctx, xOf(hoverIdx), padT, padT + plotH);
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const d = q[i];
      return `
        <div class="tt-title">${d.quarter} 單季獲利</div>
        <div class="tt-row"><span style="color:${COLORS.amber}">營益率（最重要）</span><b style="color:${COLORS.amber}">${fmtNum(d.opm)}%</b></div>
        <div class="tt-row"><span style="color:${COLORS.cyan}">毛利率</span><span>${fmtNum(d.gpm)}%</span></div>
        <div class="tt-row"><span style="color:${COLORS.purple}">稅後淨利率</span><span>${fmtNum(d.npm)}%</span></div>
        <div class="tt-row"><span>單季 EPS / ROE</span><span>${fmtNum(d.eps, 2)} 元 / ${fmtNum(d.roe)}%</span></div>
      `;
    },
  }, draw);
}

// =========================================================================
// 圖 5：自由現金流 vs 稅後淨利同步性（近 8 季）
// =========================================================================
export function drawFcfChart(canvas, stock, opts = {}) {
  const height = opts.height || 205;
  const q = stock.quarterly.slice(-8);
  const n = q.length;
  const padL = 54, padR = 16, padT = 20, padB = 28;
  const vals = q.flatMap(x => [x.netIncome, x.fcf]);
  const maxV = Math.max(10, ...vals) * 1.15;
  const minV = Math.min(0, ...vals) * 1.15;

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;
    const xOf = i => padL + (i + 0.5) * step;
    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;
    const y0 = yOf(0);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let g = 0; g <= 3; g++) {
      const v = maxV - ((maxV - minV) * g) / 3;
      const y = yOf(v);
      ctx.strokeStyle = COLORS.grid;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(v).toString(), padL - 6, y + 4);
    }

    ctx.strokeStyle = COLORS.gridZero;
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(width - padR, y0);
    ctx.stroke();

    const bw = Math.max(6, step * 0.28);
    q.forEach((d, i) => {
      const cx = xOf(i);
      // 稅後淨利（左柱）
      const yNi = yOf(d.netIncome);
      ctx.fillStyle = i === hoverIdx ? '#60a5fa' : 'rgba(96, 165, 250, 0.75)';
      ctx.fillRect(cx - bw - 1.5, Math.min(yNi, y0), bw, Math.max(1, Math.abs(y0 - yNi)));
      // 自由現金流（右柱）
      const yFcf = yOf(d.fcf);
      ctx.fillStyle = d.fcf >= 0
        ? (i === hoverIdx ? '#34d399' : 'rgba(52, 211, 153, 0.78)')
        : COLORS.red;
      ctx.fillRect(cx + 1.5, Math.min(yFcf, y0), bw, Math.max(1, Math.abs(y0 - yFcf)));

      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'center';
      ctx.fillText(d.quarter.slice(2), cx, height - 10);
    });
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const d = q[i];
      const sync = d.netIncome > 0 ? Math.round((d.fcf / d.netIncome) * 100) : 0;
      return `
        <div class="tt-title">${d.quarter} 現金流品質</div>
        <div class="tt-row"><span style="color:#60a5fa">稅後淨利</span><b>${fmtNum(d.netIncome)} 百萬</b></div>
        <div class="tt-row"><span style="color:#34d399">自由現金流 (FCF)</span><b>${fmtNum(d.fcf)} 百萬</b></div>
        <div class="tt-row"><span>FCF / 淨利比</span><b>${sync}%</b></div>
      `;
    },
  }, draw);
}

// =========================================================================
// 圖 6：大盤月線 MACD-OSC（全市場整批出場開關）
// =========================================================================
export function drawTaiexMacdChart(canvas, taiexData, simulateBear = false) {
  const height = 210;
  const data = taiexData.map((d, idx) => {
    if (simulateBear && idx === taiexData.length - 1) {
      return { ...d, close: Math.round(d.close * 0.93), dif: 1580, dea: 1645, osc: -65 };
    }
    return d;
  });
  const n = data.length;
  const padL = 48, padR = 16, padT = 18, padB = 26;
  const maxV = Math.max(250, ...data.map(d => d.osc)) * 1.15;
  const minV = Math.min(-220, ...data.map(d => d.osc)) * 1.15;

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;
    const xOf = i => padL + (i + 0.5) * step;
    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;
    const y0 = yOf(0);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let g = 0; g <= 4; g++) {
      const v = maxV - ((maxV - minV) * g) / 4;
      const y = yOf(v);
      ctx.strokeStyle = COLORS.grid;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(v).toString(), padL - 6, y + 4);
    }

    ctx.strokeStyle = COLORS.gridZero;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(padL, y0);
    ctx.lineTo(width - padR, y0);
    ctx.stroke();

    const bw = Math.max(5, step * 0.6);
    data.forEach((d, i) => {
      const y = yOf(d.osc);
      const isPos = d.osc >= 0;
      ctx.fillStyle = i === hoverIdx
        ? (isPos ? COLORS.red : COLORS.green)
        : (isPos ? 'rgba(242, 87, 87, 0.72)' : 'rgba(34, 197, 94, 0.72)');
      ctx.fillRect(xOf(i) - bw / 2, Math.min(y, y0), bw, Math.max(2, Math.abs(y0 - y)));
    });

    drawXAxis(ctx, data, xOf, height - 8, 6);
    if (hoverIdx >= 0) drawCrosshair(ctx, xOf(hoverIdx), padT, padT + plotH);
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const d = data[i];
      const status = d.osc >= 0
        ? '<span class="num-up">多頭持股 (100%)</span>'
        : '<span class="num-down">轉負警戒 (整批出場)</span>';
      return `
        <div class="tt-title">${d.ym} 加權月線 MACD</div>
        <div class="tt-row"><span>加權收盤</span><b>${d.close.toLocaleString()}</b></div>
        <div class="tt-row"><span>MACD-OSC</span><b>${fmtSigned(d.osc, '')}</b></div>
        <div class="tt-row"><span>系統狀態</span>${status}</div>
      `;
    },
  }, draw);
}

// =========================================================================
// 圖 7：2013–2025 豁達歷史年度報酬柱狀圖
// =========================================================================
export function drawHistoricalReturnsChart(canvas, rows) {
  const height = 225;
  const n = rows.length;
  const padL = 48, padR = 16, padT = 24, padB = 28;
  const maxV = 150;
  const minV = -15;

  const draw = (hoverIdx) => {
    const { ctx, width } = setupCanvas(canvas, height);
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / n;
    const xOf = i => padL + (i + 0.5) * step;
    const yOf = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;
    const y0 = yOf(0);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    [0, 50, 100, 150].forEach(v => {
      const y = yOf(v);
      ctx.strokeStyle = v === 0 ? COLORS.gridZero : COLORS.grid;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = COLORS.axisText;
      ctx.textAlign = 'right';
      ctx.fillText(v + '%', padL - 6, y + 4);
    });

    // 年化 43.7% 線
    const yCagr = yOf(43.7);
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, yCagr);
    ctx.lineTo(width - padR, yCagr);
    ctx.stroke();
    ctx.restore();

    const bw = Math.max(12, step * 0.56);
    rows.forEach((r, i) => {
      const y = yOf(r.ret);
      const isPos = r.ret >= 0;
      ctx.fillStyle = i === hoverIdx
        ? (isPos ? '#fb7185' : '#4ade80')
        : (isPos ? 'rgba(242, 87, 87, 0.78)' : 'rgba(34, 197, 94, 0.8)');
      ctx.fillRect(xOf(i) - bw / 2, Math.min(y, y0), bw, Math.max(2, Math.abs(y0 - y)));

      ctx.fillStyle = COLORS.textLight;
      ctx.textAlign = 'center';
      ctx.fillText((r.ret > 0 ? '+' : '') + r.ret + '%', xOf(i), isPos ? y - 5 : y + 12);

      ctx.fillStyle = COLORS.axisText;
      ctx.fillText(String(r.year), xOf(i), height - 8);
    });
    // 標籤置於左上方 100%~150% 完全空白區（零重疊）
    drawRefTag(ctx, '--- 2016–2025 年化 43.7%', padL + 8, padT + 14, COLORS.amber, 'left');
  };

  draw(-1);
  const rect = canvas.getBoundingClientRect();
  attachHover(canvas, {
    padL,
    plotW: Math.max(200, rect.width - padL - padR),
    count: n,
    formatTooltip: (i) => {
      const r = rows[i];
      return `
        <div class="tt-title">${r.year} 年度回顧</div>
        <div class="tt-row"><span>年度報酬</span><b>${fmtSigned(r.ret)}</b></div>
        <div style="margin-top:4px;color:#cbd5e1;font-size:12px;">${r.note}</div>
      `;
    },
  }, draw);
}

// === 工具函數 ===
function drawLine(ctx, series, getter, xOf, yOf, color, lineWidth = 2, dash = null) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  let started = false;
  series.forEach((d, i) => {
    const v = getter(d);
    if (v === null || v === undefined || Number.isNaN(v)) {
      started = false;
      return;
    }
    const x = xOf(i);
    const y = yOf(v);
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();
  ctx.restore();
}

function drawXAxis(ctx, series, xOf, y, targetTicks = 6) {
  ctx.fillStyle = COLORS.axisText;
  ctx.textAlign = 'center';
  ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  const step = Math.max(1, Math.floor(series.length / targetTicks));
  series.forEach((d, i) => {
    if (i % step === 0 || i === series.length - 1) {
      ctx.fillText(d.ym.slice(2), xOf(i), y);
    }
  });
}

function drawCrosshair(ctx, x, yTop, yBot) {
  ctx.save();
  ctx.strokeStyle = COLORS.crosshair;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, yTop);
  ctx.lineTo(x, yBot);
  ctx.stroke();
  ctx.restore();
}

function drawRefTag(ctx, text, x, y, color, align = 'left') {
  ctx.save();
  ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  const w = ctx.measureText(text).width + 10;
  const rx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  ctx.fillStyle = COLORS.tagBg;
  ctx.fillRect(rx, y - 11, w, 15);
  ctx.strokeStyle = COLORS.tagBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, y - 10.5, w - 1, 14);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(text, rx + 5, y);
  ctx.restore();
}
