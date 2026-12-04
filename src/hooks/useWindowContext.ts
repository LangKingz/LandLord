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

    void api.getWindowContext().then(setContext);
    return api.onWindowContextUpdate(setContext);
  }, []);

  return context;
}
