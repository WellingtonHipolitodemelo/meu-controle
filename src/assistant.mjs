import { displayDate, formatMoney, inputDateToISO, isValidDate, localToday, parseAmount, totals, transactionsForMonth, validateDraft } from './finance.mjs';
import { saveGoalContribution, uid } from './modules.mjs';

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const help = 'Posso registrar gastos, receitas e valores nas metas, ou consultar seu saldo do mês. Experimente: “Gastei 35,50 com almoço”, “Recebi 2000 de salário”, “Guardei 150 para viagem” ou “Qual meu saldo?”. Use números para os valores e envie um pedido por vez.';
const answer = text => ({ type: 'answer', text });

function goalMatches(state, text) {
  const content = normalize(text);
  const all = state.goals.filter(goal => content.includes(normalize(goal.name)));
  return all.filter(goal => !all.some(other => other.id !== goal.id && normalize(other.name).length > normalize(goal.name).length && normalize(other.name).includes(normalize(goal.name))));
}

export function interpretCommand(message, state, today = localToday()) {
  const raw = String(message).trim(), text = normalize(raw);
  if (!raw || raw.length > 300) return answer('Escreva um pedido de até 300 caracteres.');
  if (/\b(ajuda|oi|ola|bom dia|boa tarde|boa noite)\b/.test(text) && !/\d/.test(text)) return answer(help);
  if (/\b(nao|cancele|cancelar|exclua|apague|edite|corrija)\b/.test(text)) return answer('Nenhum valor foi gravado. Para editar ou excluir registros, use o Histórico ou o histórico de aportes da meta.');
  if (/\b(quanto|qual|mostre|consultar|saldo|faltam?|falta)\b/.test(text)) {
    if (/\b(meta|viagem|falta|faltam)\b/.test(text) && !/\bsaldo\b/.test(text)) {
      const matches = goalMatches(state, raw);
      if (matches.length !== 1) return answer(state.goals.length ? 'Informe o nome completo da meta que deseja consultar.' : 'Você ainda não tem metas. Cadastre uma em Planejamento.');
      const goal = matches[0];
      return answer(`${goal.name}: você guardou ${formatMoney(goal.savedCents)} de ${formatMoney(goal.targetCents)}. ${goal.savedCents >= goal.targetCents ? 'Meta alcançada!' : `Faltam ${formatMoney(goal.targetCents - goal.savedCents)}.`}`);
    }
    if (/\b(saldo|gastei|gastos|despesas|recebi|receitas)\b/.test(text)) {
      if (/\b(ontem|semana|ano|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|passado|anterior|hoje|conta|banco)\b/.test(text) || /\d/.test(text)) return answer('Esta consulta mostra o saldo do mês atual, somando receitas e despesas cadastradas. Para outros períodos ou contas, use Relatórios ou Contas.');
      const summary = totals(transactionsForMonth(state.transactions, today.slice(0, 7)));
      return answer(`Resumo de ${today.slice(5, 7)}/${today.slice(0, 4)}: receitas ${formatMoney(summary.income)}, despesas ${formatMoney(summary.expense)} e saldo ${formatMoney(summary.balance)}. Esse é o saldo dos lançamentos do mês, sem carregar meses anteriores.`);
    }
    return answer(help);
  }
  const generic = /\b(adicione|adicionar|registre|registrar|anote|anotar|lance|lancar)\b/.test(text);
  const income = /\b(recebi|ganhei|receita)\b/.test(text);
  const saving = /\b(guardei|guardar|reservei|poupei|aporte)\b/.test(text) || (generic && (/\bmeta\b/.test(text) || (/\bpara\b/.test(text) && goalMatches(state, raw).length > 0)));
  const expense = /\b(gastei|paguei|comprei|despesa|gasto)\b/.test(text) || (generic && !income && !saving);
  if ([expense, income, saving].filter(Boolean).length !== 1 || /\b(e depois|tambem|mais|menos|parcelas|vezes|dividido|amanha|semana|mes passado|cartao|conta|banco)\b/.test(text)) return answer(help + ' Para escolher conta, cartão ou parcelamento, use o cadastro manual.');

  const dates = raw.match(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g) ?? [];
  if (dates.length > 1 || (dates.length && /\b(ontem|hoje|anteontem)\b/.test(text))) return answer('Informe apenas uma data: hoje, ontem ou DD/MM/AAAA.');
  let date = today;
  if (dates.length) date = inputDateToISO(dates[0]);
  else if (/\b(ontem|anteontem)\b/.test(text)) {
    const relative = new Date(`${today}T12:00:00`); relative.setDate(relative.getDate() - (/\banteontem\b/.test(text) ? 2 : 1));
    date = `${relative.getFullYear()}-${String(relative.getMonth() + 1).padStart(2, '0')}-${String(relative.getDate()).padStart(2, '0')}`;
  }
  if (!date || !isValidDate(date)) return answer('Não reconheci uma data válida. Use DD/MM/AAAA, por exemplo 24/11/2026.');
  if (/\b\d{1,2}\/\d{1,2}\b/.test(raw.replace(dates[0] ?? '\0', ''))) return answer('Inclua o ano na data: DD/MM/AAAA.');
  let withoutDate = raw.replace(dates[0] ?? '\0', '');
  // Números no nome de uma meta não são interpretados como outro valor monetário.
  const matches = saving ? goalMatches(state, raw) : [];
  if (saving && matches.length === 1) withoutDate = withoutDate.replace(new RegExp(matches[0].name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '');
  const amounts = withoutDate.match(/-?\d[\d.,]*/g) ?? [];
  if (amounts.length !== 1) return answer('Informe um único valor em números. Exemplo: “Gastei 35,50 com almoço”. Para vinte mil reais, use 20000 ou 20.000,00.');
  const token = amounts[0].replace(/[.,]$/, '');
  const monetary = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(token) ? token.replaceAll('.', '') : token;
  const amountCents = parseAmount(monetary);
  if (/\b(mil|milhao|milhoes|centavos|dolares|dolar|euros|euro)\b/.test(text) || /[€£]/.test(raw)) return answer('Informe o valor completo em reais usando números. Exemplo: 2000 para dois mil reais ou 35,50 para trinta e cinco reais e cinquenta centavos.');
  if (!amountCents || /\d\s*%/.test(raw)) return answer('Use um valor maior que zero, com até duas casas decimais. Exemplo: 35,50.');
  const id = uid();
  if (saving) {
    if (!state.goals.length) return answer('Cadastre uma meta em Planejamento antes de guardar valores pelo assistente.');
    if (matches.length !== 1) return answer('Informe o nome completo de uma única meta. Suas metas: ' + state.goals.map(goal => goal.name).join(', ') + '.');
    return { type: 'proposal', action: 'goal', id, goalId: matches[0].id, goalName: matches[0].name, amountCents, date, text: `Guardar ${formatMoney(amountCents)} para ${matches[0].name}, em ${displayDate(date)}. O aporte será somado à reserva, sem movimentar contas.` };
  }
  let description = raw.replace(dates[0] ?? '\0', '').replace(amounts[0], '').replace(/R\$/gi, '').replace(/\b(reais|real|hoje|ontem|anteontem|gastei|paguei|comprei|recebi|ganhei|registrar|registre|adicione|adicionar|anote|anotar|lance|lançar|despesa|gasto|receita)\b/gi, '').replace(/^\s*(com|em|de|no|na|a|ao|à|para)\s+/i, '').replace(/\s+/g, ' ').trim().replace(/[.,!?]+$/, '').trim();
  description = description || (income ? 'Receita pelo assistente' : 'Despesa pelo assistente');
  if (description.length > 80) return answer('Use uma descrição de até 80 caracteres.');
  let category = 'Outros';
  const content = normalize(description);
  const rules = [['Alimentação', /almoco|jantar|lanche|mercado|padaria|restaurante|comida|cafe/], ['Transporte', /uber|onibus|taxi|gasolina|combustivel|metro/], ['Moradia', /aluguel|energia|agua|luz|internet/], ['Saúde', /farmacia|remedio|medico|consulta/], ['Educação', /curso|escola|livro|faculdade/], ['Lazer', /cinema|passeio|jogo/], ['Salário', /salario/]];
  category = state.categories.find(name => normalize(name) === content) ?? rules.find(([name, expression]) => state.categories.includes(name) && expression.test(content))?.[0] ?? (state.categories.includes('Outros') ? 'Outros' : state.categories[0]);
  return { type: 'proposal', action: 'transaction', id, income, amountCents, description, category, date, text: `${income ? 'Receita' : 'Despesa'} de ${formatMoney(amountCents)}: ${description}. Categoria: ${category}. Data: ${displayDate(date)}. Sem conta ou cartão vinculado.` };
}

export function applyAssistantProposal(state, proposal) {
  if (proposal?.type !== 'proposal') throw new Error('Envie um novo pedido antes de confirmar.');
  if (proposal.action === 'goal') {
    if (state.goals.some(goal => (goal.contributions ?? []).some(entry => entry.id === proposal.id))) throw new Error('Este pedido já foi salvo.');
    return saveGoalContribution(state, proposal.goalId, { id: proposal.id, amountCents: proposal.amountCents, date: proposal.date, note: 'Guardado pelo assistente' });
  }
  if (proposal.action !== 'transaction' || state.transactions.some(item => item.id === proposal.id)) throw new Error('Este pedido já foi salvo ou é inválido.');
  const draft = { type: proposal.income ? 'income' : 'expense', description: proposal.description, amount: (proposal.amountCents / 100).toFixed(2), category: proposal.category, date: displayDate(proposal.date) };
  const invalid = validateDraft(draft, state.categories); if (invalid) throw new Error(invalid);
  return { ...state, transactions: [...state.transactions, { id: proposal.id, type: draft.type, description: draft.description, amountCents: proposal.amountCents, category: draft.category, date: proposal.date, accountId: '', cardId: '', createdAt: Date.now() }] };
}
