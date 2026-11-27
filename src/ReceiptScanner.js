import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import Engine from './ocr/Engine';
import { parseReceipt, selectReceiptAmount } from './receipt.mjs';
import { formatMoney } from './finance.mjs';
import { uid } from './modules.mjs';
import { Amount, Button, Card, Icon, Label, Muted, Progress, Title, palette as p, s } from './ui';

export default function ReceiptScanner({ categories, onClose, onReview, onSave }) {
  const [asset, setAsset] = useState(null), [job, setJob] = useState(null);
  const [progress, setProgress] = useState(0), [result, setResult] = useState(null);
  const [parsed, setParsed] = useState(null), [error, setError] = useState('');
  const [picking, setPicking] = useState(false), [pendingAction, setPendingAction] = useState(null);
  const pickingLock = useRef(false), actionLock = useRef(false);
  const actionBusy = pendingAction !== null;

  async function select(camera) {
    if (pickingLock.current || actionLock.current || job) return;
    pickingLock.current = true; setPicking(true); setError('');
    try {
      if (camera) { const permission = await ImagePicker.requestCameraPermissionsAsync(); if (!permission.granted) throw new Error('Autorize a câmera ou escolha uma foto pela galeria.'); }
      const selection = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 1 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 1 });
      if (selection.canceled) return;
      const original = selection.assets?.[0];
      if (!original) throw new Error('Não foi possível abrir a imagem.');
      const ratio = Math.min(1, 1600 / original.width, 4800 / original.height);
      const context = ImageManipulator.manipulate(original.uri);
      if (ratio < 1) context.resize({ width: Math.max(1, Math.round(original.width * ratio)), height: Math.max(1, Math.round(original.height * ratio)) });
      const rendered = await context.renderAsync();
      const image = await rendered.saveAsync({ compress: 0.95, format: SaveFormat.JPEG, base64: true });
      if (!image.base64 || image.base64.length > 16000000) throw new Error('A foto ficou muito grande. Recorte apenas a área do cupom e tente novamente.');
      setAsset({ ...image, mimeType: 'image/jpeg' }); setResult(null); setParsed(null); setProgress(0);
      setJob({ id: uid(), image: `data:image/jpeg;base64,${image.base64}` });
    } catch (problem) { setError(problem?.message ?? 'Não foi possível fotografar o cupom.'); }
    finally { pickingLock.current = false; setPicking(false); }
  }
  function recognized(reading) {
    const parsedReading = parseReceipt(reading.text, categories);
    if (reading.warning) parsedReading.warnings.push(reading.warning);
    setJob(null); setResult(reading); setParsed(parsedReading);
    if (!reading.text.trim()) setError('Não consegui ler o texto. Tente outra foto ou preencha os campos na revisão.');
  }
  function failed(message) { setJob(null); setError(message); }
  async function submit(action) {
    if (!asset || job || pickingLock.current || actionLock.current) return;
    actionLock.current = true; setPendingAction(action); setError('');
    try {
      const payload = { asset, reading: result ?? { text: '', confidence: 0 }, parsed: parsed ?? parseReceipt('', categories) };
      if (action === 'save') await onSave(payload);
      else await onReview(payload);
    }
    catch (problem) { setError(problem?.message ?? 'Não foi possível salvar. Tente novamente ou use Revisar despesa.'); }
    finally { actionLock.current = false; setPendingAction(null); }
  }

  return <Modal visible animationType="slide" onRequestClose={() => { if (!picking && !actionBusy) onClose(); }}><View style={[s.safe, { flex: 1 }]}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingTop: 35, maxWidth: 650, width: '100%', alignSelf: 'center' }]}>
    <Title subtitle="Fotografe o cupom para sugerir estabelecimento, data, categoria e valor total.">Escanear cupom</Title>
    {!asset && <Card><Icon name="scan-outline" size={48} /><Label style={{ marginTop: 18 }}>Transforme a foto em uma despesa</Label><Muted>Deixe o papel inteiro visível, bem iluminado e sem reflexos. Recorte a foto para incluir o estabelecimento, a data e o total.</Muted><Muted style={{ marginTop: 12 }}>A leitura acontece no aparelho. A foto não é enviada a um serviço de reconhecimento. Na primeira utilização pelo Expo Go, o leitor precisa carregar seus recursos pela conexão com o projeto.</Muted></Card>}
    {!!asset && <Card><Image accessibilityLabel="Foto do cupom selecionado" source={{ uri: asset.uri }} resizeMode="contain" style={{ width: '100%', height: 235 }} /></Card>}
    {!!error && <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>}
    {job ? <Card><ActivityIndicator color={p.accent} /><Label style={{ marginTop: 15 }}>{progress >= 0.46 ? 'Melhorando a leitura do cupom…' : 'Lendo o cupom…'}</Label><Progress value={progress} /><Muted style={{ marginTop: 14 }}>Se o total estiver difícil de ler, o app tenta outros modos de reconhecimento. Nenhuma despesa será salva automaticamente.</Muted><Button label="Cancelar leitura" secondary onPress={() => { setJob(null); setError('Leitura cancelada. Você pode tentar novamente ou preencher os dados na revisão.'); }} /></Card> : <>
      {parsed && <Card><Label>Dados sugeridos</Label><Text style={{ color: p.text, fontSize: 20, fontWeight: '700', marginTop: 7 }}>{parsed.merchant}</Text><Amount>{parsed.amountCents ? formatMoney(parsed.amountCents) : 'Total não identificado'}</Amount>{!!parsed.totalMethod && parsed.totalMethod !== 'user-selection' && <Muted style={{ color: p.accent, marginBottom: 10 }}>Total preenchido automaticamente</Muted>}<Muted>Data: {parsed.draft.date} · Categoria: {parsed.category}</Muted>{parsed.warnings.map(warning => <Muted key={warning} style={{ color: p.yellow, marginTop: 12 }}>{warning}</Muted>)}{!!result && result.confidence < 45 && <Muted style={{ color: p.yellow, marginTop: 12 }}>A imagem apresentou baixa confiança de leitura. Confira cada campo com atenção.</Muted>}</Card>}
      {parsed && !parsed.amountCents && parsed.amountOptions.length > 0 && <Card><Label>Valores encontrados na foto</Label><Muted>Não identifiquei qual deles é o total. Toque somente no valor que corresponde ao total da compra, ou preencha na revisão.</Muted>{parsed.amountOptions.map(option => <View key={option.amountCents} style={{ marginTop: 14 }}><Muted style={{ marginBottom: 7 }}>{option.label}</Muted><Button label={`Usar ${formatMoney(option.amountCents)}`} secondary onPress={() => setParsed(selectReceiptAmount(parsed, option.amountCents))} /></View>)}</Card>}
      {asset && <Button label={pendingAction === 'save' ? 'Salvando…' : 'Salvar despesa'} icon="save-outline" onPress={() => submit('save')} disabled={!parsed?.amountCents || picking || actionBusy} />}
      {asset && <Button label={pendingAction === 'review' ? 'Preparando…' : 'Revisar despesa'} secondary icon="create-outline" onPress={() => submit('review')} disabled={picking || actionBusy} />}
      {asset && <Button label="Ler esta foto novamente" secondary onPress={() => { setResult(null); setParsed(null); setProgress(0); setError(''); setJob({ id: uid(), image: `data:image/jpeg;base64,${asset.base64}` }); }} disabled={picking || actionBusy} />}
      {Platform.OS !== 'web' && <Button label={picking ? 'Preparando foto…' : asset ? 'Fotografar novamente' : 'Fotografar cupom'} icon="camera-outline" onPress={() => select(true)} disabled={picking || actionBusy} />}
      <Button label={picking ? 'Preparando foto…' : 'Escolher foto da galeria'} secondary icon="images-outline" onPress={() => select(false)} disabled={picking || actionBusy} />
    </>}
    <Button label="Voltar sem salvar" secondary onPress={onClose} disabled={picking || actionBusy} />
    {result?.text ? <Card><Label>Texto reconhecido</Label><Text selectable style={{ color: p.muted, fontSize: 12, lineHeight: 19 }}>{result.text.slice(0, 6000)}</Text></Card> : null}
  </ScrollView>{job && <Engine key={job.id} job={job} onProgress={setProgress} onResult={recognized} onError={failed} />}</View></Modal>;
}
