import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { applySettings, loadSettings, saveSettings } from './settings.js';

const Ctx = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings);

  const update = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), []);

  useEffect(() => {
    applySettings(settings);
    saveSettings(settings);
    if (settings.theme !== 'auto') return undefined;
    // في الوضع التلقائي نتابع تغيّر سمة الجهاز
    let mq;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
    } catch {
      return undefined;
    }
    const on = () => applySettings(settings);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [settings]);

  const value = useMemo(() => ({ settings, update }), [settings, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);
