import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Image, Modal, Platform, Pressable, ScrollView, Share, StatusBar, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { STORAGE_KEY, localToday, inputDateToISO } from './finance.mjs';
import { APP_STORAGE_KEY, applyRecurring, decodeState, removalError, removeTransaction, removeGoalContribution, reportCSV, uid } from './modules.mjs';
import { makeForm } from './forms.mjs';
import Screens from './screens';
import ReceiptScanner from './ReceiptScanner';
import ExchangeScreen from './ExchangeScreen';
import { signOut } from 'firebase/auth';
import { firebaseServices } from './firebase';
import { readCloud, writeCloud } from './cloud';
import { canImportLegacy, restoreLocalPhotos, serviceMessage, userStorageKey } from './cloud-state.mjs';
import AssistantScreen from './AssistantScreen';
import { addScannedExpense, scannedExpenseForm } from './scanned-expense.mjs';
import { Button, FormDialog, Icon, Muted, Title, palette as p, s } from './ui';

export default function FinanceApp({ user }) {
  const [data, setData] = useState(null);
  const dataRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [screen, setScreen] = useState('summary');
  const [month, setMonth] = useState(() => localToday().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [draft, setDraft] = useState({});
  const [confirmation, setConfirmation] = useState(null);
  const [selectedList, setSelectedList] = useState(null);
  const [receiptSource, setReceiptSource] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [csv, setCSV] = useState(null);
  const revision = useRef(0);
  const [cloudError, setCloudError] = useState('');
  const [conflict, setConflict] = useState(false);
  const cacheKey = userStorageKey(user.uid);
  const [scanning, setScanning] = useState(false);

  async function load() {
    if (lock.current) return;
    lock.current = true;
    setLoading(true); setLoadError(false);
    try {
      const remote = await readCloud(user);
      let local = null;
      try { const raw = await AsyncStorage.getItem(cacheKey); if (raw) local = decodeState(raw); } catch {}
      const parsed = restoreLocalPhotos(remote.state, local), next = applyRecurring(parsed);
      let nextRevision = remote.revision;
      if (next !== parsed) nextRevision = await writeCloud(user, next, nextRevision);
      revision.current = nextRevision;
      dataRef.current = next; setData(next); setConflict(false); setError('');
      try { await AsyncStorage.setItem(cacheKey, JSON.stringify(next)); }
      catch { setNotice('Dados carregados da nuvem. Não foi possível guardar a cópia local das fotos.'); }
    } catch (problem) { setCloudError(serviceMessage(problem)); setLoadError(true); }
    finally { lock.current = false; setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function commit(updater, message = 'Alterações salvas.', options = {}) {
    if (lock.current || conflict || !dataRef.current) return false;
    lock.current = true; setBusy(true); setError('');
    try {
      const next = applyRecurring(updater(dataRef.current));
      decodeState(JSON.stringify(next));
      const nextRevision = await writeCloud(user, next, revision.current);
      revision.current = nextRevision;
      dataRef.current = next; setData(next); setNotice(message);
      try { await AsyncStorage.setItem(cacheKey, JSON.stringify(next)); }
      catch { setNotice('Salvo na nuvem. Não foi possível guardar a cópia local das fotos.'); }
      return true;
    } catch (problem) {
      if (problem.code === 'cloud/conflict') setConflict(true);
      setError(serviceMessage(problem));
      if (options.throwOnError) throw problem;
      return false;
    } finally { lock.current = false; setBusy(false); }
  }

  useEffect(() => {
    function refreshRecurring() {
      if (!dataRef.current || lock.current) return;
      const next = applyRecurring(dataRef.current);
      if (next !== dataRef.current) commit(() => next, 'Recorrências vencidas registradas.');
    }
    const subscription = AppState.addEventListener('change', value => { if (value === 'active') refreshRecurring(); });
    const timer = setInterval(refreshRecurring, 60000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (lock.current) return true;
      if (scanning) { setScanning(false); return true; }
      if (form) { setForm(null); setError(''); return true; }
      if (confirmation) { setConfirmation(null); setError(''); return true; }
      if (receiptSource) { setReceiptSource(null); return true; }
      if (receipt) { setReceipt(null); return true; }
      if (csv) { setCSV(null); return true; }
      if (screen === 'shopping' && selectedList) { setSelectedList(null); return true; }
      if (screen !== 'summary') { setScreen('summary'); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [screen, form, confirmation, receiptSource, receipt, csv, selectedList, scanning]);

  function openForm(kind, item = null, context = {}) {
    if (busy) return;
    try { const spec = makeForm(kind, dataRef.current, item, context); setDraft(spec.initial); setForm(spec); setError(''); setNotice(''); }
    catch (problem) { setError(problem.message); }
  }
  async function saveForm() { if (form && await commit(state => form.submit(state, draft))) setForm(null); }

  async function storeScannedPhoto(asset) {
    let uri;
    if (Platform.OS === 'web') {
      if (!asset.base64 || asset.base64.length > 700000) throw new Error('Na prévia web, use uma imagem menor que 500 KB. No Android a foto é salva como arquivo.');
      uri = `data:image/jpeg;base64,${asset.base64}`;
    } else {
      const destination = new File(Paths.document, `scanned-receipt-${uid()}.jpg`);
      await new File(asset.uri).copy(destination); uri = destination.uri;
    }
    return uri;
  }

  async function reviewScannedReceipt(payload) {
    const uri = await storeScannedPhoto(payload.asset);
    const spec = scannedExpenseForm(dataRef.current, payload, uri);
    setScanning(false); setDraft(spec.initial); setForm(spec); setError(''); setNotice('');
  }

  async function saveScannedReceipt(payload) {
    // Valida antes de copiar a foto; valida novamente com o estado mais recente ao gravar.
    addScannedExpense(dataRef.current, payload, '');
    const uri = await storeScannedPhoto(payload.asset);
    const saved = await commit(state => addScannedExpense(state, payload, uri), 'Despesa do cupom salva.', { throwOnError: true });
    if (!saved) throw new Error('Aguarde a gravação em andamento e tente novamente.');
    setMonth(inputDateToISO(payload.parsed.draft.date).slice(0, 7));
    setScanning(false); setScreen('history');
  }

  function requestRemove(key, id, name, context = {}) {
    if (busy) return;
    const blocked = removalError(dataRef.current, key, id);
    if (blocked) { setError(blocked); return; }
    setError('');
    setConfirmation({ title: 'Excluir registro?', message: `“${name}” será excluído. O histórico de outros módulos será preservado.`, label: 'Excluir', danger: true,
      action: () => commit(state => {
        if (key === 'transactions') return removeTransaction(state, id);
        if (key === 'goalContribution') return removeGoalContribution(state, context.goalId, id);
        if (key === 'categories') return { ...state, categories: state.categories.filter(value => value !== id) };
        if (key === 'shoppingItem') return { ...state, shopping: state.shopping.map(list => list.id === context.listId ? { ...list, items: list.items.filter(item => item.id !== id) } : list) };
        return { ...state, [key]: state[key].filter(item => item.id !== id) };
      }, 'Registro excluído.') });
  }
  function logout() {
    setError('');
    setConfirmation({ title: 'Sair da conta?', message: 'Seus registros financeiros permanecem na nuvem. O próximo acesso exige sua conta.', label: 'Sair',
      action: async () => {
        try { await signOut(firebaseServices().auth); return true; }
        catch { setError('Não foi possível encerrar a sessão. Tente novamente.'); return false; }
      } });
  }

  function importLegacy() {
    setConfirmation({ title: 'Importar os registros antigos?', message: `Confirme que os registros locais deste aparelho são seus. Eles serão vinculados à conta ${user.email}. A importação só é permitida antes de cadastrar dados nesta conta. A cópia anterior será preservada.`, label: 'Importar meus registros',
      action: async () => {
        try {
          const [raw, old, owner] = await Promise.all([AsyncStorage.getItem(APP_STORAGE_KEY), AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem('@meu-controle/legacy-owner')]);
          if (owner && owner !== user.uid) throw new Error('Os registros antigos já foram vinculados a outra conta neste aparelho.');
          if (!raw && !old) throw new Error('Não há registros antigos neste aparelho.');
          const legacy = decodeState(raw, old);
          const saved = await commit(state => {
            if (!canImportLegacy(state)) throw new Error('Esta conta já possui dados. A importação não substituirá seus registros.');
            return { ...legacy, profile: { ...legacy.profile, email: user.email } };
          }, 'Registros antigos importados para sua conta.');
          if (saved) await AsyncStorage.setItem('@meu-controle/legacy-owner', user.uid).catch(() => {});
          return saved;
        } catch (problem) { setError(serviceMessage(problem)); return false; }
      } });
  }

  async function pickReceipt(camera) {
    const listId = receiptSource;
    if (!listId || busy) return;
    setError('');
    try {
      if (camera) { const permission = await ImagePicker.requestCameraPermissionsAsync(); if (!permission.granted) throw new Error('Autorize a câmera para fotografar ou escolha uma imagem da galeria.'); }
      const options = { mediaTypes: ['images'], quality: 0.5, base64: Platform.OS === 'web', allowsEditing: true };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) throw new Error('Não foi possível abrir a imagem selecionada.');
      let uri;
      if (Platform.OS === 'web') {
        if (!asset.base64 || asset.base64.length > 700000) throw new Error('Na prévia web, escolha uma imagem menor que 500 KB. No Android o recibo é salvo como arquivo.');
        uri = `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`;
      } else {
        const ext = asset.mimeType === 'image/png' ? 'png' : 'jpg';
        const file = new File(Paths.document, `receipt-${uid()}.${ext}`);
        await new File(asset.uri).copy(file); uri = file.uri;
      }
      if (await commit(state => ({ ...state, shopping: state.shopping.map(list => list.id === listId ? { ...list, receiptUri: uri } : list) }), 'Recibo anexado.')) setReceiptSource(null);
    } catch (problem) { setError(problem?.message ?? 'Não foi possível anexar o recibo.'); }
  }

  function navigate(next) { if (!busy) { setScreen(next); setError(''); setNotice(''); if (next !== 'shopping') setSelectedList(null); } }
  async function shareCSV() {
    try {
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a'); link.href = url; link.download = `meu-controle-${month}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else await Share.share({ title: `Lançamentos ${month}`, message: csv });
    } catch { setError('Não foi possível compartilhar. Você também pode selecionar e copiar o texto do relatório.'); }
  }

  if (loading || loadError) return <SafeAreaView style={[s.safe, { justifyContent: 'center', padding: 28 }]}><View style={{ maxWidth: 500, alignSelf: 'center', width: '100%' }}>
    {loading ? <><ActivityIndicator color={p.accent} size="large" /><Muted style={{ textAlign: 'center', marginTop: 15 }}>Carregando seus registros da nuvem…</Muted></> : <><Title subtitle={cloudError}>Não foi possível abrir os dados</Title><Button label="Tentar novamente" onPress={load} /><Button label="Voltar ao login" secondary onPress={() => signOut(firebaseServices().auth).catch(problem => setCloudError(serviceMessage(problem)))} /></>}
  </View></SafeAreaView>;

  return <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
    <StatusBar barStyle="light-content" backgroundColor={p.bg} />
    <View style={s.root}>
      <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Ir ao resumo" onPress={() => navigate('summary')}><Text style={s.eyebrow}>FINANÇAS PESSOAIS</Text><Text style={s.brand}>Meu Controle<Text style={{ color: p.accent }}>.</Text></Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Abrir menu" onPress={() => navigate('menu')} style={{ padding: 12, backgroundColor: p.panel, borderRadius: 14 }}><Icon name="grid-outline" /></Pressable></View>
      {!!notice && <View accessibilityLiveRegion="polite" style={s.notice}><Text style={{ color: p.accent }}>{notice}</Text></View>}
      {!!error && !form && !confirmation && !receiptSource && !csv && <View style={{ marginHorizontal: 22 }}><Text accessibilityRole="alert" style={s.errorText}>{error}</Text></View>}
      {conflict && <View style={{ marginHorizontal: 22 }}><Muted>Há alterações em outro acesso. Atualize os dados para continuar.</Muted></View>}
      <View style={{ paddingHorizontal: 22 }}><Button label="Atualizar dados da nuvem" compact secondary disabled={busy || !!form || !!confirmation || scanning} onPress={load} /></View>
      {screen === 'exchange' ? <ExchangeScreen /> : screen === 'assistant' ? <AssistantScreen data={data} commit={commit} busy={busy || conflict} /> : <Screens screen={screen} data={data} month={month} setMonth={setMonth} busy={busy || conflict} form={openForm} commit={commit} remove={requestRemove} navigate={navigate} logout={logout} user={user} importLegacy={importLegacy} selectedList={selectedList} setSelectedList={setSelectedList} scanReceipt={() => { setError(''); setScanning(true); }} attachReceipt={id => { setError(''); setReceiptSource(id); }} showReceipt={setReceipt} exportReport={() => { setError(''); setCSV(reportCSV(data, month)); }} />}
      <View style={s.nav}>{[['summary', 'Resumo', 'pie-chart-outline'], ['history', 'Histórico', 'time-outline'], ['menu', 'Menu', 'grid-outline']].map(([key, label, icon]) => <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: screen === key }} disabled={busy} onPress={() => navigate(key)} style={[s.navItem, screen === key && { backgroundColor: '#21453C' }]}><Icon name={icon} size={22} color={screen === key ? p.accent : p.muted} /><Text style={{ color: screen === key ? p.accent : p.muted, fontSize: 11, fontWeight: '700' }}>{label}</Text></Pressable>)}</View>
    </View>
    <FormDialog spec={form} draft={draft} setDraft={setDraft} error={error} busy={busy} onSave={saveForm} onClose={() => { setForm(null); setError(''); }} />
    {scanning && <ReceiptScanner categories={data.categories} onClose={() => setScanning(false)} onReview={reviewScannedReceipt} onSave={saveScannedReceipt} />}
    <Modal transparent visible={!!confirmation} animationType="fade" onRequestClose={() => { if (!busy) setConfirmation(null); }}><View style={s.overlay}><View style={[s.dialog, { padding: 24 }]}><Title subtitle={confirmation?.message}>{confirmation?.title}</Title>{!!error && <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>}<Button label={busy ? 'Salvando…' : (confirmation?.label ?? 'Confirmar')} danger={confirmation?.danger} disabled={busy} onPress={async () => { if (await confirmation.action()) setConfirmation(null); }} /><Button label="Cancelar" secondary disabled={busy} onPress={() => { setConfirmation(null); setError(''); }} /></View></View></Modal>
    <Modal transparent visible={!!receiptSource} animationType="fade" onRequestClose={() => { if (!busy) setReceiptSource(null); }}><View style={s.overlay}><View style={[s.dialog, { padding: 24 }]}><Title subtitle="O recibo será guardado somente neste aparelho.">Anexar recibo</Title>{!!error && <Text style={s.errorText}>{error}</Text>}<Button label="Escolher da galeria" icon="images-outline" disabled={busy} onPress={() => pickReceipt(false)} />{Platform.OS !== 'web' && <Button label="Fotografar recibo" icon="camera-outline" secondary disabled={busy} onPress={() => pickReceipt(true)} />}<Button label="Cancelar" secondary disabled={busy} onPress={() => { setReceiptSource(null); setError(''); }} /></View></View></Modal>
    <Modal visible={!!receipt} transparent animationType="fade" onRequestClose={() => setReceipt(null)}><View style={s.overlay}><View style={[s.dialog, { padding: 18, height: '85%' }]}><Image source={{ uri: receipt ?? undefined }} style={{ width: '100%', flex: 1, marginBottom: 15 }} resizeMode="contain" /><Button label="Fechar recibo" secondary onPress={() => setReceipt(null)} /></View></View></Modal>
    <Modal visible={!!csv} transparent animationType="slide" onRequestClose={() => setCSV(null)}><View style={s.overlay}><View style={[s.dialog, { padding: 22 }]}><Title subtitle="Somente os lançamentos do mês selecionado são incluídos.">Exportar relatório</Title>{!!error && <Text style={s.errorText}>{error}</Text>}<ScrollView style={{ maxHeight: 300, marginBottom: 20 }}><Text selectable style={{ color: p.muted, fontSize: 12, lineHeight: 19 }}>{csv}</Text></ScrollView><Button label={Platform.OS === 'web' ? 'Baixar CSV' : 'Compartilhar relatório'} onPress={shareCSV} /><Button label="Fechar" secondary onPress={() => { setCSV(null); setError(''); }} /></View></View></Modal>
  </SafeAreaView>;
}
