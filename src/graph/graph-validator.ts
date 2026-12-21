import type { ProtocolGraph, RPNode } from './graph-model';
import { nodeLabel as sharedNodeLabel } from './node-label';
import { shortestDistances } from './shortest-distances';
import { defaultT, type Translator } from '../i18n';

interface GraphValidatorOptions {
  /** Inject both probe and root to check file bindings without coupling validation to Obsidian. */
  snippetFileProbe?: (absPath: string) => boolean;
  snippetFolderPath?: string;
  /** Defaults to English. */
  t?: Translator;
}

export class GraphValidator {
  private readonly snippetFileProbe?: (absPath: string) => boolean;
  private readonly snippetFolderPath?: string;
  private readonly t: Translator;

  constructor(options?: GraphValidatorOptions) {
    this.snippetFileProbe = options?.snippetFileProbe;
    this.snippetFolderPath = options?.snippetFolderPath;
    this.t = options?.t ?? defaultT;
  }
  /**
   * Validates a ProtocolGraph and returns human-readable error strings (PARSE-08).
   * Returns [] if the graph is valid.
   * Never throws — all errors are returned as strings.
   */
  validate(graph: ProtocolGraph): string[] {
    const errors: string[] = [];

    // Check 1 & 2: Exactly one start node
    const startNodes: string[] = [];
    for (const [id, node] of graph.nodes) {
      if (node.kind === 'start') startNodes.push(id);
    }

    if (startNodes.length === 0) {
      errors.push(this.t('graphValidator.noStartNode'));
      // Without a start node, reachability checks are meaningless — return early
      return errors;
    }
    if (startNodes.length > 1) {
      errors.push(this.t('graphValidator.multipleStartNodes', { count: String(startNodes.length) }));
      // Continue other checks using the first start node found
    }

    const startNodeId = startNodes[0];
    if (startNodeId === undefined) return errors; // Guard for noUncheckedIndexedAccess

    // Report legacy loops once, before they can cause misleading cycle or exit errors.
    const legacyLoopNodes: string[] = [];
    for (const [, node] of graph.nodes) {
      if (node.kind === 'loop-start' || node.kind === 'loop-end') {
        legacyLoopNodes.push(`"${this.nodeLabel(node)}"`);
      }
    }
    if (legacyLoopNodes.length > 0) {
      errors.push(this.t('graphValidator.legacyLoopNodes', { ids: legacyLoopNodes.join(', ') }));
      return errors;
    }

    // Check 3: Reachability — BFS from start node
    const { distances: reachable } = shortestDistances(graph.adjacency, startNodeId);
    const unreachable: string[] = [];
    for (const [id] of graph.nodes) {
      if (!reachable.has(id)) unreachable.push(id);
    }
    if (unreachable.length > 0) {
      const nodeList = unreachable
        .map(id => {
          const node = graph.nodes.get(id);
          return node ? `"${this.nodeLabel(node)}"` : `"${id}"`;
        })
        .join(', ');
      errors.push(this.t('graphValidator.unreachableNodes', { count: String(unreachable.length), nodeList }));
    }

    // Check 4: Unintentional cycles — DFS on the subgraph without looped questions.
    const cycleErrors = this.detectUnintentionalCycles(graph, startNodeId);
    errors.push(...cycleErrors);

    // Check 5: Dead-end questions — question nodes with no outgoing edges.
    // A looped question (loop === true) is handled by the loop exit/body pass
    // below; it must NOT also receive the generic dead-end error.
    for (const [id, node] of graph.nodes) {
      if (node.kind === 'question' && !node.loop) {
        const outgoing = graph.adjacency.get(id);
        if (!outgoing || outgoing.length === 0) {
          errors.push(this.t('graphValidator.deadEndQuestion', { questionText: node.questionText || id }));
        }
      }
    }

    // Loop exit/body invariants for looped questions (loop === true).
    // Exit edges are identified by edge.isLoopExit === true (explicit metadata,
    // replacing the former `+`-prefix convention). Multiple exits are valid.
    for (const [id, node] of graph.nodes) {
      if (node.kind !== 'question' || !node.loop) continue;
      const outgoing = graph.edges.filter(e => e.fromNodeId === id);
      const exitEdges = outgoing.filter(e => e.isLoopExit === true);
      const bodyEdges = outgoing.filter(e => !e.isLoopExit);
      const label = this.nodeLabel(node);
      if (exitEdges.length === 0) {
        errors.push(this.t('graphValidator.loopNoExit', { label }));
      }
      if (bodyEdges.length === 0) {
        errors.push(this.t('graphValidator.loopNoBody', { label }));
      }
    }

    // Directory bindings are resolved by the picker at run time, not by the file probe.
    if (this.snippetFileProbe !== undefined && this.snippetFolderPath !== undefined) {
      for (const [, node] of graph.nodes) {
        if (node.kind !== 'snippet') continue;
        const relPath = node.radiprotocol_snippetPath;
        if (relPath === undefined || relPath === '') continue;
        const absPath = `${this.snippetFolderPath}/${relPath}`;
        if (!this.snippetFileProbe(absPath)) {
          const label = this.nodeLabel(node);
          errors.push(this.t('graphValidator.snippetFileMissing', {
            label,
            relPath,
            folder: this.snippetFolderPath,
          }));
        }
      }
    }

    return errors;
  }

  /**
   * A cycle is unintentional iff it still exists after excluding looped questions.
   * Find back-edges (gray → gray) in that subgraph; filtering only the back-edges
   * after walking through looped questions can hide a separate forbidden cycle.
   */
  private detectUnintentionalCycles(graph: ProtocolGraph, startNodeId: string): string[] {
    const errors: string[] = [];
    const color = new Map<string, 'white' | 'gray' | 'black'>();

    for (const [id, node] of graph.nodes) {
      if (node.kind === 'question' && node.loop === true) continue;
      color.set(id, 'white');
    }

    const dfs = (nodeId: string, pathStack: string[]): void => {
      color.set(nodeId, 'gray');
      pathStack.push(nodeId);

      const neighbors = graph.adjacency.get(nodeId) ?? [];
      // Stabilize the reported path without changing authored branch order.
      for (const neighborId of [...neighbors].sort()) {
        const neighborColor = color.get(neighborId);

        if (neighborColor === 'gray') {
          const cycleStart = pathStack.indexOf(neighborId);
          const cycleLabel = pathStack.slice(cycleStart)
            .map(id => {
              const n = graph.nodes.get(id);
              return n ? `"${this.nodeLabel(n)}"` : `"${id}"`;
            })
            .join(' → ');
          errors.push(this.t('graphValidator.unintentionalCycle', { cycleLabel }));
        } else if (neighborColor === 'white') {
          dfs(neighborId, pathStack);
        }
        // Black and excluded nodes have no work in this traversal.
      }

      pathStack.pop();
      color.set(nodeId, 'black');
    };

    // Other roots may be disconnected or only reachable via a looped question.
    dfs(startNodeId, []);
    for (const [id, state] of color) {
      if (state === 'white') {
        dfs(id, []);
      }
    }

    return errors;
  }

  /**
   * Returns a human-readable label for a node (for use in error messages).
   * Phase 49 D-13: delegates to the shared src/graph/node-label.ts so validator
   * error text and loop-picker captions stay in lock-step.
   */
  private nodeLabel(node: RPNode): string {
    return sharedNodeLabel(node);
  }
}
