export type Job = { target: HTMLElement; language: string; source: string; literal: string; display: boolean };
export function render(jobs: Job[], preserve: (update: () => void) => void): () => void;
