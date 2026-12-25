import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Picks a photo, shrinks it and re-encodes it (which drops location metadata). */
export async function takePhoto(source: 'camera' | 'library'): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
  }
  const open = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const picked = await open({ mediaTypes: ['images'], quality: 1 });
  if (picked.canceled) return null;

  const { uri, width, height } = picked.assets[0];
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1024) context.resize(width >= height ? { width: 1024 } : { height: 1024 });
  const small = await (await context.renderAsync()).saveAsync({ compress: 0.6, format: SaveFormat.JPEG });
  if (Platform.OS === 'web') return small.uri;

  // Move out of the cache so it survives until the report can be sent.
  const kept = new File(Paths.document, `proof-${Date.now()}.jpg`);
  await new File(small.uri).copy(kept);
  return kept.uri;
}

export async function readPhoto(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  const bytes = await new File(uri).bytes();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
