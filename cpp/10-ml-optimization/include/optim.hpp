#pragma once
// optim.hpp — gradient descent, momentum, logistic regression (Unit 10)
#include <vector>
#include <cmath>
#include <random>

namespace ml {

using Vec = std::vector<double>;
using Mat = std::vector<Vec>;

inline double sigmoid(double z) {
    return 1.0 / (1.0 + std::exp(-z));
}

// Logistic regression trained by gradient descent (+ momentum, + L2).
struct LogisticRegression {
    Vec w;                                    // weights (w[0] = bias, x[0] = 1)
    double lr = 0.5, beta = 0.0, lambda = 0.0;
    Vec loss_history;

    explicit LogisticRegression(int d) : w(d, 0.0) {}

    double predict1(const Vec& x) const {
        double z = 0.0;
        for (std::size_t j = 0; j < x.size(); ++j) z += w[j] * x[j];
        return sigmoid(z);
    }

    void fit(const Mat& X, const Vec& y, int epochs = 500) {
        int N = static_cast<int>(X.size());
        Vec v(w.size(), 0.0);
        loss_history.clear();
        for (int e = 0; e < epochs; ++e) {
            Vec grad(w.size(), 0.0);
            double loss = 0.0;
            for (int i = 0; i < N; ++i) {
                double p = predict1(X[i]);
                double err = p - y[i];                       // dL/dlogit
                for (std::size_t j = 0; j < w.size(); ++j) grad[j] += err * X[i][j];
                loss += -(y[i] * std::log(p + 1e-15) + (1 - y[i]) * std::log(1 - p + 1e-15));
            }
            for (std::size_t j = 0; j < w.size(); ++j) {
                grad[j] = grad[j] / N + lambda * w[j];       // ridge (j>0 ideally)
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
        return static_cast<double>(ok) / X.size();
    }
};

// Numerical gradient by central finite differences (for gradient checking).
template <typename F>
Vec finite_diff_gradient(const Vec& theta, F&& loss) {
    Vec g(theta.size(), 0.0);
    for (std::size_t j = 0; j < theta.size(); ++j) {
        Vec tp = theta, tm = theta;
        double dj = 1e-6 * (1.0 + std::fabs(theta[j]));
        tp[j] += dj;
        tm[j] -= dj;
        g[j] = (loss(tp) - loss(tm)) / (2 * dj);
    }
    return g;
}

} // namespace ml
