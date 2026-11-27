import { RECEIPT_SCORING_JS } from './scoring.mjs';

// O OCR executa somente código e modelos empacotados. A política bloqueia conexões externas.
export function buildOcrDocument(bundle) {
  const literal = value => JSON.stringify(value).replaceAll('<', '\\u003c');
  const prelude = `${bundle.core}\nvar localCore = TesseractCore; self.TesseractCore = function(options) { var text = atob(${JSON.stringify(bundle.wasm)}); var bytes = new Uint8Array(text.length); for(var i=0;i<text.length;i++) bytes[i]=text.charCodeAt(i); return localCore(Object.assign({}, options, {wasmBinary: bytes})); };\nself.fetch = function(url) { if(String(url) !== 'https://ocr.invalid/bundled/por.traineddata.gz') return Promise.reject(new Error('Network disabled in local OCR')); var text=atob(${JSON.stringify(bundle.language)}); var bytes=new Uint8Array(text.length); for(var i=0;i<text.length;i++) bytes[i]=text.charCodeAt(i); return Promise.resolve(new Response(bytes,{status:200})); };\n${bundle.worker}`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src blob:; child-src blob:; img-src data: blob:; connect-src data: blob:; style-src 'unsafe-inline'"></head><body>
<script>${bundle.library.replace(/<\/script/gi, '<\\/script')}</script>
<script>
const engineId = 'meu-controle-ocr';
let current = null, worker = null, phase = 0, best = null;
const gradeText = ${RECEIPT_SCORING_JS};
function send(type, extra) {
  const message = Object.assign({engine:engineId,type,id:current}, extra || {});
  if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  else window.parent.postMessage(message, '*');
}
async function receive(event) {
  let message; try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
  if(!message || message.engine !== engineId || message.type !== 'recognize' || current) return;
  if(typeof message.image !== 'string' || !['data:image/jpeg;base64,','data:image/png;base64,','data:image/webp;base64,'].some(prefix => message.image.startsWith(prefix)) || message.image.length > 18000000) return;
  current = message.id;
  let workerUrl;
  try {
    send('progress',{progress:0.02});
    workerUrl = URL.createObjectURL(new Blob([${literal(prelude)}], {type:'application/javascript'}));
    worker = await Tesseract.createWorker('por', 1, {
      workerPath:workerUrl, workerBlobURL:false, cacheMethod:'none', langPath:'https://ocr.invalid/bundled',
      logger: function(info) { send('progress',{progress:info.status === 'recognizing text' ? [0.2,0.48,0.76][phase] + (info.progress || 0)*0.22 : 0.12}); },
      errorHandler: function(error) { console.error('OCR local:',String(error)); if(!best) send('error',{message:'O leitor foi interrompido antes de terminar. Feche e reabra o projeto para tentar novamente.'}); }
    });
    const image = new Image();
    await new Promise((resolve,reject) => { image.onload=resolve; image.onerror=reject; image.src=message.image; });
    const ratio = Math.min(1600/image.width, 4800/image.height, Math.max(1,1200/image.width));
    const width=Math.round(image.width*ratio), height=Math.round(image.height*ratio), border=30;
    const canvas = document.createElement('canvas'); canvas.width=width+border*2; canvas.height=height+border*2;
    const context = canvas.getContext('2d',{willReadFrequently:true}); context.fillStyle='white'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,border,border,width,height);
    await worker.setParameters({preserve_interword_spaces:'1',user_defined_dpi:'300'});
    const original = canvas.toDataURL('image/png');
    best = (await worker.recognize(original, {rotateAuto:true})).data;
    let grade = gradeText(best.text,best.confidence);
    if(!grade.hasTotal) {
      phase=1; send('progress',{progress:0.48});
      await worker.setParameters({tessedit_pageseg_mode:'6'});
      const alternate=(await worker.recognize(original,{rotateAuto:true})).data;
      const alternateGrade=gradeText(alternate.text,alternate.confidence);
      if(alternateGrade.score>grade.score) {best=alternate;grade=alternateGrade;}
    }
    if(!grade.hasTotal) {
      phase=2; send('progress',{progress:0.76});
      const pixels=context.getImageData(0,0,canvas.width,canvas.height), histogram=new Uint32Array(256);
      for(let i=0;i<pixels.data.length;i+=4) histogram[Math.round(pixels.data[i]*0.299+pixels.data[i+1]*0.587+pixels.data[i+2]*0.114)]++;
      const count=canvas.width*canvas.height; let weighted=0;
      for(let i=0;i<256;i++) weighted+=i*histogram[i];
      let backgroundCount=0,backgroundSum=0,bestVariance=0,threshold=180;
      for(let i=0;i<256;i++) {backgroundCount+=histogram[i]; if(!backgroundCount)continue;const foregroundCount=count-backgroundCount;if(!foregroundCount)break;backgroundSum+=i*histogram[i];const delta=backgroundSum/backgroundCount-(weighted-backgroundSum)/foregroundCount;const variance=backgroundCount*foregroundCount*delta*delta;if(variance>bestVariance){bestVariance=variance;threshold=i;}}
      threshold=Math.min(215,Math.max(80,threshold));
      for(let i=0;i<pixels.data.length;i+=4){const gray=pixels.data[i]*0.299+pixels.data[i+1]*0.587+pixels.data[i+2]*0.114;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray>threshold?255:0;}
      context.putImageData(pixels,0,0);
      await worker.setParameters({tessedit_pageseg_mode:'11'});
      const alternate=(await worker.recognize(canvas.toDataURL('image/png'),{rotateAuto:true})).data;
      const alternateGrade=gradeText(alternate.text,alternate.confidence);
      if(alternateGrade.score>grade.score) {best=alternate;grade=alternateGrade;}
    }
    send('result',{text:String(best.text || '').slice(0,30000),confidence:best.confidence});
  } catch(error) {
    console.error('OCR local:',String(error));
    if(best && String(best.text || '').trim()) send('result',{text:String(best.text).slice(0,30000),confidence:best.confidence,warning:'A leitura adicional foi interrompida. Os dados já reconhecidos foram preservados; confira-os antes de salvar.'});
    else send('error',{message:'Não foi possível concluir o processamento da imagem. Feche e reabra o projeto para tentar novamente.'});
  }
  finally { if(worker) {try {await worker.terminate();} catch(error) {}} worker=null; if(workerUrl) URL.revokeObjectURL(workerUrl); }
}
window.addEventListener('message',receive); document.addEventListener('message',receive);
send('ready');
</script></body></html>`;
}
