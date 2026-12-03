type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void };

export function isFullscreen(): boolean {
  const d = document as WebkitDocument;
  return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement);
}

export function toggleFullscreen(): void {
  const d = document as WebkitDocument;
  if (!isFullscreen()) {
    const root = document.documentElement as WebkitElement;
    if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
    else root.webkitRequestFullscreen?.();
  } else if (d.exitFullscreen) {
    d.exitFullscreen().catch(() => {});
  } else {
    d.webkitExitFullscreen?.();
  }
}

/** Keep the page layout and button label in step with the real fullscreen state. */
export function watchFullscreen(button: HTMLElement): () => void {
  const sync = (): void => {
    const full = isFullscreen();
    const key = button.dataset.keyLabel ?? 'F';
    document.body.classList.toggle('in-fullscreen', full);
    button.textContent = full ? `Exit Full (${key})` : `Fullscreen (${key})`;
  };
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  sync();
  return sync;
}
