import type {HostAPI} from '../../../@types/globals';

const RESIZE_FALLBACK_MS = 250;

function waitForResize(): Promise<void> {
  return new Promise(resolve => {
    let fallback = 0;
    const done = () => {
      window.removeEventListener('resize', done);
      window.clearTimeout(fallback);
      requestAnimationFrame(() => resolve());
    };
    fallback = window.setTimeout(done, RESIZE_FALLBACK_MS);
    window.addEventListener('resize', done);
  });
}

const MODAL_CLASS = 'it-modal-mode';

export async function enterModal(host: HostAPI): Promise<void> {
  document.documentElement.classList.add(MODAL_CLASS);
  const resized = waitForResize();
  await host.enterModalMode();
  await resized;
}

export async function exitModal(host: HostAPI): Promise<void> {
  const resized = waitForResize();
  await host.exitModalMode();
  await resized;
  document.documentElement.classList.remove(MODAL_CLASS);
}
