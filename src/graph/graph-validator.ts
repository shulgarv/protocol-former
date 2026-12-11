// graph/graph-validator.ts
// Pure module — zero Obsidian API imports (PARSE-07, NFR-01)
// Phase 51 D-04 (PICKER-01): optional snippet-file probe injected via constructor.
// See `docs/ARCHITECTURE-NOTES.md#snippet-node-binding-and-picker`.

import type { ProtocolGraph, RPNode } from './graph-model';
import { nodeLabel as sharedNodeLabel } from './node-label';
import { defaultT, type Translator } from '../i18n';

/**
 * Phase 51 D-04 (PICKER-01) — options bag for GraphValidator.
 * Optional to preserve the zero-arg construction used by pure-test sites.
 */
interface GraphValidatorOptions {
  /** Phase 51 D-04: probe used to verify radiprotocol_snippetPath references an existing snippet file.
   *  Returns true if the file exists under snippetFolderPath. When undefined (legacy zero-arg
   *  construction), the D-04 check is skipped silently. Production callers inject
   *  `(absPath: string) => app.vault.getAbstractFileByPath(absPath) !== null`. */
  snippetFileProbe?: (absPath: string) => boolean;
  /** Phase 51 D-04: snippet root from settings.snippetFolderPath; required for absolute-path
   *  composition and for the error message. When undefined, the D-04 check is skipped silently. */
  snippetFolderPath?: string;
  /** Phase 84 I18N-02: translator for validator-emitted error messages. Defaults to English
   *  (defaultT) for pure-test sites that don't carry a plugin reference. */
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

    // Check (migration): Legacy loop-start and loop-end nodes (Phase 43 D-07, MIGRATE-01).
    // If any are found, return a single consolidated error and stop validation,
    // otherwise LOOP-04 and the cycle-check would emit errors on top, which confuses
    // the author (D-CL-02).
    const legacyLoopNodes: string[] = [];
    for (const [, node] of graph.nodes) {
      if (node.kind === 'loop-start' || node.kind === 'loop-end') {
        legacyLoopNodes.push(`"${this.nodeLabel(node)}"`);
      }
    }
    if (legacyLoopNodes.length > 0) {
      // Phase 84 I18N-02: localized via injected translator (graphValidator.legacyLoopNodes).
      errors.push(this.t('graphValidator.legacyLoopNodes', { ids: legacyLoopNodes.join(', ') }));
      return errors;
    }

    // Check 3: Reachability — BFS from start node
    const reachable = this.bfsReachable(graph, startNodeId);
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

    // Free-text Answers use displayLabel ?? answerText as the visible prompt.
    // Validate that exact projection: a whitespace-only displayLabel masks a
    // nonblank answerText and therefore still produces an unusable control.
    for (const [, node] of graph.nodes) {
      if (node.kind !== 'answer' || node.freeText !== true) continue;
      const prompt = node.displayLabel ?? node.answerText;
      if (prompt.trim() === '') {
        errors.push(this.t('graphValidator.freeTextAnswerPromptRequired', { id: node.id }));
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

    // Phase 51 D-04 (PICKER-01): Snippet node references a specific file via
    // radiprotocol_snippetPath. Verify the file exists under snippetFolderPath; emit a
    // hard Russian error if not. Skipped silently when no probe is injected (legacy
    // zero-arg construction in pure tests). Directory-bound snippets (no snippetPath)
    // are exempt — Pitfall #11 back-compat.
    // See `docs/ARCHITECTURE-NOTES.md#snippet-node-binding-and-picker`.
    if (this.snippetFileProbe !== undefined && this.snippetFolderPath !== undefined) {
      for (const [, node] of graph.nodes) {
        if (node.kind !== 'snippet') continue;
        const relPath = node.radiprotocol_snippetPath;
        if (relPath === undefined || relPath === '') continue;
        const absPath = `${this.snippetFolderPath}/${relPath}`;
        if (!this.snippetFileProbe(absPath)) {
          const label = this.nodeLabel(node);
          // Phase 84 I18N-02: localized via injected translator (graphValidator.snippetFileMissing).
          errors.push(this.t('graphValidator.snippetFileMissing', {
            label,
            relPath,
            folder: this.snippetFolderPath,
          }));
        }
      }
    }

    // Check 6 (orphaned loop-end) was removed in Phase 43 D-10 — LoopEndNode no longer exists
    // as a live kind in valid canvases. Legacy loop-end nodes are rejected by Migration Check
    // (see above, Phase 43 D-07) before reaching this point.

// Check 7: Snippet reference existence (deferred — handled at build/import time)

    return errors;
  }

  /**
   * BFS from startNodeId — returns the set of all reachable node IDs.
   */
  private bfsReachable(graph: ProtocolGraph, startNodeId: string): Set<string> {
    const visited = new Set<string>();
    const queue: string[] = [startNodeId];

    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined) break;
      if (visited.has(current)) continue;
      visited.add(current);

      const neighbors = graph.adjacency.get(current);
      if (neighbors) {
        for (const neighbor of neighbors) {
          if (!visited.has(neighbor)) queue.push(neighbor);
        }
      }
    }

    return visited;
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
