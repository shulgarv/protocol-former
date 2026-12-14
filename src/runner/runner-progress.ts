import type { ProtocolGraph } from '../graph/graph-model';
import { shortestDistances } from '../graph/shortest-distances';
import type { RunnerState } from './runner-state';

/** Only completion, not the furthest node, earns 100%. */
export class RunnerProgress {
  private readonly baseline: number;
  private readonly distances: ReadonlyMap<string, number>;
  private readonly maxDistance: number;
  private watermark: number;

  constructor(
    graph: Pick<ProtocolGraph, 'adjacency' | 'startNodeId'>,
    startNodeId = graph.startNodeId,
    watermark = 0,
  ) {
    this.watermark = watermark;
    const session = shortestDistances(graph.adjacency, startNodeId);
    this.distances = session.distances;
    this.maxDistance = Math.max(1, session.maxDistance);
    this.baseline = 0;
    if (startNodeId !== graph.startNodeId) {
      const global = shortestDistances(graph.adjacency, graph.startNodeId);
      const offset = global.distances.get(startNodeId) ?? 0;
      this.baseline = Math.round((offset / Math.max(1, global.maxDistance)) * 99);
    }
  }

  percent(state: RunnerState): number {
    if (state.status === 'complete') return 100;
    if (state.status === 'idle' || state.status === 'error') return 0;
    const nodeId = state.status === 'at-node' ? state.currentNodeId : state.nodeId;
    const distance = this.distances.get(nodeId);
    if (distance === undefined) return this.baseline;

    // Shortcuts and loop back-edges can reduce the hop count even when advancing.
    const advance = Math.round((distance / this.maxDistance) * (99 - this.baseline));
    this.watermark = Math.max(this.watermark, this.baseline + advance);
    return this.watermark;
  }

  /** Undo and redo show the restored node's position, even if it is lower. */
  resetWatermark(): void {
    this.watermark = 0;
  }
}
