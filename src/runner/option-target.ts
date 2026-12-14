/** One numbered choice. The number key and button click share an action. */
export interface RunnerOptionTarget {
  element: HTMLElement;
  activate(): void;
}
