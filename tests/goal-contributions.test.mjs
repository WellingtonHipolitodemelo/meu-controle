import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, decodeState, saveGoalContribution, removeGoalContribution } from '../src/modules.mjs';
import { makeForm } from '../src/forms.mjs';

const original = () => ({ ...emptyState(), goals: [{ id: 'trip', name: 'Viagem', targetCents: 2000000, savedCents: 50000, date: '2027-12-01' }] });
const entry = { id: 'deposit', amountCents: 25000, date: '2026-11-24', note: 'Reserva do mês' };
const roundTrip = state => decodeState(JSON.stringify(state));

test('meta existente preserva saldo e soma aportes em centavos sem movimentar contas', () => {
  const base = original();
  let next = saveGoalContribution(base, 'trip', entry);
  next = saveGoalContribution(next, 'trip', { ...entry, id: 'another', amountCents: 1234 });
  assert.equal(roundTrip(next).goals[0].savedCents, 76234);
  assert.equal(base.goals[0].savedCents, 50000);
  assert.equal(base.goals[0].contributions, undefined);
  assert.deepEqual(next.transactions, base.transactions);
  assert.deepEqual(next.accounts, base.accounts);
});

test('editar e excluir aporte atualizam apenas sua diferença; reenvio não duplica', () => {
  const first = saveGoalContribution(original(), 'trip', entry);
  assert.deepEqual(saveGoalContribution(first, 'trip', entry), first);
  const edited = saveGoalContribution(first, 'trip', { ...entry, amountCents: 10000 });
  assert.equal(edited.goals[0].savedCents, 60000);
  const removed = roundTrip(removeGoalContribution(edited, 'trip', entry.id));
  assert.equal(removed.goals[0].savedCents, 50000);
  assert.equal(removed.goals[0].contributions.length, 0);
  assert.equal(removeGoalContribution(removed, 'trip', entry.id), removed);
});

test('editar meta preserva histórico e incorpora aportes gravados desde a abertura', () => {
  const state = saveGoalContribution(original(), 'trip', entry);
  const form = makeForm('goals', state, state.goals[0]);
  assert.equal(form.initial.saved, '500,00');
  const recent = saveGoalContribution(state, 'trip', { ...entry, id: 'recent', amountCents: 5000 });
  const next = roundTrip(form.submit(recent, { ...form.initial, name: 'Viagem 2027', saved: '600,00' }));
  assert.equal(next.goals[0].savedCents, 90000);
  assert.equal(next.goals[0].contributions.length, 2);
});

test('formulário de aporte valida entrada e mantém o saldo ao rejeitar dados', () => {
  const state = original();
  const form = makeForm('goalContribution', state, null, { goalId: 'trip' });
  for (const amount of ['0', '-2', '20,000', '1,234', 'abc']) assert.throws(() => form.submit(state, { amount, date: '24/11/2026', note: '' }));
  assert.throws(() => form.submit(state, { amount: '25', date: '31/02/2026', note: '' }));
  assert.throws(() => form.submit(state, { amount: '25', date: '24/11/2026', note: 'a'.repeat(161) }));
  const next = roundTrip(form.submit(state, { amount: '250,25', date: '24/11/2026', note: '  Extra  ' }));
  assert.equal(next.goals[0].savedCents, 75025);
  assert.equal(next.goals[0].contributions[0].note, 'Extra');
  assert.equal(state.goals[0].savedCents, 50000);
});

test('bloqueia aporte inválido, meta ausente, estouro e histórico corrompido', () => {
  const state = original();
  for (const amountCents of [0, -1, 0.5, NaN, 99999999999]) assert.throws(() => saveGoalContribution(state, 'trip', { ...entry, amountCents }));
  assert.throws(() => saveGoalContribution(state, 'missing', entry));
  const good = saveGoalContribution(state, 'trip', entry);
  for (const contributions of [null, [entry, entry], [{ ...entry, date: 'bad' }], [{ ...entry, amountCents: 999999 }]]) assert.throws(() => roundTrip({ ...good, goals: [{ ...good.goals[0], contributions }] }));
});

test('permite concluir e ultrapassar a meta e corrige aporte pelo formulário', () => {
  const first = saveGoalContribution(original(), 'trip', { ...entry, amountCents: 2000000 });
  const form = makeForm('goalContribution', first, first.goals[0].contributions[0], { goalId: 'trip' });
  const next = roundTrip(form.submit(first, { ...form.initial, amount: '19500' }));
  assert.equal(next.goals[0].savedCents, next.goals[0].targetCents);
  const removed = removeGoalContribution(first, 'trip', entry.id);
  assert.throws(() => form.submit(removed, form.initial));
});
