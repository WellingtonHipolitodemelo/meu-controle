export const nativeSpeechOptions = {
  lang: 'pt-BR',
  interimResults: false,
  continuous: false,
  maxAlternatives: 1,
  requiresOnDeviceRecognition: false,
  androidIntentOptions: { EXTRA_PREFER_OFFLINE: false },
};

export function speechError(code) {
  const messages = {
    'not-allowed': 'Autorize o microfone para registrar por voz. Se a permissão estiver bloqueada, abra as configurações do aplicativo.',
    'service-not-allowed': 'O reconhecimento de fala não está disponível no celular. Ative ou atualize o Google e o serviço de reconhecimento de fala nas configurações do Android.',
    'language-not-supported': 'O serviço de voz não está pronto para português do Brasil. Confira o idioma e atualize o serviço de reconhecimento de fala do celular.',
    'network': 'Não foi possível conectar ao serviço de voz. Confira a internet e tente novamente.',
    'audio-capture': 'Não foi possível usar o microfone. Feche outros aplicativos que estejam gravando áudio e confira as permissões.',
    'no-speech': 'Não ouvi uma frase completa. Toque no microfone e fale novamente.',
    'speech-timeout': 'Não ouvi uma frase completa. Toque no microfone e fale novamente.',
    'busy': 'O microfone ainda está em uso. Aguarde um instante e tente novamente.',
    'too-many-requests': 'O serviço de voz recebeu muitas tentativas. Aguarde alguns instantes.',
    'timeout': 'A escuta demorou a responder. Confira a conexão e tente novamente.',
    'long-transcript': 'O pedido ficou longo. Fale um lançamento por vez, em uma frase curta.',
  };
  const error = new Error(messages[code] || 'Não foi possível reconhecer sua fala. Tente novamente ou use Digitar pedido.');
  error.code = `speech/${code || 'unknown'}`;
  return error;
}

// Não abre a pesquisa por voz do Google: usa o serviço SpeechRecognizer do Android.
export async function recognizeNativeSpeech(native, { signal, onStart, timeoutMs = 25000 } = {}) {
  if (signal?.aborted) return null;
  const permission = await native.requestPermissionsAsync();
  if (signal?.aborted) return null;
  if (!permission.granted) throw speechError('not-allowed');
  if (!native.isRecognitionAvailable()) throw speechError('service-not-allowed');
  return new Promise((resolve, reject) => {
    let settled = false, timer;
    const subscriptions = [];
    function finish(value, error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      for (const subscription of subscriptions) subscription.remove();
      try { native.abort(); } catch {}
      if (error) reject(error); else resolve(value);
    }
    function cancel() { finish(null); }
    try {
      subscriptions.push(native.addListener('start', () => { if (!settled) onStart?.(); }));
      subscriptions.push(native.addListener('result', event => {
        if (!event.isFinal) return;
        const transcript = event.results?.find(item => typeof item.transcript === 'string' && item.transcript.trim())?.transcript.trim();
        if (!transcript) finish(null, speechError('no-speech'));
        else if (transcript.length > 300) finish(null, speechError('long-transcript'));
        else finish(transcript);
      }));
      subscriptions.push(native.addListener('error', event => event.error === 'aborted' ? finish(null) : finish(null, speechError(event.error))));
      subscriptions.push(native.addListener('end', () => finish(null, speechError('no-speech'))));
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) { cancel(); return; }
      timer = setTimeout(() => finish(null, speechError('timeout')), timeoutMs);
      native.start({ ...nativeSpeechOptions, androidIntentOptions: { ...nativeSpeechOptions.androidIntentOptions } });
    } catch (error) { finish(null, speechError(error.code === 'ERR_MISSING_PERMISSION' ? 'not-allowed' : 'service-not-allowed')); }
  });
}
