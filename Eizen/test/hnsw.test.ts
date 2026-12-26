import assert from "node:assert/strict";
import { test } from "node:test";
import { HNSW } from "../src/hnsw";
import type { Node, Point } from "../src/types";
import { cosine_distance } from "../src/utils";
import { MemoryDB } from "./memory-db";

/** Seeded PRNG (mulberry32), so a failure is reproducible. */
function rng(seed: number) {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function gaussian(rand: () => number) {
	return (
		Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
	);
}

const unit = (angle: number): Point => [Math.cos(angle), Math.sin(angle)];

test("select_neighbors prefers a diverse neighbor over a redundant one", async () => {
	const q = unit(0);
	// 0 and 1 are almost the same point; 2 is further away, on the other side of q
	const points = [unit(0.2), unit(0.21), unit(-0.3)];
	const db = new MemoryDB();
	for (const p of points) await db.new_point(p);
	const candidates = points.map((p, i) => [cosine_distance(q, p), i] as Node);

	const hnsw = new HNSW(db, 2, 10, 10);
	const ids = async (keepPruned: boolean) =>
		(await hnsw.select_neighbors(q, candidates, 1, keepPruned)).map(
			([, id]) => id,
		);

	assert.deepEqual(await ids(true), [0, 2]);
	assert.deepEqual(await ids(false), [0, 2]);
});

test("recall@10 against exact search on clustered vectors", async (t) => {
	const rand = rng(42);
	t.mock.method(Math, "random", rand); // select_layer uses Math.random
	const [n, dim, clusters, k] = [2000, 64, 50, 10];
	const centers = Array.from({ length: clusters }, () =>
		Array.from({ length: dim }, () => gaussian(rand)),
	);
	const sample = (): Point =>
		centers[Math.floor(rand() * clusters)].map((c) => c + 0.2 * gaussian(rand));

	const hnsw = new HNSW(new MemoryDB(), 16, 100, 50);
	const data = Array.from({ length: n }, sample);
	for (const p of data) await hnsw.insert(p);

	let hits = 0;
	const queries = 50;
	for (let i = 0; i < queries; i++) {
		const q = sample();
		const exact = data
			.map((p, id) => [cosine_distance(p, q), id] as Node)
			.sort((a, b) => a[0] - b[0])
			.slice(0, k)
			.map(([, id]) => id);
		const found = new Set((await hnsw.knn_search(q, k)).map((r) => r.id));
		hits += exact.filter((id) => found.has(id)).length;
	}
	const recall = hits / (queries * k);
	t.diagnostic(`recall@${k} = ${recall}`);
	assert.ok(recall >= 0.95, `recall@${k} was ${recall}`);
});
