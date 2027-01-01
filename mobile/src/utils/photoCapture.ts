import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export interface CompressedPhotoResult {
  dataUrl: string;
  fileName: string;
}

const MAX_DATA_URL_LENGTH = 380_000;

async function compressAssetToDataUrl(
  uri: string,
  fileName: string
): Promise<CompressedPhotoResult> {
  const attempts: { width: number; quality: number }[] = [
    { width: 1100, quality: 0.72 },
    { width: 960, quality: 0.56 },
    { width: 760, quality: 0.42 },
  ];

  for (const step of attempts) {
    const manipulated = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: step.width } }],
      {
        compress: step.quality,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );

    if (manipulated.base64) {
      const dataUrl = `data:image/jpeg;base64,${manipulated.base64}`;
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return { dataUrl, fileName };
      }
    }
  }

  throw new Error('Photo stays larger than 380 KB even after compression. Try cropping closer.');
}

export async function captureChequePhotoFromCamera(): Promise<CompressedPhotoResult | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera permission is required to photograph a cheque leaf.');
  }

  const picked = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsEditing: true,
  });

  if (picked.canceled || !picked.assets[0]) {
    return null;
  }

  const asset = picked.assets[0];
  return compressAssetToDataUrl(
    asset.uri,
    asset.fileName || `cheque-camera-${Date.now()}.jpg`
  );
}

export async function pickChequePhotoFromGallery(): Promise<CompressedPhotoResult | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Photo library permission is required to attach a cheque leaf.');
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsEditing: true,
  });

  if (picked.canceled || !picked.assets[0]) {
    return null;
  }

  const asset = picked.assets[0];
  return compressAssetToDataUrl(
    asset.uri,
    asset.fileName || `cheque-leaf-${Date.now()}.jpg`
  );
}
