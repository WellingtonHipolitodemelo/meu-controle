import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeAndroidSpeech, SPEECH_ACTION } from '../src/voice.mjs';
import { interpretCommand, applyAssistantProposal } from '../src/assistant.mjs';
import { emptyState } from '../src/modules.mjs';

test('microfone solicita voz em português e interpreta o exemplo informado pelo usuário sem gravar', async () => {
  let called = 0;
  const transcript = await recognizeAndroidSpeech(async (action, options) => {
    called++;
    assert.equal(action, SPEECH_ACTION);
    assert.equal(options.extra['android.speech.extra.LANGUAGE'], 'pt-BR');
    return { resultCode: -1, extra: { 'android.speech.extra.RESULTS': ['Adicione 27 reais a mercado !', 'adicione 20 reais'] } };
  });
  const state = emptyState();
  const proposal = interpretCommand(transcript, state, '2026-11-24');
  assert.equal(called, 1); assert.equal(proposal.action, 'transaction');
  assert.equal(proposal.income, false); assert.equal(proposal.amountCents, 2700);
  assert.equal(proposal.description, 'mercado'); assert.equal(proposal.category, 'Alimentação');
  assert.equal(state.transactions.length, 0);
  assert.equal(applyAssistantProposal(state, proposal).transactions[0].amountCents, 2700);
});

test('cancelar escuta não envia comando e resultados ausentes ou falhas explicam como tentar novamente', async () => {
  assert.equal(await recognizeAndroidSpeech(async () => ({ resultCode: 0 })), null);
  for (const result of [{ resultCode: -1 }, { resultCode: -1, extra: { 'android.speech.extra.RESULTS': [17, '  '] } }, { resultCode: 1 }, { resultCode: -1, extra: { 'android.speech.extra.RESULTS': ['a'.repeat(301)] } }]) await assert.rejects(() => recognizeAndroidSpeech(async () => result));
  await assert.rejects(() => recognizeAndroidSpeech(async () => { throw new Error('Activity unavailable'); }), /reconhecimento de voz/);
});

test('adicionar distingue despesa, receita explícita e destino de meta', () => {
  const state = { ...emptyState(), goals: [{ id: 'goal', name: 'Viagem', savedCents: 0, targetCents: 2000000, date: '2027-01-01' }] };
  for (const text of ['Adicione 27 reais ao mercado', 'Anote 27 reais de mercado', 'Registre uma despesa de 27 reais com mercado']) {
    const proposal = interpretCommand(text, state);
    assert.equal(proposal.action, 'transaction'); assert.equal(proposal.income, false); assert.equal(proposal.amountCents, 2700);
  }
  const income = interpretCommand('Adicione uma receita de 2000 reais de salário', state);
  assert.equal(income.action, 'transaction'); assert.equal(income.income, true);
  for (const text of ['Adicione 150 reais para viagem', 'Adicione 150 reais na meta viagem']) assert.equal(interpretCommand(text, state).action, 'goal');
  assert.equal(interpretCommand('Adicione 27 reais à meta ausente', state).type, 'answer');
});
