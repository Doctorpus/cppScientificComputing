#pragma once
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
    Mat W;                        // out x in
    Vec b;
    Mat dW;
    Vec db;                       // gradient accumulators
    Vec in, out;                  // caches for backprop

    Layer(int in_dim, int out_dim, std::mt19937& rng) {
        W.assign(out_dim, Vec(in_dim));
        double scale = std::sqrt(6.0 / (in_dim + out_dim));    // Xavier init
        std::uniform_real_distribution<double> u(-scale, scale);
        for (auto& row : W) for (double& w : row) w = u(rng);
        b.assign(out_dim, 0.0);
        dW.assign(out_dim, Vec(in_dim, 0.0));
        db.assign(out_dim, 0.0);
    }

    Vec forward(const Vec& x) {
        in = x;
        Vec out_(W.size(), 0.0);
        for (std::size_t o = 0; o < W.size(); ++o) {
            double s = b[o];
            for (std::size_t i = 0; i < x.size(); ++i) s += W[o][i] * x[i];
            out_[o] = std::tanh(s);
        }
        out = out_;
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

// MLP: stack of layers + softmax output + cross-entropy loss.
class MLP {
public:
    std::vector<Layer> layers;
    std::mt19937 rng;
    Vec loss_history;

    explicit MLP(const std::vector<int>& dims, unsigned seed = 42) : rng(seed) {
        for (std::size_t l = 0; l + 1 < dims.size(); ++l)
            layers.emplace_back(dims[l], dims[l + 1], rng);
    }

    Vec forward(const Vec& x) {
        Vec h = x;
        for (auto& layer : layers) h = layer.forward(h);
        double mx = *std::max_element(h.begin(), h.end());       // stable softmax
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
            for (std::size_t s = 0; s < idx.size(); s += static_cast<std::size_t>(batch)) {
                int B = static_cast<int>(std::min<std::size_t>(batch, idx.size() - s));
                for (int bi = 0; bi < B; ++bi) {
                    int i = idx[s + static_cast<std::size_t>(bi)];
                    Vec p = forward(X[i]);
                    int label = static_cast<int>(y[i]);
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

    double accuracy(const Mat& X, const Vec& y) {
        int ok = 0;
        for (std::size_t i = 0; i < X.size(); ++i) {
            Vec p = forward(X[i]);
            int pred = static_cast<int>(std::max_element(p.begin(), p.end()) - p.begin());
            ok += (pred == static_cast<int>(y[i]));
        }
        return static_cast<double>(ok) / X.size();
    }
};

// Spiral dataset generator (2 classes).
inline void make_spiral(Mat& X, Vec& y, int per_class, unsigned seed) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> g(0.0, 0.08);
    X.clear(); y.clear();
    for (int cls = 0; cls < 2; ++cls)
        for (int i = 0; i < per_class; ++i) {
            double r = double(i) / per_class * 3.2;
            double th = double(i) / per_class * 3.0 * 3.141592653589793 + cls * 3.141592653589793;
            X.push_back({ (r * std::cos(th)) / 3.2 + g(rng),
                          (r * std::sin(th)) / 3.2 + g(rng) });
            y.push_back(cls);
        }
}

} // namespace nn
