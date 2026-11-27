import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../src/finance.mjs';
import { parseReceipt, selectReceiptAmount } from '../src/receipt.mjs';
import vm from 'node:vm';
import { RECEIPT_SCORING_JS } from '../src/ocr/scoring.mjs';
const scoreReceiptText = vm.runInNewContext(`(${RECEIPT_SCORING_JS})`);

// Reprodução anonimizada do texto do erro enviado pelo usuário, não um cupom fiscal real.
const noisy = `CNPJ: 00.000.000/0000-00 E=
Inscrição Estadual; 000000000000 >
DANFE NEC Documento Auxiliar de Nota Fiscal Eletronica
AE
— para Consumidor Final o
NFC-e não permite aproveitamento de credito de ICS =
UR 1CODIDESC IQTDUNIVL UN R$1CUL TR R$)XIUL Trek
Rg = E >,
901 3 REFEICRO 1,000 UN x 37,52 31,5 E
— CA o RS SALA OC Er a co To MERCER ER, Go].
Valor aproximado dos tributos deste cupom (conforme Lei
Fed. 12.741/2012) R$ 11,80 A
: INFORMACOES COMPLEMENTARES =
Tributos: R$ 11.80 (31,45%) - Fed: 5.00 (13,45%);/ Est: FC
6.75 (16,00%) / Mun: 0.00 (0,00%) - Fonte IBRT =
). Itens E:
FR ==
|. Total o =
lor To IS Po
or Tete! R$
ORHA PAGAMENTO VALOR PAG E
Perteo de Debito 3.5 Ee
co Mumero: 198 Serie: 101 =
ES MA, 17/11/2026 13:17:28 =`;

test('não usa o aviso NFC-e ou linhas dos itens como nome da loja', () => {
  const result = parseReceipt(noisy, CATEGORIES, '2026-11-24');
  assert.equal(result.merchant, 'Compra por cupom');
  assert.ok(result.warnings.some(message => message.includes('estabelecimento')));
  assert.equal(result.date, '2026-11-17');
  assert.equal(result.category, 'Alimentação');
  assert.equal(parseReceipt(noisy.replace('REFEICRO', 'REFESCAO'), CATEGORIES).category, 'Alimentação');
});

test('não inventa total incompleto nem escolhe impostos; permite selecionar o valor do texto', () => {
  const result = parseReceipt(noisy, CATEGORIES);
  assert.equal(result.amountCents, null);
  assert.deepEqual(result.amountOptions.map(option => option.amountCents), [3752]);
  const chosen = selectReceiptAmount(result, 3752);
  assert.equal(chosen.draft.amount, '37,52');
  assert.equal(chosen.amountCents, 3752);
  assert.ok(chosen.warnings.some(message => message.includes('Valor selecionado')));
  assert.throws(() => selectReceiptAmount(result, 1180));
});

test('aceita nome explicitamente identificado depois do CNPJ', () => {
  assert.equal(parseReceipt('CNPJ: 00.000.000/0000-00\nNome Fantasia: Restaurante Teste\nTOTAL 37,52', CATEGORIES).merchant, 'Restaurante Teste');
});

test('prefere uma nova leitura com total legível a uma leitura confiante sem total', () => {
  const good = 'RESTAURANTE TESTE\nDATA:17/11/2026\nVALOR TOTAL R$ 37,52\nTRIBUTOS R$ 11,80';
  assert.equal(scoreReceiptText(noisy, 80).hasTotal, false);
  assert.equal(scoreReceiptText(good, 50).hasTotal, true);
  assert.ok(scoreReceiptText(good, 50).score > scoreReceiptText(noisy, 80).score);
  assert.equal(scoreReceiptText('TOTAL APROXIMADO DE TRIBUTOS R$ 11,80', 90).hasTotal, false);
  assert.equal(scoreReceiptText('SUB-TOTAL 50,00\nTOTAL PRODUTOS 50,00', 90).hasTotal, false);
});
