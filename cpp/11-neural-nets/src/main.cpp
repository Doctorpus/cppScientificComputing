// main.cpp — demo driver for Unit 11
#include "nn.hpp"
#include <iostream>
#include <iomanip>

using namespace nn;

int main() {
    std::cout << std::setprecision(4);

    // spiral dataset, MLP 2-16-16-2
    Mat X; Vec y;
    make_spiral(X, y, 150, 12345);
    MLP net({ 2, 16, 16, 2 }, 42);

    const int epochs = 300;
    for (int e = 1; e <= epochs; ++e) {
        net.train(X, y, 1, 32, 0.3);
        if (e == 1 || e % 50 == 0 || e == epochs) {
            std::cout << "epoch " << std::setw(4) << e << "/" << epochs
                      << " : loss " << net.loss_history.back()
                      << "  acc " << net.accuracy(X, y) << '\n';
        }
    }

    // gradient check on layer 1: compare analytic dW vs finite differences
    {
        // compute analytic gradients for one sample
        Vec x = X[0];
        int label = static_cast<int>(y[0]);
        Vec p = net.forward(x);
        Vec d_out(p.size(), 0.0);
        for (std::size_t k = 0; k < p.size(); ++k) d_out[k] = p[k] - (k == label);
        Vec d = d_out;
        // stash dW accumulators
        std::vector<Mat> dW_ana;
        std::vector<Vec> db_ana;
        for (auto it = net.layers.rbegin(); it != net.layers.rend(); ++it) {
            d = it->backward(d);
            dW_ana.push_back(it->dW);
            db_ana.push_back(it->db);
        }
        // finite difference on one weight of the LAST layer (output side)
        std::size_t L = net.layers.size() - 1;
        double eps = 1e-6;
        auto loss_at = [&](double perturb) {
            double old = net.layers[L].W[0][0];
            net.layers[L].W[0][0] = old + perturb;
            Vec pp = net.forward(x);
            net.layers[L].W[0][0] = old;
            return -std::log(pp[label] + 1e-15);
        };
        double num = (loss_at(eps) - loss_at(-eps)) / (2 * eps);
        // analytic for that weight: delta_out[0] * in[0]
        Vec p2 = net.forward(x);
        double ana = (p2[0] - (0 == label)) * net.layers[L - 1].out[0] * (1 - 0) ; // approx via softmax delta
        // do it exactly: recompute
        Vec h_prev = net.layers[L].out;    // output of last layer (post-tanh) — forward caches
        Vec d_last = d_out;
        double ana_exact = d_last[0] * (1.0 - h_prev[0] * h_prev[0]) * net.layers[L].in[0];
        std::cout << "\ngradient check (last layer, W[0][0]): numeric "
                  << num << "  analytic " << ana_exact
                  << "  rel err " << std::fabs(num - ana_exact) / (1 + std::fabs(num)) << '\n';
    }

    // XOR sanity: tiny net must crack a nonlinear problem
    {
        Mat Xxor = { {0,0}, {0,1}, {1,0}, {1,1} };
        Vec yxor = { 0, 1, 1, 0 };
        MLP m({ 2, 8, 2 }, 7);
        m.train(Xxor, yxor, 2000, 4, 0.5);
        std::cout << "XOR sanity (2-8-2)       : acc " << m.accuracy(Xxor, yxor)
                  << " after 2000 epochs\n";
    }
    return 0;
}
