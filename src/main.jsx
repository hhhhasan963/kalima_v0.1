import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Splash from './components/Splash.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import './styles.css';
import './auth.css';
import './editor.css';
import './design.css';
import './extras.css';
import './privacy.css';
import './motion.css';
import UpdateGate from './components/UpdateGate.jsx';
import { isNativeApp } from './lib/notify.js';
import { initNative } from './lib/native.js';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <Splash />
      <UpdateGate enabled={isNativeApp} />
    </ErrorBoundary>
  </StrictMode>
);

initNative();
