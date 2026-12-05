import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';

const App = lazy(() => import('./App'));
const SettingsApp = lazy(() => import('./SettingsApp'));
const RulerOverlay = lazy(() => import('./components/RulerOverlay'));

const hash = window.location.hash.toLowerCase();
const isSettingsWindow = hash === '#/settings' || hash === '#settings';
const isRulerWindow = hash === '#/ruler' || hash === '#ruler';

if (isSettingsWindow) {
  document.documentElement.classList.add('settings-window');
} else if (isRulerWindow) {
  document.documentElement.classList.add('ruler-window');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      {isSettingsWindow ? (
        <SettingsApp />
      ) : isRulerWindow ? (
        <RulerOverlay />
      ) : (
        <App />
      )}
    </Suspense>
  </React.StrictMode>
);
