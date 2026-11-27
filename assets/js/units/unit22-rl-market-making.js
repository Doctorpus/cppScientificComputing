/* Unit 22 - Reinforcement Learning: A Q-Learning Market Maker */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.rl = (function () {
  const IMAX = 3;                   // inventory in [-3, 3]
  const SPREADS = [1, 2, 3];        // quoted half-spread in ticks
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }

  // one environment step: quote spread a, maybe fill, inventory penalty
  function step(i, a, rnd) {
    const pFill = 0.6 / a;
    let reward = -0.05 * i * i;                // inventory-risk penalty (dominates at the rails)
    let ni = i;
    if (rnd() < pFill) {
      const sellP = 0.5 + 0.08 * i;            // skew fills toward flattening
      reward += a * 0.5;                       // capture the quoted spread (half each side)
      ni = i + (rnd() < sellP ? -1 : 1);
      ni = Math.max(-IMAX, Math.min(IMAX, ni));
    }
    return { ni, reward };
  }

  function trainQ(episodes, alpha, gamma, seed) {
    const rnd = mulberry32(seed);
    const Q = [];
    for (let i = 0; i < 2 * IMAX + 1; ++i) Q.push([0, 0, 0]);
    const curve = [];
    const stepsPer = 60;
    let eps = 1.0, lastDelta = 0;
    for (let ep = 0; ep < episodes; ++ep) {
      let i = 0, epR = 0, deltaSum = 0;
      for (let s = 0; s < stepsPer; ++s) {
        const si = i + IMAX;
        const a = rnd() < eps ? Math.floor(rnd() * 3) : Q[si].indexOf(Math.max(...Q[si]));
        const { ni, reward } = step(i, SPREADS[a], rnd);
        const nsi = ni + IMAX;
        const target = reward + gamma * Math.max(...Q[nsi]);
        deltaSum += Math.abs(target - Q[si][a]);
        Q[si][a] += alpha * (target - Q[si][a]);
        i = ni; epR += reward;
      }
      eps = Math.max(0.05, eps * 0.999);
      lastDelta = deltaSum / stepsPer;
      if ((ep + 1) % 50 === 0) curve.push(epR / stepsPer);
    }
    const policy = Q.map(row => row.indexOf(Math.max(...row)));
    return { Q, curve, policy, lastDelta };
  }

  function evalPolicy(Q, episodes, seed, greedy) {
    const rnd = mulberry32(seed);
    let total = 0;
    for (let ep = 0; ep < episodes; ++ep) {
      let i = 0;
      for (let s = 0; s < 60; ++s) {
        const si = i + IMAX;
        const a = greedy ? Q[si].indexOf(Math.max(...Q[si])) : Math.floor(rnd() * 3);
        const { ni, reward } = step(i, SPREADS[a], rnd);
        i = ni; total += reward;
      }
    }
    return total / episodes / 60;
  }

  return { IMAX, SPREADS, step, trainQ, evalPolicy };
})();

SCU.UNITS['22-rl-market-making'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const RL = SCU.ENG.rl;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A market maker quotes bid/ask and earns the spread — but every filled position is inventory risk, and every " +
      "widened quote is lost flow. Quoting is a ", el("b", null, "sequential decision problem under uncertainty"),
      ": exactly the MDP framework. Tabular Q-learning learns the optimal quoting policy from raw P&L alone — " +
      "no model of order flow, just experience."));
    root.appendChild(callout("ai", "From grids to deep RL",
      "Avellaneda–Stoikov (2008) solve this with HJB control: quote skew ∝ inventory. RL discovers the same policy " +
      "WITHOUT the PDE — and generalizes where the PDE cannot (stochastic flow, adverse selection). Deep RL (DQN) replaces " +
      "the table with a network when the state is continuous; the Bellman equation below is identical."));
    root.appendChild(el("ol", null, [
      "Formulate market making as an ", el("b", null, "MDP"), " (state = inventory, action = spread);",
      "Train ", el("b", null, "tabular Q-learning"), " with ε-greedy exploration;",
      "Verify the learned policy ", el("b", null, "beats random quoting"), " out of sample."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'Q(s,a) ← Q(s,a) + α[ r + γ·max<sub>a′</sub> Q(s′,a′) − Q(s,a) ]',
      "The Bellman update: Q converges to E[cumulative discounted reward | take a in s, then act optimally]. " +
      "ε-greedy balances exploration (try everything) and exploitation (use what you know), with ε decaying over training. " +
      "The two classic failure modes: divergence from too-large α, and 'dead policies' when ε collapses too early."));
    root.appendChild(mathPanel(
      'Ganesh et al. / Avellaneda–Stoikov: quote skew ≈ γ·q·σ²(T−t) &nbsp;&nbsp;—&nbsp;&nbsp; RL rediscovers this shape',
      "Inventory penalty 0.5·i²·0.01 per step makes holding risk costly, so the optimal policy widens spreads when |i| grows " +
      "and skews fills toward flattening. Watch the trained policy grid: tight quotes at zero inventory, wide at the rails."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/rl.hpp", `#pragma once
// rl.hpp - tabular Q-learning on the market-making grid
#include <array>
#include <cmath>
#include <random>
#include <vector>

namespace rl {

constexpr int IMAX = 3;                       // inventory states -3..3
constexpr double SPREADS[3] = {1.0, 2.0, 3.0};

struct Env {
    std::mt19937 rng{42};
    std::uniform_real_distribution<double> u{0.0, 1.0};
    // reward + next inventory for quoting spread a (index 0..2) at inventory i
    std::pair<double,int> step(int i, int a) {
        double reward = -0.005 * i * i;
        int ni = i;
        if (u(rng) < 0.6 / SPREADS[a]) {
            reward += 0.5 * SPREADS[a];
            ni = i + ((u(rng) < 0.5 + 0.08 * i) ? -1 : 1);
            ni = std::clamp(ni, -IMAX, IMAX);
        }
        return {reward, ni};
    }
};

class QAgent {
public:
    std::array<std::array<double,3>, 2*IMAX+1> Q {};
    void train(int episodes, double alpha, double gamma, Env& env) {
        double eps = 1.0;
        for (int ep = 0; ep < episodes; ++ep) {
            int i = 0;
            for (int s = 0; s < 60; ++s) {
                const int si = i + IMAX;
                int a = epsExploration(eps, env)
                      ? int(3 * env.u(env.rng))
                      : int(std::max_element(Q[si].begin(), Q[si].end()) - Q[si].begin());
                auto [r, ni] = env.step(i, a);
                const int nsi = ni + IMAX;
                double target = r + gamma * *std::max_element(Q[nsi].begin(), Q[nsi].end());
                Q[si][a] += alpha * (target - Q[si][a]);
                i = ni;
            }
            eps = std::max(0.05, eps * 0.999);
        }
    }
private:
    bool epsExploration(double eps, Env& env) { return env.u(env.rng) < eps; }
};

} // namespace rl`));
    root.appendChild(el("p", null,
      "Production nuances the toy hides: action spaces are continuous (quote prices, sizes), the state includes " +
      "order-book imbalance and short-term alpha, and off-policy corrections (DQN's replay buffer, target networks) " +
      "tame the instability. The Bellman identity, however, never changes."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Q-learning training curve + learned quoting policy per inventory"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const draw = (alpha) => {
      const res = RL.trainQ(6000, alpha, 0.95, 42);
      const xs = res.curve.map((_, i) => (i + 1) * 50);
      const rndR = RL.evalPolicy(res.Q, 2000, 777, false);
      const grR = RL.evalPolicy(res.Q, 2000, 777, true);
      MP.line(cv, {
        title: "average reward per episode-block (alpha = " + alpha.toFixed(2) + ")",
        xlabel: "episode", ylabel: "avg reward / step",
        series: [
          { x: xs, y: res.curve, color: MP.PAL[0], label: "Q-learning (training)" },
          { x: [xs[0], xs[xs.length - 1]], y: [rndR, rndR], color: "#64748B", dash: [5, 4], width: 1.5, label: "random policy baseline" }
        ]
      });
      const names = ["tight (1 tick)", "mid (2 ticks)", "wide (3 ticks)"];
      readout.innerHTML = "learned policy: " + res.policy.map((a, idx) =>
        "i=" + (idx - RL.IMAX) + "&rarr;" + names[a].split(" ")[0]).join(" &nbsp;·&nbsp; ") +
        "<br>eval reward/step: greedy " + grR.toFixed(4) + " vs random " + rndR.toFixed(4) +
        " (" + (grR / Math.max(rndR, 1e-9)).toFixed(2) + "×) &nbsp;·&nbsp; last Q-update size " + res.lastDelta.toFixed(5);
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Learning rate alpha", 0.02, 0.5, 0.01, 0.1, draw, v => v.toFixed(2)));
    viz.appendChild(ctr);
    draw(0.1);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Show that the trained policy quotes tight at i = 0 and wide at the inventory rails. Why is that optimal here?",
      "At i = 0 the penalty is zero and any fill is pure spread capture, so tight quoting maximizes flow. At |i| = 3 the " +
      "penalty (0.5·9·0.01 = 0.045/step) dominates a 3-tick fill's 1.5 reward minus future penalty; widening lowers fill " +
      "probability (0.6/a) — the agent learns to trade off capture vs risk exactly like Avellaneda–Stoikov's HJB solution."));
    root.appendChild(ex(2,
      "What breaks if γ → 0? And if the reward omitted the inventory penalty entirely?",
      "γ → 0 makes the agent myopic: Q(s,a) = r(s,a) — it still avoids instant penalties but never anticipates that quoting " +
      "tight NOW builds inventory that hurts LATER. Without the penalty, the optimal policy is always quote tight and accept " +
      "any inventory: no risk management. The discount factor is where the agent's 'planning horizon' lives."));
    root.appendChild(ex(3,
      "Your Q-table converges to different policies on different seeds. Is that a bug?",
      "Not necessarily: multiple near-optimal policies exist when Q-values at some states are close (policy inertia). " +
      "Diagnose by comparing VALUE functions (max Q per state) instead of policies — if values agree within MC noise, " +
      "the difference is inconsequential. True instability shows as diverging values: lower α, more episodes, or " +
      "decaying ε more slowly."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Sutton & Barto — Reinforcement Learning: An Introduction (2nd ed.)", "THE text: tabular methods, Bellman equations, convergence proofs.", "http://incompleteideas.net/book/the-book-2nd.html"],
      ["Avellaneda & Stoikov (2008) — High-frequency trading in a limit order book", "The HJB benchmark every RL market maker is measured against.", "https://doi.org/10.1080/14697680802591026"],
      ["Ganesh et al. (2020) — Reinforcement Learning for Market Making in Corporate Bonds", "RL beats the AS benchmark on real bond data.", "https://doi.org/10.1145/3395771"],
      ["Mnih et al. (2015) — Human-level control through deep RL (DQN)", "Replay buffers + target networks — the deep generalization.", "https://doi.org/10.1038/nature14236"]
    ]));
  }
};