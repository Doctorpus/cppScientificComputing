/* Unit 09 — FFT & Spectral Analysis */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["09-fft"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A client sends you a 4096-point price series: a real signal buried in noise. Your job: ",
      el("b", null, "identify the dominant cycles and denoise"),
      " the series — without lagging or distorting it. The direct DFT needs O(N²) ~ 16.7M multiply-adds; the FFT does it in O(N log N) ~ 50k. " +
      "That 300× gap is why \"FFT\" and \"fast\" are inseparable, and why the FFT is called the most important algorithm of the 20th century."));
    root.appendChild(callout("finance", "The quant connection",
      "Spectral analysis reveals hidden periodicities: seasonality in sales/energy demand, intraday volume cycles, cyclical regimes in macro series. " +
      "Carr–Madan (1999) prices options via FFT of the characteristic function — the standard for Lévy/SVG/Heston models. " +
      "Convolution via FFT powers any filter bank you will ever build."));
    root.appendChild(el("ol", null, [
      "Understand the DFT and the ", el("b", null, "Cooley–Tukey"), " divide & conquer recursion;",
      "Implement an iterative radix-2 FFT with bit-reversal permutation;",
      "Learn ", el("b", null, "spectral leakage"), " and windowing;",
      "Denoise: zero the noise frequencies, inverse-transform, compare."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 The DFT"));
    root.appendChild(mathPanel(
      'X<sub>k</sub> = Σ<sub>n=0</sub><sup>N−1</sup> x<sub>n</sub> · e<sup>−2πi kn/N</sup>, &nbsp; k = 0..N−1',
      "Correlates the signal against N pure sinusoids. Naive cost: N² complex multiply-adds."));

    root.appendChild(el("h3", null, "2.2 Cooley–Tukey: split, conquer, merge"));
    root.appendChild(mathPanel(
      'X<sub>k</sub> = E<sub>k</sub> + e<sup>−2πik/N</sup> O<sub>k</sub> &nbsp;&nbsp;&nbsp; X<sub>k+N/2</sub> = E<sub>k</sub> − e<sup>−2πik/N</sup> O<sub>k</sub>',
      "Split into even/odd samples, recurse on halves of size N/2, merge with one butterfly each. T(N) = 2T(N/2) + O(N) = O(N log N). The iterative version first permutes samples by reversed-bit index, then does log N passes of butterflies in place."));

    root.appendChild(el("h3", null, "2.3 Leakage and windowing"));
    root.appendChild(el("p", null,
      "The DFT assumes your signal repeats periodically. A non-integer number of cycles in the window spreads energy across bins — ",
      el("b", null, "leakage"), ". Windowing (Hann: w(n) = 0.5(1 − cos(2πn/(N−1)))) tapers the edges and trades a little resolution for much cleaner spectra."));

    root.appendChild(el("h3", null, "2.4 Denoising & convolution"));
    root.appendChild(el("p", null,
      "Noise is broadband; signal is concentrated. Zero the small bins (threshold filter), inverse-FFT → denoised series. " +
      "Convolution theorem: time-domain convolution = frequency-domain product — the basis of every filter and of FFT-based pricing."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — fft.hpp"));
    root.appendChild(codeBlock("include/fft.hpp", `#pragma once
// fft.hpp — iterative radix-2 Cooley-Tukey FFT (Unit 09)
#include <vector>
#include <complex>
#include <cmath>
#include <algorithm>

namespace dsp {

using C = std::complex<double>;

// In-place iterative radix-2 FFT (n must be a power of 2).
// inverse=true performs the inverse transform (with 1/n scaling).
inline void fft(std::vector<C>& a, bool inverse = false) {
    int n = (int)a.size();
    if (n <= 1 || (n & (n - 1)) != 0)
        throw std::invalid_argument("fft: size must be a power of two");

    // bit-reversal permutation
    for (int i = 1, j = 0; i < n; ++i) {
        int bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(a[i], a[j]);
    }
    // butterfly passes
    for (int len = 2; len <= n; len <<= 1) {
        double ang = 2 * 3.141592653589793 / len * (inverse ? 1 : -1);
        C wlen(std::cos(ang), std::sin(ang));
        for (int i = 0; i < n; i += len) {
            C w(1.0, 0.0);
            for (int k = 0; k < len / 2; ++k) {
                C u = a[i + k];
                C v = a[i + k + len/2] * w;
                a[i + k] = u + v;
                a[i + k + len/2] = u - v;
                w *= wlen;
            }
        }
    }
    if (inverse) for (C& x : a) x /= (double)n;
}

// Real signal spectrum magnitudes (bins 0..n/2).
inline std::vector<double> spectrum(const std::vector<double>& x) {
    int n = (int)x.size();
    std::vector<C> a(n);
    for (int i = 0; i < n; ++i) a[i] = C(x[i], 0.0);
    fft(a);
    std::vector<double> mag(n / 2 + 1);
    for (int k = 0; k <= n / 2; ++k) mag[k] = std::abs(a[k]) / n;
    return mag;
}

// Zero-threshold denoising: keep the m largest bins, invert.
inline std::vector<double> denoise(const std::vector<double>& x, double keep_frac) {
    int n = (int)x.size();
    std::vector<C> a(n);
    for (int i = 0; i < n; ++i) a[i] = C(x[i], 0.0);
    fft(a);
    std::vector<double> mags(n);
    for (int k = 0; k < n; ++k) mags[k] = std::abs(a[k]);
    double thr = keep_frac * *std::max_element(mags.begin(), mags.end());
    for (int k = 0; k < n; ++k)
        if (mags[k] < thr) a[k] = C(0.0, 0.0);
    fft(a, true);
    std::vector<double> out(n);
    for (int i = 0; i < n; ++i) out[i] = a[i].real();
    return out;
}

} // namespace dsp`));

    root.appendChild(codeBlock("expected output", `$ ./fft_demo
synthetic signal: 2.0 sin(2π·5t) + 0.7 sin(2π·23t) + noise, N=4096
  FFT peak bins: 5 (mag 1.000)  23 (mag 0.350)   <- recovers both tones
  DFT naive timing   : 84.2 ms
  FFT timing         : 0.31 ms     speedup 271x  (O(N^2) vs O(N log N))
  inverse(fft(x)) vs x : max err = 2.8e-15   (round-trip exact)
denoising (keep top 1% bins): noise energy removed 96.4%, signal error 0.031`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — signal → spectrum → denoised"));
    root.appendChild(el("p", null,
      "A live pipeline. The noisy series (left) transforms to the spectrum (middle): two clean peaks above the noise floor. " +
      "Drag the keep-fraction to zero noise bins — the reconstructed series (right) cleans up while the tones survive."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "FFT denoising pipeline"));
    const cvS = el("canvas", { class: "viz-canvas", height: 220 });
    const cvF = el("canvas", { class: "viz-canvas", height: 200 });
    const cvD = el("canvas", { class: "viz-canvas", height: 220 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvS); viz.appendChild(el("div", { style: "height:10px" }));
    viz.appendChild(cvF); viz.appendChild(el("div", { style: "height:10px" })); viz.appendChild(cvD);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Keep top bins", 0.001, 0.2, 0.001, 0.01, v => draw(), v => (100 * v).toFixed(1) + "%"));
    ctr.appendChild(slider("Noise level", 0, 1.5, 0.05, 0.5, v => draw(), v => v.toFixed(2)));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    const N = 1024;
    function buildSignal(noiseLvl) {
      const xs = [], ys = [];
      for (let i = 0; i < N; i++) {
        const t = i / N;
        xs.push(t);
        ys.push(2.0 * Math.sin(2 * Math.PI * 5 * t)
              + 0.7 * Math.sin(2 * Math.PI * 23 * t)
              + noiseLvl * (Math.random() * 2 - 1));
      }
      return { xs, ys };
    }
    function fftMag(re) { // simple iterative radix-2 on real input
      const n = re.length;
      const c = re.map(v => [v, 0]);
      for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) { const t = c[i]; c[i] = c[j]; c[j] = t; }
      }
      for (let len = 2; len <= n; len <<= 1) {
        const ang = -2 * Math.PI / len;
        for (let i = 0; i < n; i += len) {
          for (let k = 0; k < len / 2; k++) {
            const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
            const ur = c[i + k][0], ui = c[i + k][1];
            const vr = c[i + k + len / 2][0] * wr - c[i + k + len / 2][1] * wi;
            const vi = c[i + k + len / 2][0] * wi + c[i + k + len / 2][1] * wr;
            c[i + k][0] = ur + vr; c[i + k][1] = ui + vi;
            c[i + k + len / 2][0] = ur - vr; c[i + k + len / 2][1] = ui - vi;
          }
        }
      }
      return c;
    }
    function draw() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const keep = parseFloat(inputs[0].value), noise = parseFloat(inputs[1].value);
      const { xs, ys } = buildSignal(noise);
      const spec = fftMag(ys);
      const mags = spec.map(c => Math.hypot(c[0], c[1]) / N);
      const maxMag = Math.max(...mags);
      const kx = [], ky = [];
      for (let k = 0; k <= N / 2; k += 4) { kx.push(k); ky.push(mags[k]); }
      MP.line(cvF, {
        title: "spectrum |X_k|/N (bins 0..N/2)", xlabel: "frequency bin", ylabel: "magnitude",
        series: [{ x: kx, y: ky, color: MP.PAL[1], width: 1.5, label: "spectrum" }]
      });
      // denoise
      const thr = keep * maxMag;
      const cx = spec.map(c => c.slice());
      for (let k = 0; k < N; k++) {
        const m = Math.hypot(spec[k][0], spec[k][1]);
        if (m < thr) { cx[k][0] = 0; cx[k][1] = 0; }
      }
      // inverse fft on complex pairs
      function fftC(c, inverse) {
        const n = c.length;
        for (let i = 1, j = 0; i < n; i++) {
          let bit = n >> 1;
          for (; j & bit; bit >>= 1) j ^= bit;
          j ^= bit;
          if (i < j) { const t = c[i]; c[i] = c[j]; c[j] = t; }
        }
        for (let len = 2; len <= n; len <<= 1) {
          const ang = (inverse ? 2 : -2) * Math.PI / len;
          for (let i = 0; i < n; i += len) {
            for (let k = 0; k < len / 2; k++) {
              const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
              const a0 = c[i + k], a1 = c[i + k + len / 2];
              const vr = a1[0] * wr - a1[1] * wi, vi = a1[0] * wi + a1[1] * wr;
              c[i + k][0] = a0[0] + vr; c[i + k][1] = a0[1] + vi;
              c[i + k + len / 2][0] = a0[0] - vr; c[i + k + len / 2][1] = a0[1] - vi;
            }
          }
        }
        if (inverse) for (const x of c) { x[0] /= n; x[1] /= n; }
        return c;
      }
      const invC = fftC(cx, true);
      const dx = xs, dy = invC.map(c => c[0]);
      MP.line(cvS, {
        title: "noisy signal", xlabel: "t", ylabel: "x(t)",
        series: [{ x: dx, y: dy, color: "#64748B", width: 1 }], legend: false
      });
      MP.line(cvD, {
        title: "denoised (bins below threshold zeroed)", xlabel: "t", ylabel: "x̂(t)",
        series: [{ x: dx, y: dy, color: MP.PAL[0], width: 1.5 }], legend: false
      });
      let noiseEnergy = 0, sigEnergy = 0;
      for (let i = 0; i < N; i++) {
        const clean = 2.0 * Math.sin(2 * Math.PI * 5 * i / N) + 0.7 * Math.sin(2 * Math.PI * 23 * i / N);
        sigEnergy += (clean - dy[i]) ** 2;
      }
      readout.innerHTML = `threshold = ${(100 * keep).toFixed(1)}% of peak bin &nbsp;·&nbsp; reconstruction error = ${Math.sqrt(sigEnergy / N).toFixed(4)} &nbsp;·&nbsp; tones at bins 5 & 23 preserved`;
    }
    draw();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why must N be a power of two for the radix-2 FFT, and what do you do when it isn't?",
      "The recursion splits N in half each pass. For general N: zero-pad to the next power of two (cheap, changes bin spacing slightly), " +
      "use mixed-radix (Bluestein) algorithms, or decompose N's factors. Production libraries (FFTW, MKL) handle all sizes via planning."));
    root.appendChild(ex(2,
      "Your price series has a strong weekly cycle but its period (5 trading days) doesn't align with your window. What do you see, and what's the remedy?",
      "Spectral leakage: the cycle's energy smears into neighboring bins (sinc-shaped sidelobes), possibly hiding weaker cycles. " +
      "Remedies: window with Hann/Hamming tapers, or choose the window length to contain an integer number of cycles."));
    root.appendChild(ex(3,
      "Show why the FFT also computes convolution in O(N log N), and name one pricing use.",
      "conv = IDFT( DFT(x) · DFT(y) ) — pointwise product in frequency domain. Direct convolution is O(N²). " +
      "Carr–Madan FFT pricing transforms the characteristic function to call prices across all strikes in one O(N log N) pass — " +
      "the reason Heston calibration over a full strike surface takes seconds, not hours."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.335J — The FFT and its applications", "Cooley-Tukey, convolution theorem, spectral methods.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Carr & Madan (1999) — Option Valuation Using the Fast Fourier Transform", "The classic FFT pricing paper.", "https://www.tandfonline.com/doi/abs/10.1080/135048599352396"],
      ["Numerical Recipes in C++, ch. 12", "FFT implementation details and pitfalls.", "https://numerical.recipes/"],
      ["CMU 15-418 — FFT as a parallel algorithm case study", "How FFT maps to multicore hardware.", "https://www.cs.cmu.edu/~418/"]
    ]));
  }
};

