import type { LayoutDirection, Point } from './geometry';

interface EdgeRoute {
  d: string;
  labelX: number;
  labelY: number;
}

const EDGE_ROUTE_EPSILON = 0.5;
const MAX_BEND = 32;
const BACKWARD_OFFSET = 40;

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatCoord(value: number): string {
  return String(roundCoord(value));
}

function normalizePoints(points: Point[]): Point[] {
  const normalized: Point[] = [];
  for (const point of points) {
    const rounded = { x: roundCoord(point.x), y: roundCoord(point.y) };
    const previous = normalized[normalized.length - 1];
    if (previous !== undefined && Math.hypot(previous.x - rounded.x, previous.y - rounded.y) < EDGE_ROUTE_EPSILON) continue;
    normalized.push(rounded);
  }
  return normalized;
}

function lineCommand(point: Point): string {
  return `L ${formatCoord(point.x)} ${formatCoord(point.y)}`;
}

function roundedOrthogonalPath(points: Point[], maxBend: number): string {
  const normalized = normalizePoints(points);
  const first = normalized[0];
  if (first === undefined) return '';

  const commands = [`M ${formatCoord(first.x)} ${formatCoord(first.y)}`];
  for (let index = 1; index < normalized.length; index += 1) {
    const current = normalized[index]!;
    const next = normalized[index + 1];
    if (next === undefined || maxBend <= EDGE_ROUTE_EPSILON) {
      commands.push(lineCommand(current));
      continue;
    }

    const previous = normalized[index - 1]!;
    const inLength = Math.hypot(current.x - previous.x, current.y - previous.y);
    const outLength = Math.hypot(next.x - current.x, next.y - current.y);
    const bend = Math.min(maxBend, inLength / 2, outLength / 2);
    if (bend <= EDGE_ROUTE_EPSILON) {
      commands.push(lineCommand(current));
      continue;
    }

    const inUnit = { x: (current.x - previous.x) / inLength, y: (current.y - previous.y) / inLength };
    const outUnit = { x: (next.x - current.x) / outLength, y: (next.y - current.y) / outLength };
    const bendStart = { x: current.x - inUnit.x * bend, y: current.y - inUnit.y * bend };
    const bendEnd = { x: current.x + outUnit.x * bend, y: current.y + outUnit.y * bend };

    commands.push(lineCommand(bendStart));
    commands.push(`Q ${formatCoord(current.x)} ${formatCoord(current.y)} ${formatCoord(bendEnd.x)} ${formatCoord(bendEnd.y)}`);
  }

  return commands.join(' ');
}

export function protocolEditorEdgeRoute(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  direction: LayoutDirection = 'LR',
): EdgeRoute {
  const rankDelta = direction === 'TB' ? y2 - y1 : x2 - x1;
  const normalDelta = direction === 'TB' ? x2 - x1 : y2 - y1;
  const forward = rankDelta >= 0;
  // Respect both the exit/entry segment and the gap between turns. A minimum
  // visual radius would make short doglegs backtrack across their corners.
  const bend = Math.max(0, Math.min(forward ? rankDelta / 2 : BACKWARD_OFFSET, Math.abs(normalDelta) / 2, MAX_BEND));

  if (forward) {
    if (direction === 'TB') {
      if (Math.abs(normalDelta) < 1) {
        return {
          d: `M ${x1} ${y1} L ${x2} ${y2}`,
          labelX: (x1 + x2) / 2,
          labelY: (y1 + y2) / 2 - 10,
        };
      }
      const midY = y1 + rankDelta / 2;
      return {
        d: roundedOrthogonalPath([
          { x: x1, y: y1 },
          { x: x1, y: midY },
          { x: x2, y: midY },
          { x: x2, y: y2 },
        ], bend),
        labelX: (x1 + x2) / 2,
        labelY: midY - 10,
      };
    }

    const midX = x1 + rankDelta / 2;
    if (Math.abs(normalDelta) < 1) {
      return {
        d: `M ${x1} ${y1} L ${x2} ${y2}`,
        labelX: midX,
        labelY: y1 - 10,
      };
    }
    return {
      d: roundedOrthogonalPath([
        { x: x1, y: y1 },
        { x: midX, y: y1 },
        { x: midX, y: y2 },
        { x: x2, y: y2 },
      ], bend),
      labelX: midX,
      labelY: (y1 + y2) / 2 - 10,
    };
  }

  if (direction === 'TB') {
    const routeX = Math.max(x1, x2) + Math.max(56, Math.abs(normalDelta) / 2 + 40);
    const exitY = y1 + BACKWARD_OFFSET;
    const entryY = y2 - BACKWARD_OFFSET;
    return {
      d: roundedOrthogonalPath([
        { x: x1, y: y1 },
        { x: x1, y: exitY },
        { x: routeX, y: exitY },
        { x: routeX, y: entryY },
        { x: x2, y: entryY },
        { x: x2, y: y2 },
      ], bend),
      labelX: routeX + 14,
      labelY: (exitY + entryY) / 2,
    };
  }

  const routeY = Math.max(y1, y2) + Math.max(48, Math.abs(normalDelta) / 2 + 32);
  const exitX = x1 + BACKWARD_OFFSET;
  const entryX = x2 - BACKWARD_OFFSET;
  return {
    d: roundedOrthogonalPath([
      { x: x1, y: y1 },
      { x: exitX, y: y1 },
      { x: exitX, y: routeY },
      { x: entryX, y: routeY },
      { x: entryX, y: y2 },
      { x: x2, y: y2 },
    ], bend),
    labelX: (exitX + entryX) / 2,
    labelY: routeY - 10,
  };
}
