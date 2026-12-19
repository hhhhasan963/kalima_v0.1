// جسر الجهاز: معرّف الجهاز + Block Store (إضافة Android محلية DeviceLock). على الويب نستعمل بدائل للتجربة.
import { registerPlugin } from '@capacitor/core';
import { isNative } from './native.js';
import { makeDeviceCode } from './license.js';
import { emptyLock, sanitizeLock } from './lock.js';

const Native = registerPlugin('DeviceLock');
const LS_LOCK = 'alamati-lite.lock.v3';
const LS_WEBDEV = 'alamati-lite.webdevice.v1';
export const BS_KEY = 'alamati.lock.v3';

// ----- معرّف الجهاز الخام → رمز الجهاز (16 حرفاً) -----
export async function loadDeviceCode() {
  let raw = null;
  let source = 'web';
  if (isNative) {
    try {
      const r = await Native.getDeviceId();
      if (r?.id) {
        raw = r.id;
        source = 'android';
      }
    } catch {}
  }
  if (!raw) {
    try {
      raw = localStorage.getItem(LS_WEBDEV);
      if (!raw) {
        raw = (crypto.randomUUID?.() ?? String(Math.random()).slice(2) + Date.now());
        localStorage.setItem(LS_WEBDEV, raw);
      }
    } catch {
      raw = 'fallback-' + Date.now();
    }
  }
  return { code: await makeDeviceCode(raw), source };
}

// ----- قراءة/كتابة السجل -----
const readLocal = () => {
  try {
    const t = localStorage.getItem(LS_LOCK);
    return t ? sanitizeLock(JSON.parse(t)) : null;
  } catch {
    return null;
  }
};

// null = لا يوجد · undefined = Block Store غير متاح
async function readBlockStore() {
  if (!isNative) return undefined;
  try {
    const r = await Native.blockstoreGet({ key: BS_KEY });
    return r?.value ? sanitizeLock(JSON.parse(r.value)) : null;
  } catch {
    return undefined;
  }
}

export async function readStores() {
  const [local, bs] = await Promise.all([Promise.resolve(readLocal()), readBlockStore()]);
  return { local, bs, bsAvailable: bs !== undefined };
}

export async function writeStores(lock, { bsAvailable }) {
  const text = JSON.stringify(lock);
  try {
    localStorage.setItem(LS_LOCK, text);
  } catch {}
  if (isNative && bsAvailable !== false) {
    try {
      await Native.blockstoreSet({ key: BS_KEY, value: text });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export { emptyLock };
