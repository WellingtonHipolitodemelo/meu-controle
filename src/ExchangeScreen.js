import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchDollar, parseQuote, convertDollars, QUOTE_CACHE_KEY } from './exchange.mjs';
import { displayDate, formatMoney, parseAmount } from './finance.mjs';
import { Amount, Button, Card, Field, Muted, Title, s } from './ui';

export default function ExchangeScreen() {
  const [quote, setQuote] = useState(null), [busy, setBusy] = useState(true), [error, setError] = useState('');
  const [cached, setCached] = useState(false), [amount, setAmount] = useState('1,00');
  const alive = useRef(true), pending = useRef(false);
  async function refresh() {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const next = await fetchDollar();
      if (alive.current) { setQuote(next); setCached(false); }
      await AsyncStorage.setItem(QUOTE_CACHE_KEY, JSON.stringify(next)).catch(() => {});
    } catch (problem) {
      if (alive.current) { setError(problem.message || 'Confira sua internet e tente novamente.'); setCached(true); }
    } finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  useEffect(() => {
    alive.current = true;
    (async () => {
      try { const raw = await AsyncStorage.getItem(QUOTE_CACHE_KEY); if (raw && alive.current) { setQuote(parseQuote(JSON.parse(raw))); setCached(true); } } catch {}
      if (alive.current) refresh();
    })();
    return () => { alive.current = false; };
  }, []);
  const cents = parseAmount(amount), converted = quote && cents ? convertDollars(cents, quote.rate) : null;
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    <Title subtitle="Consulte a taxa de referência do dólar em reais.">Cotação do dólar</Title>
    <Card><Muted>1 dólar americano (USD)</Muted><Amount large>{quote ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4 }).format(quote.rate) : '—'}</Amount>
      <Muted>{quote ? `Data de referência: ${displayDate(quote.date)}` : 'Aguardando a primeira consulta.'}</Muted>
      {cached && quote && <Muted>Última consulta salva. Sem confirmação de atualização agora.</Muted>}
      <Muted>Fonte: Frankfurter · USD/BRL</Muted></Card>
    {!!error && <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>}
    <Button label={busy ? 'Consultando…' : 'Atualizar cotação'} disabled={busy} onPress={refresh} icon="refresh-outline" />
    <Field label="Valor em dólares (USD)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} maxLength={14} />
    <Card><Muted>Equivalente em reais</Muted><Amount>{converted === null ? '—' : formatMoney(converted)}</Amount>{!cents && <Muted>Informe um valor positivo com até duas casas decimais.</Muted>}</Card>
    <Muted>Taxa de referência, sem IOF, tarifas ou margem de câmbio. Pode corresponder ao último dia publicado pela fonte. A conversão é uma simulação e não gera lançamentos.</Muted>
  </ScrollView>;
}
