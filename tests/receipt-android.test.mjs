import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { CATEGORIES } from '../src/finance.mjs';
import { parseReceipt } from '../src/receipt.mjs';
import { buildOcrDocument } from '../src/ocr/document.mjs';

test('HTML do leitor não depende de serialização de funções no Hermes', () => {
  const original = Function.prototype.toString;
  let html;
  try {
    Function.prototype.toString = () => 'function test(a0) { [bytecode] }';
    html = buildOcrDocument({ library: '', worker: '', core: '', wasm: '', language: '' });
  } finally { Function.prototype.toString = original; }
  assert.ok(!html.includes('[bytecode]'));
  const expression = html.match(/const gradeText = ([\s\S]*?);\nfunction send/)[1];
  const score = vm.runInNewContext(`(${expression})`);
  assert.equal(score('VALOR TOTAL R$ 49,95', 70).hasTotal, true);
});

test('falha numa leitura adicional preserva o primeiro texto em vez de mostrar erro vazio', async () => {
  const messages = []; let receive, count = 0, terminated = false;
  const canvas = { getContext: () => ({ fillRect() {}, drawImage() {} }), toDataURL: () => 'data:image/png;base64,AAAA' };
  const context = {
    Blob, URL, Uint8Array, Uint32Array, console: { error() {} },
    Image: class { width = 600; height = 1600; set src(value) { this.onload(); } },
    window: { parent: { postMessage: message => messages.push(message) }, addEventListener: (name, callback) => { receive = callback; } },
    document: { addEventListener() {}, createElement: () => canvas },
    Tesseract: { createWorker: async () => ({ setParameters: async () => {}, recognize: async () => { if (++count > 1) throw new Error('retry failed'); return { data: { text: 'LOJA TESTE\nITEM 49,95', confidence: 70 } }; }, terminate: async () => { terminated = true; } }) },
  };
  const html = buildOcrDocument({ library: '', worker: '', core: '', wasm: '', language: '' });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  vm.runInNewContext(scripts[1][1], context);
  await receive({ data: { engine: 'meu-controle-ocr', type: 'recognize', id: 'test', image: 'data:image/jpeg;base64,AAAA' } });
  assert.equal(messages.filter(message => message.type === 'error').length, 0);
  const result = messages.find(message => message.type === 'result');
  assert.equal(result.text, 'LOJA TESTE\nITEM 49,95');
  assert.ok(result.warning.includes('preservados'));
  assert.equal(terminated, true);
});

test('reúne apenas centavos realmente reconhecidos em outra linha', () => {
  const text = 'RESTAURANTE TESTE\nVALOR TOTAL R$ 49,9\n5\nCARTAO DE DEBITO 49,9\n5';
  const result = parseReceipt(text, CATEGORIES);
  assert.equal(result.amountCents, 4995);
  assert.ok(result.warnings.some(message => message.includes('centavos')));
  assert.equal(parseReceipt(text.replaceAll('\n5', ''), CATEGORIES).amountCents, null);
});

test('data da nota tem prioridade sobre protocolo anterior no topo', () => {
  const result = parseReceipt('Protocolo de Autorizacao: 000\n18/11/2026 14:37:29\nRESTAURANTE TESTE\nCNPJ: 00.000.000/0000-00\nVALOR TOTAL 49,95\nNumero: 204 Serie: 101\n19/11/2026 12:26:56\nVia Consumidor', CATEGORIES);
  assert.equal(result.date, '2026-11-19');
  assert.equal(result.merchant, 'RESTAURANTE TESTE');
});

test('não sugere automaticamente total em conflito com pagamento do cartão', () => {
  const result = parseReceipt('RESTAURANTE TESTE\nREFEICAO 1 UN x 49,95\nVALOR TOTAL 49,39\nCARTAO DE DEBITO 49,9', CATEGORIES);
  assert.equal(result.amountCents, null);
  assert.ok(result.warnings.some(message => message.includes('não confere')));
  assert.ok(result.amountOptions.some(option => option.amountCents === 4995));
});
