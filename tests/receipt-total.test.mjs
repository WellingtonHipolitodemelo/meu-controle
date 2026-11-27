import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt } from '../src/receipt.mjs';
import { CATEGORIES } from '../src/finance.mjs';
import { reconcileReceiptTotal } from '../src/receipt-total.mjs';
import { makeForm } from '../src/forms.mjs';
import { emptyState } from '../src/modules.mjs';

const receipt = `Protocolo de Autorizacao: 000
18/11/2026 14:37:29
RESTAURANTE TESTE
CNPJ: 00.000.000/0000-00
001 3 REFEICAO
1.000 UN x 49,95
49,9
Valor aproximado dos tributos deste cupom
R$ 15,71
INFORMACOES COMPLEMENTARES
Tributos R$ 15,71 (31,45%)
Qtd. Itens
td. Total]
49,9
alor Total R$
FORMA PAGAMENTO
VALOR PAGO
49,9
Cartao de Debito
Numero: 204 Serie: 101
19/11/2026 12:26:56`;

test('preenche automaticamente a foto de referência sem selecionar preço', () => {
  const result = parseReceipt(receipt, CATEGORIES);
  assert.equal(result.amountCents, 4995);
  assert.equal(result.draft.amount, '49,95');
  assert.equal(result.totalMethod, 'items-total-payment');
  assert.equal(result.date, '2026-11-19');
  assert.ok(result.warnings.some(value => value.includes('soma dos itens')));
  assert.ok(!result.warnings.some(value => value.includes('Não consegui identificar')));
  const state = emptyState();
  const form = makeForm('transaction', state, null, { prefill: result.draft, receipt: { uri: 'file:///test.jpg', text: receipt, fingerprint: result.fingerprint, totalMethod: result.totalMethod } });
  const saved = form.submit(state, form.initial);
  assert.equal(saved.transactions[0].amountCents, 4995);
  assert.equal(saved.transactions[0].receiptTotalMethod, 'items-total-payment');
  assert.equal(form.submit(state, { ...form.initial, amount: '50,00' }).transactions[0].receiptTotalMethod, 'user-edited');
});

test('não infere o total apenas de um preço ou de impostos', () => {
  assert.equal(parseReceipt('LOJA TESTE\n1,000 UN x 49,95\nTRIBUTOS 15,71', CATEGORIES).amountCents, null);
  assert.equal(parseReceipt(receipt.replace('49,9\nalor Total R$', 'ILEGIVEL\nalor Total R$'), CATEGORIES).amountCents, null);
});

test('exige concordância do pagamento e não ignora descontos ou formas mistas', () => {
  assert.equal(reconcileReceiptTotal(receipt.replace('49,9\nCartao de Debito', '59,9\nCartao de Debito').split('\n')), null);
  for (const extra of ['DESCONTO 0,05', 'ACRESCIMO 2,00', 'DINHEIRO 10,00', 'ESTORNO 1,00']) assert.equal(reconcileReceiptTotal((receipt + '\n' + extra).split('\n')), null);
});

test('calcula vários itens e confere quantidade declarada', () => {
  const lines = ['LOJA TESTE', '2,000 UN x 10,00 20,00', '1,000 UN x 29,95', 'Qtd. Itens 2', 'Valor Total R$ 49,9', 'Cartao de Debito 49,9'];
  assert.equal(reconcileReceiptTotal(lines).amountCents, 4995);
  assert.equal(reconcileReceiptTotal(lines.map(line => line.replace('Itens 2', 'Itens 3'))), null);
});

test('usa pagamento completo quando o campo total está parcial e compatível', () => {
  const result = parseReceipt('LOJA TESTE\nValor Total R$ 49,9\nCartao de Debito 49,95', CATEGORIES);
  assert.equal(result.amountCents, 4995);
  assert.equal(result.totalMethod, 'payment-and-total');
  assert.equal(parseReceipt('LOJA TESTE\nValor Total R$ 59,9\nCartao de Debito 49,95', CATEGORIES).amountCents, null);
});
