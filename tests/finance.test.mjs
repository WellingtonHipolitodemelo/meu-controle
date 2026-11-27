import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, inputDateToISO, monthOffset, totals, transactionsForMonth, decodeTransactions, validateDraft } from '../src/finance.mjs';

const income = { id: '1', type: 'income', description: 'Salário', amountCents: 300000, category: 'Salário', date: '2026-11-05', createdAt: 1 };
const expense = { id: '2', type: 'expense', description: 'Mercado', amountCents: 45050, category: 'Alimentação', date: '2026-11-10', createdAt: 2 };

test('converte valores em centavos sem arredondamento de ponto flutuante', () => {
  assert.equal(parseAmount('0,29'), 29);
  assert.equal(parseAmount('1250.5'), 125050);
  assert.equal(parseAmount(' 1234,56 '), 123456);
  for (const value of ['', '0', '-1', '1,234', '1.234,56', '1e3', 'Infinity', '1000000000']) assert.equal(parseAmount(value), null);
});

test('valida datas reais, ano bissexto e formato brasileiro', () => {
  assert.equal(inputDateToISO('29/02/2024'), '2024-02-29');
  for (const value of ['29/02/2026', '31/04/2026', '23/13/2026', '2026-11-23', '01/01/0000']) assert.equal(inputDateToISO(value), null);
});

test('navega entre meses atravessando a mudança de ano', () => {
  assert.equal(monthOffset('2026-12', 1), '2027-01');
  assert.equal(monthOffset('2026-01', -1), '2025-12');
});

test('calcula saldo mensal e recalcula depois de editar e excluir', () => {
  const items = [income, expense, { ...expense, id: '3', date: '2026-12-10' }];
  const selected = transactionsForMonth(items, '2026-11');
  assert.deepEqual(selected.map(item => item.id), ['2', '1']);
  assert.deepEqual(totals(selected), { income: 300000, expense: 45050, balance: 254950 });
  assert.equal(totals([income, { ...expense, amountCents: 50000 }]).balance, 250000);
  assert.equal(totals([income]).balance, 300000);
  assert.deepEqual(totals([]), { income: 0, expense: 0, balance: 0 });
  assert.equal(totals([expense]).balance, -45050);
});

test('recupera os registros salvos e rejeita dados corrompidos sem apagá-los', () => {
  assert.deepEqual(decodeTransactions(JSON.stringify([income, expense])), [income, expense]);
  assert.deepEqual(decodeTransactions(null), []);
  for (const raw of ['{', '{}', '[null]', JSON.stringify([income, income]), JSON.stringify([{ ...expense, amountCents: -1 }])]) assert.throws(() => decodeTransactions(raw));
});

test('exige descrição, valor, categoria e data antes de salvar', () => {
  const draft = { type: 'expense', description: 'Ônibus', amount: '5,50', category: 'Transporte', date: '23/11/2026' };
  assert.equal(validateDraft(draft), null);
  for (const patch of [{ description: '  ' }, { amount: '0' }, { category: 'Inválida' }, { date: '31/11/2026' }, { type: 'other' }]) assert.ok(validateDraft({ ...draft, ...patch }));
});
