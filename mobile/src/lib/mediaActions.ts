import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';

async function toLocalFile(uri: string, name: string): Promise<string> {
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!dir) throw new Error('Storage not available');
  const dest = `${dir}${name}`;

  if (uri.startsWith('data:')) {
    const base64 = uri.split(',')[1] ?? '';
    await FileSystem.writeAsStringAsync(dest, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return dest;
  }
  if (uri.startsWith('file://')) return uri;
  const res = await FileSystem.downloadAsync(uri, dest);
  return res.uri;
}

export async function saveTryOnImage(uri: string): Promise<'gallery' | 'share'> {
  const localUri = await toLocalFile(uri, `tryon_${Date.now()}.jpg`);
  try {
    const perm = await (MediaLibrary as any).requestPermissionsAsync(true);
    if (!perm?.granted) throw new Error('denied');
    await MediaLibrary.saveToLibraryAsync(localUri);
    return 'gallery';
  } catch {
    // Expo Go mein Save block ho to Share sheet khol do taake image save/bhej sako
    await Sharing.shareAsync(localUri, { mimeType: 'image/jpeg' });
    return 'share';
  }
}

export async function shareTryOnImage(uri: string): Promise<void> {
  const localUri = await toLocalFile(uri, `tryon_share_${Date.now()}.jpg`);
  await Sharing.shareAsync(localUri, { mimeType: 'image/jpeg' });
}