#pragma once
// mcmc.hpp - RW Metropolis, Gibbs, HMC (leapfrog)
#include <vector>
#include <cmath>
#include <random>
#include <functional>
#include <numeric>
#include <algorithm>

namespace mc {

struct Chain {
    std::vector<double> x; int accepted = 0;
    void push(double v) { x.push_back(v); }
    double mean() const { double s = 0; for (double v : x) s += v; return s / x.size(); }
};

inline Chain metropolis(const std::function<double(double)>& logPost,
                        double x0, int iters, int burn, double sd, unsigned seed = 42) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> g(0.0, 1.0);
    std::uniform_real_distribution<double> u(0.0, 1.0);
    Chain c; double x = x0, lp = logPost(x);
    for (int i = 0; i < iters; ++i) {
        const double prop = x + sd * g(rng);
        const double lpp = logPost(prop);
        if (std::log(u(rng)) < lpp - lp) { x = prop; lp = lpp; ++c.accepted; }
        if (i >= burn) c.push(x);
    }
    return c;
}

// bivariate-normal Gibbs with correlation rho (unit variances)
inline void gibbsBivariate(double rho, int iters, int burn, std::vector<double>& sx,
                           std::vector<double>& sxy, unsigned seed = 42) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> g(0.0, 1.0);
    const double sd = std::sqrt(1.0 - rho * rho);
    double x = 0, y = 0;
    for (int i = 0; i < iters; ++i) {
        x = rho * y + sd * g(rng);
        y = rho * x + sd * g(rng);
        if (i >= burn) { sx.push_back(x); sxy.push_back(x * y); }
    }
}

// Hamiltonian Monte Carlo on a generic 1D/2D target via U and grad
template <class U, class Grad>
inline int hmcStep(double* q, int dim, U u, Grad grad, int L, double eps, std::mt19937& rng) {
    std::vector<double> p(dim), q0(q, q + dim), qn(q, q + dim), gp(dim);
    std::normal_distribution<double> g(0.0, 1.0);
    for (double& v : p) v = g(rng);
    gp = p;
    double H0 = u(q0) + 0.5 * std::inner_product(p.begin(), p.end(), p.begin(), 0.0);
    for (int l = 0; l < L; ++l) {
        auto gr = grad(qn);
        for (int d = 0; d < dim; ++d) gp[d] -= (l == 0 ? 0.5 : 1.0) * eps * gr[d];
        for (int d = 0; d < dim; ++d) qn[d] += eps * gp[d];
        gr = grad(qn);
        if (l < L - 1) for (int d = 0; d < dim; ++d) gp[d] -= eps * gr[d];
    }
    auto grE = grad(qn);
    for (int d = 0; d < dim; ++d) gp[d] -= 0.5 * eps * grE[d];
    double H1 = u(qn) + 0.5 * std::inner_product(gp.begin(), gp.end(), gp.begin(), 0.0);
    if (std::log(std::uniform_real_distribution<double>(0.0, 1.0)(rng)) < H0 - H1) {
        for (int d = 0; d < dim; ++d) q[d] = qn[d];
        return 1;
    }
    return 0;
}

} // namespace mc