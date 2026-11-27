import { File } from 'expo-file-system';
import { ocrAssets } from './assets';
let cached;
export async function loadOcrAssets() {
  if (!cached) cached = (async () => {
    const [library, worker, core, wasm, language] = await ocrAssets();
    return { library: await new File(library).text(), worker: await new File(worker).text(), core: await new File(core).text(), wasm: await new File(wasm).base64(), language: await new File(language).base64() };
  })().catch(error => { cached = null; throw error; });
  return cached;
}
