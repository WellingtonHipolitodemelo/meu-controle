import React, { useEffect, useRef, useState } from 'react';
import { loadOcrAssets } from './loadAssets';
import { buildOcrDocument } from './document.mjs';

export default function Engine({ job, onProgress, onResult, onError }) {
  const [html, setHtml] = useState(null), frame = useRef(null), sent = useRef(false);
  const callbacks = useRef({ onProgress, onResult, onError }); callbacks.current = { onProgress, onResult, onError };
  useEffect(() => {
    let active = true;
    function receive(event) {
      if (event.source !== frame.current?.contentWindow || event.data?.engine !== 'meu-controle-ocr') return;
      const message = event.data;
      if (message.type === 'ready' && !sent.current) { sent.current = true; frame.current.contentWindow.postMessage({ engine: 'meu-controle-ocr', type: 'recognize', id: job.id, image: job.image }, '*'); return; }
      if (message.id !== job.id) return;
      if (message.type === 'progress') callbacks.current.onProgress(Math.min(1, Math.max(0, Number(message.progress) || 0)));
      if (message.type === 'result') callbacks.current.onResult({ text: String(message.text ?? '').slice(0, 30000), confidence: Number(message.confidence) || 0, warning: message.warning ? String(message.warning).slice(0, 300) : '' });
      if (message.type === 'error') callbacks.current.onError(message.message);
    }
    window.addEventListener('message', receive);
    loadOcrAssets().then(bundle => { if (active) setHtml(buildOcrDocument(bundle)); }).catch(() => { if (active) callbacks.current.onError('Não foi possível carregar o leitor. Confira sua conexão e tente novamente.'); });
    const timer = setTimeout(() => { if (active) callbacks.current.onError('A leitura demorou demais. Tente uma foto recortada e mais nítida.'); }, 180000);
    return () => { active = false; window.removeEventListener('message', receive); clearTimeout(timer); };
  }, []);
  return html ? <iframe ref={frame} title="Leitor local de cupom" srcDoc={html} sandbox="allow-scripts allow-same-origin" style={{ width: 1, height: 1, opacity: 0, border: 0 }} /> : null;
}
