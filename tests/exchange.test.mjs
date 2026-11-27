import test from 'node:test';
import assert from 'node:assert/strict';
import { convertDollars, EXCHANGE_URL, fetchDollar, parseQuote } from '../src/exchange.mjs';
const quote = { base: 'USD', quote: 'BRL', rate: 5.9063, date: '2026-11-25' };
test('consulta USD/BRL e preserva a data publicada pela fonte', async () => {
  const result = await fetchDollar(async (url, options) => {
    assert.equal(url, EXCHANGE_URL); assert.ok(options.signal);
    return { ok: true, json: async () => quote };
  });
  assert.equal(result.rate, quote.rate); assert.equal(result.date, quote.date); assert.ok(result.fetchedAt > 0);
  assert.equal(convertDollars(10000, result.rate), 59063);
});
test('moeda errada, data inexistente, taxa nula e infinita não viram cotação', () => {
  for (const changes of [{ base: 'EUR' }, { quote: 'USD' }, { date: '2026-02-30' }, { rate: 0 }, { rate: Infinity }, { rate: '5.1' }]) assert.throws(() => parseQuote({ ...quote, ...changes }));
  assert.equal(convertDollars(-1, quote.rate), null);
  assert.equal(convertDollars(1, NaN), null);
});
test('falhas HTTP e de conexão não fabricam taxa', async () => {
  await assert.rejects(fetchDollar(async () => ({ ok: false })), /indisponível/);
  await assert.rejects(fetchDollar(async () => { throw new Error('offline'); }), /offline/);
  await assert.rejects(fetchDollar(async () => { throw new TypeError('Failed to fetch'); }), /Verifique sua conexão/);
});
test('consulta demorada é cancelada', async () => {
  await assert.rejects(fetchDollar((url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error(), { name: 'AbortError' })))) , 5), /demorou/);
});
