import type { RunnerOptionTarget } from '../option-target';

export interface OptionHost {
  bindClick(el: HTMLElement, handler: (ev: MouseEvent) => void): void;
  registerOption(option: RunnerOptionTarget): void;
  renderError(messages: string[]): void;
}

export function bindOption(host: OptionHost, button: HTMLButtonElement, choose: () => void | Promise<void>): void {
  const activate = (): void => { void choose(); };
  host.bindClick(button, activate);
  host.registerOption({ element: button, activate });
}
