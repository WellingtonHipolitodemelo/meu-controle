export const CATEGORIES = ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Educação', 'Lazer', 'Salário', 'Outros'];
export const STORAGE_KEY = '@meu-controle/transactions/v1';

export function parseAmount(value) {
  const text = String(value).trim();
  // Aceita 1234,56 ou 1234.56, sem separadores de milhar ambíguos.
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.replace(',', '.').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 99999999999 ? cents : null;
}

export function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1900 || year > 2100) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function inputDateToISO(value) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return null;
  const [day, month, year] = value.split('/');
  const iso = `${year}-${month}-${day}`;
  return isValidDate(iso) ? iso : null;
}

export function displayDate(value) {
  return value.split('-').reverse().join('/');
}

export function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function monthOffset(month, offset) {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(year, number - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMoney(cents) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

export function validateDraft(draft, categories = CATEGORIES) {
  if (!['income', 'expense'].includes(draft.type)) return 'Selecione receita ou despesa.';
  if (!draft.description.trim() || draft.description.trim().length > 80) return 'Informe uma descrição de até 80 caracteres.';
  if (parseAmount(draft.amount) === null) return 'Informe um valor maior que zero, com até duas casas decimais. Exemplo: 1250,50.';
  if (!categories.includes(draft.category)) return 'Selecione uma categoria.';
  if (!inputDateToISO(draft.date)) return 'Informe uma data válida no formato DD/MM/AAAA (1900 a 2100).';
  return null;
}

export function transactionsForMonth(items, month) {
  return items.filter(item => item.date.startsWith(`${month}-`)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export function totals(items) {
  const income = items.filter(item => item.type === 'income').reduce((sum, item) => sum + item.amountCents, 0);
  const expense = items.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.amountCents, 0);
  return { income, expense, balance: income - expense };
}

export function decodeTransactions(raw, categories = CATEGORIES) {
  if (raw === null) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('Formato de dados inválido.');
  const ids = new Set();
  for (const item of data) {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)
      || !['income', 'expense'].includes(item.type)
      || typeof item.description !== 'string' || !item.description.trim() || item.description.length > 80
      || !Number.isSafeInteger(item.amountCents) || item.amountCents <= 0 || item.amountCents > 99999999999
      || typeof item.date !== 'string' || !isValidDate(item.date)
      || !categories.includes(item.category) || !Number.isFinite(item.createdAt)) {
      throw new Error('Há um lançamento inválido nos dados salvos.');
    }
    ids.add(item.id);
  }
  return data;
}
