// Save a data:image/...;base64 picture (the try-on result) to the gallery, or share it.
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';

function writeTempJpeg(dataUri: string): string {
  const base64 = dataUri.slice(dataUri.indexOf(',') + 1);
  const file = new File(Paths.cache, `tryon-${Date.now()}.jpg`);
  file.create({ overwrite: true });
  file.write(base64, { encoding: 'base64' });
  return file.uri;
}

export async function saveToGallery(dataUri: string): Promise<'saved' | 'denied'> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return 'denied';
  await MediaLibrary.saveToLibraryAsync(writeTempJpeg(dataUri));
  return 'saved';
}

export async function shareImage(dataUri: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(writeTempJpeg(dataUri), {
    mimeType: 'image/jpeg',
    dialogTitle: 'Share try-on photo',
  });
  return true;
}