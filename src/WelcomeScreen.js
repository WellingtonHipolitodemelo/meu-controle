import React from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Icon, palette as p } from './ui';

function FinanceDrawing() {
  const { width } = useWindowDimensions();
  const scale = Math.min(1, Math.max(0.5, (width - 48) / 320));
  return <View accessible accessibilityRole="image" accessibilityLabel="Ilustração de um cartão, boletos, notas de dinheiro e moedas" style={{ height: 290 * scale, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
    <View style={[styles.scene, { transform: [{ scale }] }]}>
      <View style={styles.halo} />
      <View style={styles.orbit} />
      <View style={styles.bill}>
        <View style={styles.billHeading}><Icon name="receipt-outline" color="#63708C" size={21} /><Text style={styles.billLabel}>BOLETO</Text></View>
        <View style={[styles.paperLine, { width: 82 }]} /><View style={[styles.paperLine, { width: 57 }]} />
        <Text style={styles.billAmount}>R$ 125,00</Text>
        <View style={styles.barcode}>{Array.from({ length: 24 }, (_, i) => <View key={i} style={{ width: i % 3 === 0 ? 3 : 1.5, height: 28, backgroundColor: '#34435A' }} />)}</View>
        <Text style={styles.billFoot}>SUAS CONTAS EM DIA</Text>
      </View>
      <View style={styles.banknote}><View style={styles.noteBorder}><Text style={styles.noteCorner}>R$</Text><View style={styles.noteCircle}><Text style={styles.noteAmount}>50</Text></View><Icon name="leaf-outline" color="#1B6650" size={22} /></View></View>
      <View style={styles.card}>
        <View style={styles.cardTop}><Text style={styles.cardBrand}>Meu Controle.</Text><Icon name="wifi-outline" color="#C7F9E8" size={22} /></View>
        <View style={styles.chip}><View style={styles.chipLine} /><View style={[styles.chipLine, { width: 1, height: '100%' }]} /></View>
        <Text style={styles.cardNumber}>••••  ••••  ••••  2026</Text>
        <View style={styles.cardBottom}><Text style={styles.cardOwner}>SEU PRÓXIMO PASSO</Text><View style={{ flexDirection: 'row' }}><View style={styles.cardCircle} /><View style={[styles.cardCircle, { marginLeft: -9, opacity: 0.45 }]} /></View></View>
      </View>
      <View style={[styles.coin, { right: 15, bottom: 32 }]}><Text style={styles.coinText}>$</Text></View>
      <View style={[styles.coin, { right: 48, bottom: 9, width: 43, height: 43 }]}><Text style={[styles.coinText, { fontSize: 22 }]}>$</Text></View>
      <View style={styles.spark}><Icon name="sparkles" size={22} color={p.accent} /></View>
      <View style={styles.dot} />
    </View>
  </View>;
}

export default function WelcomeScreen({ onEnter, busy, error }) {
  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
    <StatusBar barStyle="light-content" backgroundColor={p.bg} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.brandRow}><View style={styles.brandIcon}><Icon name="wallet-outline" size={23} /></View><Text style={styles.brand}>Meu Controle<Text style={{ color: p.accent }}>.</Text></Text></View>
      <View style={styles.hero}><FinanceDrawing /><Text style={styles.eyebrow}>MAIS CLAREZA. MAIS TRANQUILIDADE.</Text><Text accessibilityRole="header" style={styles.title}>Seu dinheiro,{ '\n' }suas possibilidades<Text style={{ color: p.accent }}>.</Text></Text><Text style={styles.subtitle}>Organize seus gastos, acompanhe suas contas e dê espaço aos seus planos.</Text>
        <View style={styles.tags}>{[['wallet-outline', 'Controle'], ['receipt-outline', 'Praticidade'], ['flag-outline', 'Conquistas']].map(([icon, label]) => <View key={label} style={styles.tag}><Icon name={icon} size={16} /><Text style={styles.tagText}>{label}</Text></View>)}</View>
      </View>
      <View style={styles.footer}>{!!error && <Text accessibilityRole="alert" style={{ color: p.red, marginBottom: 14 }}>{error}</Text>}<Button label={busy ? 'Entrando…' : 'Entrar'} icon="arrow-forward-outline" onPress={onEnter} disabled={busy} /><View style={styles.privacy}><Icon name="shield-checkmark-outline" color={p.muted} size={14} /><Text style={styles.privacyText}>Gratuito. Entre com sua conta.</Text></View></View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: p.bg },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 22 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  brandIcon: { backgroundColor: '#17392F', padding: 9, borderRadius: 13 },
  brand: { color: p.text, fontSize: 22, fontWeight: '800' },
  hero: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 20 },
  eyebrow: { color: p.accent, fontWeight: '700', letterSpacing: 1.5, fontSize: 9, textAlign: 'center', marginTop: 12 },
  title: { color: p.text, fontSize: 32, lineHeight: 39, fontWeight: '800', textAlign: 'center', marginTop: 14 },
  subtitle: { color: p.muted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 14, maxWidth: 315 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 24 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tagText: { color: '#CBD6E5', fontSize: 10, fontWeight: '600' },
  footer: { paddingTop: 12 },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  privacyText: { color: p.muted, fontSize: 10 },
  scene: { width: 320, height: 290 },
  halo: { position: 'absolute', width: 250, height: 250, borderRadius: 125, backgroundColor: '#142C30', left: 35, top: 18 },
  orbit: { position: 'absolute', width: 280, height: 280, borderRadius: 140, borderWidth: 1, borderColor: '#254047', left: 20, top: 3 },
  bill: { position: 'absolute', left: 37, top: 17, width: 135, height: 185, padding: 15, backgroundColor: '#EDF3FC', borderRadius: 10, transform: [{ rotate: '-13deg' }] },
  billHeading: { flexDirection: 'row', gap: 7, alignItems: 'center', marginBottom: 15 },
  billLabel: { color: '#52617B', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  paperLine: { height: 4, backgroundColor: '#C9D4E3', marginBottom: 7, borderRadius: 2 },
  billAmount: { color: '#29374F', fontSize: 16, fontWeight: '800', marginVertical: 10 },
  barcode: { flexDirection: 'row', gap: 2, overflow: 'hidden' },
  billFoot: { color: '#63708C', fontSize: 6, letterSpacing: 0.5, marginTop: 9 },
  banknote: { position: 'absolute', right: 16, top: 56, width: 169, height: 88, padding: 7, backgroundColor: '#80DCAD', borderRadius: 9, transform: [{ rotate: '19deg' }] },
  noteBorder: { flex: 1, borderWidth: 1, borderColor: '#3E9B73', borderRadius: 6, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  noteCorner: { color: '#1B6650', fontSize: 14, fontWeight: '800' },
  noteCircle: { backgroundColor: '#65C697', width: 53, height: 53, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  noteAmount: { color: '#1B6650', fontSize: 28, fontWeight: '800' },
  card: { position: 'absolute', left: 34, top: 117, width: 238, height: 145, padding: 18, borderRadius: 18, backgroundColor: '#276E61', borderWidth: 1, borderColor: '#57A78B', transform: [{ rotate: '-6deg' }] },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardBrand: { color: '#ECFFF8', fontWeight: '700', fontSize: 12 },
  chip: { width: 30, height: 23, backgroundColor: '#EACB89', borderRadius: 5, marginTop: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  chipLine: { position: 'absolute', height: 1, width: '100%', backgroundColor: '#AC8B51' },
  cardNumber: { color: '#E4FFF2', fontSize: 14, letterSpacing: 2, marginTop: 10 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 9 },
  cardOwner: { color: '#C2E6D8', fontSize: 7, letterSpacing: 1.5 },
  cardCircle: { backgroundColor: '#AAE7CD', width: 21, height: 21, borderRadius: 11 },
  coin: { position: 'absolute', width: 53, height: 53, borderRadius: 27, backgroundColor: '#F4C56E', borderWidth: 4, borderColor: '#DDA750', alignItems: 'center', justifyContent: 'center' },
  coinText: { color: '#8C5E1D', fontSize: 29, fontWeight: '800' },
  spark: { position: 'absolute', right: 15, top: 15 },
  dot: { position: 'absolute', left: 14, bottom: 49, width: 7, height: 7, borderRadius: 4, backgroundColor: '#83ACF4' },
});
