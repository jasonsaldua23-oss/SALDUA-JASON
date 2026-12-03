// Statistics for the evaluation (from skillbridge-v2/src/Stats.php): paired t-test with a 95% confidence interval,
// and Cohen's kappa for agreement between two reviewers. Student's t distribution is worked out through the
// regularized incomplete beta function (Numerical Recipes, betai/betacf), so no statistics library is needed.

const lnGamma = (x: number) => {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x;
    let t = x + 5.5;
    t -= (x + 0.5) * Math.log(t);
    let s = 1.000000000190015;
    for (const cj of c) s += cj / ++y;
    return -t + Math.log((2.5066282746310005 * s) / x);
}

const betaContinuedFraction = (a: number, b: number, x: number) => {
    const tiny = 1e-30;
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - (qab * x) / qap;
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 200; m++) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d; h *= d * c;
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
        c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < 3e-12) break;
    }
    return h;
}

// regularized incomplete beta I_x(a, b)
export const incompleteBeta = (a: number, b: number, x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (front * betaContinuedFraction(a, b, x)) / a : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

// two-sided p-value of a t statistic with df degrees of freedom
export const tTestP = (t: number, df: number) => incompleteBeta(df / 2, 0.5, df / (df + t * t));

// the t value with 2.5% in each tail (for a 95% confidence interval), found by bisection
export const tCritical95 = (df: number) => {
    let lo = 0, hi = 1000;
    for (let i = 0; i < 80; i++) {
        const mid = (lo + hi) / 2;
        if (tTestP(mid, df) > 0.05) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
}

export type PairedResult = { n: number, mean: number | null, sd: number | null, ci: [number, number] | null, t: number | null, p: number | null };

// paired differences (e.g. Skillbridge precision minus baseline precision, per case)
export const pairedTest = (differences: number[]): PairedResult => {
    const n = differences.length;
    if (n < 2) return { n, mean: n ? differences[0] : null, sd: null, ci: null, t: null, p: null };
    const mean = differences.reduce((sum, d) => sum + d, 0) / n;
    const sd = Math.sqrt(differences.reduce((sum, d) => sum + (d - mean) ** 2, 0) / (n - 1));
    // identical differences: rounding leaves a tiny sd (about 1e-17) that would give an absurd t, so it counts as none
    if (sd < 1e-12) {
        const rounded = Math.round(mean * 1e12) / 1e12;
        return { n, mean: rounded, sd: 0, ci: [rounded, rounded], t: null, p: rounded === 0 ? 1 : 0 };
    }
    const se = sd / Math.sqrt(n);
    const t = mean / se;
    const crit = tCritical95(n - 1);
    return { n, mean, sd, ci: [mean - crit * se, mean + crit * se], t, p: tTestP(t, n - 1) };
}

// agreement between two reviewers' yes/no ratings of the same items, beyond what chance would give
export const cohensKappa = (pairs: [number, number][]) => {
    const n = pairs.length;
    if (n === 0) return null;
    const observed = pairs.filter(([a, b]) => a === b).length / n;
    const yesA = pairs.filter(([a]) => a === 1).length / n;
    const yesB = pairs.filter(([, b]) => b === 1).length / n;
    const expected = yesA * yesB + (1 - yesA) * (1 - yesB);
    return expected === 1 ? 1 : (observed - expected) / (1 - expected);
}

export const mean = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);
