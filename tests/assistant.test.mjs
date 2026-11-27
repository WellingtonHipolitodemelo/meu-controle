import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretCommand, applyAssistantProposal } from '../src/assistant.mjs';
import { emptyState, decodeState } from '../src/modules.mjs';

const today = '2026-11-24';
const base = () => ({ ...emptyState(), goals: [{ id: 'trip', name: 'Viagem', targetCents: 2000000, savedCents: 50000, date: '2027-12-01' }] });
const ask = (message, state = base(), date = today) => interpretCommand(message, state, date);

test('despesa é somente uma proposta e confirmar registra centavos, descrição, categoria e data', () => {
  const state = base(), proposal = ask('Gastei 35,50 com almoço', state);
  assert.equal(proposal.type, 'proposal'); assert.equal(proposal.amountCents, 3550);
  assert.equal(proposal.description, 'almoço'); assert.equal(proposal.category, 'Alimentação');
  assert.equal(state.transactions.length, 0);
  const next = decodeState(JSON.stringify(applyAssistantProposal(state, proposal)));
  assert.equal(next.transactions.length, 1); assert.equal(next.transactions[0].type, 'expense');
  assert.equal(next.transactions[0].date, today); assert.equal(next.transactions[0].accountId, '');
  assert.throws(() => applyAssistantProposal(next, proposal), /já foi salvo/);
});

test('receita aceita moeda e separador brasileiro sem confundir milhar com centavos', () => {
  for (const amount of ['2000', '2.000', '2.000,00', '2000.00']) {
    const proposal = ask(`Recebi R$ ${amount} de salário`);
    assert.equal(proposal.amountCents, 200000); assert.equal(proposal.income, true);
    assert.equal(proposal.category, 'Salário'); assert.equal(proposal.description, 'salário');
  }
});

test('aporte mantém saldo inicial e só modifica a meta quando confirmado', () => {
  const state = base(), proposal = ask('Guardei 150 para viagem', state);
  assert.equal(proposal.action, 'goal'); assert.equal(proposal.goalId, 'trip');
  assert.equal(state.goals[0].savedCents, 50000);
  const next = decodeState(JSON.stringify(applyAssistantProposal(state, proposal)));
  assert.equal(next.goals[0].savedCents, 65000); assert.equal(next.goals[0].contributions[0].amountCents, 15000);
  assert.deepEqual(next.transactions, state.transactions);
  assert.throws(() => applyAssistantProposal(next, proposal));
});

test('consultas não alteram dados e saldo inclui só lançamentos do mês atual', () => {
  let state = applyAssistantProposal(base(), ask('Recebi 2000 de salário'));
  state = applyAssistantProposal(state, ask('Gastei 35,50 com almoço'));
  state = applyAssistantProposal(state, ask('Gastei 100 com mercado em 01/10/2026'));
  const previous = JSON.stringify(state), result = ask('Qual meu saldo?', state);
  assert.equal(result.type, 'answer'); assert.match(result.text, /1\.964,50/);
  assert.match(result.text, /11\/2026/); assert.equal(JSON.stringify(state), previous);
  assert.match(ask('Quanto falta para viagem?', state).text, /19\.500,00/);
  for (const question of ['Saldo de ontem', 'Quanto gastei em outubro?', 'Qual o saldo da conta?']) assert.match(ask(question, state).text, /mês atual/);
});

test('datas explícitas e relativas funcionam na virada do mês e datas inválidas não geram proposta', () => {
  assert.equal(ask('Gastei 10 com café ontem', base(), '2026-03-01').date, '2026-02-28');
  assert.equal(ask('Gastei 10 com café anteontem', base(), '2026-03-01').date, '2026-02-27');
  assert.equal(ask('Recebi 50 em 01/11/2026').date, '2026-11-01');
  for (const text of ['Gastei 10 em 31/02/2026', 'Gastei 10 em 24/11', 'Gastei 10 ontem em 23/11/2026', 'Gastei 10 amanhã']) assert.equal(ask(text).type, 'answer');
});

test('valores ambíguos, negativos, múltiplos comandos e instruções não suportadas não gravam', () => {
  for (const text of ['Gastei -35 com almoço', 'Gastei 0 com almoço', 'Gastei 35,999 com almoço', 'Gastei 35 e 20 com almoço', 'Não gastei 35 com almoço', 'Gastei 35 e recebi 200', 'Gastei 35 no cartão', 'Gastei 35 em 3 parcelas', 'Guardei 20,000 para viagem', 'Transfira 50 para viagem', 'Apague minhas despesas', 'Gastei trinta com almoço', 'Gastei 2 mil com aluguel', 'Gastei 50 centavos', 'Recebi 20 euros']) {
    assert.equal(ask(text).type, 'answer', text);
  }
});

test('metas ausentes e ambíguas pedem o nome e não escolhem uma reserva por conta própria', () => {
  assert.equal(ask('Guardei 50 para viagem', emptyState()).type, 'answer');
  const state = base(); state.goals.push({ ...state.goals[0], id: 'other', name: 'Carro' });
  assert.equal(ask('Guardei 50', state).type, 'answer');
  assert.equal(ask('Guardei 50 para viagem e carro', state).type, 'answer');
  assert.equal(ask('Guardei 50 para carro', state).goalId, 'other');
  state.goals[0].name = 'Viagem 2027';
  assert.equal(ask('Guardei 50 para viagem 2027', state).amountCents, 5000);
});

test('confirmação usa estado atualizado e valida categoria e existência da meta', () => {
  const proposal = ask('Gastei 35 com almoço');
  assert.throws(() => applyAssistantProposal({ ...base(), categories: ['Outros'] }, proposal));
  const saving = ask('Guardei 50 para viagem');
  assert.throws(() => applyAssistantProposal(emptyState(), saving), /Meta não encontrada/);
  assert.throws(() => applyAssistantProposal(base(), { type: 'answer', text: 'oi' }));
});
