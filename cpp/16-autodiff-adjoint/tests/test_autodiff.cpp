#include <cassert>
#include <cmath>
#include <ad.hpp>
#include <iostream>

static int fails = 0;
#define CHECK(cond, msg) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

int main() {
    // forward-mode: d/dx exp(x1*x2) + log(x1) via duals matches finite difference
    ad::Dual<double> x1(1.3, 1.0), x2(0.7, 0.0);
    ad::Dual<double> f = ad::exp(x1 * x2) + ad::log(x1);
    const double h = 1e-5;
    const double fd = (std::exp(1.30001 * 0.7) + std::log(1.30001)
                     - std::exp(1.29999 * 0.7) - std::log(1.29999)) / (2e-5);
    CHECK(std::fabs(f.d - fd) < 1e-6, 1);
    // tape reverse: logistic regression gradient vs FD
    ad::Tape t;
    const double w[3] = {0.1, 0.2, -0.3};
    int wn[3];
    for (int i = 0; i < 3; ++i) wn[i] = t.var(w[i]);
    double X[3] = {1.0, 0.5, -0.8};
    int z = t.madd(t.madd(t.mul(wn[0], t.var(X[0])), t.mul(wn[1], t.var(X[1]))), t.mul(wn[2], t.var(X[2])));
    int p = t.sig(z);
    int logp = t.op(std::log(t.val[p] + 1e-12), {{p, 1.0 / (t.val[p] + 1e-12)}});
    auto adj = t.backward(logp);
    const double y = 1.0;
    double gfd[3];
    for (int i = 0; i < 3; ++i) {
        const double e = 1e-6;
        double wp[3] = {w[0], w[1], w[2]}; wp[i] += e;
        double wm[3] = {w[0], w[1], w[2]}; wm[i] -= e;
        auto P = [&](const double* ww) { double zz = ww[0]*X[0]+ww[1]*X[1]+ww[2]*X[2]; double pp = 1.0/(1.0+std::exp(-zz)); return -(y*std::log(pp+1e-12) + (1.0-y)*std::log(1.0-pp+1e-12)); };
        gfd[i] = (P(wp) - P(wm)) / (2 * e);
    }
    CHECK(std::fabs(adj[wn[0]] - gfd[0]) < 1e-5, 2);
    CHECK(std::fabs(adj[wn[1]] - gfd[1]) < 1e-5, 3);
    CHECK(std::fabs(adj[wn[2]] - gfd[2]) < 1e-5, 4);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}