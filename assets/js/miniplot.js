/* ============================================================
   SciCompC++ — miniplot: a tiny zero-dependency canvas library
   line / scatter / heatmap / animation with DPR scaling,
   nice ticks, legends, auto-pause off-viewport animations.
   ============================================================ */
(function () {
  "use strict";

  const MP = {};
  window.MP = MP;

  MP.PAL = ["#22D3EE", "#8B5CF6", "#F59E0B", "#34D399", "#F87171", "#38BDF8", "#A78BFA", "#FBBF24"];
  MP.HEAT = t => {
    // dark-blue → cyan → amber → white
    if (t < 0.33) { const u = t / 0.33; return `rgb(${Math.round(30 + u * 4)},${Math.round(58 + u * 153)},${Math.round(138 + u * 100)})`; }
    if (t < 0.66) { const u = (t - 0.33) / 0.33; return `rgb(${Math.round(34 + u * 221)},${Math.round(211 - u * 20)},${Math.round(238 - u * 170)})`; }
    const u = (t - 0.66) / 0.34; return `rgb(${Math.round(255 - u * 40)},${Math.round(191 - u * 60)},${Math.round(68 + u * 130)})`;
  };

  /* ---------- setup: DPR-aware, CSS-pixel coordinate space ---------- */
  function setup(canvas, preferredHeight) {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(canvas.clientWidth || 800, 280);
    const h = preferredHeight || Math.round(w * 0.52);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function extent(series, getXY) {
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const s of series) for (const p of getXY(s)) {
      if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x;
      if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y;
    }
    if (xmin === Infinity) return { xmin: 0, xmax: 1, ymin: 0, ymax: 1 };
    if (xmin === xmax) { xmin -= 1; xmax += 1; }
    if (ymin === ymax) { ymin -= 1; ymax += 1; }
    return { xmin, xmax, ymin, ymax };
  }

  function niceTicks(min, max, count) {
    const span = max - min;
    if (span <= 0 || !isFinite(span)) return [min];
    const raw = span / Math.max(count, 1);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-12 * span; v += step) out.push(v);
    return out;
  }

  function fmtTick(v) {
    if (v === 0) return "0";
    const a = Math.abs(v);
    if (a >= 1e6 || a < 1e-3) return v.toExponential(1).replace("e+", "e");
    if (a >= 100) return String(Math.round(v));
    if (a >= 1) return String(Math.round(v * 100) / 100);
    return String(Math.round(v * 1000) / 1000);
  }

  function drawFrame(ctx, box, cfg, scale) {
    const { px0, py0, pw, ph } = box;
    const { xmin, xmax, ymin, ymax } = scale;
    ctx.font = "11px " + getComputedStyle(document.body).getPropertyValue("--mono").split(",")[0] || "monospace";

    // grid + ticks
    if (cfg.grid !== false) {
      ctx.strokeStyle = "rgba(148,163,184,.13)";
      ctx.fillStyle = "rgba(148,163,184,.75)";
      ctx.lineWidth = 1;
      const xt = niceTicks(xmin, xmax, 7), yt = niceTicks(ymin, ymax, 5);
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (const t of xt) {
        const x = px0 + (t - xmin) / (xmax - xmin) * pw;
        if (x < px0 - 1 || x > px0 + pw + 1) continue;
        ctx.beginPath(); ctx.moveTo(x, py0); ctx.lineTo(x, py0 + ph); ctx.stroke();
        ctx.fillText(fmtTick(t), x, py0 + ph + 6);
      }
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (const t of yt) {
        const y = py0 + ph - (t - ymin) / (ymax - ymin) * ph;
        if (y < py0 - 1 || y > py0 + ph + 1) continue;
        ctx.beginPath(); ctx.moveTo(px0, y); ctx.lineTo(px0 + pw, y); ctx.stroke();
        ctx.fillText(fmtTick(t), px0 - 7, y);
      }
      // axes zero lines
      ctx.strokeStyle = "rgba(148,163,184,.3)";
      if (ymin < 0 && ymax > 0) {
        const y0 = py0 + ph + ymin / (ymax - ymin) * ph * -1;
        ctx.beginPath(); ctx.moveTo(px0, py0 + ph + (0 - ymin) / (ymax - ymin) * ph); ctx.lineTo(px0 + pw, py0 + ph + (0 - ymin) / (ymax - ymin) * ph); ctx.stroke();
      }
    }

    // labels
    ctx.fillStyle = "rgba(148,163,184,.8)";
    if (cfg.xlabel) { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(cfg.xlabel, px0 + pw / 2, py0 + ph + 22); }
    if (cfg.ylabel) {
      ctx.save(); ctx.translate(14, py0 + ph / 2); ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(cfg.ylabel, 0, 0); ctx.restore();
    }
    if (cfg.title) { ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#F1F5F9"; ctx.font = "600 13px sans-serif"; ctx.fillText(cfg.title, px0, py0 - 22); ctx.font = "11px monospace"; }
  }

  const M = { l: 56, r: 16, t: 28, b: 40 };
  function boxOf(w, h) { return { px0: M.l, py0: M.t, pw: w - M.l - M.r, ph: h - M.t - M.b }; }
  function sx(x, box, s) { return box.px0 + (x - s.xmin) / (s.xmax - s.xmin) * box.pw; }
  function sy(y, box, s) { return box.py0 + box.ph - (y - s.ymin) / (s.ymax - s.ymin) * box.ph; }

  /* ---------- line chart ---------- */
  MP.line = function (canvas, cfg) {
    const { ctx, w, h } = setup(canvas, cfg.height);
    const box = boxOf(w, h);
    const series = cfg.series || [];
    const ext = extent(series, s => s.x.map((x, i) => ({ x, y: s.y[i] })));
    const scale = {
      xmin: cfg.xdomain ? cfg.xdomain[0] : ext.xmin, xmax: cfg.xdomain ? cfg.xdomain[1] : ext.xmax,
      ymin: cfg.ydomain ? cfg.ydomain[0] : ext.ymin, ymax: cfg.ydomain ? cfg.ydomain[1] : ext.ymax
    };
    ctx.clearRect(0, 0, w, h);
    drawFrame(ctx, box, cfg, scale);
    for (const s of series) {
      ctx.strokeStyle = s.color || MP.PAL[0];
      ctx.lineWidth = s.width || 2;
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      for (let i = 0; i < s.x.length; i++) {
        const X = sx(s.x[i], box, scale), Y = sy(s.y[i], box, scale);
        i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (s.markers) {
        ctx.fillStyle = s.color || MP.PAL[0];
        for (let i = 0; i < s.x.length; i++) {
          ctx.beginPath(); ctx.arc(sx(s.x[i], box, scale), sy(s.y[i], box, scale), s.markers === true ? 3 : s.markers, 0, 7); ctx.fill();
        }
      }
    }
    if (cfg.fill) {
      const s = Array.isArray(cfg.fill) ? cfg.fill : null;
      for (const f of (s || [cfg.fill])) {
        ctx.globalAlpha = 0.15; ctx.fillStyle = f.color || MP.PAL[0];
        ctx.beginPath();
        for (let i = 0; i < f.x.length; i++) { const X = sx(f.x[i], box, scale), Y = sy(f.y[i], box, scale); i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
        for (let i = f.x2.length - 1; i >= 0; i--) ctx.lineTo(sx(f.x2[i], box, scale), sy(f.y2[i], box, scale));
        ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
    if (cfg.legend !== false && series.some(s => s.label)) drawLegend(ctx, box, series, w);
    return { w, h, box, scale, ctx };
  };

  /* ---------- scatter ---------- */
  MP.scatter = function (canvas, cfg) {
    const { ctx, w, h } = setup(canvas, cfg.height);
    const box = boxOf(w, h);
    const pts = cfg.points || [];
    const ext = extent([pts], p => p);
    const scale = {
      xmin: cfg.xdomain ? cfg.xdomain[0] : ext.xmin, xmax: cfg.xdomain ? cfg.xdomain[1] : ext.xmax,
      ymin: cfg.ydomain ? cfg.ydomain[0] : ext.ymin, ymax: cfg.ydomain ? cfg.ydomain[1] : ext.ymax
    };
    ctx.clearRect(0, 0, w, h);
    drawFrame(ctx, box, cfg, scale);
    for (const p of pts) {
      ctx.fillStyle = p.color || MP.PAL[0];
      ctx.globalAlpha = p.alpha === undefined ? 0.85 : p.alpha;
      ctx.beginPath(); ctx.arc(sx(p.x, box, scale), sy(p.y, box, scale), p.r || 3.5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // overlay lines (e.g. decision boundary)
    for (const s of (cfg.series || [])) {
      ctx.strokeStyle = s.color || MP.PAL[1]; ctx.lineWidth = s.width || 2; ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      for (let i = 0; i < s.x.length; i++) { const X = sx(s.x[i], box, scale), Y = sy(s.y[i], box, scale); i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (cfg.legend !== false && pts.some(p => p.label)) drawLegend(ctx, box, pts, w);
    return { w, h, box, scale, ctx };
  };

  /* ---------- heatmap: data[row][col], row 0 = TOP ---------- */
  MP.heatmap = function (canvas, cfg) {
    const { ctx, w, h } = setup(canvas, cfg.height);
    const box = boxOf(w, h);
    const data = cfg.data, rows = data.length, cols = data[0].length;
    let dmin = Infinity, dmax = -Infinity;
    for (const row of data) for (const v of row) { if (v < dmin) dmin = v; if (v > dmax) dmax = v; }
    if (cfg.domain) { dmin = cfg.domain[0]; dmax = cfg.domain[1]; }
    const cw = box.pw / cols, ch = box.ph / rows;
    const cmap = cfg.colormap || MP.HEAT;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const t = (data[r][c] - dmin) / (dmax - dmin || 1);
      ctx.fillStyle = cmap(Math.min(1, Math.max(0, t)));
      ctx.fillRect(box.px0 + c * cw, box.py0 + r * ch, cw + 0.5, ch + 0.5);
    }
    ctx.strokeStyle = "rgba(148,163,184,.3)"; ctx.lineWidth = 1;
    ctx.font = "11px monospace"; ctx.fillStyle = "rgba(148,163,184,.75)";
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    const xt = niceTicks(cfg.xdomain ? cfg.xdomain[0] : 0, cfg.xdomain ? cfg.xdomain[1] : 1, 7);
    for (const t of xt) {
      const x = box.px0 + (t - (cfg.xdomain ? cfg.xdomain[0] : 0)) / ((cfg.xdomain ? cfg.xdomain[1] : 1) - (cfg.xdomain ? cfg.xdomain[0] : 0)) * box.pw;
      ctx.fillText(fmtTick(t), x, box.py0 + box.ph + 6);
    }
    if (cfg.title) { ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#F1F5F9"; ctx.font = "600 13px sans-serif"; ctx.fillText(cfg.title, box.px0, box.py0 - 22); }
    if (cfg.xlabel) { ctx.fillStyle = "rgba(148,163,184,.8)"; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(cfg.xlabel, box.px0 + box.pw / 2, box.py0 + box.ph + 22); }
    return { w, h, box };
  };

  /* ---------- animation with auto-pause off-viewport ---------- */
  MP.animate = function (canvas, drawFn, opts) {
    opts = opts || {};
    let raf = 0, running = false, visible = true, t0 = null;
    const io = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (visible) start();
      else stop();                                   // off-viewport: pause
    }, { threshold: 0.05 });
    io.observe(canvas);
    if (window.SCU && typeof SCU.onCleanup === "function")
      SCU.onCleanup(() => { stop(); io.disconnect(); });   // router cleanup

    function frame(ts) {
      if (!running) return;
      if (!document.body.contains(canvas)) {        // detached after navigation
        stop(); io.disconnect(); return;
      }
      if (t0 === null) t0 = ts;
      const t = (ts - t0) / 1000;
      drawFn(t, canvas);
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (!visible || running) return;
      running = true; raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false; cancelAnimationFrame(raf);
    }
    start();
    return {
      stop, start,
      destroy() { stop(); io.disconnect(); }
    };
  };

  /* clear helper for custom draws */
  MP.clear = function (canvas) {
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: canvas.width / dpr, h: canvas.height / dpr };
  };

  function drawLegend(ctx, box, items, w) {
    let x = box.px0 + box.pw, y = box.py0 - 26;
    ctx.font = "11px sans-serif";
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; if (!it.label) continue;
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      const tw = ctx.measureText(it.label).width;
      ctx.fillStyle = it.color || MP.PAL[i % MP.PAL.length];
      ctx.fillRect(x - tw - 16, y - 3, 12, 3);
      ctx.fillStyle = "rgba(203,213,225,.9)";
      ctx.fillText(it.label, x - 4, y);
      x -= tw + 26;
    }
  }
})();
