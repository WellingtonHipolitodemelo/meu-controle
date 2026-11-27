// Código estático para o WebView. Nunca serialize funções com toString(): Hermes
// pode retornar somente um marcador de bytecode, sem o código JavaScript.
export const RECEIPT_SCORING_JS = String.raw`function gradeText(text, confidence) {
  const lines = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/\r?\n/);
  const money = /\d+[,.]\d{2}(?!\d)/;
  const excludes = /TRIBUTO|IMPOST|ICMS|COFINS|\bPIS\b|TROCO|DESCONTO|ITENS|QUANTIDADE|QTDE|PRODUTOS|MERCADORIAS|SUB[ -]?TOTAL/;
  const hasTotal = lines.some((line, index) => !excludes.test(line) && /\bTOTAL\b|\bVALOR\s+A\s+PAGAR/.test(line) && (money.test(line) || /^\s*(?:R\$\s*)?[\d.,]+\s*$/.test(lines[index + 1] || '') && money.test(lines[index + 1])));
  const hasDate = /\b\d{2}[\/-]\d{2}[\/-]20\d{2}\b/.test(text);
  const hasItemMath = /\d+(?:[,.]\d{1,3})?\s*(?:UND|UN|KG|LT|L|PC|CX)\s*(?:[X×]\s*)?\d+[,.]\d{2}/.test(lines.join(' '));
  const hasPayment = /DEBITO|PIX|CARTAO\s+DE\s+CREDITO/.test(lines.join(' '));
  return { hasTotal: hasTotal, score: (hasTotal ? 200 : 0) + (hasDate ? 20 : 0) + (hasItemMath && hasPayment ? 35 : 0) + Math.min(80, Math.max(0, Number(confidence) || 0)) + Math.min(20, lines.filter(line => /[A-Z]{4}/.test(line)).length) };
}`;
