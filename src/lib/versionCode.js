import { APP_VERSION } from '../version.js';

// V0.21 ← 21، V1.01 ← 1001 (نفس versionCode في أندرويد)
export const versionCode = (v = APP_VERSION) => {
  const m = /(\d+)\.(\d+)/.exec(v);
  return m ? Number(m[1]) * 1000 + Number(m[2]) : 0;
};
