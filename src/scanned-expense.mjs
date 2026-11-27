import { makeForm } from './forms.mjs';
import { parseAmount } from './finance.mjs';

export function scannedExpenseForm(state, payload, uri) {
  const { parsed, reading } = payload;
  return makeForm('transaction', state, null, {
    receipt: { uri, text: String(reading?.text ?? ''), fingerprint: parsed.fingerprint, totalMethod: parsed.totalMethod },
    prefill: parsed.draft,
  });
}

export function addScannedExpense(state, payload, uri) {
  if (!payload.parsed?.amountCents || parseAmount(payload.parsed?.draft?.amount) !== payload.parsed.amountCents) {
    throw new Error('Confira o valor em Revisar despesa antes de salvar.');
  }
  const spec = scannedExpenseForm(state, payload, uri);
  // Reutiliza as validações do formulário, inclusive as regras de duplicidade.
  return spec.submit(state, spec.initial);
}
