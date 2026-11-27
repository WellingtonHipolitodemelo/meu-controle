import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { loadOcrAssets } from './loadAssets';
import { buildOcrDocument } from './document.mjs';

export default function Engine({ job, onProgress, onResult, onError }) {
  const [html, setHtml] = useState(null), ref = useRef(null), sent = useRef(false);
  const callbacks = useRef({ onProgress, onResult, onError }); callbacks.current = { onProgress, onResult, onError };
  useEffect(() => {
    let active = true;
    loadOcrAssets().then(bundle => { if (active) setHtml(buildOcrDocument(bundle)); }).catch(() => { if (active) callbacks.current.onError('Não foi possível carregar o leitor. Confira sua conexão com o projeto e tente novamente.'); });
    const timer = setTimeout(() => { if (active) callbacks.current.onError('A leitura demorou demais. Tente uma foto recortada e mais nítida.'); }, 180000);
    return () => { active = false; clearTimeout(timer); };
  }, []);
  function receive(event) {
    let message; try { message = JSON.parse(event.nativeEvent.data); } catch { return; }
    if (message.engine !== 'meu-controle-ocr') return;
    if (message.type === 'ready' && !sent.current) { sent.current = true; ref.current?.postMessage(JSON.stringify({ engine: 'meu-controle-ocr', type: 'recognize', id: job.id, image: job.image })); return; }
    if (message.id !== job.id) return;
    if (message.type === 'progress') callbacks.current.onProgress(Math.min(1, Math.max(0, Number(message.progress) || 0)));
    if (message.type === 'result') callbacks.current.onResult({ text: String(message.text ?? '').slice(0, 30000), confidence: Number(message.confidence) || 0, warning: message.warning ? String(message.warning).slice(0, 300) : '' });
    if (message.type === 'error') callbacks.current.onError(message.message);
  }
  return <View style={{ width: 2, height: 2, opacity: 0 }} pointerEvents="none">{html && <WebView ref={ref} source={{ html, baseUrl: 'about:blank' }} originWhitelist={['about:*']} javaScriptEnabled domStorageEnabled onMessage={receive} onError={() => onError('O leitor foi interrompido. Tente novamente.')} onContentProcessDidTerminate={() => onError('O celular interrompeu a leitura. Tente uma foto menor.')} onRenderProcessGone={() => onError('O leitor foi interrompido. Tente uma foto menor.')} onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url === 'about:srcdoc'} />}</View>;
}
