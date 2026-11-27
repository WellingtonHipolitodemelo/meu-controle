import { isValidDate } from './finance.mjs';

export const EXCHANGE_URL = 'https://api.frankfurter.dev/v2/rate/USD/BRL';
export const QUOTE_CACHE_KEY = '@meu-controle/usd-brl/v1';
export function parseQuote(data) {
  if (!data || data.base !== 'USD' || data.quote !== 'BRL' || !Number.isFinite(data.rate) || data.rate <= 0 || data.rate > 1000000 || !isValidDate(data.date)) throw new Error('A fonte retornou uma cotação inválida. Tente novamente mais tarde.');
  return { base: 'USD', quote: 'BRL', rate: data.rate, date: data.date };
}
export async function fetchDollar(fetcher = fetch, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(EXCHANGE_URL, { signal: controller.signal });
    if (!response.ok) throw new Error('A consulta da cotação está indisponível. Tente novamente.');
    return { ...parseQuote(await response.json()), fetchedAt: Date.now() };
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('A consulta demorou a responder. Confira sua conexão.');
    if (error instanceof TypeError) throw new Error('Não foi possível consultar a cotação. Verifique sua conexão.');
    throw error;
  } finally { clearTimeout(timer); }
}
export function convertDollars(amountCents, rate) {
  const result = Math.round(amountCents * rate);
  return Number.isSafeInteger(amountCents) && amountCents > 0 && Number.isFinite(rate) && rate > 0 && Number.isSafeInteger(result) ? result : null;
}
