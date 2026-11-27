#include <ad.hpp>
#include <iostream>
#include <vector>

int main() {
    ad::Tape t;
    std::vector<int> wn;
    for (double v : {0.3, -1.2, 0.5}) wn.push_back(t.var(v));
    int acc = t.var(0.0);
    for (double xi : {1.0, -0.7, 2.2, 0.4}) {
        int zi = t.var(xi);
        int si = t.sig(t.madd(t.mul(wn[0], zi), wn[1]));
        acc = t.madd(acc, t.mscale(t.mul(si, zi), 0.5));
    }
    auto adj = t.backward(acc);
    std::cout << 1 << wn[0] << 1 << adj[wn[0]] << 1 << adj[wn[1]] << 1 << adj[wn[2]] << 1 << t.val[acc] << std::endl;
    return 0;
}