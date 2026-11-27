import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeNativeSpeech } from '../src/native-speech.mjs';
import { interpretCommand } from '../src/assistant.mjs';
import { emptyState } from '../src/modules.mjs';

function service({ granted = true, available = true, onStart } = {}) {
  const listeners = new Map();
  const native = {
    started: 0, aborted: 0, options: null,
    requestPermissionsAsync: async () => ({ granted }),
    isRecognitionAvailable: () => available,
    addListener(name, fn) {
      listeners.set(name, fn);
      return { remove: () => listeners.delete(name) };
    },
    start(options) { this.started++; this.options = options; this.emit('start'); onStart?.(this); },
    abort() { this.aborted++; this.emit('error', { error: 'aborted' }); },
    emit(name, event) { listeners.get(name)?.(event); },
    listenerCount: () => listeners.size,
  };
  return native;
}
test('APK usa reconhecimento direto em português e resultado final gera proposta sem gravar', async () => {
  let started = false;
  const native = service({ onStart: api => {
    api.emit('result', { isFinal: false, results: [{ transcript: 'Gastei 2' }] });
    api.emit('result', { isFinal: true, results: [{ transcript: ' Adicione 27 reais a mercado ' }] });
    api.emit('end');
  } });
  const transcript = await recognizeNativeSpeech(native, { onStart: () => { started = true; } });
  assert.ok(started);
  assert.equal(native.options.lang, 'pt-BR');
  assert.equal(native.options.requiresOnDeviceRecognition, false);
  assert.equal(native.options.androidIntentOptions.EXTRA_PREFER_OFFLINE, false);
  const data = emptyState(), proposal = interpretCommand(transcript, data);
  assert.equal(proposal.amountCents, 2700);
  assert.equal(data.transactions.length, 0);
  assert.equal(native.listenerCount(), 0);
  assert.equal(native.aborted, 1);
});
test('permissão negada impede a captura e orienta as configurações', async () => {
  const native = service({ granted: false });
  await assert.rejects(recognizeNativeSpeech(native), { code: 'speech/not-allowed' });
  assert.equal(native.started, 0);
});
test('serviço ausente não abre a pesquisa por voz indisponível do Google', async () => {
  const native = service({ available: false });
  await assert.rejects(recognizeNativeSpeech(native), { code: 'speech/service-not-allowed' });
  assert.equal(native.started, 0);
});
test('cancelar a captura libera o microfone e ignora resultados atrasados', async () => {
  const native = service(), controller = new AbortController();
  const pending = recognizeNativeSpeech(native, { signal: controller.signal, onStart: () => controller.abort() });
  assert.equal(await pending, null);
  native.emit('result', { isFinal: true, results: [{ transcript: 'Gastei 999 reais' }] });
  assert.equal(native.listenerCount(), 0);
  assert.equal(native.aborted, 1);
});
test('saída da tela enquanto autoriza o microfone não inicia captura depois', async () => {
  const native = service(), controller = new AbortController();
  const pending = recognizeNativeSpeech(native, { signal: controller.signal });
  controller.abort();
  assert.equal(await pending, null);
  assert.equal(native.started, 0);
});
test('falhas de rede e microfone liberam a captura com mensagem específica', async () => {
  for (const code of ['network', 'audio-capture', 'language-not-supported', 'busy']) {
    const native = service({ onStart: api => api.emit('error', { error: code }) });
    await assert.rejects(recognizeNativeSpeech(native), { code: `speech/${code}` });
    assert.equal(native.listenerCount(), 0);
    assert.equal(native.aborted, 1);
  }
});
test('silêncio e frase longa não criam pedidos', async () => {
  for (const transcript of ['', 'a'.repeat(301)]) {
    const native = service({ onStart: api => api.emit('result', { isFinal: true, results: [{ transcript }] }) });
    await assert.rejects(recognizeNativeSpeech(native));
    assert.equal(native.listenerCount(), 0);
  }
  await assert.rejects(recognizeNativeSpeech(service({ onStart: api => api.emit('end') })), { code: 'speech/no-speech' });
});
test('tempo limite encerra captura e permite tentar novamente', async () => {
  const native = service();
  await assert.rejects(recognizeNativeSpeech(native, { timeoutMs: 5 }), { code: 'speech/timeout' });
  assert.equal(native.listenerCount(), 0);
  assert.equal(native.aborted, 1);
});
test('falha ao iniciar não deixa listeners ou microfone pendentes', async () => {
  const native = service();
  native.start = () => { throw new Error('recognizer unavailable'); };
  await assert.rejects(recognizeNativeSpeech(native), { code: 'speech/service-not-allowed' });
  assert.equal(native.listenerCount(), 0);
});
