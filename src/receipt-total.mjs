const normalized = line => line.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const amountPattern = /(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}(?!\d)/g;
function cents(text) {
  const decimal = text.includes(',') ? text.replaceAll('.', '').replace(',', '.') : text;
  const [whole, fraction] = decimal.split('.');
  const value = Number(whole) * 100 + Number(fraction);
  return Number.isSafeInteger(value) && value > 0 && value <= 99999999999 ? value : null;
}
function evidence(line) {
  const values = [...line.matchAll(amountPattern)];
  if (values.length) return { full: cents(values.at(-1)[0]) };
  const partial = line.match(/(?:^|[^\d.,])(\d+)[,.](\d)\s*[|=!:>\]]*\s*$/);
  return partial ? { tenths: Number(partial[1]) * 10 + Number(partial[2]) } : null;
}
function nearby(lines, index) {
  const found = evidence(lines[index]);
  if (found) return found;
  // Alguns leitores separam as colunas, colocando o valor antes ou depois do rótulo.
  for (const offset of [1, -1, 2]) {
    const line = lines[index + offset] ?? '';
    if (/^(?:R\$\s*)?[\d., |]+$/.test(line)) {
      const value = evidence(line);
      if (value) return value;
    }
  }
  return null;
}
const compatible = (value, reading) => reading.full !== undefined ? value === reading.full : Math.floor(value / 10) === reading.tenths;

export function reconcileReceiptTotal(lines) {
  const text = lines.map(normalized).join('\n');
  const totals = [], payments = [], itemTotals = [];
  const changes = /\bDESCONT|ACRESC|COUVERT|GORJETA|TAXA\s+(?:DE\s+)?SERV|CANCELAD|ESTORNO/.test(text);
  const hasCash = /DINHEIRO|ESPECIE|VALE\s+(?:ALIMENT|REFEIC)|VOUCHER/.test(text);
  let declaredCount = null;
  lines.forEach((line, index) => {
    const label = normalized(line);
    const nonSale = /TRIBUTO|IMPOST|ICMS|COFINS|\bPIS\b|TROCO|APROVEITAMENTO/.test(label);
    const quantity = /(?:\bQTD\b|QTDE|QUANTIDADE|(?:^|\s)TD[.]?)|TOTAL\s+(?:DE\s+)?ITENS/.test(label);
    if (!nonSale && !quantity && /\bTOTAL\b|VALOR\s+A\s+PAGAR/.test(label) && !/PRODUTOS|MERCADORIAS|SUB[ -]?TOTAL/.test(label)) {
      const value = nearby(lines, index); if (value) totals.push(value);
    }
    if (!nonSale && /DEBITO|CREDITO|\bPIX\b/.test(label)) {
      const value = nearby(lines, index); if (value) payments.push(value);
    }
    if (/ITENS/.test(label) && /QTD|QTDE|QUANTIDADE|(?:^|\s)TD[.]?/.test(label)) {
      const count = line.match(/ITENS\s*[:=]?\s*(\d+)\s*$/i) ?? (lines[index + 1] ?? '').match(/^\s*(\d+)\s*$/);
      if (count) declaredCount = Number(count[1]);
    }
    if (nonSale) return;
    const product = line.match(/(\d+(?:[,.]\d{1,3})?)\s*(?:UND|UN|KG|LT|L|PC|CX)\s*(?:[xX×]\s*)?((?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2})(?!\d)/i);
    if (!product) return;
    const quantityValue = Number(product[1].replace(',', '.'));
    const unit = cents(product[2]);
    if (!unit || quantityValue <= 0 || quantityValue > 10000) return;
    const value = Math.round(quantityValue * unit);
    if (!Number.isSafeInteger(value) || value <= 0 || value > 99999999999) return;
    // Se o total da linha também foi reconhecido, deve concordar com quantidade × preço.
    const tail = line.slice(product.index + product[0].length);
    const lineTotal = [...tail.matchAll(amountPattern)].at(-1);
    if (lineTotal && cents(lineTotal[0]) !== value) return;
    itemTotals.push(value);
  });

  const completeTotals = totals.filter(value => value.full).map(value => value.full);
  const completePayments = payments.filter(value => value.full).map(value => value.full);
  if (!changes && !hasCash && payments.length === 1 && completePayments.length === 1 && totals.length > 0 && totals.every(value => compatible(completePayments[0], value))) {
    return { amountCents: completePayments[0], method: 'payment-and-total', evidence: 'Valor do pagamento confirmado com o campo de total do cupom.' };
  }
  if (changes || hasCash || completeTotals.length || !itemTotals.length || !totals.length || payments.length !== 1) return null;
  if (declaredCount !== null && declaredCount !== itemTotals.length) return null;
  const sum = itemTotals.reduce((total, value) => total + value, 0);
  if (!Number.isSafeInteger(sum) || sum <= 0 || sum > 99999999999) return null;
  // Não escolhe um preço isolado: exige soma dos itens + total parcial + pagamento.
  if (!totals.every(value => compatible(sum, value)) || !payments.every(value => compatible(sum, value))) return null;
  return { amountCents: sum, method: 'items-total-payment', evidence: 'Total preenchido pela soma dos itens, conferida com o total parcial e o pagamento. Confira eventuais descontos na revisão.' };
}
