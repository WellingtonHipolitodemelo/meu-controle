import { displayDate, inputDateToISO, localToday } from './finance.mjs';
import { reconcileReceiptTotal } from './receipt-total.mjs';

const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const MONEY = /(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}(?!\d)/g;

export function receiptMoney(value) {
  const text = value.trim();
  const decimal = text.includes(',') ? text.replaceAll('.', '').replace(',', '.') : text;
  if (!/^\d+\.\d{2}$/.test(decimal)) return null;
  const [whole, fraction] = decimal.split('.');
  const cents = Number(whole) * 100 + Number(fraction);
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 99999999999 ? cents : null;
}

function amountFromLine(line) {
  const values = [...line.matchAll(MONEY)].map(match => receiptMoney(match[0])).filter(value => value !== null);
  return values.at(-1) ?? null;
}

function amountEvidence(lines, index) {
  const line = lines[index] ?? '';
  const complete = amountFromLine(line);
  if (complete !== null) return { value: complete, joined: false };
  const partial = line.match(/(\d+(?:\.\d{3})*[,\.]\d)\s*[|=!:>\]]*\s*$/);
  const digit = (lines[index + 1] ?? '').match(/^\s*[|=!:>\[]*\s*(\d)\s*[|=!:>\]]*\s*$/);
  if (partial && digit) return { value: receiptMoney(partial[1] + digit[1]), joined: true };
  return { value: null, joined: false };
}

function foundAmounts(lines) {
  const values = new Map(); let inTaxes = false;
  for (const line of lines) {
    const label = normalize(line);
    if (/TRIBUTO|IMPOST|INFORMAC.*COMPLEMENTAR/.test(label)) inTaxes = true;
    if (/\bTOTAL\b|FORMA.*PAG|VALOR.*PAG|\bDEBITO\b|\bCREDITO\b/.test(label) && !/TRIBUTO|IMPOST|ITENS/.test(label)) inTaxes = false;
    if (inTaxes || /CNPJ|CPF|INSCR|ICMS|COFINS|IBPT|IBRT|\bFED\b|\bEST\b|\bMUN\b|\bPIS\b|TROCO|DESCONTO|DATA|EMISS|\d{2}[\/-]\d{2}[\/-]\d{4}/.test(label)) continue;
    for (const match of line.matchAll(MONEY)) {
      if (/^\s*%/.test(line.slice(match.index + match[0].length))) continue;
      const amountCents = receiptMoney(match[0]);
      if (amountCents !== null && !values.has(amountCents)) values.set(amountCents, { amountCents, label: line.slice(0, 100) });
    }
  }
  return [...values.values()].slice(0, 8);
}

export function parseReceipt(text, categories, today = localToday()) {
  const lines = String(text ?? '').slice(0, 30000).split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const warnings = [], candidates = [];
  const excluded = /TRIBUTO|IMPOST|ICMS|COFINS|\bPIS\b|TROCO|DESCONTO|ACRESCIMO|\bQTD\b|QTDE|QUANTIDADE|TOTAL\s+(?:DE\s+)?ITENS/;
  lines.forEach((line, index) => {
    const label = normalize(line);
    if (excluded.test(label)) return;
    let priority = /(?:TOTAL|VALOR)\s+A\s+PAGAR/.test(label) ? 100
      : /VALOR\s+TOTAL|TOTAL\s+(?:DA\s+)?(?:NOTA|COMPRA)|TOTAL\s+LIQUIDO/.test(label) ? 90
      : /(?:^|\s)TOTAL(?:\s|:|$)/.test(label) ? 80 : 0;
    if (/PRODUTOS|MERCADORIAS|SUBTOTAL|SUB-TOTAL/.test(label)) priority = 20;
    if (!priority) return;
    let evidence = amountEvidence(lines, index);
    if (evidence.value === null) {
      const following = lines[index + 1];
      if (following && /^(?:R\$\s*)?[\d., |]+$/.test(following)) evidence = amountEvidence(lines, index + 1);
    }
    if (evidence.value !== null) candidates.push({ value: evidence.value, joined: evidence.joined, priority, label: line, index });
  });
  candidates.sort((a, b) => b.priority - a.priority || b.index - a.index);
  let amountCents = candidates[0]?.value ?? null;
  let totalMethod = amountCents !== null ? 'labeled-total' : null;
  const reconciled = reconcileReceiptTotal(lines);
  if (amountCents === null && reconciled) {
    amountCents = reconciled.amountCents;
    totalMethod = reconciled.method;
    warnings.push(reconciled.evidence);
  }
  const payments = lines.filter(line => /DEBITO|CREDITO|\bPIX\b/.test(normalize(line)) && !/ICMS|APROVEITAMENTO|TRIBUTO/.test(normalize(line))).map(line => {
    const full = amountFromLine(line);
    const partial = line.match(/(\d+)[,.](\d)\s*[|=!:>]*\s*$/);
    return full ? { full } : partial ? { tenths: Number(partial[1]) * 10 + Number(partial[2]) } : null;
  }).filter(Boolean);
  if (amountCents !== null && payments.length === 1 && (payments[0].full ? payments[0].full !== amountCents : payments[0].tenths !== Math.floor(amountCents / 10))) {
    warnings.push('O total reconhecido não confere com o pagamento no cartão ou Pix. Confira os valores da foto antes de escolher.');
    amountCents = null; totalMethod = null;
  }
  if (amountCents === null) warnings.push('Não consegui identificar o total com segurança. Informe o valor antes de salvar.');
  else if (candidates[0]?.priority <= 20) warnings.push('Foi encontrado apenas o subtotal. Confira descontos e o valor final.');
  if (amountCents !== null && candidates[0]?.joined) warnings.push('Os centavos estavam separados em outra linha. Confira o total reconstruído com a foto.');
  if (candidates.length > 1 && candidates[0].priority === candidates[1].priority && candidates[0].value !== candidates[1].value) warnings.push('O cupom tem mais de um total possível. Confira o valor sugerido.');

  let date = null;
  const eligibleDates = lines.filter(line => !/VALIDADE|VENCIMENTO/.test(normalize(line)));
  const dateCandidates = [];
  for (let index = 0; index < eligibleDates.length; index++) {
    const line = eligibleDates[index], label = normalize(line);
    const preceding = normalize(eligibleDates.slice(Math.max(0, index - 2), index).join(' '));
    for (const match of line.matchAll(/\b(\d{2})[\/-](\d{2})[\/-](20\d{2})\b/g)) {
      const value = inputDateToISO(`${match[1]}/${match[2]}/${match[3]}`);
      if (!value) continue;
      const weight = (/EMISS|EMITID|DATA.*(?:COMPRA|VENDA)/.test(label) ? 100 : /\bDATA\b/.test(label) ? 35 : 10)
        + (/SERIE|N[UÚ][MS]ERO/.test(preceding) ? 60 : 0)
        - (/PROTOCOLO|AUTORIZACAO/.test(label + ' ' + preceding) ? 80 : 0);
      dateCandidates.push({ value, weight, index });
    }
  }
  dateCandidates.sort((a, b) => b.weight - a.weight || b.index - a.index);
  date = dateCandidates[0]?.value ?? null;
  if (new Set(dateCandidates.map(item => item.value)).size > 1) warnings.push('O cupom contém mais de uma data. Foi priorizada a emissão ou a data junto ao número da nota; confira na foto.');
  if (!date) { date = today; warnings.push('A data não foi reconhecida; foi usada a data de hoje.'); }

  const businessId = lines.findIndex(line => /CNPJ|INSCRICAO\s+ESTADUAL/.test(normalize(line)));
  const header = businessId >= 0 ? lines.slice(0, businessId) : lines.slice(0, 12);
  const namedMerchant = lines.slice(0, 12).find(line => /^(?:RAZAO SOCIAL|NOME FANTASIA|ESTABELECIMENTO)\s*[:\-]\s*\S/.test(normalize(line)));
  const merchantLine = namedMerchant ?? header.find(line => {
    const normalized = normalize(line);
    return /[A-Z]{3}/.test(normalized) && !/CNPJ|CPF|INSCR|IE:|DOCUMENTO|DANFE|NFC[ -]?E|CONSUMIDOR|CUPOM|FISCAL|ELETRONIC|CHAVE|CONSULTA|AUTORIZ|EMISSAO|ENDERECO|APROVEITAMENTO|CREDITO|TRIBUT|PAGAMENTO|TOTAL|^RUA\b|^AV[. ]|CEP|^DATA\b/.test(normalized)
      && !(line.match(MONEY)?.length) && !/^\d/.test(line);
  });
  // MONEY é global: o lastIndex não deve interferir em futuras análises.
  MONEY.lastIndex = 0;
  const merchant = merchantLine?.replace(/^(?:RAZ[ÃA]O SOCIAL|NOME FANTASIA|ESTABELECIMENTO)\s*[:\-]?\s*/i, '').slice(0, 80) || 'Compra por cupom';
  if (!merchantLine) warnings.push('O estabelecimento não foi reconhecido. Você pode editar a descrição.');
  const source = normalize(lines.join(' '));
  const categoryRules = [
    [/FARMAC|DROGARIA|MEDICAMENT|HOSPITAL|CLINICA/, 'Saúde'],
    [/POSTO|COMBUSTIV|GASOLINA|ETANOL|DIESEL|ESTACIONAMENTO|TRANSPORTE/, 'Transporte'],
    [/SUPERMERC|MERCADO|PADARIA|RESTAURANTE|LANCHONETE|ALIMENT|ACOUGUE|HORTIFRUT|CAFE|REFE[IL1S][CS]/, 'Alimentação'],
    [/ESCOLA|LIVRARIA|CURSO|EDUCAC/, 'Educação'],
    [/CINEMA|TEATRO|PARQUE|LAZER/, 'Lazer'],
  ];
  const suggestion = categoryRules.find(([pattern]) => pattern.test(source))?.[1];
  const category = categories.includes(suggestion) ? suggestion : categories.includes('Outros') ? 'Outros' : categories[0];
  const cnpj = lines.join(' ').match(/CNPJ\s*:?\s*(\d{2}[. ]?\d{3}[. ]?\d{3}[\/ ]?\d{4}[- ]?\d{2})/i)?.[1]?.replace(/\D/g, '') ?? '';
  const identityBase = `${cnpj || normalize(merchant).replace(/[^A-Z0-9]/g, '')}|${date}`;
  const key = amountCents ? `${identityBase}|${amountCents}` : '';
  return { merchant, date, amountCents, category, warnings, fingerprint: key, identityBase, amountOptions: foundAmounts(lines), totalMethod,
    draft: { type: 'expense', description: merchant, amount: amountCents ? (amountCents / 100).toFixed(2).replace('.', ',') : '', category, date: displayDate(date), source: '' },
  };
}

export function selectReceiptAmount(parsed, amountCents) {
  if (!parsed.amountOptions.some(option => option.amountCents === amountCents)) throw new Error('Selecione um valor encontrado na foto.');
  return { ...parsed, amountCents, totalMethod: 'user-selection', fingerprint: `${parsed.identityBase}|${amountCents}`, draft: { ...parsed.draft, amount: (amountCents / 100).toFixed(2).replace('.', ',') },
    warnings: [...parsed.warnings.filter(message => !message.startsWith('Não consegui identificar o total')), 'Valor selecionado por você entre os números reconhecidos. Confira se corresponde ao total da compra.'] };
}

export function receiptDuplicate(transactions, fingerprint, ignoreId = null) {
  return !!fingerprint && transactions.some(item => item.id !== ignoreId && item.receiptFingerprint === fingerprint);
}
