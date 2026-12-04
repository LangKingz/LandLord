import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import SettingsApp from './SettingsApp';
import './index.css';

const hash = window.location.hash.toLowerCase();
const isSettingsWindow = hash === '#/settings' || hash === '#settings';

if (isSettingsWindow) {
  document.documentElement.classList.add('settings-window');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isSettingsWindow ? <SettingsApp /> : <App />}
  </React.StrictMode>
);
