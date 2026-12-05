import { useEffect, useState } from 'react';
import { WindowContextState } from '../types/dragonland';

const DEFAULT_CONTEXT: WindowContextState = {
  processName: '',
  isBrowsing: false,
  isBrowserActive: false,
  isFullscreen: false,
  isMaximized: false,
  shouldAutoHide: false,
};

export function useWindowContext() {
  const [context, setContext] = useState<WindowContextState>(DEFAULT_CONTEXT);

  useEffect(() => {
    const api = window.electronAPI ?? window.dragonland;
    if (!api) return;

    let active = true;
    void api.getWindowContext().then((initial) => {
      if (active) setContext(initial);
    });
    const unsubscribe = api.onWindowContextUpdate((next) => {
      if (active) setContext(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return context;
}
