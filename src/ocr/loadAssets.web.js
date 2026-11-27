import { ocrAssets } from './assets';
let cached;
function base64(buffer) {
  const bytes = new Uint8Array(buffer); let result = '';
  for (let start = 0; start < bytes.length; start += 8192) result += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(result);
}
export async function loadOcrAssets() {
  if (!cached) cached = (async () => {
    const urls = await ocrAssets();
    const responses = await Promise.all(urls.map(async url => { const response = await fetch(url); if (!response.ok) throw new Error('Não foi possível carregar o leitor. Verifique a conexão com o projeto.'); return response; }));
    return { library: await responses[0].text(), worker: await responses[1].text(), core: await responses[2].text(), wasm: base64(await responses[3].arrayBuffer()), language: base64(await responses[4].arrayBuffer()) };
  })().catch(error => { cached = null; throw error; });
  return cached;
}
