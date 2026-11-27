#pragma once
// wisdom.hpp - field-tested utilities: hygiene, harnesses, guards
// The unwritten rules of production numerical code, made executable.
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <functional>
#include <random>
#include <string>
#include <vector>

namespace wis {

// ---- LAW: summation hygiene ----
// Adding a small term to a big accumulator can be a NO-OP:
// ulp(1e8) ~ 1.5e-8, so 1e8 + 1e-8 rounds back to 1e8.
inline double naiveSum(const std::vector<double>& a) {
    double s = 0;
    for (double x : a) s += x;
    return s;
}
inline double kahanSum(const std::vector<double>& a) {
    double s = 0, c = 0;
    for (double x : a) { double y = x - c, t = s + y; c = (t - s) - y; s = t; }
    return s;
}
inline double pairwiseSum(const std::vector<double>& a, size_t lo, size_t hi) {
    if (hi - lo <= 16) { double s = 0; for (size_t i = lo; i < hi; ++i) s += a[i]; return s; }
    size_t m = (lo + hi) / 2;
    return pairwiseSum(a, lo, m) + pairwiseSum(a, m, hi);
}
inline double pairwiseSum(const std::vector<double>& a) {
    return a.empty() ? 0.0 : pairwiseSum(a, 0, a.size());
}

// ---- LAW: benchmark harness (warmup, median, min) ----
// Single-shot timing lies: the first run pays cache-miss and page-in tax.
// Report the MEDIAN (robust to one GC/swap outlier) and the MIN (closest
// to true cost). Never rank kernels in a debug build.
struct BenchResult { double median = 0, min = 0, max = 0, mean = 0; int runs = 0; };
template <class F>
BenchResult bench(F&& fn, int runs = 30, int warmup = 5) {
    for (int i = 0; i < warmup; ++i) fn();
    std::vector<double> t;
    t.reserve(runs);
    for (int i = 0; i < runs; ++i) {
        auto t0 = std::chrono::steady_clock::now();
        fn();
        auto t1 = std::chrono::steady_clock::now();
        t.push_back(std::chrono::duration<double, std::micro>(t1 - t0).count());
    }
    std::sort(t.begin(), t.end());
    BenchResult r; r.runs = runs;
    r.median = t[t.size() / 2]; r.min = t.front(); r.max = t.back();
    for (double x : t) r.mean += x;
    r.mean /= double(runs);
    return r;
}

// ---- LAW: tolerance triage ----
// One absolute epsilon cannot serve all scales. Report ALL verdicts.
struct Verdict { double diff, ulps; bool absOK, relOK; };
inline Verdict tolVerdict(double a, double b, double absTol, double relTol) {
    Verdict v;
    v.diff = std::abs(a - b);
    double scale = std::max(std::max(std::abs(a), std::abs(b)), 1e-300);
    v.absOK = v.diff <= absTol;
    v.relOK = v.diff <= relTol * scale;
    std::int64_t ia, ib;
    std::memcpy(&ia, &a, 8); std::memcpy(&ib, &b, 8);
    std::int64_t ka = (ia >= 0) ? ia : (INT64_MIN - ia);
    std::int64_t kb = (ib >= 0) ? ib : (INT64_MIN - ib);
    v.ulps = double(ka > kb ? ka - kb : kb - ka);
    return v;
}

// ---- LAW: determinism — a run that carries its own repro recipe ----
struct LoggedRun { double value; std::uint64_t seed; std::string repr; };
inline LoggedRun loggedRun(const std::function<double(std::mt19937_64&)>& fn,
                           std::uint64_t seed, const std::string& note = "") {
    std::mt19937_64 rng(seed);
    double v = fn(rng);
    return { v, seed, "seed=" + std::to_string(seed) + (note.empty() ? "" : " " + note)
                     + " -> " + std::to_string(v) };
}

// ---- LAW: sentinel guard band ----
// Pad a buffer with implausible values, hand only the core out, check the
// band afterwards. Catches off-by-one writes long before they corrupt a
// heap header three allocations away.
struct GuardedBuffer {
    std::vector<double> raw;
    double* core;
    size_t n;
    static constexpr double SENTINEL = -1.234567e89;   // implausible as data
    explicit GuardedBuffer(size_t n_) : raw(n_ + 4, SENTINEL), core(raw.data()), n(n_) {
        for (size_t i = 0; i < n_; ++i) raw[i] = 0.0;
    }
    bool overrun() const {
        for (size_t i = n; i < n + 4; ++i)
            if (raw[i] != SENTINEL) return true;
        return false;
    }
};

// ---- LAW: cache invalidation ----
// A cache keyed too coarsely serves STALE data with NO error.
template <class K, class V>
class Memo {
    std::vector<std::pair<K, V>> store_;
public:
    V& get(const K& key, const std::function<V()>& compute) {
        for (auto& kv : store_) if (kv.first == key) return kv.second;
        store_.emplace_back(key, compute());
        return store_.back().second;
    }
    size_t size() const { return store_.size(); }
};

} // namespace wis
