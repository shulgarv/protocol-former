import { describe, expect, it } from 'vitest';
import { layoutProtocolNodes } from '../views/protocol-editor/auto-layout';
import {
  documentNodeRect,
  inputPortSide,
  outputPortSide,
  portAnchor,
  surfaceToWorld,
  worldToSurface,
} from '../views/protocol-editor/geometry';

const node = { x: -40, y: 30, width: 200, height: 80 };

describe('protocol editor geometry', () => {
  it('offsets world coordinates by the center of the unscaled surface', () => {
    const surface = worldToSurface(node);
    expect(surface).toEqual({ x: 14960, y: 12030 });
    expect(surfaceToWorld(surface)).toEqual({ x: -40, y: 30 });
  });

  it.each([
    { direction: 'LR' as const, input: { x: -40, y: 70 }, output: { x: 160, y: 70 } },
    { direction: 'TB' as const, input: { x: 60, y: 30 }, output: { x: 60, y: 110 } },
  ])('anchors $direction ports at their edge centers', ({ direction, input, output }) => {
    expect(portAnchor(node, inputPortSide(direction))).toEqual(input);
    expect(portAnchor(node, outputPortSide(direction))).toEqual(output);
  });

  it('retains the document position while normalizing missing and undersized dimensions', () => {
    expect(documentNodeRect({ ...node, width: 119.4, height: 0 })).toEqual({ x: -40, y: 30, width: 120, height: 80 });
  });
});

describe('protocol editor auto-layout', () => {
  it.each([
    { direction: 'LR' as const, source: { x: -256, y: -50 }, target: { x: 136, y: -40 } },
    { direction: 'TB' as const, source: { x: -120, y: -162 }, target: { x: -60, y: 82 } },
  ])('centers a $direction layout using measured sizes and document fallbacks', ({ direction, source, target }) => {
    const nodes = [
      Object.freeze({ id: 'source', ...node }),
      Object.freeze({ id: 'target', ...node, width: 100, height: 0 }),
    ];
    const measured = Object.freeze({ width: 240, height: 100 });
    const layout = layoutProtocolNodes(nodes, [
      { fromNodeId: 'source', toNodeId: 'target' },
      { fromNodeId: 'target', toNodeId: 'missing' },
    ], new Map([['source', measured]]), direction);

    expect([...layout.keys()]).toEqual(['source', 'target']);
    expect(layout.get('source')).toEqual({ ...source, ...measured });
    expect(layout.get('target')).toEqual({ ...target, width: 120, height: 80 });
    expect(measured).toEqual({ width: 240, height: 100 });
  });
});
