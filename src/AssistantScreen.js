import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { applyAssistantProposal, interpretCommand } from './assistant.mjs';
import { Button, Icon, palette as p } from './ui';
import listen from './listen';

const examples = ['Adicione 27 reais a mercado', 'Recebi 2000 de salário', 'Qual meu saldo?', 'Guardei 150 para viagem'];
export default function AssistantScreen({ data, commit, busy }) {
  const [messages, setMessages] = useState([{ role: 'bot', text: 'Fale para registrar um gasto, uma receita ou um aporte em uma meta. Você também pode consultar o saldo do mês. Confira os dados reconhecidos antes de confirmar.' }]);
  const [input, setInput] = useState(''), [pending, setPending] = useState(null), [saving, setSaving] = useState(false);
  const actionLock = useRef(false), scroll = useRef(null);
  const [listening, setListening] = useState(false), [typing, setTyping] = useState(false), [voiceError, setVoiceError] = useState('');
  const [voiceStarted, setVoiceStarted] = useState(false), [permissionBlocked, setPermissionBlocked] = useState(false);
  const voiceController = useRef(null);
  const voiceLock = useRef(false), mounted = useRef(true), latestData = useRef(data);
  latestData.current = data;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; voiceController.current?.abort(); }; }, []);
  function append(...items) { setMessages(old => [...old, ...items].slice(-60)); }
  function handleMessage(message) {
    if (!message.trim() || pending || actionLock.current || busy) return;
    const result = interpretCommand(message, latestData.current);
    append({ role: 'user', text: message.trim() }, { role: 'bot', text: result.text });
    setInput(''); if (result.type === 'proposal') setPending(result);
  }
  function send() { if (!voiceLock.current) handleMessage(input); }
  async function speak() {
    if (voiceLock.current || actionLock.current || busy || pending) return;
    voiceLock.current = true; setListening(true); setVoiceStarted(false); setPermissionBlocked(false); setVoiceError(''); Keyboard.dismiss();
    const controller = new AbortController(); voiceController.current = controller;
    try {
      const transcript = await listen({ signal: controller.signal, onStart: () => { if (mounted.current) setVoiceStarted(true); } });
      if (mounted.current && !controller.signal.aborted && transcript) handleMessage(transcript);
    } catch (error) { if (mounted.current) { setVoiceError(error.message); setPermissionBlocked(error.code === 'speech/not-allowed'); } }
    finally { voiceController.current = null; voiceLock.current = false; if (mounted.current) { setListening(false); setVoiceStarted(false); } }
  }
  async function confirm() {
    if (!pending || actionLock.current || busy) return;
    actionLock.current = true; setSaving(true);
    try {
      const saved = await commit(state => applyAssistantProposal(state, pending), 'Pedido do assistente salvo.', { throwOnError: true });
      if (!saved) throw new Error('Aguarde a gravação em andamento e tente novamente.');
      append({ role: 'bot', text: pending.action === 'goal' ? 'Valor guardado! A reserva e o progresso da meta foram atualizados em Planejamento.' : 'Pronto! Registro salvo. Você pode conferir ou editar no Histórico.' }); setPending(null);
    } catch (error) { append({ role: 'bot', text: `Não consegui salvar: ${error.message} Você pode cancelar este pedido e tentar novamente.` }); }
    finally { actionLock.current = false; setSaving(false); }
  }
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
      <View style={styles.heading}><View accessible accessibilityLabel="Registro por voz" style={styles.voiceIcon}><Icon name="mic" size={28} color="#11372F" /></View><View style={{ flex: 1 }}><Text accessibilityRole="header" style={styles.title}>Registro por voz</Text><Text style={styles.caption}>Fale, confira e confirme</Text></View></View>
      <Text style={styles.hint}>Os pedidos desta tela são limpos ao sair. Os registros que você confirmar continuam salvos na sua conta.</Text>
      <View accessibilityLiveRegion="polite">{messages.map((message, index) => <View key={index} style={[styles.bubble, message.role === 'user' && styles.userBubble]}><Text style={styles.speaker}>{message.role === 'user' ? 'Você' : 'Registro por voz'}</Text><Text selectable style={styles.message}>{message.text}</Text></View>)}</View>
      {pending ? <View style={styles.confirmation}><Text style={styles.confirmTitle}>Está tudo certo?</Text><Text style={styles.hint}>Confira o valor, a data e o destino acima. Só vou gravar quando você confirmar.</Text><Button label={saving ? 'Salvando…' : 'Confirmar e salvar'} icon="checkmark-circle-outline" disabled={busy || saving} onPress={confirm} /><Button label="Cancelar pedido" secondary disabled={busy || saving} onPress={() => { setPending(null); append({ role: 'bot', text: 'Pedido cancelado, sem gravar valores. Envie novamente com os dados corretos.' }); }} /></View> : <View style={styles.examples}>{examples.map(example => <Pressable key={example} accessibilityRole="button" accessibilityLabel={`Exemplo: ${example}`} disabled={busy || saving} onPress={() => { setInput(example); setTyping(true); }} style={styles.example}><Text style={styles.exampleText}>{example}</Text></Pressable>)}</View>}
    </ScrollView>
    <View style={styles.composer}>
      <View style={{ alignItems: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel={listening ? 'Microfone em uso' : 'Falar para registrar'} accessibilityState={{ disabled: !!pending || busy || saving || listening }} disabled={!!pending || busy || saving || listening} onPress={speak} style={({ pressed }) => [styles.microphone, (pressed || !!pending || busy || saving || listening) && { opacity: 0.5 }]}><Icon name={listening ? 'ellipsis-horizontal' : 'mic'} size={32} color="#0D352B" /></Pressable><Text accessibilityLiveRegion="polite" style={styles.micCaption}>{listening ? voiceStarted ? 'Ouvindo… Fale um pedido por vez.' : 'Preparando o microfone…' : pending ? 'Confira o pedido acima para continuar' : 'Toque no microfone e fale seu pedido'}</Text></View>
      {listening && <Button label="Cancelar escuta" secondary compact onPress={() => voiceController.current?.abort()} />}
      {!!voiceError && <Text accessibilityRole="alert" style={styles.voiceError}>{voiceError}</Text>}
      {permissionBlocked && <Button label="Abrir configurações do aplicativo" secondary compact onPress={() => Linking.openSettings().catch(() => setVoiceError('Abra as configurações do Android e autorize o microfone para o Meu Controle.'))} />}
      <Text style={styles.voiceHint}>O serviço de voz do celular converte sua fala em texto e pode usar internet. O pedido só é salvo depois da sua confirmação.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={typing ? 'Ocultar digitação' : 'Digitar pedido'} onPress={() => setTyping(!typing)} disabled={listening} style={{ alignSelf: 'center', minHeight: 35, justifyContent: 'center' }}><Text style={{ color: p.accent, fontSize: 12 }}>{typing ? 'Ocultar digitação' : 'Digitar pedido'}</Text></Pressable>
      {typing && <><TextInput accessibilityLabel="Pedido para registro por voz" placeholder="Ex.: Adicione 27 reais a mercado" placeholderTextColor={p.muted} value={input} onChangeText={setInput} maxLength={300} multiline editable={!pending && !busy && !saving && !listening} style={[styles.input, pending && { opacity: 0.5 }]} /><Button label="Enviar pedido" icon="send-outline" onPress={send} disabled={!input.trim() || !!pending || busy || saving || listening} /></>}
    </View>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  content: { padding: 21, paddingBottom: 16 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 15 },
  title: { color: p.text, fontSize: 22, fontWeight: '800' },
  caption: { color: p.muted, fontSize: 11, marginTop: 4 },
  voiceIcon: { width: 49, height: 49, borderRadius: 25, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center' },
  hint: { color: p.muted, fontSize: 11, lineHeight: 17, marginBottom: 14 },
  bubble: { alignSelf: 'flex-start', maxWidth: '94%', backgroundColor: p.panel, padding: 15, borderRadius: 17, borderTopLeftRadius: 4, marginBottom: 12 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#20483D', borderTopLeftRadius: 17, borderTopRightRadius: 4 },
  speaker: { color: p.accent, fontSize: 10, fontWeight: '700', marginBottom: 6 },
  message: { color: p.text, fontSize: 14, lineHeight: 22 },
  examples: { gap: 8, marginTop: 8 },
  example: { borderWidth: 1, borderColor: p.line, borderRadius: 12, padding: 12, minHeight: 44 },
  exampleText: { color: '#C1CFDF', fontSize: 12 },
  confirmation: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#37836A', backgroundColor: '#142F2B' },
  confirmTitle: { color: p.text, fontWeight: '700', marginBottom: 8 },
  composer: { paddingHorizontal: 21, paddingTop: 12, paddingBottom: 3, borderTopWidth: 1, borderColor: p.line, backgroundColor: p.bg },
  voiceHint: { color: p.muted, fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 6 },
  microphone: { width: 68, height: 68, borderRadius: 34, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#2E886B' },
  micCaption: { color: p.text, fontSize: 11, marginTop: 8, textAlign: 'center' },
  voiceError: { color: p.red, fontSize: 11, lineHeight: 17, marginTop: 10 },
  input: { minHeight: 50, maxHeight: 100, textAlignVertical: 'top', borderWidth: 1, borderColor: p.line, backgroundColor: p.panel, borderRadius: 13, padding: 13, color: p.text, fontSize: 14, marginBottom: 9 },
});
