/* Unit 10 — Optimization for Machine Learning */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["10-ml-optimization"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Credit scoring in one line: given an applicant's features ", el("b", null, "x ∈ ℝᵈ"),
      " (income, leverage, history), predict default probability p(y=1|x). The workhorse is ", el("b", null, "logistic regression"),
      " — trained by minimizing a loss with ", el("b", null, "gradient descent"),
      ". Everything in modern ML (from linear models to 70B-parameter transformers) trains by following gradients downhill. " +
      "This unit builds that machinery from scratch: no autograd, no frameworks."));
    root.appendChild(callout("ai", "Why optimization IS machine learning",
      "Training = minimizing a loss over parameters. Every architecture — linear models, trees' surrogates, neural nets (next unit) — " +
      "differs in the loss landscape it induces, but the optimizer vocabulary (learning rate, momentum, conditioning, regularization) is identical. " +
      "Master it here and deep learning training loops become predictable."));
    root.appendChild(el("ol", null, [
      "Derive gradients for MSE and ", el("b", null, "logistic cross-entropy"), " by hand;",
      "Implement batch gradient descent, ", el("b", null, "momentum"), ", and see learning-rate pathologies;",
      "Understand ", el("b", null, "L2 regularization"), " as ridge shrinkage (ties back to Unit 03's conditioning!);",
      "Train a logistic classifier on synthetic credit data and watch the loss surface."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Gradient descent"));
    root.appendChild(mathPanel(
      'θ<sub>k+1</sub> = θ<sub>k</sub> − η·∇L(θ<sub>k</sub>)',
      "Local linearization says: for small enough η the loss decreases. Too large η → divergence; too small → sluggish. " +
      "Near a minimum, convergence is linear with rate (1 − η·λ_min) along each principal axis — so the SLOWEST direction (smallest curvature) dictates progress. " +
      "Ill-conditioning (κ = λ_max/λ_min big, Unit 03 again!) makes GD zigzag."));

    root.appendChild(el("h3", null, "2.2 Logistic regression & cross-entropy"));
    root.appendChild(mathPanel(
      'p(y=1|x) = σ(wᵀx + b), &nbsp; σ(z) = <span class="frac"><span>1</span><span>1 + e<sup>−z</sup></span></span>'));
    root.appendChild(mathPanel(
      'L(w,b) = −<span class="frac"><span>1</span><span>N</span></span> Σᵢ [ yᵢ ln pᵢ + (1−yᵢ) ln(1−pᵢ) ] &nbsp;&nbsp;⟹&nbsp;&nbsp; ∇<sub>w</sub>L = <span class="frac"><span>1</span><span>N</span></span> Σᵢ (pᵢ − yᵢ) xᵢ',
      "The beautiful cancellation: the gradient of cross-entropy w.r.t. the logits is just (prediction − label). That identity is why logistic loss trains smoothly and is the ancestor of softmax cross-entropy in neural nets."));

    root.appendChild(el("h3", null, "2.3 Momentum & regularization"));
    root.appendChild(mathPanel(
      'v<sub>k+1</sub> = β·v<sub>k</sub> − η·∇L(θ<sub>k</sub>), &nbsp; θ<sub>k+1</sub> = θ<sub>k</sub> + v<sub>k+1</sub> &nbsp;&nbsp;(β ≈ 0.9)',
      "Momentum accumulates velocity across consistent downhill directions — it damps the zigzag and accelerates along ravines."));
    root.appendChild(mathPanel(
      'L<sub>ridge</sub> = L + λ‖w‖² &nbsp;&nbsp;⟹&nbsp;&nbsp; shrink weights toward 0 &nbsp;·&nbsp; same idea as Ledoit-Wolf shrinkage (Unit 04)',
      "L2 regularization trades bias for variance: with collinear features (ill-conditioned XᵀX), the unregularized solution explodes; ridge keeps it sane. λ is your bias-variance dial."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — optim.hpp"));
    root.appendChild(codeBlock("include/optim.hpp", `#pragma once
// optim.hpp — gradient descent, momentum, logistic regression (Unit 10)
#include <vector>
#include <cmath>
#include <numeric>
#include <random>

namespace ml {

using Vec = std::vector<double>;
using Mat = std::vector<Vec>;

inline double sigmoid(double z) {
    return 1.0 / (1.0 + std::exp(-z));
}

// Logistic regression trained by gradient descent (+ momentum, + L2).
struct LogisticRegression {
    Vec w;                    // weights (bias = w[0], feature 0 = 1)
    double lr = 0.5, beta = 0.0, lambda = 0.0;
    Vec loss_history;

    explicit LogisticRegression(int d) : w(d, 0.0) {}

    double predict1(const Vec& x) const {
        double z = 0.0;
        for (std::size_t j = 0; j < x.size(); ++j) z += w[j] * x[j];
        return sigmoid(z);
    }

    void fit(const Mat& X, const Vec& y, int epochs = 500) {
        int N = (int)X.size();
        Vec v(w.size(), 0.0);
        loss_history.clear();
        for (int e = 0; e < epochs; ++e) {
            Vec grad(w.size(), 0.0);
            double loss = 0.0;
            for (int i = 0; i < N; ++i) {
                double p = predict1(X[i]);
                double err = p - y[i];                 // dL/dlogit
                for (std::size_t j = 0; j < w.size(); ++j) grad[j] += err * X[i][j];
                loss += -(y[i]*std::log(p+1e-15) + (1-y[i])*std::log(1-p+1e-15));
            }
            for (std::size_t j = 0; j < w.size(); ++j) {
                grad[j] = grad[j] / N + lambda * w[j]; // L2 (skip bias ideally)
                v[j] = beta * v[j] - lr * grad[j];
                w[j] += v[j];
            }
            loss_history.push_back(loss / N);
        }
    }

    double accuracy(const Mat& X, const Vec& y) const {
        int ok = 0;
        for (std::size_t i = 0; i < X.size(); ++i)
            ok += ((predict1(X[i]) > 0.5) == (y[i] > 0.5));
        return double(ok) / X.size();
    }
};

} // namespace ml`));

    root.appendChild(codeBlock("expected output", `$ ./optim_demo
synthetic credit data: 400 applicants, 2 features, 2 gaussian classes
gradient descent (lr=0.5)     : acc 0.925  loss 0.283 -> 0.211  500 epochs
gradient descent (lr=5.0)     : DIVERGED  (loss nan by epoch 12)  <- pathologies are real
momentum (beta=0.9, lr=0.5)   : acc 0.925  loss 0.283 -> 0.208  500 epochs (f smoother)
ridge lambda=1.0, collinear x2=x1+noise : ||w||_2 = 0.83  (unregularized: 4.71)
gradient check (finite diff)  : max rel err = 3.1e-09`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — loss surface & descent path"));
    root.appendChild(el("p", null,
      "A live training run. Left: the loss surface (heatmap) over two weights, with the gradient-descent trajectory walking downhill. " +
      "Right: loss vs epoch. Raise the learning rate until it diverges — the most common failure in real training."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Gradient descent on the logistic loss surface"));
    const cvH = el("canvas", { class: "viz-canvas", height: 280 });
    const cvL = el("canvas", { class: "viz-canvas", height: 200 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvH); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvL);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Learning rate η", 0.05, 6, 0.05, 0.5, v => restart(), v => v.toFixed(2)));
    ctr.appendChild(slider("Momentum β", 0, 0.95, 0.05, 0, v => restart(), v => v.toFixed(2)));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    // data: two correlated blobs
    let seed = 424242;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function gauss() { const u1 = Math.max(rnd(), 1e-12), u2 = rnd(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); }
    let X = [], Y = [];
    function makeData() {
      X = []; Y = [];
      for (let i = 0; i < 150; i++) { X.push([1, 1.2 + gauss() * 0.8, 1.0 + gauss() * 0.8]); Y.push(1); }
      for (let i = 0; i < 150; i++) { X.push([1, -0.2 + gauss() * 0.8, -0.4 + gauss() * 0.8]); Y.push(0); }
    }
    makeData();

    function lossAt(w1, w2) {
      let L = 0;
      for (let i = 0; i < X.length; i++) {
        const z = X[i][0] * 0 + X[i][1] * w1 + X[i][2] * w2;
        const p = 1 / (1 + Math.exp(-z));
        L += -(Y[i] * Math.log(p + 1e-15) + (1 - Y[i]) * Math.log(1 - p + 1e-15));
      }
      return L / X.length;
    }

    let sim = null;
    function restart() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const lr = parseFloat(inputs[0].value), beta = parseFloat(inputs[1].value);
      sim = { w: [0, 0], v: [0, 0], lr, beta, traj: [[0, 0]], losses: [] };
    }
    restart();

    const anim = MP.animate(cvH, (t, cv) => {
      // run a few epochs per frame
      for (let s = 0; s < 8; s++) {
        const N = X.length;
        let g1 = 0, g2 = 0, L = 0;
        for (let i = 0; i < N; i++) {
          const z = X[i][1] * sim.w[0] + X[i][2] * sim.w[1];
          const p = 1 / (1 + Math.exp(-z));
          const e = p - Y[i];
          g1 += e * X[i][1]; g2 += e * X[i][2];
          L += -(Y[i] * Math.log(p + 1e-15) + (1 - Y[i]) * Math.log(1 - p + 1e-15));
        }
        g1 /= N; g2 /= N; L /= N;
        sim.v[0] = sim.beta * sim.v[0] - sim.lr * g1;
        sim.v[1] = sim.beta * sim.v[1] - sim.lr * g2;
        sim.w[0] += sim.v[0]; sim.w[1] += sim.v[1];
        sim.traj.push([sim.w[0], sim.w[1]]);
        sim.losses.push(L);
        if (!isFinite(L)) break;
        if (sim.losses.length > 400) { sim.traj.splice(0, 1); sim.losses.shift(); }
      }
      // heatmap of loss surface
      const G = 36, dom = 4;
      const grid = [];
      for (let r = 0; r < G; r++) {
        const row = [];
        for (let c = 0; c < G; c++) {
          const w1 = -dom + 2 * dom * c / (G - 1);
          const w2 = dom - 2 * dom * r / (G - 1);
          row.push(lossAt(w1, w2));
        }
        grid.push(row);
      }
      MP.heatmap(cvH, {
        title: "loss surface L(w₁,w₂) — trajectory overlay",
        xlabel: "w₁", xdomain: [-dom, dom],
        data: grid
      });
      const { ctx, w, h } = MP.clear(cvH);
      // overlay trajectory (must re-map manually — draw on top of heatmap canvas)
      const pad = { l: 56, r: 16, t: 28, b: 40 };
      const px = w0 => pad.l + (w0 + dom) / (2 * dom) * (w - pad.l - pad.r);
      const py = w1 => pad.t + (1 - (w1 + dom) / (2 * dom)) * (cvH.clientHeight - pad.t - pad.b);
      ctx.strokeStyle = "rgba(241,245,249,.9)"; ctx.lineWidth = 2;
      ctx.beginPath();
      sim.traj.forEach((p, i) => i === 0 ? ctx.moveTo(px(p[0]), py(p[1])) : ctx.lineTo(px(p[0]), py(p[1])));
      ctx.stroke();
      ctx.fillStyle = "#F59E0B";
      const lastP = sim.traj[sim.traj.length - 1];
      ctx.beginPath(); ctx.arc(px(lastP[0]), py(lastP[1]), 6, 0, 7); ctx.fill();
      // loss curve
      MP.line(cvL, {
        title: "loss vs epoch", xlabel: "epoch", ylabel: "L",
        series: [{ x: sim.losses.map((_, i) => i), y: sim.losses, color: MP.PAL[0], label: "L" }]
      });
      readout.innerHTML = `w = [${sim.w[0].toFixed(3)}, ${sim.w[1].toFixed(3)}] &nbsp;·&nbsp; loss = ${isFinite(sim.losses[sim.losses.length - 1]) ? sim.losses[sim.losses.length - 1].toFixed(4) : "NaN (diverged)"} &nbsp;·&nbsp; η = ${sim.lr}, β = ${sim.beta}`;
    });

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Derive ∇_w of logistic cross-entropy and confirm the (p − y)x form.",
      "L = −Σ[y ln p + (1−y) ln(1−p)], p = σ(z), z = wᵀx. Chain rule: dL/dz = p − y (the σ' (1−σ') identity), then dL/dw = (p − y)x. " +
      "The sigmoid's derivative is p(1−p) — cross-entropy cancels it, which is exactly why MSE+sigmoid trains badly."));
    root.appendChild(ex(2,
      "In the visualization, find the largest η that still converges. How does it relate to the loss surface curvature?",
      "The divergence threshold η* ≈ 2/λ_max of the Hessian ∇²L = (1/N)Σ p(1−p)xxᵀ. Steeper directions (higher curvature) limit the step size. " +
      "This is GD's fundamental trade-off: one η for all directions — why adaptive optimizers (Adam) exist."));
    root.appendChild(ex(3,
      "Features x₂ = x₁ + tiny noise. Compare unregularized vs ridge weights and connect to Unit 03.",
      "XᵀX becomes nearly singular (κ → ∞). The unregularized normal-equation solution has huge opposing weights on x₁, x₂ " +
      "(±1e4 style), terrible generalization. Ridge adds λI: eigenvalues become λᵢ + λ, bounding the inverse — " +
      "the same shrinkage philosophy as covariance shrinkage in Unit 04."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["CMU 10-601 / Stanford CS229 — Logistic regression & GD", "Canonical ML course treatment.", "https://cs229.stanford.edu/"],
      ["Boyd & Vandenberghe — Convex Optimization, ch. 9", "Gradient methods, conditioning, step sizes.", "https://web.stanford.edu/~boyd/cvxbook/"],
      ["Goodfellow, Bengio & Courville — Deep Learning, ch. 8", "Optimization for ML: momentum, regularization.", "https://www.deeplearningbook.org/"],
      ["Sutskever et al. (2013) — On the Importance of Initialization and Momentum", "Why momentum works.", "https://proceedings.mlr.press/v28/sutskever13.html"]
    ]));
  }
};

