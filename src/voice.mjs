export const SPEECH_ACTION = 'android.speech.action.RECOGNIZE_SPEECH';
export const speechOptions = {
  extra: {
    'android.speech.extra.LANGUAGE_MODEL': 'free_form',
    'android.speech.extra.LANGUAGE': 'pt-BR',
    'android.speech.extra.PROMPT': 'Diga seu pedido. Exemplo: adicione 27 reais a mercado.',
    'android.speech.extra.PREFER_OFFLINE': false,
  },
};

export async function recognizeAndroidSpeech(startActivity) {
  let result;
  try { result = await startActivity(SPEECH_ACTION, speechOptions); }
  catch { throw new Error('Não foi possível abrir a escuta do Android. Confira se o reconhecimento de voz está instalado e habilitado no celular. Você também pode digitar o pedido.'); }
  if (result?.resultCode === 0) return null;
  if (result?.resultCode !== -1) throw new Error('A escuta não conseguiu concluir. Tente novamente e confira as permissões do serviço de voz no Android.');
  const alternatives = result.extra?.['android.speech.extra.RESULTS'];
  const transcript = Array.isArray(alternatives) ? alternatives.find(value => typeof value === 'string' && value.trim())?.trim() : '';
  if (!transcript) throw new Error('Não ouvi um pedido completo. Toque no microfone e tente falar novamente.');
  if (transcript.length > 300) throw new Error('O pedido ficou longo. Fale um lançamento por vez, em uma frase curta.');
  return transcript;
}
