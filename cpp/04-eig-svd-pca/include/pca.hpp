#pragma once
// pca.hpp — symmetric eigensolvers + PCA (Unit 04)
#include <vector>
#include <cmath>
#include <numeric>
#include <random>
#include <algorithm>
#include <utility>

namespace ml {

using Vec = std::vector<double>;
using Mat = std::vector<Vec>;            // Mat[i][j], row-major

// Power iteration on symmetric A: returns (eigenvalue, eigenvector).
inline std::pair<double, Vec> power_iteration(const Mat& A,
        unsigned seed = 42, int maxit = 500, double tol = 1e-14) {
    int n = static_cast<int>(A.size());
    std::mt19937 rng(seed);
    std::uniform_real_distribution<double> dist(-1.0, 1.0);
    Vec v(n);
    for (double& x : v) x = dist(rng);

    for (int it = 0; it < maxit; ++it) {
        Vec Av(n, 0.0);
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j) Av[i] += A[i][j] * v[j];
        double norm = std::sqrt(std::inner_product(Av.begin(), Av.end(), Av.begin(), 0.0));
        for (int i = 0; i < n; ++i) Av[i] /= norm;
        double diff = 0.0;
        for (int i = 0; i < n; ++i) diff = std::max(diff, std::fabs(Av[i] - v[i]));
        v = Av;
        if (diff < tol) break;
    }
    // Rayleigh quotient x^T A x gives the eigenvalue
    Vec Av(n, 0.0);
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) Av[i] += A[i][j] * v[j];
    double lambda = std::inner_product(v.begin(), v.end(), Av.begin(), 0.0);
    return { lambda, v };
}

// Top-k eigenpairs of symmetric A via power iteration + deflation.
inline std::vector<std::pair<double, Vec>> eig_topk(Mat A, int k) {
    std::vector<std::pair<double, Vec>> out;
    for (int m = 0; m < k; ++m) {
        auto [lambda, v] = power_iteration(A, 42 + static_cast<unsigned>(m));
        out.emplace_back(lambda, v);
        for (int i = 0; i < static_cast<int>(A.size()); ++i)   // deflate
            for (int j = 0; j < static_cast<int>(A.size()); ++j)
                A[i][j] -= lambda * v[i] * v[j];
    }
    return out;
}

// PCA: center -> covariance -> top-k eigenpairs -> project.
struct PCA {
    Vec mean;
    std::vector<std::pair<double, Vec>> components;   // (eigenvalue, eigvec)
    double trace = 0.0;                               // total variance
    int k;

    PCA(const Mat& X, int k_) : k(k_) {               // X: n_samples x n_features
        int n = static_cast<int>(X.size()), d = static_cast<int>(X[0].size());
        mean.assign(d, 0.0);
        for (const Vec& row : X)
            for (int j = 0; j < d; ++j) mean[j] += row[j] / n;
        Mat C(d, Vec(d, 0.0));                         // covariance
        for (const Vec& row : X)
            for (int i = 0; i < d; ++i)
                for (int j = 0; j < d; ++j)
                    C[i][j] += (row[i] - mean[i]) * (row[j] - mean[j]) / (n - 1);
        components = eig_topk(C, k);
        for (int j = 0; j < d; ++j) trace += C[j][j];
    }

    Vec project(const Vec& x) const {                  // into k-dim space
        Vec z(k, 0.0);
        for (int c = 0; c < k; ++c)
            for (std::size_t j = 0; j < x.size(); ++j)
                z[c] += (x[j] - mean[j]) * components[c].second[j];
        return z;
    }

    double explained_ratio() const {                   // top-k / total variance
        double top = 0.0;
        for (const auto& c : components) top += c.first;
        return trace > 0 ? top / trace : 1.0;
    }
};

} // namespace ml
