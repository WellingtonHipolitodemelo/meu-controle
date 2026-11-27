import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

export const palette = { bg: '#0E1522', panel: '#1B2637', raised: '#223147', line: '#304055', text: '#F4F7FC', muted: '#A4B2C6', accent: '#48DBAA', blue: '#6C9EFF', purple: '#B28AFF', red: '#FF8A8A', yellow: '#FFC86A' };
export function Icon({ name, color = palette.accent, size = 24 }) { return <Ionicons name={name} color={color} size={size} />; }
export function Button({ label, onPress, secondary, danger, disabled, icon, compact }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, danger && { backgroundColor: '#803A49' }, compact && { paddingVertical: 10, minHeight: 44 }, (pressed || disabled) && { opacity: disabled ? 0.45 : 0.7 }]}>
    {icon && <Icon name={icon} size={19} color={secondary || danger ? palette.text : '#092B24'} />}<Text style={[s.buttonText, (secondary || danger) && { color: palette.text }]}>{label}</Text>
  </Pressable>;
}
export function Title({ children, subtitle }) { return <View style={{ marginBottom: 22 }}><Text accessibilityRole="header" style={s.title}>{children}</Text>{!!subtitle && <Text style={[s.muted, { marginTop: 8 }]}>{subtitle}</Text>}</View>; }
export function Card({ children, style }) { return <View style={[s.card, style]}>{children}</View>; }
export function Label({ children, style }) { return <Text style={[s.label, style]}>{children}</Text>; }
export function Muted({ children, style }) { return <Text style={[s.muted, style]}>{children}</Text>; }
export function Amount({ children, color = palette.text, large }) { return <Text style={{ color, fontSize: large ? 34 : 23, fontWeight: '800', marginVertical: 8 }}>{children}</Text>; }
export function Row({ children, style }) { return <View style={[s.row, style]}>{children}</View>; }
export function Actions({ children }) { return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>{children}</View>; }
export function Link({ label, onPress, danger, disabled }) { return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 9, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}><Text style={{ color: danger ? palette.red : palette.accent, fontWeight: '700', fontSize: 13 }}>{label}</Text></Pressable>; }
export function Empty({ text = 'Você ainda não tem registros aqui.' }) { return <View style={{ alignItems: 'center', padding: 28, gap: 12 }}><Icon name="file-tray-outline" size={36} color={palette.muted} /><Muted style={{ textAlign: 'center' }}>{text}</Muted></View>; }
export function Progress({ value, color = palette.accent }) { return <View accessibilityLabel={`${Math.round(Math.min(1, Math.max(0, value || 0)) * 100)}%`} style={s.track}><View style={{ width: `${Math.min(1, Math.max(0, value || 0)) * 100}%`, height: '100%', backgroundColor: color, borderRadius: 8 }} /></View>; }
export function Field({ label, value, onChangeText, ...props }) { return <View style={{ marginBottom: 17 }}><Label>{label}</Label><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholderTextColor="#8294AC" style={s.input} {...props} /></View>; }
export function Choice({ label, options, value, onChange, disabled }) { return <View style={{ marginBottom: 17 }}><Label>{label}</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={`${label}: ${option.label}`} accessibilityState={{ selected: value === option.value }} disabled={disabled} onPress={() => onChange(option.value)} style={[s.chip, value === option.value && { backgroundColor: palette.accent, borderColor: palette.accent }]}><Text style={{ color: value === option.value ? '#092B24' : palette.text, fontWeight: '600', fontSize: 13 }}>{option.label}</Text></Pressable>)}</View></View>; }

export function FormDialog({ spec, draft, setDraft, error, busy, onSave, onClose }) {
  return <Modal visible={!!spec} transparent animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}><View style={s.overlay}><View style={s.dialog}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24 }}>
      <Title subtitle={spec?.description}>{spec?.title}</Title>
      {!!spec?.receiptUri && <Image accessibilityLabel="Cupom para conferir os dados" source={{ uri: spec.receiptUri }} resizeMode="contain" style={{ width: '100%', height: 190, marginBottom: 20 }} />}
      {spec?.fields.map(field => field.kind === 'choice' ? <Choice key={field.key} label={field.label} options={typeof field.options === 'function' ? field.options(draft) : field.options} value={draft[field.key] ?? ''} onChange={value => setDraft(old => ({ ...old, [field.key]: value }))} disabled={busy} /> : <Field key={field.key} label={field.label} value={draft[field.key] ?? ''} placeholder={field.placeholder} keyboardType={field.kind === 'money' || field.kind === 'number' ? 'decimal-pad' : field.kind === 'email' ? 'email-address' : 'default'} maxLength={field.maxLength ?? 80} multiline={field.multiline} autoCapitalize={field.kind === 'email' ? 'none' : 'sentences'} editable={!busy} onChangeText={value => setDraft(old => ({ ...old, [field.key]: value }))} />)}
      {!!error && <Text accessibilityRole="alert" style={s.errorText}>{error}</Text>}
      <Button label={busy ? 'Salvando…' : (spec?.saveLabel ?? 'Salvar')} onPress={onSave} disabled={busy} />
      <Button label="Cancelar" secondary onPress={onClose} disabled={busy} />
    </ScrollView>
  </View></View></Modal>;
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.bg },
  root: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  content: { padding: 21, paddingBottom: 40 },
  header: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: palette.text, fontSize: 24, fontWeight: '800' },
  eyebrow: { color: palette.accent, fontSize: 9, letterSpacing: 2, fontWeight: '700', marginBottom: 5 },
  title: { color: palette.text, fontWeight: '800', fontSize: 25 },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 20 },
  label: { color: palette.text, fontSize: 14, fontWeight: '600', marginBottom: 8 },
  card: { padding: 19, backgroundColor: palette.panel, borderRadius: 19, borderWidth: 1, borderColor: palette.line, marginBottom: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  button: { minHeight: 50, paddingHorizontal: 15, paddingVertical: 14, borderRadius: 13, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, marginBottom: 10 },
  buttonText: { color: '#092B24', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  secondary: { backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.line },
  input: { minHeight: 51, color: palette.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 13, backgroundColor: palette.bg, borderWidth: 1, borderColor: palette.line, borderRadius: 12 },
  chip: { minHeight: 44, paddingHorizontal: 13, justifyContent: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: 12, backgroundColor: palette.raised },
  track: { height: 7, width: '100%', backgroundColor: palette.raised, borderRadius: 8, marginTop: 10, overflow: 'hidden' },
  nav: { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: palette.panel, borderTopWidth: 1, borderColor: palette.line },
  navItem: { flex: 1, gap: 5, minHeight: 57, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  menuGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: '2%' },
  menuTile: { width: '32%', minHeight: 152, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 17, borderRadius: 17, marginBottom: 8 },
  menuName: { color: palette.text, textAlign: 'center', fontWeight: '600', fontSize: 13, marginTop: 13, marginBottom: 7 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000000A8', padding: 17 },
  dialog: { width: '100%', maxWidth: 520, maxHeight: '92%', borderRadius: 22, backgroundColor: palette.panel, overflow: 'hidden', borderWidth: 1, borderColor: palette.line },
  notice: { paddingVertical: 11, paddingHorizontal: 15, marginHorizontal: 21, marginBottom: 10, borderRadius: 12, backgroundColor: '#183F35' },
  errorText: { color: palette.red, marginBottom: 16, lineHeight: 21 },
});
