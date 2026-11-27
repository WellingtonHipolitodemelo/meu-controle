import test from 'node:test';
import assert from 'node:assert/strict';
import { addScannedExpense, scannedExpenseForm } from '../src/scanned-expense.mjs';
import { parseReceipt } from '../src/receipt.mjs';
import { CATEGORIES } from '../src/finance.mjs';
import { decodeState, emptyState } from '../src/modules.mjs';

const text = 'LOJA TESTE SALVAR\nCNPJ: 00.000.000/0000-00\nDATA: 24/11/2026\nVALOR TOTAL R$ 12,34';
const payload = () => ({ reading: { text, confidence: 90 }, parsed: parseReceipt(text, CATEGORIES) });

test('salvar direto grava valor, data, categoria, foto e método sem abrir revisão', () => {
  const before = emptyState([{ id: 'old', type: 'income', description: 'Receita anterior', amountCents: 10000, category: 'Salário', date: '2026-11-01', createdAt: 1 }]);
  const next = addScannedExpense(before, payload(), 'file:///receipt.jpg');
  assert.equal(before.transactions.length, 1);
  assert.equal(next.transactions.length, 2);
  const saved = next.transactions[1];
  assert.equal(saved.type, 'expense');
  assert.equal(saved.amountCents, 1234);
  assert.equal(saved.date, '2026-11-24');
  assert.equal(saved.receiptUri, 'file:///receipt.jpg');
  assert.equal(saved.receiptTotalMethod, 'labeled-total');
  assert.equal(decodeState(JSON.stringify(next)).transactions[1].amountCents, 1234);
});

test('salvar o mesmo cupom outra vez é bloqueado; revisão permite confirmar outro gasto', () => {
  const next = addScannedExpense(emptyState(), payload(), 'file:///receipt.jpg');
  assert.throws(() => addScannedExpense(next, payload(), 'file:///receipt2.jpg'), /já ter sido registrado/);
  assert.equal(next.transactions.length, 1);
  const form = scannedExpenseForm(next, payload(), 'file:///receipt2.jpg');
  assert.ok(form.fields.some(field => field.key === 'duplicateReceipt'));
  assert.equal(form.submit(next, { ...form.initial, duplicateReceipt: 'yes' }).transactions.length, 2);
});

test('salvar direto rejeita valor ausente, divergente, categoria ou data inválida', () => {
  const state = emptyState();
  for (const change of [{ amountCents: null }, { amountCents: 9999 }]) {
    const input = payload(); input.parsed = { ...input.parsed, ...change };
    assert.throws(() => addScannedExpense(state, input, 'file:///receipt.jpg'));
  }
  for (const change of [{ date: '31/02/2026' }, { category: 'Inválida' }]) {
    const input = payload(); input.parsed.draft = { ...input.parsed.draft, ...change };
    assert.throws(() => addScannedExpense(state, input, 'file:///receipt.jpg'));
  }
  assert.equal(state.transactions.length, 0);
});

test('cupom sem total continua editável pela revisão', () => {
  const input = { reading: { text: 'LOJA TESTE' }, parsed: parseReceipt('LOJA TESTE', CATEGORIES) };
  const state = emptyState(), form = scannedExpenseForm(state, input, 'file:///receipt.jpg');
  assert.equal(form.initial.amount, '');
  const next = form.submit(state, { ...form.initial, amount: '25,00' });
  assert.equal(next.transactions[0].amountCents, 2500);
});

test('reconcilia linha de item quando o OCR omite o sinal de multiplicação', () => {
  const result = parseReceipt('LOJA TESTE\n| dor s REFEICAO 1,000 UN 49,95 — 49,9 DG Z\nValor Total R$ 49,9\nCartao de Debito 49,9', CATEGORIES);
  assert.equal(result.amountCents, 4995);
  assert.equal(result.totalMethod, 'items-total-payment');
  assert.equal(parseReceipt('LOJA TESTE\nREFEICAO 2,000 UN 49,95\nValor Total R$ 49,9\nCartao de Debito 49,9', CATEGORIES).amountCents, null);
});
