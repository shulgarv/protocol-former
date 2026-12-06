export const MIN_UI_SCALE = 10;
export const MAX_UI_SCALE = 200;
export const DEFAULT_UI_SCALE = 100;

export function normalizeUiScale(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_UI_SCALE && value <= MAX_UI_SCALE
    ? value : DEFAULT_UI_SCALE;
}