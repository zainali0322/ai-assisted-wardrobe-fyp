// On-device background removal: Android = Google ML Kit, iOS = Apple Vision (package rn-remove-image-bg).
// It is a NATIVE module, so it only exists in a development / preview / production build. In Expo Go (or if
// anything fails) the ORIGINAL photo is used and the SERVER cleans the background instead (rembg / Hugging Face),
// so the app never crashes and never blocks an upload.
import Constants from 'expo-constants';
import { ON_DEVICE_BG } from '@/config';

type RemoveBgFn = (uri: string, options?: Record<string, unknown>) => Promise<string>;

const isExpoGo = Constants.appOwnership === 'expo' || Constants.executionEnvironment === 'storeClient';
let removeBgImage: RemoveBgFn | null = null;
if (!isExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    removeBgImage = require('rn-remove-image-bg').removeBgImage as RemoveBgFn;
  } catch {
    removeBgImage = null;
  }
} else if (__DEV__) {
  console.log('[bg] Expo Go detected — background removal runs on server.');
}

// The first call on Android can take 10-15 s while Google Play Services downloads the ~10 MB model.
const TIMEOUT_MS = 45000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('background removal timed out')), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export function onDeviceBgAvailable(): boolean {
  return ON_DEVICE_BG && removeBgImage !== null;
}

/** Returns a transparent PNG of the photo, or the original photo if on-device removal is unavailable or fails. */
export async function cutOutBackground(photoUri: string): Promise<string> {
  if (!ON_DEVICE_BG || removeBgImage === null) return photoUri;
  try {
    const out = await withTimeout(removeBgImage(photoUri, { maxDimension: 1600, format: 'PNG', useCache: false }), TIMEOUT_MS);
    if (typeof out !== 'string' || out.length === 0) return photoUri;
    if (__DEV__) console.log('[bg] on-device cut-out done');
    return out;
  } catch (e) {
    console.warn('[bg] on-device background removal failed, the server will clean the photo instead:', e);
    return photoUri;
  }
}