import { useEffect, useRef } from 'react';
import { tickStudy } from '../lib/studyTime.js';

export function useStudyTime(active, playing, onPoints) {
  const state = useRef({});
  state.current = { active, playing, onPoints };
  useEffect(() => {
    let acc = 0;
    let last = Date.now();
    let touched = Date.now();
    const touch = () => (touched = Date.now());
    const events = ['pointerdown', 'touchstart', 'touchmove', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { capture: true, passive: true }));
    const id = setInterval(() => {
      const now = Date.now();
      const s = state.current;
      const r = tickStudy(acc, { visible: document.visibilityState === 'visible', active: s.active, idle: now - touched, playing: s.playing }, now - last);
      last = now;
      acc = r.acc;
      if (r.xp) s.onPoints(r.xp);
    }, 1000);
    return () => {
      clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
    };
  }, []);
}
