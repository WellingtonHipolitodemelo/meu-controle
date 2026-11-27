import { displayDate, inputDateToISO, localToday, parseAmount, validateDraft } from './finance.mjs';
import { applyRecurring, payCard, payDebt, renameCategory, saveGoalContribution, uid } from './modules.mjs';
import { receiptDuplicate } from './receipt.mjs';

export const moneyInput = cents => ((cents ?? 0) / 100).toFixed(2).replace('.', ',');
const textField = (key, label, extra = {}) => ({ key, label, ...extra });
const moneyField = (key, label) => textField(key, label, { kind: 'money', placeholder: '0,00', maxLength: 15 });
const dateField = (key, label = 'Data (DD/MM/AAAA)') => textField(key, label, { placeholder: 'DD/MM/AAAA', maxLength: 10 });
const nameField = textField('name', 'Nome');
const requireName = draft => { if (!draft.name?.trim() || draft.name.trim().length > 80) throw new Error('Informe um nome de até 80 caracteres.'); return draft.name.trim(); };
export function cents(value, zero = false) { if (zero && /^0+(?:[,.]0{1,2})?$/.test(value.trim())) return 0; const amount = parseAmount(value); if (amount === null) throw new Error('Informe valores válidos, sem separadores de milhar e com até duas casas decimais.'); return amount; }
const dateValue = value => { const date = inputDateToISO(value); if (!date) throw new Error('Informe uma data válida no formato DD/MM/AAAA.'); return date; };
const positiveNumber = value => { if (!/^\d+(?:[,.]\d{1,2})?$/.test(value)) throw new Error('Informe um número positivo válido.'); const n = Number(value.replace(',', '.')); if (n <= 0 || n > 1000000) throw new Error('Informe um número positivo válido.'); return n; };
function upsert(state, key, item) { return { ...state, [key]: state[key].some(old => old.id === item.id) ? state[key].map(old => old.id === item.id ? item : old) : [...state[key], item] }; }
const accountOptions = state => [{ value: '', label: 'Sem conta vinculada' }, ...state.accounts.map(item => ({ value: item.id, label: item.name }))];

export function makeForm(kind, state, item = null, context = {}) {
  const id = item?.id ?? uid();
  const today = displayDate(localToday());
  let fields = [], initial = {}, title = '', description = '', saveLabel = 'Salvar', submit;
  if (kind === 'transaction' || kind === 'recurring') {
    const recurring = kind === 'recurring';
    title = recurring ? (item ? 'Editar recorrência' : 'Nova recorrência') : (item ? 'Editar lançamento' : 'Novo registro');
    description = recurring ? 'Repetição mensal. As ocorrências vencidas são lançadas ao abrir o app. Não realiza pagamentos bancários.' : 'Valores em reais. Use vírgula ou ponto para os centavos.';
    fields = [
      { key: 'type', label: 'Tipo', kind: 'choice', options: [{ value: 'expense', label: 'Despesa' }, { value: 'income', label: 'Receita' }] },
      textField('description', 'Descrição'), moneyField('amount', 'Valor (R$)'),
      { key: 'category', label: 'Categoria', kind: 'choice', options: state.categories.map(name => ({ value: name, label: name })) },
      dateField('date', recurring ? 'Primeira ocorrência (DD/MM/AAAA)' : undefined),
      { key: 'source', label: 'Conta ou cartão', kind: 'choice', options: draft => [{ value: '', label: 'Sem vínculo' }, ...state.accounts.map(account => ({ value: `account:${account.id}`, label: account.name })), ...(draft.type === 'expense' ? state.cards.map(card => ({ value: `card:${card.id}`, label: `Cartão ${card.name}` })) : [])] },
    ];
    initial = { type: item?.type ?? 'expense', description: item?.description ?? '', amount: item ? moneyInput(item.amountCents) : '', category: item?.category ?? state.categories[0], date: item ? displayDate(recurring ? item.startDate : item.date) : today, source: item?.accountId ? `account:${item.accountId}` : item?.cardId ? `card:${item.cardId}` : '' };
    if (context.receipt && !recurring) {
      fields = fields.filter(field => field.key !== 'type');
      title = 'Revisar despesa do cupom';
      description = 'Confira o total, a data e o estabelecimento com a foto. A despesa só será registrada ao tocar em Salvar despesa.';
      initial = { ...initial, ...context.prefill, type: 'expense', duplicateReceipt: 'no' };
      saveLabel = 'Salvar despesa';
      if (receiptDuplicate(state.transactions, context.receipt.fingerprint)) {
        description += ' Já existe um cupom semelhante (mesmo estabelecimento, data e total).';
        fields.push({ key: 'duplicateReceipt', label: 'Este é outro gasto, diferente do já salvo?', kind: 'choice', options: [{ value: 'no', label: 'Não, vou conferir' }, { value: 'yes', label: 'Sim, registrar outro' }] });
      }
    }
    submit = (data, draft) => {
      const invalid = validateDraft(draft, data.categories); if (invalid) throw new Error(invalid);
      if (context.receipt && receiptDuplicate(data.transactions, context.receipt.fingerprint) && draft.duplicateReceipt !== 'yes') throw new Error('Este cupom parece já ter sido registrado. Confira o histórico ou confirme que é outro gasto.');
      if (item?.paidPaymentId || item?.debtId || item?.shoppingId) throw new Error('Este registro foi gerado por outro módulo. Exclua o lançamento para desfazer a operação, quando permitido.');
      const isCard = draft.source.startsWith('card:');
      if (isCard && draft.type !== 'expense') throw new Error('Receitas devem ser vinculadas a uma conta, não a um cartão.');
      const record = { ...item, ...(context.receipt ? { receiptUri: context.receipt.uri, receiptText: context.receipt.text.slice(0, 12000), receiptFingerprint: context.receipt.fingerprint, receiptSource: 'photo-ocr', receiptTotalMethod: context.prefill?.amount && cents(context.prefill.amount) !== cents(draft.amount) ? 'user-edited' : context.receipt.totalMethod ?? 'manual-review' } : {}), id, type: draft.type, description: draft.description.trim(), amountCents: cents(draft.amount), category: draft.category, date: dateValue(draft.date), accountId: draft.source.startsWith('account:') ? draft.source.slice(8) : '', cardId: isCard ? draft.source.slice(5) : '', createdAt: item?.createdAt ?? Date.now() };
      if (recurring) {
        if (item && record.date !== item.startDate && data.recurringPosted.some(value => value.startsWith(`${id}:`))) throw new Error('Uma recorrência já iniciada mantém a data original. Pause-a e crie outra para mudar o dia.');
        return applyRecurring(upsert(data, 'recurring', { ...record, startDate: record.date, active: item?.active ?? true }));
      }
      return upsert(data, 'transactions', record);
    };
  } else if (kind === 'categories') {
    title = item ? 'Renomear categoria' : 'Nova categoria'; fields = [textField('name', 'Nome da categoria', { maxLength: 40 })]; initial = { name: item ?? '' };
    submit = (data, draft) => renameCategory(data, item, draft.name);
  } else if (kind === 'goals') {
    title = item ? 'Editar meta' : 'Nova meta'; description = 'Informe o saldo inicial da reserva. Novos valores são registrados em Adicionar valor. Os aportes são somados ao saldo inicial e não movimentam contas.';
    fields = [nameField, moneyField('target', 'Valor da meta (R$)'), moneyField('saved', 'Saldo inicial guardado (R$)'), dateField('date', 'Prazo (DD/MM/AAAA)')];
    const contributed = (item?.contributions ?? []).reduce((sum, entry) => sum + entry.amountCents, 0);
    initial = { name: item?.name ?? '', target: item ? moneyInput(item.targetCents) : '', saved: moneyInput((item?.savedCents ?? 0) - contributed), date: item ? displayDate(item.date) : today };
    submit = (data, draft) => {
      const current = data.goals.find(goal => goal.id === id);
      if (item && !current) throw new Error('Meta não encontrada.');
      const savedCents = cents(draft.saved, true) + (current?.contributions ?? []).reduce((sum, entry) => sum + entry.amountCents, 0);
      if (!Number.isSafeInteger(savedCents) || savedCents > 99999999999) throw new Error('O valor acumulado ultrapassa o limite permitido.');
      return upsert(data, kind, { ...current, id, name: requireName(draft), targetCents: cents(draft.target), savedCents, date: dateValue(draft.date) });
    };
  } else if (kind === 'goalContribution') {
    const goal = state.goals.find(value => value.id === context.goalId);
    if (!goal) throw new Error('Meta não encontrada.');
    title = item ? 'Editar valor guardado' : `Guardar para: ${goal.name}`;
    description = 'Registre o dinheiro que você já separou para esta meta. O valor será somado à reserva, sem criar receita, despesa ou transferência bancária.';
    fields = [moneyField('amount', 'Valor guardado (R$)'), dateField('date'), textField('note', 'Observação (opcional)', { maxLength: 160 })];
    initial = { amount: item ? moneyInput(item.amountCents) : '', date: item ? displayDate(item.date) : today, note: item?.note ?? '' };
    saveLabel = item ? 'Salvar alteração' : 'Guardar valor';
    submit = (data, draft) => {
      if (item && !data.goals.find(value => value.id === goal.id)?.contributions?.some(value => value.id === id)) throw new Error('Este aporte não existe mais.');
      return saveGoalContribution(data, goal.id, { id, amountCents: cents(draft.amount), date: dateValue(draft.date), note: draft.note.trim() });
    };
  } else if (kind === 'investments') {
    title = item ? 'Editar ativo' : 'Novo investimento'; description = 'Valores informados por você, sem cotações automáticas. O cadastro não movimenta contas.';
    fields = [nameField, { key: 'type', label: 'Tipo de ativo', kind: 'choice', options: ['Renda fixa', 'Ações', 'Fundos', 'Outros'].map(value => ({ value, label: value })) }, moneyField('invested', 'Total aplicado (R$)'), moneyField('current', 'Valor atual (R$)')];
    initial = { name: item?.name ?? '', type: item?.type ?? 'Renda fixa', invested: item ? moneyInput(item.investedCents) : '', current: item ? moneyInput(item.currentCents) : '' };
    submit = (data, draft) => upsert(data, kind, { id, name: requireName(draft), type: draft.type, investedCents: cents(draft.invested), currentCents: cents(draft.current, true), updatedDate: localToday() });
  } else if (kind === 'accounts') {
    title = item ? 'Editar conta' : 'Nova conta'; description = 'Saldo atual = saldo inicial + movimentações vinculadas − pagamentos de fatura.';
    fields = [nameField, moneyField('initial', 'Saldo inicial (R$)')]; initial = { name: item?.name ?? '', initial: moneyInput(item?.initialCents) };
    submit = (data, draft) => upsert(data, kind, { id, name: requireName(draft), initialCents: cents(draft.initial, true) });
  } else if (kind === 'cards') {
    title = item ? 'Editar cartão' : 'Novo cartão'; description = 'Cadastre um apelido. Não informe número completo, senha ou código de segurança.';
    fields = [nameField, moneyField('limit', 'Limite (R$)'), textField('dueDay', 'Dia do vencimento (1 a 31)', { kind: 'number', maxLength: 2 })];
    initial = { name: item?.name ?? '', limit: item ? moneyInput(item.limitCents) : '', dueDay: String(item?.dueDay ?? 10) };
    submit = (data, draft) => { const dueDay = Number(draft.dueDay); if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) throw new Error('O vencimento deve ser um dia entre 1 e 31.'); return upsert(data, kind, { id, name: requireName(draft), limitCents: cents(draft.limit), dueDay }); };
  } else if (kind === 'debts') {
    title = item ? 'Editar dívida' : 'Nova dívida'; description = 'O valor já pago ao cadastrar é histórico e não cria despesas retroativas. Use Registrar pagamento para novos pagamentos.';
    fields = [nameField, moneyField('total', 'Valor total (R$)'), ...(!item ? [moneyField('paid', 'Já pago antes do cadastro (R$)')] : []), dateField('date', 'Vencimento (DD/MM/AAAA)')];
    initial = { name: item?.name ?? '', total: item ? moneyInput(item.totalCents) : '', paid: '0,00', date: item ? displayDate(item.date) : today };
    submit = (data, draft) => { const totalCents = cents(draft.total), paidCents = item?.paidCents ?? cents(draft.paid, true); if (paidCents > totalCents) throw new Error('O valor pago não pode superar o total da dívida.'); return upsert(data, kind, { id, name: requireName(draft), totalCents, paidCents, date: dateValue(draft.date) }); };
  } else if (kind === 'debtPayment') {
    title = `Pagar: ${item.name}`; description = 'Registra uma despesa e atualiza o saldo da dívida. Nenhum pagamento bancário é realizado.';
    fields = [moneyField('amount', 'Valor pago (R$)'), { key: 'accountId', label: 'Conta de origem', kind: 'choice', options: accountOptions(state) }, dateField('date')];
    initial = { amount: moneyInput(item.totalCents - item.paidCents), accountId: '', date: today };
    submit = (data, draft) => payDebt(data, item.id, cents(draft.amount), draft.accountId, dateValue(draft.date));
  } else if (kind === 'cardPayment') {
    title = `Baixar fatura: ${item.name}`; description = `Registra a baixa das compras de ${context.month}. O dinheiro sai da conta escolhida, sem duplicar despesas. Nenhum pagamento bancário é realizado.`;
    fields = [{ key: 'accountId', label: 'Conta de origem', kind: 'choice', options: state.accounts.map(account => ({ value: account.id, label: account.name })) }, dateField('date')];
    initial = { accountId: state.accounts[0]?.id ?? '', date: today };
    submit = (data, draft) => payCard(data, item.id, context.month, draft.accountId, dateValue(draft.date));
  } else if (kind === 'shopping') {
    title = item ? 'Editar lista' : 'Nova lista de compras'; fields = [nameField, textField('note', 'Observação ou referência do recibo', { maxLength: 300, multiline: true })]; initial = { name: item?.name ?? '', note: item?.note ?? '' };
    submit = (data, draft) => upsert(data, kind, { ...item, id, name: requireName(draft), note: draft.note.trim(), items: item?.items ?? [] });
  } else if (kind === 'shoppingItem') {
    title = item ? 'Editar item' : 'Adicionar item'; fields = [nameField, textField('quantity', 'Quantidade inteira', { kind: 'number', maxLength: 4 }), moneyField('unit', 'Preço unitário (R$)')]; initial = { name: item?.name ?? '', quantity: String(item?.quantity ?? 1), unit: moneyInput(item?.unitCents) };
    submit = (data, draft) => { const quantity = Number(draft.quantity); if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) throw new Error('Informe uma quantidade inteira de 1 a 9999.'); const product = { ...item, id, name: requireName(draft), quantity, unitCents: cents(draft.unit, true), checked: item?.checked ?? false }; if (item?.transactionId) throw new Error('Este item já foi registrado como despesa.'); return { ...data, shopping: data.shopping.map(list => list.id === context.listId ? { ...list, items: item ? list.items.map(old => old.id === id ? product : old) : [...list.items, product] } : list) }; };
  } else if (kind === 'profile') {
    title = 'Editar perfil'; description = 'Perfil local gratuito. E-mail é apenas informativo e não cria uma conta na internet.';
    fields = [nameField, textField('email', 'E-mail (opcional)', { kind: 'email', maxLength: 120 }), moneyField('income', 'Renda mensal líquida (R$)'), textField('hours', 'Horas de trabalho por mês', { kind: 'number', maxLength: 6 })];
    initial = { name: state.profile.name, email: state.profile.email, income: moneyInput(state.profile.incomeCents), hours: String(state.profile.workHours) };
    submit = (data, draft) => { if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) throw new Error('Informe um e-mail válido ou deixe em branco.'); return { ...data, profile: { name: requireName(draft), email: draft.email.trim(), incomeCents: cents(draft.income, true), workHours: positiveNumber(draft.hours) } }; };
  }
  if (!submit) throw new Error('Formulário não disponível.');
  return { title, description, fields, initial, submit, saveLabel, receiptUri: context.receipt?.uri };
}
