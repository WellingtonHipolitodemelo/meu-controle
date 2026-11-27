import React, { useState } from 'react';
import appConfig from '../app.json';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { displayDate, formatMoney, localToday, monthOffset, parseAmount, totals, transactionsForMonth } from './finance.mjs';
import { accountBalance, goalMonths, hoursForCost, postShopping, reportForMonth, shoppingTotal, unpaidCardItems } from './modules.mjs';
import { Actions, Amount, Button, Card, Choice, Empty, Field, Icon, Label, Link, Muted, Progress, Row, Title, palette as p, s } from './ui';

export const MENU = [
  ['assistant', 'Registro por voz', 'Fale para registrar', 'mic-outline', p.accent],
  ['new', 'Novo Registro', 'Entradas e saídas', 'add-circle-outline', '#FF987D'],
  ['scan', 'Escanear cupom', 'Despesa pela foto', 'scan-outline', p.accent],
  ['history', 'Histórico', 'Todas as transações', 'time-outline', p.blue],
  ['recurring', 'Recorrentes', 'Transações mensais', 'repeat-outline', p.purple],
  ['goals', 'Planejamento', 'Metas e simulações', 'locate-outline', p.accent],
  ['investments', 'Investimentos', 'Controle de ativos', 'trending-up-outline', p.purple],
  ['exchange', 'Dólar', 'Cotação USD em reais', 'globe-outline', p.blue],
  ['shopping', 'Compras', 'Listas e recibos', 'cart-outline', p.accent],
  ['work', 'Tempo de trabalho', 'O custo em horas', 'alarm-outline', p.yellow],
  ['debts', 'Dívidas', 'Pagamentos e saldos', 'card-outline', p.red],
  ['reports', 'Relatórios', 'Análises do mês', 'bar-chart-outline', p.purple],
  ['subscription', 'Assinatura', 'Edição gratuita', 'diamond-outline', p.purple],
  ['profile', 'Minha conta', 'Perfil e acesso', 'person-outline', p.muted],
  ['categories', 'Categorias', 'Gerenciar categorias', 'pricetag-outline', p.accent],
  ['cards', 'Cartões', 'Compras e faturas', 'wallet-outline', p.blue],
  ['accounts', 'Contas', 'Gerenciar saldos', 'cash-outline', p.accent],
  ['about', 'Sobre', 'Informações do app', 'information-circle-outline', p.purple],
  ['logout', 'Sair', 'Encerrar sessão', 'log-out-outline', p.red],
];
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export function MonthPicker({ month, onChange }) {
  const [year, number] = month.split('-');
  return <Card style={{ paddingVertical: 2 }}><Row>
    <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" disabled={month === '1900-01'} onPress={() => onChange(monthOffset(month, -1))} style={{ padding: 12 }}><Icon name="chevron-back" size={20} /></Pressable>
    <Text style={{ color: p.text, fontWeight: '700' }}>{MONTHS[Number(number) - 1]} {year}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" disabled={month === '2100-12'} onPress={() => onChange(monthOffset(month, 1))} style={{ padding: 12 }}><Icon name="chevron-forward" size={20} /></Pressable>
  </Row></Card>;
}

export default function Screens({ screen, data, month, setMonth, busy, form, commit, remove, navigate, logout, user, importLegacy, selectedList, setSelectedList, attachReceipt, showReceipt, exportReport, scanReceipt }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [simulation, setSimulation] = useState('200,00');
  const [goalHistory, setGoalHistory] = useState(null);
  const [cost, setCost] = useState('100,00');
  const selected = transactionsForMonth(data.transactions, month);
  const summary = totals(selected);
  const monthSelector = <MonthPicker month={month} onChange={setMonth} />;
  const edit = (key, item) => <Link label="Editar" disabled={busy} onPress={() => form(key, item)} />;
  const removeLink = (key, item, name) => <Link label="Excluir" danger disabled={busy} onPress={() => remove(key, item.id ?? item, name ?? item.name ?? item.description ?? item)} />;
  const add = (label, kind) => <Button label={label} icon="add-outline" disabled={busy} onPress={() => form(kind)} />;

  function transaction(item) {
    const income = item.type === 'income';
    const origin = item.accountId ? data.accounts.find(account => account.id === item.accountId)?.name : item.cardId ? `Cartão ${data.cards.find(card => card.id === item.cardId)?.name}` : 'Sem vínculo';
    return <Card key={item.id}>
      <Row><View style={{ flex: 1 }}><Label>{item.description}</Label><Muted>{item.category} · {displayDate(item.date)}</Muted></View><Icon name={income ? 'arrow-down-outline' : 'arrow-up-outline'} color={income ? p.accent : p.red} /></Row>
      <Amount color={income ? p.accent : p.red}>{income ? '+' : '−'} {formatMoney(item.amountCents)}</Amount>
      <Muted>{origin}{item.paidPaymentId ? ' · Fatura paga' : ''}{item.recurringId ? ' · Recorrente' : ''}</Muted>
      <Actions>{!!item.receiptUri && <Link label="Ver cupom" onPress={() => showReceipt(item.receiptUri)} />}{!item.paidPaymentId && !item.debtId && !item.shoppingId && <Link label="Editar" disabled={busy} onPress={() => form('transaction', item)} />}{!item.paidPaymentId && removeLink('transactions', item)}</Actions>
    </Card>;
  }

  let content;
  if (screen === 'menu') content = <>
    <Title subtitle="Tudo o que você precisa, em um só lugar.">Seu controle completo</Title>
    <View style={s.menuGrid}>{MENU.map(([key, title, subtitle, icon, color]) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={title} disabled={busy} onPress={() => key === 'new' ? form('transaction') : key === 'scan' ? scanReceipt() : key === 'logout' ? logout() : navigate(key)} style={({ pressed }) => [s.menuTile, { backgroundColor: pressed ? '#254339' : key === 'categories' ? '#193A33' : p.panel }]}>
      <Icon name={icon} color={color} size={29} /><Text style={s.menuName}>{title}</Text><Muted style={{ fontSize: 11, lineHeight: 16, textAlign: 'center' }}>{subtitle}</Muted>
    </Pressable>)}</View>
  </>;
  else if (screen === 'summary') content = <>
    <Title subtitle="Suas finanças em um só lugar.">Olá, {data.profile.name.split(' ')[0]}.</Title>
    {monthSelector}
    <Card style={{ backgroundColor: '#163F36', borderColor: '#2B6C57', padding: 23 }}>
      <Text style={{ color: '#9CD6BE', letterSpacing: 1.6, fontSize: 11, fontWeight: '700' }}>SALDO DO MÊS</Text>
      <Amount large>{formatMoney(summary.balance)}</Amount><Muted style={{ color: '#B2D3C6' }}>Receitas menos despesas do período</Muted>
    </Card>
    <Row style={{ alignItems: 'stretch' }}>
      <Card style={{ flex: 1 }}><Icon name="arrow-down-outline" size={21} /><Muted>Receitas</Muted><Text style={{ color: p.accent, fontSize: 18, fontWeight: '700', marginTop: 8 }}>{formatMoney(summary.income)}</Text></Card>
      <Card style={{ flex: 1 }}><Icon name="arrow-up-outline" color={p.red} size={21} /><Muted>Despesas</Muted><Text style={{ color: p.red, fontSize: 18, fontWeight: '700', marginTop: 8 }}>{formatMoney(summary.expense)}</Text></Card>
    </Row>
    {add('Novo registro', 'transaction')}
    <Button label="Registro por voz" icon="mic-outline" secondary disabled={busy} onPress={() => navigate('assistant')} />
    <Button label="Consultar cotação do dólar" icon="globe-outline" secondary onPress={() => navigate('exchange')} />
    <Button label="Escanear cupom" icon="scan-outline" secondary disabled={busy} onPress={scanReceipt} />
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>{[['goals', 'Metas', 'locate-outline'], ['reports', 'Relatórios', 'bar-chart-outline'], ['menu', 'Ver tudo', 'grid-outline']].map(([key, label, icon]) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={() => navigate(key)} style={{ flex: 1, paddingVertical: 15, gap: 8, backgroundColor: p.panel, alignItems: 'center', borderRadius: 14 }}><Icon name={icon} size={23} color={p.purple} /><Muted>{label}</Muted></Pressable>)}</View>
    <Row style={{ marginBottom: 13 }}><Label>Últimos lançamentos</Label><Link label="Ver todos" onPress={() => navigate('history')} /></Row>
    {selected.length ? selected.slice(0, 5).map(transaction) : <Empty text="Nenhum lançamento neste mês. Toque em Novo registro para começar." />}
  </>;
  else if (screen === 'history') {
    const matches = selected.filter(item => (filter === 'all' || item.type === filter) && `${item.description} ${item.category}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
    content = <><Title subtitle="Pesquise e filtre suas movimentações.">Histórico</Title>{monthSelector}<Field label="Buscar lançamento" value={search} onChangeText={setSearch} placeholder="Descrição ou categoria" /><Choice label="Tipo de movimentação" options={[{ value: 'all', label: 'Todas' }, { value: 'income', label: 'Receitas' }, { value: 'expense', label: 'Despesas' }]} value={filter} onChange={setFilter} />{add('Novo registro', 'transaction')}<Muted style={{ marginVertical: 12 }}>{matches.length} registro(s) encontrado(s)</Muted>{matches.length ? matches.map(transaction) : <Empty text="Nenhum registro corresponde à busca neste mês." />}</>;
  } else if (screen === 'recurring') content = <>
    <Title subtitle="Entradas e saídas que se repetem todo mês. O app registra as datas vencidas quando é aberto.">Recorrentes</Title>
    {add('Nova recorrência', 'recurring')}
    {!data.recurring.length && <Empty text="Cadastre aluguel, salário ou outras movimentações mensais." />}
    {data.recurring.map(rule => <Card key={rule.id}><Row><Label>{rule.description}</Label><Text style={{ color: rule.active ? p.accent : p.muted }}>{rule.active ? 'Ativa' : 'Pausada'}</Text></Row><Amount color={rule.type === 'income' ? p.accent : p.red}>{formatMoney(rule.amountCents)}</Amount><Muted>{rule.type === 'income' ? 'Receita' : 'Despesa'} · {rule.category}</Muted><Muted>A partir de {displayDate(rule.startDate)} · dia {Number(rule.startDate.slice(8))}</Muted><Actions>{edit('recurring', rule)}<Link label={rule.active ? 'Pausar' : 'Ativar'} disabled={busy} onPress={() => commit(state => ({ ...state, recurring: state.recurring.map(item => item.id === rule.id ? { ...item, active: !item.active } : item) }), rule.active ? 'Recorrência pausada.' : 'Recorrência ativada.')} />{removeLink('recurring', rule)}</Actions></Card>)}
    <Muted>Em meses sem o dia escolhido, o registro usa o último dia do mês. Pausar ou excluir uma regra mantém os lançamentos que já foram gerados.</Muted>
  </>;
  else if (screen === 'goals') content = <>
    <Title subtitle="Acompanhe suas reservas e simule quanto tempo falta, sem estimativa de juros.">Planejamento</Title>{add('Nova meta', 'goals')}
    <Card><Field label="Poupança mensal para simular (R$)" value={simulation} onChangeText={setSimulation} keyboardType="decimal-pad" placeholder="200,00" /><Muted>A simulação usa o valor mensal acima para cada meta, separadamente.</Muted></Card>
    {!data.goals.length && <Empty text="Defina um objetivo, um valor e um prazo." />}
    {data.goals.map(goal => {
      const months = goalMonths(goal.targetCents, goal.savedCents, parseAmount(simulation) ?? 0);
      const entries = goal.contributions ?? [];
      const initial = goal.savedCents - entries.reduce((sum, entry) => sum + entry.amountCents, 0);
      return <Card key={goal.id}>
        <Row><Label>{goal.name}</Label><Icon name="flag-outline" /></Row><Muted>Total guardado</Muted><Amount color={p.accent}>{formatMoney(goal.savedCents)}</Amount>
        <Muted>de {formatMoney(goal.targetCents)} · prazo {displayDate(goal.date)}</Muted><Progress value={goal.savedCents / goal.targetCents} />
        <Text style={{ color: p.text, fontWeight: '700', marginTop: 14 }}>{goal.savedCents >= goal.targetCents ? 'Meta alcançada!' : `Faltam ${formatMoney(goal.targetCents - goal.savedCents)}`}</Text>
        <Muted style={{ marginTop: 8, marginBottom: 16 }}>{goal.savedCents >= goal.targetCents ? 'Continue construindo seus planos.' : months === null ? 'Informe uma poupança mensal válida para simular.' : `Faltam ${months} mês(es), guardando ${formatMoney(parseAmount(simulation))} por mês.`}</Muted>
        <Button label="Adicionar valor" icon="add-circle-outline" disabled={busy} onPress={() => form('goalContribution', null, { goalId: goal.id })} />
        <Link label={goalHistory === goal.id ? 'Ocultar aportes' : `Ver aportes (${entries.length})`} onPress={() => setGoalHistory(goalHistory === goal.id ? null : goal.id)} />
        {goalHistory === goal.id && <View style={{ borderTopWidth: 1, borderColor: p.line, paddingTop: 14, marginTop: 8 }}>
          <Muted>Saldo inicial: {formatMoney(initial)}</Muted>
          {!entries.length && <Muted style={{ marginTop: 10 }}>Os próximos valores guardados aparecerão aqui.</Muted>}
          {[...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).map(entry => <View key={entry.id} style={{ backgroundColor: p.bg, borderRadius: 12, padding: 13, marginTop: 10 }}>
            <Row><Text style={{ color: p.accent, fontWeight: '700' }}>+ {formatMoney(entry.amountCents)}</Text><Muted>{displayDate(entry.date)}</Muted></Row>
            {!!entry.note && <Muted style={{ marginTop: 6 }}>{entry.note}</Muted>}
            <Actions><Link label="Editar aporte" disabled={busy} onPress={() => form('goalContribution', entry, { goalId: goal.id })} /><Link label="Excluir aporte" danger disabled={busy} onPress={() => remove('goalContribution', entry.id, `Aporte de ${formatMoney(entry.amountCents)} para ${goal.name}`, { goalId: goal.id })} /></Actions>
          </View>)}
        </View>}
        <Actions>{edit('goals', goal)}{removeLink('goals', goal)}</Actions>
      </Card>;
    })}
    <Muted>Os valores guardados são um acompanhamento da reserva. Registrar um aporte não movimenta o saldo das contas.</Muted>
  </>;
  else if (screen === 'investments') {
    const invested = data.investments.reduce((sum, item) => sum + item.investedCents, 0), current = data.investments.reduce((sum, item) => sum + item.currentCents, 0);
    content = <><Title subtitle="Carteira manual. Atualize os valores conforme seus extratos.">Investimentos</Title><Card><Muted>Patrimônio investido atual</Muted><Amount large>{formatMoney(current)}</Amount><Muted>Aplicado: {formatMoney(invested)}</Muted><Text style={{ color: current >= invested ? p.accent : p.red, marginTop: 9 }}>Variação: {formatMoney(current - invested)}{invested ? ` (${(((current - invested) / invested) * 100).toFixed(2)}%)` : ''}</Text></Card>{add('Novo investimento', 'investments')}{!data.investments.length && <Empty />}{data.investments.map(item => <Card key={item.id}><Row><Label>{item.name}</Label><Muted>{item.type}</Muted></Row><Amount>{formatMoney(item.currentCents)}</Amount><Muted>Aplicado: {formatMoney(item.investedCents)} · atualizado {displayDate(item.updatedDate)}</Muted><Actions>{edit('investments', item)}{removeLink('investments', item)}</Actions></Card>)}<Muted>Este acompanhamento não realiza aplicações e não movimenta o saldo de contas.</Muted></>;
  } else if (screen === 'shopping') {
    const list = data.shopping.find(item => item.id === selectedList);
    content = list ? <>
      <Link label="Voltar às listas" onPress={() => setSelectedList(null)} /><Title subtitle={list.note || 'Marque os itens comprados e registre a despesa quando desejar.'}>{list.name}</Title>
      <Card><Muted>Total previsto</Muted><Amount>{formatMoney(shoppingTotal(list))}</Amount><Muted>Comprado e ainda não lançado: {formatMoney(shoppingTotal(list, true))}</Muted></Card>
      <Button label="Adicionar item" icon="add-outline" disabled={busy} onPress={() => form('shoppingItem', null, { listId: list.id })} />
      {!list.items.length && <Empty text="Adicione produtos com quantidade e preço unitário." />}
      {list.items.map(item => <Card key={item.id}><Row><Pressable accessibilityRole="checkbox" accessibilityLabel={`Comprado: ${item.name}`} accessibilityState={{ checked: item.checked, disabled: !!item.transactionId || busy }} disabled={!!item.transactionId || busy} onPress={() => commit(state => ({ ...state, shopping: state.shopping.map(old => old.id === list.id ? { ...old, items: old.items.map(product => product.id === item.id ? { ...product, checked: !product.checked } : product) } : old) }), '')} style={{ padding: 7 }}><Icon name={item.checked ? 'checkbox' : 'square-outline'} /></Pressable><View style={{ flex: 1 }}><Label>{item.name}</Label><Muted>{item.quantity} × {formatMoney(item.unitCents)}</Muted></View><Text style={{ color: p.text, fontWeight: '700' }}>{formatMoney(item.quantity * item.unitCents)}</Text></Row>{item.transactionId ? <Muted>Registrado no histórico</Muted> : <Actions><Link label="Editar" disabled={busy} onPress={() => form('shoppingItem', item, { listId: list.id })} /><Link label="Excluir" danger disabled={busy} onPress={() => remove('shoppingItem', item.id, item.name, { listId: list.id })} /></Actions>}</Card>)}
      <Button label="Registrar itens marcados como despesa" disabled={busy || shoppingTotal(list, true) <= 0} onPress={() => commit(state => postShopping(state, list.id), 'Compra registrada no histórico.')} />
      <Button label={list.receiptUri ? 'Substituir foto do recibo' : 'Anexar foto do recibo'} secondary icon="camera-outline" disabled={busy} onPress={() => attachReceipt(list.id)} />
      {!!list.receiptUri && <Pressable accessibilityRole="button" accessibilityLabel="Ver recibo ampliado" onPress={() => showReceipt(list.receiptUri)}><Image source={{ uri: list.receiptUri }} style={{ width: '100%', height: 180, borderRadius: 14, marginTop: 12 }} resizeMode="contain" /></Pressable>}
    </> : <><Title subtitle="Organize produtos, estime gastos e guarde um recibo por lista.">Compras</Title>{add('Nova lista de compras', 'shopping')}{!data.shopping.length && <Empty />}{data.shopping.map(item => <Card key={item.id}><Label>{item.name}</Label><Muted>{item.items.filter(product => product.checked).length} de {item.items.length} item(ns) comprado(s)</Muted><Amount>{formatMoney(shoppingTotal(item))}</Amount><Actions><Link label="Abrir lista" onPress={() => setSelectedList(item.id)} />{edit('shopping', item)}{removeLink('shopping', item)}</Actions></Card>)}</>;
  } else if (screen === 'work') {
    const hours = hoursForCost(parseAmount(cost) ?? -1, data.profile.incomeCents, data.profile.workHours);
    const minutes = hours === null ? 0 : Math.round(hours * 60);
    content = <><Title subtitle="Veja quanto tempo de trabalho representa uma compra.">Tempo de trabalho</Title><Card><Muted>Renda mensal líquida</Muted><Amount>{formatMoney(data.profile.incomeCents)}</Amount><Muted>{data.profile.workHours} horas de trabalho por mês</Muted><Link label="Ajustar renda e horas no perfil" onPress={() => form('profile')} /></Card><Field label="Quanto custa a compra? (R$)" keyboardType="decimal-pad" value={cost} onChangeText={setCost} /><Card><Muted>Tempo equivalente</Muted><Amount large>{hours === null ? '—' : `${Math.floor(minutes / 60)}h ${minutes % 60}min`}</Amount><Muted>{!data.profile.incomeCents ? 'Informe sua renda mensal no perfil para calcular.' : hours === null ? 'Informe um preço válido, maior que zero.' : `Valor da hora: ${formatMoney(Math.round(data.profile.incomeCents / data.profile.workHours))}`}</Muted></Card><Muted>Cálculo: preço ÷ renda mensal × horas mensais. É uma comparação simples, sem considerar impostos ou custos adicionais.</Muted></>;
  } else if (screen === 'debts') content = <>
    <Title subtitle="Acompanhe vencimentos, pagamentos e o valor que ainda falta.">Dívidas</Title><Card><Muted>Saldo devedor total</Muted><Amount color={p.red}>{formatMoney(data.debts.reduce((sum, item) => sum + item.totalCents - item.paidCents, 0))}</Amount></Card>{add('Nova dívida', 'debts')}{!data.debts.length && <Empty />}
    {data.debts.map(item => <Card key={item.id}><Row><Label>{item.name}</Label><Text style={{ color: item.paidCents >= item.totalCents ? p.accent : item.date < localToday() ? p.red : p.yellow }}>{item.paidCents >= item.totalCents ? 'Quitada' : item.date < localToday() ? 'Vencida' : 'Em aberto'}</Text></Row><Amount>{formatMoney(item.totalCents - item.paidCents)}</Amount><Muted>Pago: {formatMoney(item.paidCents)} de {formatMoney(item.totalCents)}</Muted><Muted>Vencimento: {displayDate(item.date)}</Muted><Progress value={item.paidCents / item.totalCents} /><Actions>{item.paidCents < item.totalCents && <Link label="Registrar pagamento" disabled={busy} onPress={() => form('debtPayment', item)} />}{edit('debts', item)}{removeLink('debts', item)}</Actions></Card>)}
  </>;
  else if (screen === 'reports') {
    const report = reportForMonth(data, month), prior = report.trend[4];
    const max = Math.max(1, ...report.trend.flatMap(item => [item.income, item.expense]));
    content = <><Title subtitle="Entenda seus gastos com base nos lançamentos registrados.">Relatórios</Title>{monthSelector}<Card><Muted>Resultado do mês</Muted><Amount color={report.balance >= 0 ? p.accent : p.red}>{formatMoney(report.balance)}</Amount><Muted>Despesas no mês anterior: {formatMoney(prior.expense)}</Muted><Muted>{prior.expense ? `Variação das despesas: ${(((report.expense - prior.expense) / prior.expense) * 100).toFixed(1)}%` : 'Sem despesas no mês anterior para comparar.'}</Muted></Card><Card><Label>Despesas por categoria</Label>{!report.byCategory.length && <Muted>Sem despesas registradas neste mês.</Muted>}{report.byCategory.map(item => <View key={item.name} style={{ marginVertical: 9 }}><Row><Muted>{item.name}</Muted><Text style={{ color: p.text, fontWeight: '700' }}>{formatMoney(item.value)}</Text></Row><Progress value={item.value / report.expense} color={p.purple} /><Muted>{(item.value / report.expense * 100).toFixed(1)}% das despesas</Muted></View>)}</Card>
      <Card><Label>Receitas e despesas em seis meses</Label><View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', height: 145, marginTop: 15 }}>{report.trend.map(item => <View key={item.month} accessibilityLabel={`${item.month}: receitas ${formatMoney(item.income)}, despesas ${formatMoney(item.expense)}`} style={{ alignItems: 'center', width: '15%' }}><View style={{ flexDirection: 'row', gap: 3, height: 110, alignItems: 'flex-end' }}><View style={{ width: 10, height: Math.max(2, item.income / max * 105), backgroundColor: p.accent, borderRadius: 4 }} /><View style={{ width: 10, height: Math.max(2, item.expense / max * 105), backgroundColor: p.purple, borderRadius: 4 }} /></View><Muted style={{ fontSize: 10, marginTop: 7 }}>{item.month.slice(5)}/{item.month.slice(2, 4)}</Muted></View>)}</View><Muted style={{ marginTop: 13 }}>Verde: receitas · Roxo: despesas</Muted></Card><Button label="Exportar lançamentos em CSV" secondary icon="share-outline" onPress={exportReport} /><Muted>Os relatórios usam as datas das compras e despesas. Pagamentos de fatura reduzem a conta, sem repetir a despesa já registrada.</Muted></>;
  } else if (screen === 'categories') content = <><Title subtitle="Renomear uma categoria também atualiza seus lançamentos e recorrências.">Categorias</Title>{add('Nova categoria', 'categories')}{data.categories.map(name => <Card key={name}><Row><Label>{name}</Label><Icon name="pricetag-outline" /></Row><Actions><Link label="Renomear" onPress={() => form('categories', name)} />{removeLink('categories', name, name)}</Actions></Card>)}</>;
  else if (screen === 'accounts') content = <><Title subtitle="Saldos iniciais e movimentações vinculadas às suas contas.">Contas</Title><Card><Muted>Saldo das contas cadastradas</Muted><Amount>{formatMoney(data.accounts.reduce((sum, account) => sum + accountBalance(data, account), 0))}</Amount></Card>{add('Nova conta', 'accounts')}{!data.accounts.length && <Empty text="Cadastre uma conta e vincule-a aos seus lançamentos." />}{data.accounts.map(account => <Card key={account.id}><Label>{account.name}</Label><Amount>{formatMoney(accountBalance(data, account))}</Amount><Muted>Saldo inicial: {formatMoney(account.initialCents)}</Muted><Actions>{edit('accounts', account)}{removeLink('accounts', account)}</Actions></Card>)}<Muted>Registros sem conta vinculada aparecem no resumo mensal, mas não alteram estes saldos.</Muted></>;
  else if (screen === 'cards') content = <><Title subtitle="Limites e compras agrupadas pelo mês do registro, sem ciclo de fechamento bancário.">Cartões</Title>{monthSelector}{add('Novo cartão', 'cards')}{!data.cards.length && <Empty text="Cadastre um cartão e escolha-o nos registros de despesa." />}{data.cards.map(card => { const unpaid = unpaidCardItems(data, card.id), charges = unpaidCardItems(data, card.id, month), used = unpaid.reduce((sum, tx) => sum + tx.amountCents, 0), bill = charges.reduce((sum, tx) => sum + tx.amountCents, 0); return <Card key={card.id}><Row><Label>{card.name}</Label><Icon name="card-outline" color={p.blue} /></Row><Muted>Compras pendentes do mês selecionado</Muted><Amount>{formatMoney(bill)}</Amount><Muted>Limite: {formatMoney(card.limitCents)} · vencimento dia {card.dueDay}</Muted><Progress value={used / card.limitCents} color={used > card.limitCents ? p.red : p.blue} /><Muted style={{ marginTop: 10 }}>{used > card.limitCents ? 'Limite excedido em ' + formatMoney(used - card.limitCents) : 'Limite disponível: ' + formatMoney(card.limitCents - used)}</Muted><Actions>{bill > 0 && <Link label="Registrar fatura paga" disabled={busy} onPress={() => form('cardPayment', card, { month })} />}{edit('cards', card)}{removeLink('cards', card)}</Actions></Card>; })}<Muted>A baixa exige uma conta cadastrada e libera o limite das compras do mês selecionado. Não realiza pagamento bancário.</Muted></>;
  else if (screen === 'profile') content = <><Title subtitle="Suas preferências e dados para os cálculos do aplicativo.">Perfil</Title><Card><Icon name="person-circle-outline" size={50} color={p.blue} /><Text style={[s.title, { marginVertical: 16 }]}>{data.profile.name}</Text><Muted>{data.profile.email || 'E-mail não informado'}</Muted><Muted style={{ marginTop: 13 }}>Renda mensal: {formatMoney(data.profile.incomeCents)}</Muted><Muted>Trabalho: {data.profile.workHours} horas por mês</Muted></Card><Button label="Editar perfil" onPress={() => form('profile')} /><Muted>Acesso autenticado: {user.email}. Os registros financeiros são salvos na sua conta na nuvem. Fotos de recibos permanecem neste aparelho.</Muted><Button label="Importar registros antigos deste aparelho" secondary disabled={busy} onPress={importLegacy} /><Button label="Sair da conta" secondary disabled={busy} onPress={logout} /></>;
  else if (screen === 'subscription') content = <><Title subtitle="Todos os recursos desta edição estão disponíveis gratuitamente.">Assinatura</Title><Card><Icon name="diamond-outline" size={40} color={p.purple} /><Amount>Edição acadêmica</Amount><Text style={{ color: p.accent, fontSize: 25, fontWeight: '700', marginVertical: 8 }}>Gratuito</Text><Muted>Sem mensalidade, cobrança ou renovação. Os registros financeiros são vinculados à sua conta. É necessário acesso à internet para carregar e salvar.</Muted></Card><Button label="Explorar recursos" secondary onPress={() => navigate('menu')} /></>;
  else if (screen === 'about') content = <><Title>Sobre o Meu Controle</Title><Card><Label>Controle financeiro pessoal</Label><Muted>Versão {appConfig.expo.version} · Projeto ARA0089</Muted><Muted style={{ marginTop: 12 }}>Desenvolvimento individual: Wellington.</Muted><Muted>Aplicativo React Native com Expo, desenvolvido com apoio do agente.</Muted></Card><Card><Label>Seus dados</Label><Muted>Seus registros financeiros são armazenados no Cloud Firestore e acessados pela sua conta Firebase. Fotos de recibos ficam somente neste aparelho e podem ser perdidas ao desinstalar ou limpar os dados.</Muted></Card><Muted>Metas, ativos e dívidas usam valores informados por você. A cotação USD/BRL é consultada automaticamente na tela Dólar. Não há movimentações bancárias.</Muted></>;
  else content = <Empty />;

  return <ScrollView key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>{content}</ScrollView>;
}
