import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/base.css';
import { initNative } from './lib/native.js';
import { applySettings, loadSettings } from './lib/settings.js';
import { SettingsProvider } from './lib/SettingsContext.jsx';
import { LockProvider } from './lib/LockContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

// نطبّق السمة قبل أول رسم لتفادي وميض الألوان
applySettings(loadSettings());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <SettingsProvider>
        <LockProvider>
          <App />
        </LockProvider>
      </SettingsProvider>
    </ErrorBoundary>
  </StrictMode>
);

initNative();

// الشريط السفلي يُخفى فقط عندما تكون لوحة المفاتيح مفتوحة فعلاً (حقل مركَّز + انكماش ارتفاع الشاشة)،
// فلا يبقى مخفياً بعد إغلاق اللوحة بزر الرجوع.
const isField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
const vh = () => (window.visualViewport ? window.visualViewport.height : window.innerHeight);
let baseW = window.innerWidth;
let baseH = vh();
function syncKeyboard() {
  if (window.innerWidth !== baseW) {
    baseW = window.innerWidth; // تدوير الشاشة: نعيد القياس
    baseH = vh();
  }
  const open = isField(document.activeElement) && vh() < baseH * 0.8;
  if (!open && !isField(document.activeElement)) baseH = Math.max(baseH, vh());
  document.documentElement.classList.toggle('kbd', open);
}
['focusin', 'focusout', 'resize'].forEach((ev) => window.addEventListener(ev, syncKeyboard));
window.visualViewport?.addEventListener('resize', syncKeyboard);
