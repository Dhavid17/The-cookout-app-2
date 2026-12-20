/**
 * Upload a photo or video picked on this device to Firebase Storage and return its download URL.
 * Files go to `<folder>/<uid>/<random>.<ext>` — the only place storage.rules let a user write — and the
 * rules re-check type and size (images 5 MB, videos 50 MB) on the server.
 */
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { fb } from './firebase';

export type Folder = 'avatars' | 'covers' | 'videos' | 'pros' | 'credentials';

export const isRemote = (uri: string) => /^https:\/\/firebasestorage\.googleapis\.com\//.test(uri);

const IMAGE: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };
const VIDEO: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
const MAX = { avatars: 5, covers: 5, videos: 50, pros: 5, credentials: 5 } as const;

function guessType(uri: string, blobType: string, folder: Folder) {
  const allowed = folder === 'videos' ? VIDEO : IMAGE;
  if (allowed[blobType]) return blobType;
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  const byExt = Object.entries(allowed).find(([, e]) => e === ext || (ext === 'jpeg' && e === 'jpg'))?.[0];
  return byExt ?? (folder === 'videos' ? 'video/mp4' : 'image/jpeg');
}

const randomName = () => Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

export async function uploadMedia(localUri: string, folder: Folder, onProgress?: (pct: number) => void): Promise<string> {
  const { auth, storage } = fb();
  const uid = auth.currentUser?.uid;
  if (!uid) throw Object.assign(new Error('Please sign in again.'), { code: 'unauthenticated' });

  const blob = await (await fetch(localUri)).blob();
  const contentType = guessType(localUri, blob.type, folder);
  if (blob.size > MAX[folder] * 1024 * 1024) {
    throw Object.assign(new Error(folder === 'videos' ? 'That video is over 50 MB. Trim it and try again.' : 'That photo is over 5 MB. Pick a smaller one.'), { code: 'invalid-argument' });
  }
  const ext = (folder === 'videos' ? VIDEO : IMAGE)[contentType];
  const task = uploadBytesResumable(ref(storage, `${folder}/${uid}/${randomName()}.${ext}`), blob, { contentType, cacheControl: 'public,max-age=31536000' });
  await new Promise<void>((resolve, reject) => {
    task.on('state_changed', (s) => onProgress?.(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0), reject, () => resolve());
  });
  return getDownloadURL(task.snapshot.ref);
}
