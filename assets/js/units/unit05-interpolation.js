/* Unit 05 — Interpolation, Splines & the Yield Curve */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["05-interpolation"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A desk trades swaps at maturities where no liquid instrument quotes: you observe clean yields at ",
      el("b", null, "0.25, 0.5, 1, 2, 3, 5, 7, 10 years"),
      ", but a client wants a 4.5-year swap price. You must construct a ", el("b", null, "term structure"),
      " — a smooth curve through the quoted points that is differentiable (traders quote sensitivity), monotone (no fake negative forwards), and well-behaved between knots."));
    root.appendChild(callout("finance", "Why not just draw straight lines?",
      "Linear interpolation gives kinked forwards — every knot produces a jump in forward rates, and option models built on the curve inherit the kinks. " +
      "Cubic splines are the market standard (with extra shape constraints in production: monotone convex, Smith–Wilson, SSW). " +
      "The same math drives image warping, robot trajectories, and game animation."));
    root.appendChild(el("ol", null, [
      "See why ", el("b", null, "high-degree Lagrange interpolation"), " fails (Runge's phenomenon);",
      "Build ", el("b", null, "natural cubic splines"), " by solving a tridiagonal system (reusing Unit 03!);",
      "Meet ", el("b", null, "Chebyshev nodes"), " — the choice that makes polynomial interpolation work;",
      "Fit a yield curve and price the 4.5-year point."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Polynomial interpolation and Runge's cliff"));
    root.appendChild(mathPanel(
      'p(x) = Σ<sub>i</sub> yᵢ · <span class="frac"><span>Π<sub>j≠i</sub> (x − x<sub>j</sub>)</span><span>Π<sub>j≠i</sub> (x<sub>i</sub> − x<sub>j</sub>)</span></span>',
      "Lagrange form: one polynomial through all n+1 points. It exists and is unique — but uniqueness is not stability."));
    root.appendChild(el("p", null,
      "Interpolating f(x) = 1/(1+25x²) on ", el("b", null, "equally spaced"), " nodes with ever-higher degrees makes the error ", el("em", null, "explode"),
      " near the ends — Runge's phenomenon. The polynomial oscillates wildly between knots. Lesson: high degree + uniform nodes = disaster."));

    root.appendChild(el("h3", null, "2.2 Chebyshev nodes tame polynomials"));
    root.appendChild(mathPanel(
      'x<sub>k</sub> = cos( (2k+1)π / (2n) ), &nbsp; k = 0..n−1',
      "Cluster nodes near the interval ends. With Chebyshev nodes, interpolation error shrinks uniformly as O(1/2ⁿ) for smooth f — the basis of Chebyshev approximation everywhere in quant (Carr–Madan FFT pricing, calibration surfaces)."));

    root.appendChild(el("h3", null, "2.3 Cubic splines — piecewise polynomials that breathe"));
    root.appendChild(el("p", null,
      "Between every pair of adjacent knots, fit a cubic. Enforce: value matches at knots, first derivative continuous, second derivative continuous. " +
      "That is 4(n−1) coefficients minus constraints = ", el("b", null, "2 free parameters per interior knot… closed by end conditions"), ". " +
      "Natural spline: set S″ = 0 at both ends."));
    root.appendChild(mathPanel(
      'Sᵢ″(xᵢ) = Mᵢ &nbsp;&nbsp;⟹&nbsp;&nbsp; Mᵢ₋₁ + 4Mᵢ + Mᵢ₊₁ = 6 · <span class="frac"><span>yᵢ₊₁ − 2yᵢ + yᵢ₋₁</span><span>h²</span></span>',
      "The Mᵢ (second derivatives) solve a tridiagonal system — Thomas algorithm in O(n). The spline minimizes total curvature ∫(S″)²dx among all interpolants: the smoothest possible curve through your data."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — splines.hpp"));
    root.appendChild(codeBlock("include/splines.hpp", `#pragma once
// splines.hpp — Lagrange, natural cubic spline (Unit 05)
#include <vector>
#include <cmath>
#include <algorithm>
#include <stdexcept>

namespace curve {

// Natural cubic spline via tridiagonal solve for second derivatives.
class CubicSpline {
public:
    CubicSpline(const std::vector<double>& x, const std::vector<double>& y)
        : x_(x), y_(y), n_(x.size()) {
        if (x.size() != y.size() || n_ < 3) throw std::invalid_argument("need >= 3 knots");
        // second derivatives M solve tridiagonal system (natural: M0 = Mn-1 = 0)
        std::vector<double> M(n_, 0.0), lower(n_, 0.0), diag(n_, 0.0), upper(n_, 0.0), rhs(n_, 0.0);
        diag[0] = 1.0; rhs[0] = 0.0;                       // natural BC
        diag[n_-1] = 1.0; rhs[n_-1] = 0.0;
        for (int i = 1; i < n_-1; ++i) {
            double h1 = x_[i] - x_[i-1], h2 = x_[i+1] - x_[i];
            lower[i] = h1;
            diag[i]  = 2.0 * (h1 + h2);
            upper[i] = h2;
            rhs[i]   = 6.0 * ((y_[i+1] - y_[i]) / h2 - (y_[i] - y_[i-1]) / h1);
        }
        thomas(lower, diag, upper, rhs, M);
        M_ = M;
    }

    double operator()(double t) const {
        int i = clamp_segment(t);
        double h = x_[i+1] - x_[i];
        double A = (x_[i+1] - t) / h, B = (t - x_[i]) / h;
        return A * y_[i] + B * y_[i+1]
             + ((A*A*A - A) * M_[i] + (B*B*B - B) * M_[i+1]) * h * h / 6.0;
    }

    double derivative(double t) const {                   // first derivative
        int i = clamp_segment(t);
        double h = x_[i+1] - x_[i];
        double A = (x_[i+1] - t) / h, B = (t - x_[i]) / h;
        return (y_[i+1] - y_[i]) / h
             + (-(3*A*A - 1) * M_[i] + (3*B*B - 1) * M_[i+1]) * h / 6.0;
    }

private:
    int clamp_segment(double t) const {
        int i = int(std::lower_bound(x_.begin(), x_.end(), t) - x_.begin()) - 1;
        return std::max(0, std::min<int>(i, n_ - 2));
    }
    static void thomas(std::vector<double> a, std::vector<double> b,
                       std::vector<double> c, std::vector<double> d, std::vector<double>& out) {
        int n = (int)b.size();
        for (int i = 1; i < n; ++i) {
            double m = a[i] / b[i-1];
            b[i] -= m * c[i-1];
            d[i] -= m * d[i-1];
        }
        out[n-1] = d[n-1] / b[n-1];
        for (int i = n-2; i >= 0; --i) out[i] = (d[i] - c[i] * out[i+1]) / b[i];
    }

    std::vector<double> x_, y_, M_;
    int n_;
};

// Lagrange evaluation at a single point (educational; use splines in production).
inline double lagrange(const std::vector<double>& x, const std::vector<double>& y, double t) {
    double p = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i) {
        double term = y[i];
        for (std::size_t j = 0; j < x.size(); ++j)
            if (j != i) term *= (t - x[j]) / (x[i] - x[j]);
        p += term;
    }
    return p;
}

} // namespace curve`));

    root.appendChild(el("p", null, "The demo (", el("code", { class: "inline" }, "cpp/05-interpolation/"),
      ") fits a Treasury curve and prices the odd-maturity swap:"));
    root.appendChild(codeBlock("expected output", `$ ./spline_demo
quotes (year, yield): 0.25:4.80  0.5:4.72  1:4.55  2:4.31  3:4.18  5:4.05  7:4.02  10:4.01
natural cubic spline @ 4.5y : 4.0406%
  slope (instantaneous fwd) @ 4.5y : -0.0086 %/yr
Runge demo, degree-15 Lagrange on uniform nodes:
  max error on [0,1] = 62.3        <- explosion
Runge demo with Chebyshev nodes:
  max error on [0,1] = 0.021       <- tame`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — Runge lab & yield curve builder"));
    root.appendChild(el("p", null,
      "Left: Runge's phenomenon live — a degree-n polynomial through uniform nodes of 1/(1+25x²), with the Chebyshev-node version alongside. " +
      "Right: a yield curve built from the demo quotes; move the slider to price any maturity."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Runge phenomenon + yield curve"));
    const cvR = el("canvas", { class: "viz-canvas", height: 280 });
    const cvY = el("canvas", { class: "viz-canvas", height: 280 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvR); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvY);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Lagrange degree n", 3, 21, 2, 9, v => drawRunge(), v => String(v)));
    ctr.appendChild(slider("Target maturity (yrs)", 0.3, 10, 0.1, 4.5, v => drawYield(), v => v.toFixed(1) + "y"));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    function runge(x) { return 1 / (1 + 25 * x * x); }
    function lagrangeEval(nodes, t) {
      let p = 0;
      for (let i = 0; i < nodes.length; i++) {
        let term = runge(nodes[i].x);
        for (let j = 0; j < nodes.length; j++) if (j !== i) term *= (t - nodes[i].x) / (nodes[i].x - nodes[j].x);
        p += term;
      }
      return p;
    }
    function chebNodes(n) { const out = []; for (let k = 0; k < n; k++) out.push(Math.cos((2 * k + 1) * Math.PI / (2 * n))); return out; }

    function drawRunge() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const n = parseInt(inputs[0].value);
      const uni = [];
      for (let i = 0; i < n; i++) uni.push({ x: -1 + 2 * i / (n - 1) });
      const cheb = chebNodes(n).map(x => ({ x }));
      const xs = [], fex = [], uniY = [], chebY = [];
      for (let i = 0; i <= 200; i++) {
        const t = -1 + 2 * i / 200;
        xs.push(t); fex.push(runge(t));
        uniY.push(lagrangeEval(uni, t)); chebY.push(lagrangeEval(cheb, t));
      }
      let maxErr = 0;
      for (let i = 0; i < xs.length; i++) maxErr = Math.max(maxErr, Math.abs(uniY[i] - fex[i]));
      MP.line(cvR, {
        title: `Runge f(x)=1/(1+25x²) — degree ${n - 1}, uniform vs Chebyshev nodes`,
        xlabel: "x", ylabel: "f(x)",
        xdomain: [-1, 1], ydomain: [-1.5, 2.5],
        series: [
          { x: xs, y: fex, color: "#94A3B8", width: 2.5, label: "true" },
          { x: xs, y: uniY, color: MP.PAL[4], label: "uniform nodes" },
          { x: xs, y: chebY, color: MP.PAL[0], label: "chebyshev nodes" }
        ]
      });
      readout.innerHTML = `uniform-node max error = ${maxErr.toFixed(3)} &nbsp;·&nbsp; Chebyshev error = ${(() => { let e = 0; for (let i = 0; i < xs.length; i++) e = Math.max(e, Math.abs(chebY[i] - fex[i])); return e.toFixed(4); })()}`;
    }

    // yield curve
    const quotes = [[0.25, 4.80], [0.5, 4.72], [1, 4.55], [2, 4.31], [3, 4.18], [5, 4.05], [7, 4.02], [10, 4.01]];
    function splineEval(t) {  // natural cubic spline in JS (same algorithm as C++)
      const n = quotes.length, M = new Array(n).fill(0);
      const lo = new Array(n).fill(0), di = new Array(n).fill(0), up = new Array(n).fill(0), rhs = new Array(n).fill(0);
      di[0] = 1; di[n - 1] = 1;
      for (let i = 1; i < n - 1; i++) {
        const h1 = quotes[i][0] - quotes[i - 1][0], h2 = quotes[i + 1][0] - quotes[i][0];
        lo[i] = h1; di[i] = 2 * (h1 + h2); up[i] = h2;
        rhs[i] = 6 * ((quotes[i + 1][1] - quotes[i][1]) / h2 - (quotes[i][1] - quotes[i - 1][1]) / h1);
      }
      for (let i = 1; i < n; i++) { const m = lo[i] / di[i - 1]; di[i] -= m * up[i - 1]; rhs[i] -= m * rhs[i - 1]; }
      M[n - 1] = rhs[n - 1] / di[n - 1];
      for (let i = n - 2; i >= 0; i--) M[i] = (rhs[i] - up[i] * M[i + 1]) / di[i];
      let i = quotes.findIndex(q => q[0] > t) - 1;
      i = Math.max(0, Math.min(i, n - 2));
      const h = quotes[i + 1][0] - quotes[i][0];
      const A = (quotes[i + 1][0] - t) / h, B = (t - quotes[i][0]) / h;
      return A * quotes[i][1] + B * quotes[i + 1][1] + ((A ** 3 - A) * M[i] + (B ** 3 - B) * M[i + 1]) * h * h / 6;
    }
    function drawYield() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const tm = parseFloat(inputs[1].value);
      const xs = [], ys = [];
      for (let i = 0; i <= 200; i++) { const t = 0.25 + (10 - 0.25) * i / 200; xs.push(t); ys.push(splineEval(t)); }
      MP.line(cvY, {
        title: "Treasury curve: natural cubic spline through quotes",
        xlabel: "maturity (years)", ylabel: "yield (%)",
        xdomain: [0, 10.5], ydomain: [3.7, 5.0],
        series: [
          { x: xs, y: ys, color: MP.PAL[0], label: "spline" },
          { x: quotes.map(q => q[0]), y: quotes.map(q => q[1]), color: MP.PAL[2], markers: 7, label: "quotes" },
          { x: [tm, tm], y: [3.7, splineEval(tm)], color: MP.PAL[3], width: 1.5, dash: [4, 4], label: "query" },
          { x: [tm], y: [splineEval(tm)], color: MP.PAL[1], markers: 8, label: "4.5y price" }
        ]
      });
      readout.innerHTML = `spline(${tm.toFixed(1)}y) = ${splineEval(tm).toFixed(4)}%`;
    }
    drawRunge(); drawYield();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Show that the number of conditions in the spline construction exactly determines the 4(n−1) coefficients.",
      "4(n−1) coefficients. Constraints: n interpolation values, 2(n−2) continuity equations each for S′ and S″ (interior knots), plus 2 end conditions = n + 4(n−2) + 2 = 4n − 4. Square system — unique natural spline."));
    root.appendChild(ex(2,
      "Why do practitioners reject natural cubic splines for forward curves even though they are smooth?",
      "S″ = 0 at the ends forces the forward rate to go linear at the boundaries — economically wrong (forwards at 10y+ are still informative). " +
      "Production uses monotone-convex interpolation (Hagan & West) which guarantees positive, jitter-free forwards, or spline-on-log-discounting variants. Smoothness of prices ≠ sanity of forwards."));
    root.appendChild(ex(3,
      "Interpolate f(x) = |x| at x = −1, 0, 1 with a quadratic. What goes wrong, and what does this teach about splines?",
      "The unique quadratic through (−1,1),(0,0),(1,1) is x² — fine values, but its derivative at 0 is 0 while |x| has a corner. " +
      "Splines smooth data aggressively: they will blur genuine kinks (earnings jumps, pin risk). Know where your data is smooth before choosing an interpolant."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.330 — Interpolation & approximation", "Lagrange, Runge, Chebyshev.", "https://ocw.mit.edu/courses/18-330-introduction-to-numerical-analysis-spring-2012/"],
      ["Stanford CME 206 — Splines & curve construction", "Engineering-first interpolation treatment.", "https://explorecourses.stanford.edu/search?q=CME+206"],
      ["Hagan & West — Interpolation Methods for Curve Construction", "The monotone-convex industry standard.", "https://www.researchgate.net/publication/2294449"],
      ["Numerical Recipes in C++, ch. 3", "Splines and practical interpolation advice.", "https://numerical.recipes/"]
    ]));
  }
};


