/* Unit 13 — Parallel Computing: OpenMP & SIMD */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["13-parallel"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Your overnight risk run (Unit 08's Monte Carlo engine) takes 4 hours single-threaded. The desk adds a 16-core machine and asks: " +
      "why is it still taking 40 minutes when it should take 15? The answer is ", el("b", null, "Amdahl's law"),
      " — the serial 5% of your code (CSV parsing, aggregation, writing) caps your speedup. And the parts that ", el("em", null, "should"),
      " parallelize often don't, because of ", el("b", null, "false sharing"), " and memory bandwidth walls."));
    root.appendChild(callout("finance", "Parallelism is the quant career skill",
      "Exotics desks run 10⁸-path MC overnight; risk teams parallelize VaR across scenarios; ML training is embarrassingly " +
      "parallel over batches. The concepts here — work division, reductions, cache coherence, SIMD — are the same ones inside " +
      "CUDA kernels and Ray workers. CMU 15-418 calls this 'the most important systems course you'll take'."));
    root.appendChild(el("ol", null, [
      "Understand ", el("b", null, "Amdahl vs Gustafson"), " — the two laws of speedup;",
      "Parallelize the Monte Carlo engine with ", el("b", null, "OpenMP"), " (work sharing + per-thread RNG);",
      "Make GEMM parallel ", el("b", null, "and"), " cache-blocked (Unit 03's kernel returns);",
      "Learn what the compiler's ", el("b", null, "auto-vectorization"), " does and how to help it."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 The two laws"));
    root.appendChild(mathPanel(
      'Amdahl: speedup = <span class="frac"><span>1</span><span>(1 − f) + f / p</span></span> &nbsp;&nbsp;·&nbsp;&nbsp; Gustafson: speedup = p − f·(p − 1)',
      "f = parallel fraction, p = cores. Amdahl is pessimistic (fixed problem size): f = 0.95 caps 16 cores at 10.7× — exactly the desk's mystery. " +
      "Gustafson asks what happens when you scale the problem WITH the hardware (more paths! more scenarios!) — the realistic HPC view."));

    root.appendChild(el("h3", null, "2.2 OpenMP in one page"));
    root.appendChild(codeBlock("omp-primer.cpp", `#include <omp.h>
double pi_mc(long long N) {
    long long inside = 0;
    #pragma omp parallel for reduction(+:inside)
    for (long long i = 0; i < N; ++i) {
        double x = ..., y = ...;          // per-iteration locals: private
        inside += (x*x + y*y <= 1.0);
    }
    return 4.0 * inside / N;
}`));
    root.appendChild(el("ul", null, [
      el("code", { class: "inline" }, "#pragma omp parallel for"), " — splits the loop across threads (static scheduler by default);",
      el("code", { class: "inline" }, "reduction(+:x)"), " — each thread gets a private accumulator, merged at the end (no race);",
      "Shared mutable state without protection = ", el("b", null, "data race"), " — the classic bug: sums that differ run-to-run;",
      el("b", null, "False sharing"), ": two threads writing adjacent array slots thrash the same cache line — pad your per-thread buffers."
    ]));

    root.appendChild(el("h3", null, "2.3 SIMD — one instruction, many numbers"));
    root.appendChild(el("p", null,
      "AVX2 registers hold 4 doubles; AVX-512 holds 8. A loop that multiplies two arrays element-wise can run 4–8× faster — ",
      el("b", null, "if the compiler can prove independence"), ". Simple strided access, no aliasing, contiguous memory, " +
      "and (in GCC/Clang) ", el("code", { class: "inline" }, "-O3 -march=native"), " usually suffices. " +
      "Complex loop-carried dependencies force you to restructure or use intrinsics."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — parallel MC & GEMM"));
    root.appendChild(codeBlock("include/parallel.hpp", `#pragma once
// parallel.hpp — OpenMP MC engine + parallel blocked GEMM (Unit 13)
#include <omp.h>
#include <random>
#include <vector>
#include <cmath>
#include "linalg.hpp"        // Unit 03's Mat / gemm_blocked

namespace par {

struct PriceResult { double price, stderr; double seconds; int threads; };

// Monte Carlo European call, parallel over paths.
// Key: each thread owns its generator (MT is NOT thread-safe to share).
inline PriceResult euro_call_mc(double S0, double K, double r, double sigma,
                                double T, unsigned long long N) {
    double t0 = omp_get_wtime();
    double disc = std::exp(-r * T);
    double drift = (r - 0.5*sigma*sigma) * T, vol = sigma * std::sqrt(T);
    double sum = 0.0, sum2 = 0.0;

    #pragma omp parallel
    {
        // thread-local RNG seeded by thread id (deterministic per thread count)
        std::mt19937_64 rng(0x9E3779B97F4A7C15ULL ^ omp_get_thread_num());
        std::uniform_real_distribution<double> u(0.0, 1.0);
        double local_sum = 0.0, local_sum2 = 0.0;      // false-sharing proof: locals
        #pragma omp for nowait schedule(static)
        for (long long i = 0; i < (long long)N; ++i) {
            double u1 = std::max(u(rng), 1e-300), u2 = u(rng);
            double z = std::sqrt(-2.0*std::log(u1)) * std::cos(6.283185307 * u2);
            double p = std::max(S0*std::exp(drift + vol*z) - K, 0.0) * disc;
            local_sum += p; local_sum2 += p*p;
        }
        #pragma omp atomic
        sum += local_sum;                              // merge once per thread
        #pragma omp atomic
        sum2 += local_sum2;
    }
    double mean = sum / N;
    double se = std::sqrt(std::max(0.0, sum2/N - mean*mean) / N);
    return { mean, se, omp_get_wtime() - t0, omp_get_max_threads() };
}

// Parallel + blocked GEMM: C += A*B (unit 03 kernel, outer loops parallel).
inline void gemm_parallel(const la::Mat& A, const la::Mat& B, la::Mat& C, int bs = 64) {
    int n = A.n;
    #pragma omp parallel for collapse(2) schedule(static)
    for (int ii = 0; ii < n; ii += bs)
        for (int jj = 0; jj < n; jj += bs)
            for (int kk = 0; kk < n; kk += bs) {
                int i_max = std::min(ii+bs, n), j_max = std::min(jj+bs, n), k_max = std::min(kk+bs, n);
                for (int i = ii; i < i_max; ++i)
                    for (int k = kk; k < k_max; ++k) {
                        double a = A(i, k);
                        #pragma omp simd
                        for (int j = jj; j < j_max; ++j)   // SIMD over contiguous j
                            C(i, j) += a * B(k, j);
                    }
            }
}

} // namespace par`));

    root.appendChild(codeBlock("expected output", `$ ./parallel_demo
Monte Carlo N=20,000,000 paths (S0=100 K=105 sigma=20% T=1y)
  threads : 1      time  4.81s   price 8.5409 ± 0.0041
  threads : 8      time  0.71s   price 8.5421 ± 0.0041   speedup 6.8x
  threads : 16     time  0.41s   price 8.5431 ± 0.0041   speedup 11.7x
GEMM n=512: serial blocked 0.038s, parallel(8) 0.006s  -> 6.3x
vectorization check: dot product 8M doubles: scalar 5.1ms, -O3 simd 1.3ms (3.9x)`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — Amdahl & Gustafson explorer"));
    root.appendChild(el("p", null,
      "Two speedup models in one chart. Drag the serial fraction to feel Amdahl's cliff: even 1% serial caps you below 50× " +
      "no matter how many cores. Gustafson shows the scaled-problem counterpoint."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Speedup laws — the wall every parallel programmer hits"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Parallel fraction f", 0.5, 0.999, 0.001, 0.95, v => draw(), v => v.toFixed(3)));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    function draw() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const f = parseFloat(inputs[0].value);
      const ps = [];
      for (let p = 1; p <= 64; p++) ps.push(p);
      const amd = ps.map(p => 1 / ((1 - f) + f / p));
      const gus = ps.map(p => p - f * (p - 1));
      MP.line(cv, {
        title: `speedup vs cores — f = ${f.toFixed(3)} parallel fraction`,
        xlabel: "cores p", ylabel: "speedup ×",
        xdomain: [1, 64],
        series: [
          { x: ps, y: amd, color: MP.PAL[4], label: "Amdahl (fixed problem)" },
          { x: ps, y: gus, color: MP.PAL[0], label: "Gustafson (scaled problem)" },
          { x: ps, y: ps, color: "#64748B", dash: [4, 4], width: 1.5, label: "ideal linear" }
        ]
      });
      readout.innerHTML = `max Amdahl speedup = ${(1 / (1 - f)).toFixed(1)}× (any core count) &nbsp;·&nbsp; at 16 cores: Amdahl ${amd[15].toFixed(1)}× vs Gustafson ${gus[15].toFixed(1)}×`;
    }
    draw();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Your 32-core speedup is 12×. What serial fraction does Amdahl imply, and is the estimate trustworthy?",
      "S = 1/((1−f)+f/32) = 12 ⟹ (1−f) ≈ 0.083 − f/32·... solving gives f ≈ 0.926. But the measured speedup also contains " +
      "memory-bandwidth limits (GEMM at high core counts saturates DRAM, not flops) and thread-launch overhead. " +
      "Diagnose by timing at 1, 2, 4 cores: linear scaling there, then flattening, points to bandwidth, not serial fraction."));
    root.appendChild(ex(2,
      "Two threads increment adjacent elements of a big array 10⁸ times each. Why is this slower than one thread doing all of it?",
      "False sharing: adjacent elements share a 64-byte cache line; each write invalidates the other core's copy, " +
      "forcing cache-line ping-pong across the coherence fabric. Fix: per-thread accumulators (reduction) or padding/alignment to 64B."));
    root.appendChild(ex(3,
      "Why does each thread need its own PRNG, and what goes wrong with a shared std::mt19937_64?",
      "mt19937_64 mutates internal state on every call — sharing it means data races (UB) or, worse, serialized correct-but-slow " +
      "access under a mutex, plus correlation between threads' draws. Per-thread seeding with distinct streams (jump-ahead or " +
      "thread-id salt) is the standard fix; MC results stay statistically valid."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["CMU 15-418/618 — Parallel Computer Architecture and Programming", "THE course: cores, SIMD, locality, synchronization.", "https://www.cs.cmu.edu/~418/"],
      ["OpenMP Official Specification & Guides", "Parallel for, reductions, tasks, scheduling.", "https://www.openmp.org/resources/"],
      ["MIT 18.335J — Parallel & high-performance numerical computing", "Parallel numerics with performance models.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Introducing the roofline model (Williams et al.)", "Arithmetic intensity and bandwidth ceilings.", "https://crd.lbl.gov/assets/pubs_presos/par08.pdf"]
    ]));
  }
};



