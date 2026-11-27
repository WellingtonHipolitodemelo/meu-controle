import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeState, emptyState, applyRecurring, recurrenceDate, renameCategory, removalError, payDebt, removeTransaction, postShopping, accountBalance, payCard, unpaidCardItems, reportForMonth, reportCSV, hoursForCost, goalMonths } from '../src/modules.mjs';
import { makeForm } from '../src/forms.mjs';

const tx = { id: 'old-1', type: 'expense', description: 'Mercado antigo', amountCents: 45050, category: 'Alimentação', date: '2026-11-23', createdAt: 1 };
const rule = { id: 'rule-1', type: 'expense', description: 'Aluguel', amountCents: 100000, category: 'Moradia', startDate: '2026-01-31', active: true, createdAt: 2 };
const roundTrip = state => decodeState(JSON.stringify(state));

test('migra v1 sem alterar ou descartar transações e v2 tem precedência', () => {
  const legacy = JSON.stringify([tx]);
  const next = decodeState(null, legacy);
  assert.deepEqual(next.transactions, [tx]);
  assert.equal(legacy, JSON.stringify([tx]));
  assert.deepEqual(decodeState(JSON.stringify(next), 'invalid').transactions, [tx]);
  assert.throws(() => decodeState('{', legacy));
  assert.throws(() => decodeState(null, '{'));
});

test('recorrência mensal adapta dia 31 e não antecipa nem duplica registros', () => {
  assert.equal(recurrenceDate('2024-01-31', '2024-02'), '2024-02-29');
  const state = { ...emptyState(), recurring: [rule] };
  const next = applyRecurring(state, '2026-03-15');
  assert.deepEqual(next.transactions.map(item => item.date), ['2026-01-31', '2026-02-28']);
  assert.equal(applyRecurring(next, '2026-03-15'), next);
  const deleted = removeTransaction(next, next.transactions[0].id);
  assert.equal(applyRecurring(deleted, '2026-03-15').transactions.length, 1);
  assert.equal(applyRecurring({ ...state, recurring: [{ ...rule, active: false }] }, '2026-03-15').transactions.length, 0);
  roundTrip(next);
});

test('renomeia categoria no histórico e recorrências e bloqueia duplicadas', () => {
  const state = { ...emptyState([tx]), recurring: [rule] };
  const renamed = renameCategory(state, 'Alimentação', 'Mercado');
  assert.equal(renamed.transactions[0].category, 'Mercado');
  assert.ok(removalError(renamed, 'categories', 'Mercado'));
  assert.throws(() => renameCategory(renamed, null, 'mercado'));
  assert.equal(renameCategory(state, 'Moradia', 'Casa').recurring[0].category, 'Casa');
  roundTrip(renamed);
});

test('pagamento de dívida gera despesa uma vez e exclusão desfaz saldo pago', () => {
  const state = { ...emptyState(), accounts: [{ id: 'a', name: 'Conta', initialCents: 100000 }], debts: [{ id: 'd', name: 'Curso', totalCents: 50000, paidCents: 10000, date: '2026-12-01' }] };
  const next = payDebt(state, 'd', 20000, 'a', '2026-11-23');
  assert.equal(next.debts[0].paidCents, 30000);
  assert.equal(next.transactions[0].amountCents, 20000);
  assert.equal(accountBalance(next, state.accounts[0]), 80000);
  assert.throws(() => payDebt(next, 'd', 20001));
  assert.equal(removeTransaction(next, next.transactions[0].id).debts[0].paidCents, 10000);
  roundTrip(next);
});

test('compras só lançam itens marcados ainda não registrados', () => {
  const state = { ...emptyState(), shopping: [{ id: 'list', name: 'Mercado', items: [{ id: 'i', name: 'Arroz', quantity: 2, unitCents: 2599, checked: true }, { id: 'j', name: 'Café', quantity: 1, unitCents: 1500, checked: false }] }] };
  const next = postShopping(state, 'list', '2026-11-23');
  assert.equal(next.transactions[0].amountCents, 5198);
  assert.throws(() => postShopping(next, 'list'));
  const undone = removeTransaction(next, next.transactions[0].id);
  assert.equal(postShopping(undone, 'list', '2026-11-23').transactions.length, 1);
  roundTrip(next);
});

test('baixa de cartão libera limite e debita conta sem duplicar despesa', () => {
  const state = { ...emptyState([{ ...tx, accountId: '', cardId: 'c' }]), accounts: [{ id: 'a', name: 'Banco', initialCents: 100000 }], cards: [{ id: 'c', name: 'Principal', limitCents: 200000, dueDay: 10 }] };
  const next = payCard(state, 'c', '2026-11', 'a', '2026-11-23');
  assert.equal(unpaidCardItems(next, 'c').length, 0);
  assert.equal(accountBalance(next, next.accounts[0]), 54950);
  assert.equal(reportForMonth(next, '2026-11').expense, 45050);
  assert.equal(next.transactions.length, 1);
  assert.throws(() => payCard(next, 'c', '2026-11', 'a'));
  assert.throws(() => removeTransaction(next, tx.id));
  assert.ok(removalError(next, 'accounts', 'a'));
  assert.ok(removalError(next, 'cards', 'c'));
  roundTrip(next);
});

test('relatórios somam categorias, usam seis meses e escapam fórmulas no CSV', () => {
  const state = emptyState([{ ...tx, description: '=1+1' }, { ...tx, id: 'income', type: 'income', amountCents: 100000 }]);
  const report = reportForMonth(state, '2026-11');
  assert.equal(report.balance, 54950);
  assert.deepEqual(report.byCategory, [{ name: 'Alimentação', value: 45050 }]);
  assert.equal(report.trend.length, 6);
  assert.ok(reportCSV(state, '2026-11').includes("'=1+1"));
});

test('simulação de meta e custo em horas tratam renda zerada e meta concluída', () => {
  assert.equal(hoursForCost(10000, 200000, 200), 10);
  assert.equal(hoursForCost(10000, 0, 200), null);
  assert.equal(goalMonths(100000, 20000, 20000), 4);
  assert.equal(goalMonths(100000, 120000, 20000), 0);
  assert.equal(goalMonths(100000, 0, 0), null);
});

test('formulários criam todos os registros e rejeitam entrada inválida', () => {
  const cases = [
    ['goals', { name: 'Viagem', target: '1000', saved: '0', date: '26/11/2026' }],
    ['investments', { name: 'Reserva', type: 'Renda fixa', invested: '1000', current: '1020' }],
    ['accounts', { name: 'Carteira', initial: '0' }],
    ['cards', { name: 'Principal', limit: '2000', dueDay: '10' }],
    ['debts', { name: 'Curso', total: '500', paid: '0', date: '26/11/2026' }],
    ['shopping', { name: 'Mercado', note: 'Compra semanal' }],
    ['profile', { name: 'Wellington', email: '', income: '3000', hours: '220' }],
  ];
  let state = emptyState();
  for (const [kind, draft] of cases) { const spec = makeForm(kind, state); state = spec.submit(state, draft); roundTrip(state); }
  assert.equal(state.profile.incomeCents, 300000);
  assert.throws(() => makeForm('cards', state).submit(state, { name: 'Erro', limit: '100', dueDay: '32' }));
  assert.throws(() => makeForm('goals', state).submit(state, { name: ' ', target: '1', saved: '0', date: '26/11/2026' }));
  const category = makeForm('categories', state).submit(state, { name: 'Pets' });
  const spec = makeForm('transaction', category);
  const next = spec.submit(category, { type: 'expense', description: 'Ração', amount: '25,50', category: 'Pets', date: '23/11/2026', source: '' });
  assert.equal(next.transactions[0].category, 'Pets'); roundTrip(next);
});

test('estado corrompido é rejeitado sem aceitar coleção incompleta', () => {
  for (const patch of [{ goals: null }, { categories: [] }, { accounts: [{ id: 'a', name: 'Conta', initialCents: -1 }] }, { transactions: [{ ...tx, accountId: 'missing' }] }]) assert.throws(() => roundTrip({ ...emptyState(), ...patch }));
});
