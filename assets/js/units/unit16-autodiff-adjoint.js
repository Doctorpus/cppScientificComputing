/* Unit 16 - Automatic Differentiation: Dual Numbers & Adjoints */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

/* ====== ENGINE (module scope - verified by tests/advanced-tests.js) ====== */
SCU.ENG = SCU.ENG || {};
SCU.ENG.ad = (function () {
  function Dual(v, d) { this.v = v; this.d = (d === undefined) ? 0 : d; }
  const D = (v, d) => new Dual(v, d);
  const _v = x => (x instanceof Dual) ? x.v : x;
  const _d = x => (x instanceof Dual) ? x.d : 0;
  const add = (a, b) => D(_v(a) + _v(b), _d(a) + _d(b));
  const mul = (a, b) => D(_v(a) * _v(b), _v(a) * _d(b) + _d(a) * _v(b));
  const log = a => D(Math.log(_v(a)), _d(a) / _v(a));
  const exp = a => D(Math.exp(_v(a)), Math.exp(_v(a)) * _d(a));
  const sigm = a => { const s = 1 / (1 + Math.exp(-_v(a))); return D(s, s * (1 - s) * _d(a)); };
  function jvp(f, x, dir) { return _d(f(x.map((xi, i) => D(xi, dir[i])))); }
  function dualGrad(f, x) { return x.map((_, i) => jvp(f, x, x.map((_, j) => (i === j ? 1 : 0)))); }

  function Tape() { this.vals = [0]; this.par = [[]]; }
  Tape.prototype.node = function (v) { this.vals.push(v); this.par.push([]); return this.vals.length - 1; };
  Tape.prototype.op = function (val, pairs) { this.vals.push(val); this.par.push(pairs); return this.vals.length - 1; };
  Tape.prototype.madd = function (a, b) { return this.op(this.vals[a] + this.vals[b], [[a, 1], [b, 1]]); };
  Tape.prototype.mmul = function (a, b) { return this.op(this.vals[a] * this.vals[b], [[a, this.vals[b]], [b, this.vals[a]]]); };
  Tape.prototype.mscale = function (a, k) { return this.op(k * this.vals[a], [[a, k]]); };
  Tape.prototype.mlog = function (a) { return this.op(Math.log(this.vals[a]), [[a, 1 / this.vals[a]]]); };
  Tape.prototype.msig = function (a) { const s = 1 / (1 + Math.exp(-this.vals[a])); return this.op(s, [[a, s * (1 - s)]]); };
  Tape.prototype.backward = function (out) {
    const n = this.vals.length, adj = new Array(n).fill(0);
    adj[out] = 1;
    for (let i = n - 1; i > 0; --i)
      for (const [p, w] of this.par[i]) adj[p] += adj[i] * w;
    return adj;
  };
  Tape.prototype.grad = function (f, x) {
    const t = new Tape(), wn = x.map(v => t.node(v));
    const out = f(t, wn), adj = t.backward(out);
    return { g: wn.map(i => adj[i]), val: t.vals[out], nnodes: t.vals.length };
  };

  function fdGrad(f, x, h) {
    h = h || 1e-5;
    return x.map((_, i) => {
      const xp = x.slice(), xm = x.slice(); xp[i] += h; xm[i] -= h;
      return (f(xp) - f(xm)) / (2 * h);
    });
  }

  function makeLogistic(seed) {
    let s = seed >>> 0;
    const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
    const g = () => { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const X = [], y = [];
    for (let i = 0; i < 40; ++i) {
      const x1 = g(), x2 = g();
      X.push([1, x1, x2]);
      y.push(1 / (1 + Math.exp(-(1.5 * x1 - 0.9 * x2 + 0.3))) > rnd() ? 1 : 0);
    }
    const N = X.length;
    const loss = w => {
      let L = 0;
      for (let i = 0; i < N; ++i) {
        const z = w[0] * X[i][0] + w[1] * X[i][1] + w[2] * X[i][2];
        const p = 1 / (1 + Math.exp(-z));
        L += -(y[i] * Math.log(p + 1e-12) + (1 - y[i]) * Math.log(1 - p + 1e-12));
      }
      return L / N;
    };
    const tapeLoss = (t, wn) => {
      let acc = t.node(0);
      for (let i = 0; i < N; ++i) {
        const z = t.madd(t.madd(t.mmul(wn[0], t.node(X[i][0])), t.mmul(wn[1], t.node(X[i][1]))), t.mmul(wn[2], t.node(X[i][2])));
        const p = t.msig(z);
        const logp = t.mlog(t.madd(p, t.node(1e-12)));
        const log1p = t.mlog(t.madd(t.madd(t.node(1), t.mscale(p, -1)), t.node(1e-12)));
        const ce = t.madd(t.mscale(logp, -y[i]), t.mscale(log1p, y[i] - 1));
        acc = t.madd(acc, t.mscale(ce, 1 / N));
      }
      return acc;
    };
    return { X, y, loss, tapeLoss, N };
  }

  return { Dual, D, add, mul, log, exp, sigm, jvp, dualGrad, Tape, fdGrad, makeLogistic };
})();

SCU.UNITS['16-autodiff-adjoint'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const AD = SCU.ENG.ad;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "You need ", el("b", null, "Greeks"), " for 5,000 options every morning. Finite differences cost one extra reprice per input " +
      "and inject truncation noise exactly where your risk system can least afford it. Machine learning hit the same wall and " +
      "solved it with ", el("b", null, "automatic differentiation"), ": exact derivatives of any program, at machine precision, " +
      "for the cost of a few extra arithmetic passes."));
    root.appendChild(callout("finance", "AAD is the desk's compute alpha",
      "Adjoint (reverse-mode) AD prices a whole book once and extracts sensitivities to every input in one backward sweep — " +
      "a 5,000-swap book goes from 5,001 repricings to 1 + 1. PyTorch, TensorFlow and JAX are tape-AD engines; banks build the " +
      "same machinery (computation graphs + adjoints) into C++ pricing libraries for XVA and CVA sensitivities."));
    root.appendChild(el("ol", null, [
      "Compute derivatives exactly with forward-mode ", el("b", null, "dual numbers"), ";",
      "Scale to many inputs with reverse-mode ", el("b", null, "tape AD"), " — one sweep, every gradient;",
      "Train a real model (logistic regression) on tape gradients and ", el("b", null, "verify against finite differences"), "."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(el("h3", null, "2.1 Dual numbers: the derivative rides along"));
    root.appendChild(mathPanel(
      'a + bε with ε² = 0 &nbsp;⟹&nbsp; f(a + bε) = f(a) + f′(a)·bε &nbsp;&nbsp;(Taylor truncated — exact, no derivative rounding)',
      "Arithmetic follows the chain rule automatically: (a+bε)(c+dε) = ac + (ad+bc)ε, log(a+bε) = log a + (b/a)ε. " +
      "One dual pass propagates ONE directional derivative; n inputs need n forward sweeps — that is forward mode's weakness."));
    root.appendChild(el("h3", null, "2.2 Reverse mode: adjoints on a tape"));
    root.appendChild(mathPanel(
      'v̄<sub>parent</sub> += v̄<sub>child</sub> · ∂f<sub>child</sub>/∂v<sub>parent</sub> &nbsp;&nbsp;— sweep the tape once, back to front',
      "Record every op (value + local partials) on a tape; seed the output adjoint v̄ = 1 and sweep backwards, accumulating. " +
      "Total cost ≈ 3–4× one function evaluation — independent of the number of inputs. This is backpropagation, generalized " +
      "to any program. The trade is memory: the whole tape must be kept (or checkpointed)."));

    /* @@SEC34@@ */
    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/ad.hpp", `#pragma once
// ad.hpp - dual numbers (forward) + tape adjoints (reverse)
#include <vector>
#include <cmath>
#include <utility>

namespace ad {

template <class T> struct Dual {
    T v{}, d{};                                // value, directional derivative
    Dual() = default;
    Dual(T vv, T dd = T{0}) : v(vv), d(dd) {}
};
template <class T> Dual<T> operator+(Dual<T> a, Dual<T> b) { return {a.v + b.v, a.d + b.d}; }
template <class T> Dual<T> operator*(Dual<T> a, Dual<T> b) { return {a.v * b.v, a.v * b.d + a.d * b.v}; }
template <class T> Dual<T> exp(Dual<T> a) { return {std::exp(a.v), std::exp(a.v) * a.d}; }
template <class T> Dual<T> log(Dual<T> a) { return {std::log(a.v), a.d / a.v}; }

// ---- tape: values + local-partials graph, one reverse sweep ----
struct Tape {
    std::vector<double> val {0.0};
    std::vector<std::vector<std::pair<int,double>>> par {{}};
    int var(double v) { val.push_back(v); par.push_back({}); return (int)val.size() - 1; }
    int op(double v, std::vector<std::pair<int,double>> ps) {
        val.push_back(v); par.push_back(std::move(ps)); return (int)val.size() - 1;
    }
    int mul(int a, int b) { return op(val[a]*val[b], {{a, val[b]}, {b, val[a]}}); }
    int add(int a, int b) { return op(val[a]+val[b], {{a, 1.0}, {b, 1.0}}); }
    int scale(int a, double k) { return op(k*val[a], {{a, k}}); }
    int expn(int a) { double e = std::exp(val[a]); return op(e, {{a, e}}); }
    int sig(int a) { double s = 1.0/(1.0+std::exp(-val[a])); return op(s, {{a, s*(1.0-s)}}); }
    std::vector<double> backward(int out) {          // adjoints, O(tape)
        std::vector<double> a(val.size(), 0.0); a[out] = 1.0;
        for (int i = (int)val.size() - 1; i > 0; --i)
            for (auto& [p, w] : par[i]) a[p] += a[i] * w;
        return a;
    }
};

} // namespace ad`));
    root.appendChild(el("p", null,
      "Local partials are recorded when the value is, so the backward sweep is pure bookkeeping. Memory is the price: " +
      "O(tape size). Production AAD libraries checkpoint long loops — recompute is traded for memory (the Revolve schedule " +
      "is provably near-optimal)."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Logistic regression trained with tape-AD gradients — every gradient exact"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const data = AD.makeLogistic(42);
    const run = (lr, iters) => {
      let w = [0.0, 0.0, 0.0];
      const losses = [], xs = [];
      let maxErr = 0, nodes = 0;
      for (let it = 0; it <= iters; ++it) {
        const { g, val, nnodes } = new AD.Tape().grad(data.tapeLoss, w);
        nodes = nnodes;
        if (it === 0) {
          const gfd = AD.fdGrad(data.loss, w);
          maxErr = Math.max(...g.map((v, i) => Math.abs(v - gfd[i])));
        }
        losses.push(val); xs.push(it);
        for (let k = 0; k < 3; ++k) w[k] -= lr * g[k];
      }
      MP.line(cv, {
        title: "BCE loss vs gradient-descent step (lr = " + lr.toFixed(2) + ")",
        xlabel: "iteration", ylabel: "loss",
        series: [{ x: xs, y: losses, color: MP.PAL[0], label: "train loss (tape-AD grads)" }]
      });
      readout.innerHTML = "max |AD grad &minus; FD grad| = " + maxErr.toExponential(2) +
        " &nbsp;·&nbsp; tape nodes per eval = " + nodes +
        " &nbsp;·&nbsp; final loss = " + losses[losses.length - 1].toFixed(4);
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Learning rate", 0.05, 2, 0.05, 0.5, v => run(v, 150), v => v.toFixed(2)));
    viz.appendChild(ctr);
    run(0.5, 150);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Implement division on dual numbers. What is (a+bε)/(c+dε)?",
      "Rationalize: result = a/c + ε·(bc − ad)/c². Code: <code>div(x,y) = (x.v/y.v, (x.d·y.v − x.v·y.d)/(y.v·y.v))</code>. " +
      "The c ≠ 0 check belongs at trace time — division by a zero-valued dual should fail loudly, not silently produce NaN adjoints."));
    root.appendChild(ex(2,
      "A tape has 10⁸ nodes; RAM holds 10⁷. Name two standard remedies and their cost.",
      "1) <b>Checkpointing</b>: store state every k steps, re-run segments during the reverse sweep — extra forward passes for memory " +
      "(Revolve computes a provably near-optimal schedule). 2) <b>Local taping</b>: tape only the derivative-critical kernel, " +
      "hand-code the outer loop. Banks combine both for 30-year XVA simulations."));
    root.appendChild(ex(3,
      "Why does reverse mode win for f: ℝⁿ→ℝ¹ and forward for f: ℝ¹→ℝⁿ? Where is the crossover?",
      "Reverse ≈ 4 evaluations TOTAL, independent of n; forward costs n passes of ~2 evals each. n = 5,000 Greeks: reverse ≈ 4 vs " +
      "forward ≈ 10,000 evals. Crossover sits near n ≈ 2–4; beyond it reverse dominates scalar outputs. For vector outputs " +
      "(one shock, many P&Ls) forward mode's JVP is exactly the right tool."));
    root.appendChild(ex(4,
      "How would you get second derivatives (gamma) from these machines?",
      "Nest the modes: reverse-over-forward (dual-of-dual) or tape-over-duals — cost grows but stays exact and rounding-clean. " +
      "Cheaper trick for big books: AD the VEGA — differentiate an already-AD-differentiated price — 'AD of AD', which is what " +
      "production AAD libraries do for gamma ladders."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Griewank & Walther — Evaluating Derivatives (2nd ed.)", "THE monograph on AD: modes, tape, checkpointing, reversal schedules.", "https://www.ec-securehost.com/SIAM/OT88.html"],
      ["Baydin, Pearlmutter et al. — AAD in ML: a Survey (JMLR 2018)", "Tapes, duals, JVP/VJP and every framework's design in one survey.", "https://jmlr.org/papers/v18/17-468.html"],
      ["Autodiff.workshop / JAX docs — autodiff cookbook", "Sharp edges: mutation, control flow, checkpointing patterns.", "https://jax.readthedocs.io/en/latest/notebooks/autodiff_cookbook.html"],
      ["Giles & Glasserman — Smoking Adjoints (Risk, 2006)", "The paper that brought AAD to derivatives pricing.", "https://pdfs.semanticscholar.org/"]
    ]));
  }
};