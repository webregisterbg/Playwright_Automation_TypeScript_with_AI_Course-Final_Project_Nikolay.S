// Small statistics helpers for the performance tests.

/** Measures how long an async call takes, in milliseconds. */
export async function timed<T>(call: () => Promise<T>): Promise<{ result: T; ms: number }> {
	const start = performance.now();
	const result = await call();
	return { result, ms: performance.now() - start };
}

/** Nearest-rank percentile (p = 50 is the median, p = 95 the 95th percentile). */
export function percentile(samples: number[], p: number): number {
	if (samples.length === 0) throw new Error('percentile() needs at least one sample');
	const sorted = [...samples].sort((a, b) => a - b);
	const rank = Math.ceil((p / 100) * sorted.length);
	return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1] as number;
}

export interface LatencyReport {
	name: string;
	samples: number;
	medianMs: number;
	p95Ms: number;
	maxMs: number;
}

export function latencyReport(name: string, samples: number[]): LatencyReport {
	const round = (value: number) => Math.round(value * 10) / 10;
	return {
		name,
		samples: samples.length,
		medianMs: round(percentile(samples, 50)),
		p95Ms: round(percentile(samples, 95)),
		maxMs: round(Math.max(...samples)),
	};
}
