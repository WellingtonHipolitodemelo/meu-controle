import { Asset } from 'expo-asset';

export async function ocrAssets() {
  const assets = await Asset.loadAsync([
    require('../../assets/ocr/library.ocr'), require('../../assets/ocr/worker.ocr'),
    require('../../assets/ocr/core.ocr'), require('../../assets/ocr/wasm.ocr'), require('../../assets/ocr/portuguese.ocr'),
  ]);
  return assets.map(asset => asset.localUri ?? asset.uri);
}
