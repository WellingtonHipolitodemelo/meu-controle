import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { firebaseConfigured, firebaseServices } from './firebase';
import { serviceMessage } from './cloud-state.mjs';
import FinanceApp from './FinanceApp';
import ExchangeScreen from './ExchangeScreen';
import WelcomeScreen from './WelcomeScreen';
import { Button, Field, Muted, Title, palette as p, s } from './ui';

export default function AuthGate() {
  const [user, setUser] = useState(null), [checking, setChecking] = useState(firebaseConfigured);
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState('');
  const [mode, setMode] = useState('login'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [publicQuote, setPublicQuote] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true), [accessGranted, setAccessGranted] = useState(false);
  useEffect(() => {
    if (!firebaseConfigured) return;
    try { return onAuthStateChanged(firebaseServices().auth, next => { setUser(next); if (!next) setAccessGranted(false); setPassword(''); setConfirmation(''); setChecking(false); }, problem => { setError(serviceMessage(problem)); setChecking(false); }); }
    catch (problem) { setError(serviceMessage(problem)); setChecking(false); }
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showWelcome || (user && accessGranted)) return false;
      if (busy) return true;
      if (publicQuote) setPublicQuote(false);
      else if (mode !== 'login') changeMode('login');
      else { changeMode('login'); setShowWelcome(true); }
      return true;
    });
    return () => subscription.remove();
  }, [showWelcome, user, accessGranted, busy, publicQuote, mode]);
  function changeMode(next) { setMode(next); setPassword(''); setConfirmation(''); setError(''); setNotice(''); }
  async function submit() {
    if (busy) return;
    setError(''); setNotice('');
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Informe um e-mail válido.'); return; }
    if (mode !== 'reset' && password.length < 6) { setError('Informe uma senha de pelo menos 6 caracteres.'); return; }
    if (mode === 'register' && password !== confirmation) { setError('As senhas não conferem.'); return; }
    setBusy(true);
    try {
      const { auth } = firebaseServices();
      if (mode === 'reset') { await sendPasswordResetEmail(auth, address); setNotice('Se houver uma conta para este e-mail, você receberá as instruções de recuperação.'); }
      else {
        const credential = mode === 'register' ? await createUserWithEmailAndPassword(auth, address, password) : await signInWithEmailAndPassword(auth, address, password);
        setUser(credential.user); setAccessGranted(true);
      }
    } catch (problem) { setError(serviceMessage(problem)); }
    finally { setBusy(false); }
  }
  if (showWelcome) return <WelcomeScreen onEnter={() => { changeMode('login'); setShowWelcome(false); }} />;
  if (checking) return <SafeAreaView style={[s.safe, { justifyContent: 'center' }]}><ActivityIndicator size="large" color={p.accent} /><Muted style={{ textAlign: 'center', marginTop: 15 }}>Preparando o acesso…</Muted></SafeAreaView>;
  if (user && accessGranted) return <FinanceApp key={user.uid} user={user} />;
  if (publicQuote) return <SafeAreaView style={s.safe}><ExchangeScreen /><Button label="Voltar ao acesso" secondary onPress={() => setPublicQuote(false)} /></SafeAreaView>;
  return <SafeAreaView style={s.safe}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center', maxWidth: 480, width: '100%', alignSelf: 'center' }]}>
    <Title subtitle="Suas finanças organizadas e vinculadas à sua conta.">Meu Controle</Title>
    {!firebaseConfigured ? <><Title subtitle="Crie um projeto na sua conta Google, habilite o acesso por e-mail e senha e conecte o banco remoto conforme o guia entregue com o aplicativo.">Conecte seu Firebase</Title><Muted>O login estará disponível após a configuração. Seus registros anteriores permanecem preservados neste aparelho.</Muted></> : <>
      <Title>{mode === 'register' ? 'Criar conta' : mode === 'reset' ? 'Recuperar senha' : 'Entrar na sua conta'}</Title>
      <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254} />
      {mode !== 'reset' && <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} editable={!busy} maxLength={128} />}
      {mode === 'register' && <Field label="Confirmar senha" value={confirmation} onChangeText={setConfirmation} secureTextEntry autoCapitalize="none" autoCorrect={false} editable={!busy} maxLength={128} />}
      {!!error && <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>}{!!notice && <Muted style={{ color: p.accent, marginBottom: 16 }}>{notice}</Muted>}
      <Button label={busy ? 'Aguarde…' : mode === 'register' ? 'Criar conta' : mode === 'reset' ? 'Enviar recuperação' : 'Entrar'} disabled={busy} onPress={submit} />
      <Button label={mode === 'login' ? 'Criar uma conta' : 'Já tenho uma conta'} secondary disabled={busy} onPress={() => changeMode(mode === 'login' ? 'register' : 'login')} />
      {mode === 'login' && <Button label="Esqueci minha senha" secondary disabled={busy} onPress={() => changeMode('reset')} />}
      <Muted>O acesso aos registros exige uma conta e conexão com a internet. Fotos dos cupons permanecem neste aparelho.</Muted>
    </>}
    <Button label="Consultar dólar sem entrar" secondary icon="globe-outline" disabled={busy} onPress={() => setPublicQuote(true)} />
    <Button label="Voltar à tela inicial" secondary disabled={busy} onPress={() => { changeMode('login'); setShowWelcome(true); }} />
  </ScrollView></SafeAreaView>;
}
