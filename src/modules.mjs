import { CATEGORIES, decodeTransactions, isValidDate, localToday, monthOffset, totals, transactionsForMonth } from './finance.mjs';

export const APP_STORAGE_KEY = '@meu-controle/app/v2';
export const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
export const emptyState = (transactions = []) => ({
  version: 2, categories: [...CATEGORIES], transactions,
  recurring: [], recurringPosted: [], goals: [], investments: [], shopping: [], debts: [], accounts: [], cards: [], cardPayments: [],
  profile: { name: 'Wellington', email: '', incomeCents: 0, workHours: 220 },
});

const validCents = value => Number.isSafeInteger(value) && value >= 0 && value <= 99999999999;
const named = value => value && typeof value.id === 'string' && value.id && typeof value.name === 'string' && value.name.trim() && value.name.length <= 80;

export function decodeState(raw, legacyRaw = null) {
  if (raw === null) return emptyState(decodeTransactions(legacyRaw));
  const state = JSON.parse(raw);
  if (!state || state.version !== 2 || !Array.isArray(state.categories) || !state.categories.length
    || state.categories.some(value => typeof value !== 'string' || !value.trim() || value.length > 40)
    || new Set(state.categories).size !== state.categories.length) throw new Error('Categorias inválidas.');
  decodeTransactions(JSON.stringify(state.transactions), state.categories);
  for (const key of ['recurring', 'goals', 'investments', 'shopping', 'debts', 'accounts', 'cards', 'cardPayments', 'recurringPosted']) {
    if (!Array.isArray(state[key])) throw new Error('Dados do módulo inválidos.');
    const ids = state[key].map(item => key === 'recurringPosted' ? item : item?.id);
    if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) throw new Error('Identificadores inválidos.');
  }
  for (const key of ['goals', 'investments', 'shopping', 'debts', 'accounts', 'cards']) if (state[key].some(item => !named(item))) throw new Error('Registro inválido.');
  for (const item of state.goals) {
    if (!validCents(item.targetCents) || item.targetCents === 0 || !validCents(item.savedCents) || !isValidDate(item.date)) throw new Error('Meta inválida.');
    if (item.contributions !== undefined) {
      if (!Array.isArray(item.contributions) || new Set(item.contributions.map(entry => entry?.id)).size !== item.contributions.length) throw new Error('Aportes inválidos.');
      for (const entry of item.contributions) if (!entry || typeof entry.id !== 'string' || !entry.id || !validCents(entry.amountCents) || !entry.amountCents || !isValidDate(entry.date) || typeof entry.note !== 'string' || entry.note.length > 160) throw new Error('Aporte inválido.');
      if (item.contributions.reduce((sum, entry) => sum + entry.amountCents, 0) > item.savedCents) throw new Error('Saldo da meta inválido.');
    }
  }
  for (const item of state.investments) if (!validCents(item.investedCents) || item.investedCents === 0 || !validCents(item.currentCents)) throw new Error('Investimento inválido.');
  for (const item of state.debts) if (!validCents(item.totalCents) || item.totalCents === 0 || !validCents(item.paidCents) || item.paidCents > item.totalCents || !isValidDate(item.date)) throw new Error('Dívida inválida.');
  for (const item of state.accounts) if (!validCents(item.initialCents)) throw new Error('Conta inválida.');
  for (const item of state.cards) if (!validCents(item.limitCents) || item.limitCents === 0 || !Number.isInteger(item.dueDay) || item.dueDay < 1 || item.dueDay > 31) throw new Error('Cartão inválido.');
  for (const item of state.recurring) {
    decodeTransactions(JSON.stringify([{ ...item, date: item.startDate }]), state.categories);
    if (typeof item.active !== 'boolean') throw new Error('Recorrência inválida.');
  }
  for (const list of state.shopping) {
    if (!Array.isArray(list.items) || new Set(list.items.map(item => item.id)).size !== list.items.length || (list.receiptUri && typeof list.receiptUri !== 'string')) throw new Error('Lista inválida.');
    for (const item of list.items) if (!named(item) || !validCents(item.unitCents) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 9999 || typeof item.checked !== 'boolean') throw new Error('Item inválido.');
  }
  for (const payment of state.cardPayments) if (!validCents(payment.amountCents) || payment.amountCents === 0 || !isValidDate(payment.date)) throw new Error('Pagamento inválido.');
  if (!state.profile || typeof state.profile.name !== 'string' || typeof state.profile.email !== 'string' || !validCents(state.profile.incomeCents) || !Number.isFinite(state.profile.workHours) || state.profile.workHours <= 0) throw new Error('Perfil inválido.');
  // Nenhum registro é descartado silenciosamente se um arquivo estiver inválido.
  for (const tx of [...state.transactions, ...state.recurring]) {
    if ((tx.accountId && !state.accounts.some(account => account.id === tx.accountId)) || (tx.cardId && !state.cards.some(card => card.id === tx.cardId)) || (tx.accountId && tx.cardId) || (tx.cardId && tx.type !== 'expense')) throw new Error('Vínculo financeiro inválido.');
  }
  return state;
}

export function recurrenceDate(startDate, month) {
  const [year, number] = month.split('-').map(Number);
  const day = Math.min(Number(startDate.slice(8)), new Date(year, number, 0).getDate());
  return `${month}-${String(day).padStart(2, '0')}`;
}

export function applyRecurring(state, today = localToday()) {
  const posted = new Set(state.recurringPosted);
  const generated = [];
  for (const rule of state.recurring.filter(item => item.active)) {
    for (let month = rule.startDate.slice(0, 7); month <= today.slice(0, 7); month = monthOffset(month, 1)) {
      const date = recurrenceDate(rule.startDate, month);
      const occurrence = `${rule.id}:${month}`;
      if (date < rule.startDate || date > today || posted.has(occurrence)) continue;
      posted.add(occurrence);
      generated.push({ id: `recurring:${occurrence}`, type: rule.type, description: rule.description, amountCents: rule.amountCents, category: rule.category, accountId: rule.accountId ?? '', cardId: rule.cardId ?? '', date, createdAt: Date.now(), recurringId: rule.id });
    }
  }
  if (!generated.length) return state;
  return { ...state, transactions: [...state.transactions, ...generated], recurringPosted: [...posted] };
}

export function reportForMonth(state, month) {
  const items = transactionsForMonth(state.transactions, month);
  const summary = totals(items);
  const byCategory = state.categories.map(name => ({ name, value: items.filter(item => item.type === 'expense' && item.category === name).reduce((sum, item) => sum + item.amountCents, 0) })).filter(item => item.value > 0).sort((a, b) => b.value - a.value);
  const trend = Array.from({ length: 6 }, (_, i) => { const key = monthOffset(month, i - 5); return { month: key, ...totals(transactionsForMonth(state.transactions, key)) }; });
  return { ...summary, byCategory, trend };
}

export function accountBalance(state, account) {
  return account.initialCents + state.transactions.filter(item => item.accountId === account.id).reduce((sum, item) => sum + (item.type === 'income' ? item.amountCents : -item.amountCents), 0)
    - state.cardPayments.filter(item => item.accountId === account.id).reduce((sum, item) => sum + item.amountCents, 0);
}

export function unpaidCardItems(state, cardId, month) {
  return state.transactions.filter(item => item.cardId === cardId && !item.paidPaymentId && (!month || item.date.startsWith(month)));
}

export function payCard(state, cardId, month, accountId, date = localToday()) {
  const charges = unpaidCardItems(state, cardId, month);
  if (!charges.length) throw new Error('Não há compras pendentes nesse mês.');
  if (!state.accounts.some(item => item.id === accountId)) throw new Error('Selecione uma conta para o pagamento.');
  const payment = { id: uid(), cardId, accountId, date, amountCents: charges.reduce((sum, item) => sum + item.amountCents, 0) };
  const ids = new Set(charges.map(item => item.id));
  return { ...state, cardPayments: [...state.cardPayments, payment], transactions: state.transactions.map(item => ids.has(item.id) ? { ...item, paidPaymentId: payment.id } : item) };
}

export function payDebt(state, id, amountCents, accountId = '', date = localToday()) {
  const debt = state.debts.find(item => item.id === id);
  if (!debt || !validCents(amountCents) || amountCents === 0 || amountCents > debt.totalCents - debt.paidCents) throw new Error('O pagamento deve ser positivo e não pode superar o saldo da dívida.');
  if (accountId && !state.accounts.some(item => item.id === accountId)) throw new Error('Conta inválida.');
  const transaction = { id: uid(), type: 'expense', description: `Dívida: ${debt.name}`.slice(0, 80), amountCents, category: state.categories.includes('Outros') ? 'Outros' : state.categories[0], date, accountId, createdAt: Date.now(), debtId: id };
  return { ...state, debts: state.debts.map(item => item.id === id ? { ...item, paidCents: item.paidCents + amountCents } : item), transactions: [...state.transactions, transaction] };
}

export function shoppingTotal(list, onlyUnposted = false) {
  return list.items.filter(item => !onlyUnposted || (item.checked && !item.transactionId)).reduce((sum, item) => sum + item.quantity * item.unitCents, 0);
}

export function postShopping(state, id, date = localToday()) {
  const list = state.shopping.find(item => item.id === id);
  if (!list) throw new Error('Lista não encontrada.');
  const amountCents = shoppingTotal(list, true);
  if (!validCents(amountCents) || amountCents === 0) throw new Error('Marque os itens comprados com valor maior que zero.');
  const tx = { id: uid(), type: 'expense', description: `Compras: ${list.name}`.slice(0, 80), amountCents, category: state.categories.includes('Alimentação') ? 'Alimentação' : state.categories[0], date, createdAt: Date.now(), shoppingId: id };
  return { ...state, transactions: [...state.transactions, tx], shopping: state.shopping.map(item => item.id === id ? { ...item, items: item.items.map(product => product.checked && !product.transactionId ? { ...product, transactionId: tx.id } : product) } : item) };
}

export function removeTransaction(state, id) {
  const tx = state.transactions.find(item => item.id === id);
  if (!tx) return state;
  if (tx.paidPaymentId) throw new Error('Uma compra com fatura paga não pode ser excluída.');
  return { ...state, transactions: state.transactions.filter(item => item.id !== id),
    debts: tx.debtId ? state.debts.map(item => item.id === tx.debtId ? { ...item, paidCents: Math.max(0, item.paidCents - tx.amountCents) } : item) : state.debts,
    shopping: state.shopping.map(list => ({ ...list, items: list.items.map(item => item.transactionId === id ? { ...item, transactionId: '' } : item) })),
  };
}

export function renameCategory(state, oldName, name) {
  name = name.trim();
  if (!name || name.length > 40 || state.categories.some(value => value !== oldName && value.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) throw new Error('Use um nome único de até 40 caracteres.');
  return { ...state, categories: oldName ? state.categories.map(value => value === oldName ? name : value) : [...state.categories, name], transactions: state.transactions.map(item => item.category === oldName ? { ...item, category: name } : item), recurring: state.recurring.map(item => item.category === oldName ? { ...item, category: name } : item) };
}

export function removalError(state, key, id) {
  if (key === 'categories' && (state.categories.length < 2 || [...state.transactions, ...state.recurring].some(item => item.category === id))) return 'Mantenha ao menos uma categoria e remova apenas categorias sem lançamentos ou recorrências.';
  if (key === 'accounts' && ([...state.transactions, ...state.recurring, ...state.cardPayments].some(item => item.accountId === id))) return 'Esta conta possui movimentações vinculadas. Edite o nome para manter o histórico.';
  if (key === 'cards' && ([...state.transactions, ...state.recurring, ...state.cardPayments].some(item => item.cardId === id))) return 'Este cartão possui movimentações vinculadas. Edite o nome para manter o histórico.';
  return null;
}

export function hoursForCost(costCents, incomeCents, monthlyHours) {
  if (!validCents(costCents) || !validCents(incomeCents) || incomeCents <= 0 || !Number.isFinite(monthlyHours) || monthlyHours <= 0) return null;
  return costCents * monthlyHours / incomeCents;
}

export function goalMonths(targetCents, savedCents, monthlyCents) {
  return monthlyCents > 0 ? Math.ceil(Math.max(0, targetCents - savedCents) / monthlyCents) : null;
}

export function saveGoalContribution(state, goalId, entry) {
  const goal = state.goals.find(item => item.id === goalId);
  if (!goal) throw new Error('Meta não encontrada.');
  if (!entry || typeof entry.id !== 'string' || !entry.id || !validCents(entry.amountCents) || !entry.amountCents || !isValidDate(entry.date) || typeof entry.note !== 'string' || entry.note.length > 160) throw new Error('Informe um valor positivo, uma data válida e uma observação de até 160 caracteres.');
  const previous = (goal.contributions ?? []).find(item => item.id === entry.id);
  const savedCents = goal.savedCents - (previous?.amountCents ?? 0) + entry.amountCents;
  if (!validCents(savedCents)) throw new Error('O valor acumulado ultrapassa o limite permitido.');
  const contributions = previous ? goal.contributions.map(item => item.id === entry.id ? { ...entry } : item) : [...(goal.contributions ?? []), { ...entry }];
  return { ...state, goals: state.goals.map(item => item.id === goalId ? { ...item, savedCents, contributions } : item) };
}

export function removeGoalContribution(state, goalId, entryId) {
  const goal = state.goals.find(item => item.id === goalId);
  if (!goal) throw new Error('Meta não encontrada.');
  const entry = (goal.contributions ?? []).find(item => item.id === entryId);
  if (!entry) return state;
  return { ...state, goals: state.goals.map(item => item.id === goalId ? { ...item, savedCents: item.savedCents - entry.amountCents, contributions: item.contributions.filter(value => value.id !== entryId) } : item) };
}

export function reportCSV(state, month) {
  // Impede que descrições sejam interpretadas como fórmulas ao abrir em planilha.
  const cell = value => `"${String(value).replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""')}"`;
  return '\uFEFF' + [['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor (R$)'], ...transactionsForMonth(state.transactions, month).map(item => [item.date, item.description, item.type === 'income' ? 'Receita' : 'Despesa', item.category, (item.amountCents / 100).toFixed(2).replace('.', ',')])].map(row => row.map(cell).join(';')).join('\r\n');
}
