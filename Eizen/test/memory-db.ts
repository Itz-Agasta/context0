import type { DBInterface } from "../src/db/interfaces";
import type { Graph, LayerNode, Point } from "../src/types";

/** In-memory DBInterface, so the index can be tested without Arweave. */
export class MemoryDB<M = unknown> implements DBInterface<M> {
	private ep: number | null = null;
	private points: Point[] = [];
	private layers: Graph[] = [];
	private metadata = new Map<number, M>();

	async new_neighbor(idx: number) {
		this.layers.push({ [idx]: {} });
	}
	async get_neighbor(layer: number, idx: number) {
		return { ...this.layers[layer][idx] };
	}
	async get_neighbors(layer: number, idxs: number[]) {
		return Object.fromEntries(
			idxs.map((idx) => [idx, { ...this.layers[layer][idx] }]),
		);
	}
	async upsert_neighbor(layer: number, idx: number, node: LayerNode) {
		this.layers[layer][idx] = node;
	}
	async upsert_neighbors(layer: number, nodes: Graph) {
		Object.assign(this.layers[layer], nodes);
	}
	async get_num_layers() {
		return this.layers.length;
	}
	async new_point(q: Point) {
		return this.points.push(q) - 1;
	}
	async get_point(idx: number) {
		return this.points[idx];
	}
	async get_points(idxs: number[]) {
		return idxs.map((idx) => this.points[idx]);
	}
	async get_datasize() {
		return this.points.length;
	}
	async get_ep() {
		return this.ep;
	}
	async set_ep(ep: number) {
		this.ep = ep;
	}
	async get_metadata(idx: number) {
		return this.metadata.get(idx) ?? null;
	}
	async get_metadatas(idxs: number[]) {
		return idxs.map((idx) => this.metadata.get(idx) ?? null);
	}
	async set_metadata(idx: number, data: M) {
		this.metadata.set(idx, data);
	}
}
