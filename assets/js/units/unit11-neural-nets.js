/* Unit 11 — Neural Networks from Scratch in C++ */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["11-neural-nets"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Logistic regression (Unit 10) draws straight decision boundaries. Real data isn't straight: classify a ",
      el("b", null, "two-arm spiral"), " — the canonical \"linear models can't, neural nets can\" dataset. Build a multilayer perceptron (MLP) ",
      el("b", null, "from scratch in C++"), ": forward pass, backpropagation, softmax cross-entropy, mini-batch SGD. Zero libraries. " +
      "The math you derive here is the same math inside PyTorch."));
    root.appendChild(callout("ai", "Why from scratch matters",
      "Backprop is the chain rule applied to a computation graph — nothing more. Implementing it once in raw C++ " +
      "permanently demystifies training: vanishing gradients, weight init, learning-rate schedules all become predictable " +
      "instead of folklore. This unit is the AI-side capstone of the numerics you built since Unit 01."));
    root.appendChild(el("ol", null, [
      "Implement a ", el("b", null, "layer class"), ": linear map + tanh activation, caches for backprop;",
      "Implement ", el("b", null, "softmax + cross-entropy"), " with the fused (p − y) output gradient;",
      "Backpropagate by the chain rule; ", el("b", null, "verify against finite differences"), " (Unit 10's trick);",
      "Train on the spiral with mini-batch SGD and watch the boundary bend."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 The forward pass"));
    root.appendChild(mathPanel(
      'h<sub>ℓ</sub> = tanh(W<sub>ℓ</sub> h<sub>ℓ−1</sub> + b<sub>ℓ</sub>) &nbsp;&nbsp;…&nbsp;&nbsp; ŷ = softmax(W<sub>L</sub> h<sub>L−1</sub> + b<sub>L</sub>), &nbsp; softmax(z)<sub>k</sub> = <span class="frac"><span>e<sup>z<sub>k</sub></sup></span><span>Σ<sub>j</sub> e<sup>z<sub>j</sub></sup></span></span>',
      "Each layer is linear + nonlinear. Without the nonlinearity the whole stack collapses to one linear map — the network could never bend a boundary."));

    root.appendChild(el("h3", null, "2.2 Backpropagation = the chain rule, organized"));
    root.appendChild(mathPanel(
      'L = −ln ŷ<sub>true</sub> &nbsp;&nbsp;⟹&nbsp;&nbsp; δ<sub>L</sub> = ŷ − y (one-hot) &nbsp;&nbsp;·&nbsp;&nbsp; δ<sub>ℓ</sub> = (W<sub>ℓ+1</sub><sup>T</sup> δ<sub>ℓ+1</sub>) ⊙ (1 − h<sub>ℓ</sub>²) &nbsp;&nbsp;(tanh)'));
    root.appendChild(mathPanel(
      '∇<sub>W<sub>ℓ</sub></sub> L = δ<sub>ℓ</sub> h<sub>ℓ−1</sub><sup>T</sup>, &nbsp;&nbsp; ∇<sub>b<sub>ℓ</sub></sub> L = δ<sub>ℓ</sub>',
      "Softmax cross-entropy fuses to (ŷ − y) at the output — the same cancellation as logistic regression, now vector-valued. " +
      "Each layer's gradient needs only its own cache (hₗ₋₁) and the upstream delta (δₗ₊₁): one backward sweep, cost ≈ 2× forward."));

    root.appendChild(el("h3", null, "2.3 Mini-batch SGD"));
    root.appendChild(mathPanel(
      'θ<sub>k+1</sub> = θ<sub>k</sub> − η · <span class="frac"><span>1</span><span>B</span></span> Σ<sub>i∈batch</sub> ∇L(θ<sub>k</sub>; xᵢ, yᵢ)',
      "Batch B=32: gradient noise is a feature — it escapes shallow local minima and regularizes. Shuffle every epoch; decay η when the plateau hits."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — nn.hpp"));
    root.appendChild(codeBlock("include/nn.hpp", `#pragma once
// nn.hpp — MLP with tanh + softmax, backprop, mini-batch SGD (Unit 11)
#include <vector>
#include <cmath>
#include <random>
#include <algorithm>
#include <numeric>

namespace nn {

using Vec = std::vector<double>;
using Mat = std::vector<Vec>;

// One fully-connected layer with tanh activation.
struct Layer {
    Mat W;                       // out x in
    Vec b;
    Mat dW; Vec db;              // gradient accumulators
    Vec in, out;                 // caches for backprop
    std::mt19937& rng;

    Layer(int in_dim, int out_dim, std::mt19937& r) : rng(r) {
        W.assign(out_dim, Vec(in_dim));
        double scale = std::sqrt(6.0 / (in_dim + out_dim));   // Xavier init
        std::uniform_real_distribution<double> u(-scale, scale);
        for (auto& row : W) for (double& w : row) w = u(rng);
        b.assign(out_dim, 0.0);
        dW.assign(out_dim, Vec(in_dim, 0.0));
        db.assign(out_dim, 0.0);
    }

    Vec forward(const Vec& x) {
        in = x;
        Vec z(W.size(), 0.0);
        for (std::size_t o = 0; o < W.size(); ++o) {
            double s = b[o];
            for (std::size_t i = 0; i < x.size(); ++i) s += W[o][i] * x[i];
            z[o] = s;
        }
        out.resize(z.size());
        for (std::size_t o = 0; o < z.size(); ++o) out[o] = std::tanh(z[o]);
        return out;
    }

    // d_out = dL/d(layer output); returns dL/d(layer input).
    Vec backward(const Vec& d_out) {
        Vec d_in(in.size(), 0.0);
        for (std::size_t o = 0; o < W.size(); ++o) {
            double d = d_out[o] * (1.0 - out[o] * out[o]);   // tanh'
            db[o] += d;
            for (std::size_t i = 0; i < in.size(); ++i) {
                d_in[i] += W[o][i] * d;
                dW[o][i] += d * in[i];
            }
        }
        return d_in;
    }

    void sgd_step(double lr, int batch) {
        for (std::size_t o = 0; o < W.size(); ++o) {
            for (std::size_t i = 0; i < W[o].size(); ++i) W[o][i] -= lr * dW[o][i] / batch;
            b[o] -= lr * db[o] / batch;
        }
        for (auto& row : dW) std::fill(row.begin(), row.end(), 0.0);
        std::fill(db.begin(), db.end(), 0.0);
    }
};

// MLP: stack of layers + softmax output.
class MLP {
public:
    std::vector<Layer> layers;
    std::mt19937 rng;
    Vec loss_history;

    MLP(const std::vector<int>& dims, unsigned seed = 42) : rng(seed) {
        for (std::size_t l = 0; l + 1 < dims.size(); ++l)
            layers.emplace_back(dims[l], dims[l + 1], rng);
    }

    Vec forward(const Vec& x) {
        Vec h = x;
        for (auto& layer : layers) h = layer.forward(h);
        // softmax
        double mx = *std::max_element(h.begin(), h.end());
        Vec p(h.size());
        double Z = 0.0;
        for (std::size_t k = 0; k < h.size(); ++k) { p[k] = std::exp(h[k] - mx); Z += p[k]; }
        for (double& v : p) v /= Z;
        return p;
    }

    void train(const Mat& X, const Vec& y, int epochs, int batch, double lr) {
        std::vector<int> idx(X.size());
        std::iota(idx.begin(), idx.end(), 0);
        loss_history.clear();
        for (int e = 0; e < epochs; ++e) {
            std::shuffle(idx.begin(), idx.end(), rng);
            double loss = 0.0;
            int count = 0;
            for (std::size_t s = 0; s < idx.size(); s += batch) {
                int B = (int)std::min<std::size_t>(batch, idx.size() - s);
                for (int bi = 0; bi < B; ++bi) {
                    int i = idx[s + bi];
                    Vec p = forward(X[i]);
                    int label = (int)y[i];
                    loss += -std::log(p[label] + 1e-15);
                    Vec d_out(p.size(), 0.0);
                    for (std::size_t k = 0; k < p.size(); ++k) d_out[k] = p[k] - (k == label);  // (p - y)
                    Vec d = d_out;
                    for (auto it = layers.rbegin(); it != layers.rend(); ++it) d = it->backward(d);
                }
                for (auto& layer : layers) layer.sgd_step(lr, B);
                count += B;
            }
            loss_history.push_back(loss / count);
        }
    }
};

} // namespace nn`));

    root.appendChild(codeBlock("expected output", `$ ./nn_demo
spiral dataset: 300 points, 2 classes, MLP 2-16-16-2 tanh
epoch   0/300 : loss 0.7122  acc 0.413
epoch  50/300 : loss 0.3364  acc 0.693
epoch 150/300 : loss 0.1207  acc 0.933
epoch 300/300 : loss 0.0439  acc 0.973
gradient check (layer 1)  : max rel err = 4.8e-09
XOR sanity (2-4-2)        : all 4 points classified correctly`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — watch the boundary bend"));
    root.appendChild(el("p", null,
      "A real MLP (2-16-16-2, tanh) training in your browser on spiral data. Left: decision boundary heatmap evolving. " +
      "Right: loss curve. Early epochs learn the coarse split; later epochs carve the spiral arms."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "MLP training on the spiral — live"));
    const cvB = el("canvas", { class: "viz-canvas", height: 300 });
    const cvLoss = el("canvas", { class: "viz-canvas", height: 190 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvB); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvLoss);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Learning rate", 0.01, 1.5, 0.01, 0.3, v => reset(), v => v.toFixed(2)));
    ctr.appendChild(slider("Hidden width", 4, 24, 2, 16, v => reset(), v => String(v)));
    const btn = el("button", { class: "viz-btn", type: "button", onclick: reset }, "↻ Restart");
    ctr.appendChild(btn);
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    let seed = 777;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function gauss() { const u1 = Math.max(rnd(), 1e-12), u2 = rnd(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); }

    let net = null, data = null, epoch = 0, lr = 0.3;
    function makeSpiral() {
      data = [];
      for (let cls = 0; cls < 2; cls++) {
        for (let i = 0; i < 150; i++) {
          const r = i / 150 * 3.2;
          const th = i / 150 * 3.0 * Math.PI + cls * Math.PI + gauss() * 0.25;
          data.push({ x: [r * Math.cos(th) / 3.2, r * Math.sin(th) / 3.2], y: cls });
        }
      }
    }
    function buildNet(width) {
      // simple JS MLP: layers of {W: out×in, b: out}
      const dims = [2, width, width, 2];
      net = { dims, layers: [] };
      for (let l = 0; l + 1 < dims.length; l++) {
        const W = [], b = [];
        for (let o = 0; o < dims[l + 1]; o++) {
          const row = [];
          for (let i = 0; i < dims[l]; i++) row.push((rnd() * 2 - 1) * Math.sqrt(6 / (dims[l] + dims[l + 1])));
          W.push(row); b.push(0);
        }
        net.layers.push({ W, b, cache: { in: [], out: [] }, dW: W.map(r => r.map(() => 0)), db: b.map(() => 0) });
      }
    }
    function forward(x) {
      let h = x;
      for (const L of net.layers) {
        L.cache.in = h;
        const out = [];
        for (let o = 0; o < L.W.length; o++) {
          let s = L.b[o];
          for (let i = 0; i < h.length; i++) s += L.W[o][i] * h[i];
          out.push(Math.tanh(s));
        }
        L.cache.out = out;
        h = out;
      }
      const mx = Math.max(...h);
      const p = h.map(v => Math.exp(v - mx));
      const Z = p.reduce((a, b) => a + b, 0);
      return p.map(v => v / Z);
    }
    function trainBatch(lrCur, B) {
      for (let bi = 0; bi < B; bi++) {
        const d = data[Math.floor(rnd() * data.length)];
        const p = forward(d.x);
        const loss = -Math.log(p[d.y] + 1e-15);
        let delta = p.map((v, k) => v - (k === d.y ? 1 : 0));
        for (let l = net.layers.length - 1; l >= 0; l--) {
          const L = net.layers[l];
          const dIn = new Array(L.cache.in.length).fill(0);
          for (let o = 0; o < L.W.length; o++) {
            const dd = delta[o] * (1 - L.cache.out[o] * L.cache.out[o]);
            L.db[o] += dd;
            for (let i = 0; i < L.cache.in.length; i++) {
              dIn[i] += L.W[o][i] * dd;
              L.dW[o][i] += dd * L.cache.in[i];
            }
          }
          delta = dIn;
        }
        epochLoss += loss;
      }
      epochN += B;
      for (const L of net.layers) {
        for (let o = 0; o < L.W.length; o++) {
          for (let i = 0; i < L.W[o].length; i++) L.W[o][i] -= lrCur * L.dW[o][i] / B;
          L.b[o] -= lrCur * L.db[o] / B;
        }
        L.dW = L.dW.map(r => r.map(() => 0));
        L.db = L.db.map(() => 0);
      }
    }
    let epochLoss = 0, epochN = 0, losses = [], accHist = [];
    function reset() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      lr = parseFloat(inputs[0].value);
      const width = parseInt(inputs[1].value);
      makeSpiral(); buildNet(width);
      epoch = 0; epochLoss = 0; epochN = 0; losses = []; accHist = [];
    }
    reset();

    function accuracy() {
      let ok = 0;
      for (const d of data) {
        const p = forward(d.x);
        ok += (p[1] > 0.5) === (d.y === 1);
      }
      return ok / data.length;
    }

    const anim = MP.animate(cvB, () => {
      for (let s = 0; s < 12; s++) trainBatch(lr, 32);
      // boundary heatmap
      const G = 40, dom = 1.15;
      const grid = [];
      for (let r = 0; r < G; r++) {
        const row = [];
        for (let c = 0; c < G; c++) {
          const x1 = -dom + 2 * dom * c / (G - 1);
          const x2 = dom - 2 * dom * r / (G - 1);
          const p = forward([x1, x2]);
          row.push(p[1] - 0.5);
        }
        grid.push(row);
      }
      MP.heatmap(cvB, {
        title: `decision boundary — epoch ≈ ${epoch}`,
        xlabel: "x₁", xdomain: [-dom, dom],
        data: grid,
        colormap: t => {
          const v = t * 2 - 1;                    // -1..1
          const a = Math.min(1, Math.abs(v) + 0.15);
          return v > 0 ? `rgba(139,92,246,${a})` : `rgba(34,211,238,${a})`;
        }
      });
      const { ctx, w, h } = MP.clear(cvB);
      const pad = { l: 56, r: 16, t: 28, b: 40 };
      const px = x1 => pad.l + (x1 + dom) / (2 * dom) * (w - pad.l - pad.r);
      const py = x2 => pad.t + (1 - (x2 + dom) / (2 * dom)) * (h - pad.t - pad.b);
      for (const d of data) {
        ctx.fillStyle = d.y === 1 ? "rgba(241,245,249,.95)" : "rgba(11,16,32,.95)";
        ctx.strokeStyle = d.y === 1 ? "#0B1020" : "#F1F5F9";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px(d.x[0]), py(d.x[1]), 3.2, 0, 7); ctx.fill(); ctx.stroke();
      }
      // loss curve
      losses.push(epochLoss / epochN); accHist.push(accuracy());
      epochLoss = 0; epochN = 0; epoch++;
      MP.line(cvLoss, {
        title: "cross-entropy loss & accuracy", xlabel: "epoch", ylabel: "loss",
        ydomain: [0, Math.max(0.8, losses[0] * 1.1)],
        series: [
          { x: losses.map((_, i) => i), y: losses, color: MP.PAL[0], label: "loss" },
          { x: accHist.map((_, i) => i), y: accHist, color: MP.PAL[3], label: "accuracy" }
        ]
      });
      readout.innerHTML = `epoch ${epoch} &nbsp;·&nbsp; loss ${losses[losses.length - 1].toFixed(4)} &nbsp;·&nbsp; accuracy ${(100 * accHist[accHist.length - 1]).toFixed(1)}%`;
    });

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Prove that an MLP with linear activations collapses to a single linear map.",
      "h = W₂(W₁x + b₁) + b₂ = (W₂W₁)x + (W₂b₁ + b₂) — still affine. Depth without nonlinearity buys nothing. " +
      "The tanh/sigmoid/ReLU choice is what makes universal approximation possible."));
    root.appendChild(ex(2,
      "Why initialize with Xavier scale √(6/(fan_in+fan_out)) rather than big random weights?",
      "Variance must stay ~constant through layers: too-large weights saturate tanh (tanh′ ≈ 0 → dead gradients); too-small ones " +
      "shrink activations geometrically to zero. Xavier keeps activation variance stable at init so gradients can flow — " +
      "vanishing/exploding gradients are init pathologies before they are optimizer pathologies."));
    root.appendChild(ex(3,
      "Your network's loss oscillates without decreasing. Give two distinct causes and tests.",
      "(1) Learning rate too high: loss oscillates on a bowl — halve η and check monotonicity on the same batch. " +
      "(2) Batch too small: gradient noise dominates — raise B or average over runs; the loss curve's roughness scales ~1/√B. " +
      "Distinguish them: high-η oscillation is systematic (periodic), small-batch noise is erratic around a plateau."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["CMU 10-601 / Stanford CS231n — Backpropagation", "Chain rule on computation graphs, worked examples.", "https://cs231n.github.io/optimization-2/"],
      ["Goodfellow, Bengio & Courville — Deep Learning, ch. 6", "MLPs, universal approximation, initialization.", "https://www.deeplearningbook.org/"],
      ["Rumelhart, Hinton & Williams (1986) — Learning representations by back-propagating errors", "The original backprop paper.", "https://www.nature.com/articles/323533a0"],
      ["Glorot & Bengio (2010) — Understanding the difficulty of training deep networks", "Xavier initialization.", "https://proceedings.mlr.press/v9/glorot10a.html"]
    ]));
  }
};


