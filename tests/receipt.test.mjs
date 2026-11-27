import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { CATEGORIES } from '../src/finance.mjs';
import { parseReceipt, receiptDuplicate, receiptMoney } from '../src/receipt.mjs';
import { makeForm } from '../src/forms.mjs';
import { decodeState, emptyState } from '../src/modules.mjs';
import { buildOcrDocument } from '../src/ocr/document.mjs';

const sample = `MERCADO TESTE
COMPROVANTE SEM VALOR FISCAL
CNPJ: 00.000.000/0000-00
EMISSAO: 24/11/2026 12:30
ARROZ 2 x 25,99
TOTAL DE ITENS 2
VALOR TOTAL R$ 51,98
DINHEIRO R$ 100,00
VALOR PAGO 100,00
TROCO R$ 48,02
TOTAL APROXIMADO DE TRIBUTOS R$ 7,80`;

test('lê o total real e ignora dinheiro entregue, troco, itens e tributos', () => {
  const receipt = parseReceipt(sample, CATEGORIES, '2026-11-24');
  assert.equal(receipt.merchant, 'MERCADO TESTE');
  assert.equal(receipt.amountCents, 5198);
  assert.equal(receipt.date, '2026-11-24');
  assert.equal(receipt.category, 'Alimentação');
  assert.equal(receipt.draft.amount, '51,98');
});

test('prioriza total líquido após descontos e lê valor na linha seguinte', () => {
  assert.equal(parseReceipt('LOJA TESTE\nTOTAL PRODUTOS 120,00\nDESCONTO 20,00\nVALOR A PAGAR\nR$ 100,00', CATEGORIES).amountCents, 10000);
  assert.equal(parseReceipt('LOJA TESTE\nTOTAL R$ 1.234,56', CATEGORIES).amountCents, 123456);
  assert.equal(receiptMoney('12.34'), 1234);
  assert.equal(receiptMoney('1.234,56'), 123456);
  assert.equal(receiptMoney('0,00'), null);
});

test('imagem sem total ou data mantém revisão manual sem inventar um valor', () => {
  const receipt = parseReceipt('FARMACIA TESTE\nPRODUTO 25,00\n31/02/2026', CATEGORIES, '2026-11-24');
  assert.equal(receipt.amountCents, null);
  assert.equal(receipt.draft.amount, '');
  assert.equal(receipt.date, '2026-11-24');
  assert.equal(receipt.category, 'Saúde');
  assert.equal(receipt.warnings.length, 2);
});

test('usa a emissão do cupom em vez do vencimento ou validade', () => {
  const receipt = parseReceipt('MERCADO TESTE\nVALIDADE: 30/12/2026\nDATA DE VENCIMENTO: 26/11/2026\nEMISSAO: 24/11/2026\nVALOR TOTAL 10,00', CATEGORIES);
  assert.equal(receipt.date, '2026-11-24');
});

test('salva a despesa revisada com foto e texto sem salvar antes da confirmação', () => {
  const state = emptyState(), parsed = parseReceipt(sample, CATEGORIES);
  const context = { receipt: { uri: 'file:///receipt-test.jpg', text: sample, fingerprint: parsed.fingerprint }, prefill: parsed.draft };
  const form = makeForm('transaction', state, null, context);
  assert.equal(state.transactions.length, 0);
  const next = form.submit(state, { ...form.initial, amount: '50,00' });
  assert.equal(next.transactions[0].amountCents, 5000);
  assert.equal(next.transactions[0].receiptUri, context.receipt.uri);
  assert.equal(next.transactions[0].receiptSource, 'photo-ocr');
  assert.equal(decodeState(JSON.stringify(next)).transactions[0].receiptText, sample);
});

test('cupom semelhante exige confirmação explícita de outro gasto', () => {
  const parsed = parseReceipt(sample, CATEGORIES);
  const context = { receipt: { uri: 'file:///test.jpg', text: sample, fingerprint: parsed.fingerprint }, prefill: parsed.draft };
  const state = emptyState(), form = makeForm('transaction', state, null, context), next = form.submit(state, form.initial);
  assert.ok(receiptDuplicate(next.transactions, parsed.fingerprint));
  const repeated = makeForm('transaction', next, null, context);
  assert.ok(repeated.fields.some(field => field.key === 'duplicateReceipt'));
  assert.throws(() => repeated.submit(next, repeated.initial));
  assert.equal(repeated.submit(next, { ...repeated.initial, duplicateReceipt: 'yes' }).transactions.length, 2);
});

test('leitor empacotado bloqueia rede e não permite injeção via conteúdo dos recursos', () => {
  const html = buildOcrDocument({ library: '', worker: '</script><script>bad()', core: '', wasm: '', language: '' });
  assert.ok(html.includes("connect-src data: blob:"));
  assert.ok(!html.includes('</script><script>bad()'));
  assert.ok(html.includes('wasmBinary: bytes'));
  assert.ok(html.includes("cacheMethod:'none'"));
  for (const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(script[1]));
});
