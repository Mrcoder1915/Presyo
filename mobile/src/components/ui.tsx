import { useState, type ReactNode } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from './theme';

export function Button({ label, onPress, kind = 'primary', disabled, style }: {
  label: string; onPress(): void; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, styles[kind], (pressed || disabled) && styles.dim, style]}>
      <Text style={[styles.buttonText, kind === 'secondary' && { color: colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export const Note = ({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warn' | 'good' }) => (
  <Text style={[styles.note, tone === 'warn' && styles.warn, tone === 'good' && styles.good]}>{children}</Text>
);

export const Label = ({ children }: { children: ReactNode }) => <Text style={styles.label}>{children}</Text>;

/** A field that opens a searchable list. */
export function Select<T extends string | number>({ value, options, placeholder, searchPlaceholder, onChange }: {
  value: T | null; options: { value: T; label: string; detail?: string }[]; placeholder: string;
  searchPlaceholder?: string; onChange(value: T): void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const chosen = options.find((o) => o.value === value);
  const shown = options.filter((o) => `${o.label} ${o.detail ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  const close = () => { setOpen(false); setQuery(''); };

  return (
    <>
      <Pressable accessibilityRole="button" style={styles.field} onPress={() => setOpen(true)}>
        <Text style={[styles.fieldText, !chosen && { color: colors.muted }]}>{chosen?.label ?? placeholder}</Text>
        <Text style={styles.fieldText}>▾</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          {searchPlaceholder ? (
            <TextInput style={[styles.input, { margin: 12 }]} placeholder={searchPlaceholder}
              placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} />
          ) : null}
          <FlatList data={shown} keyExtractor={(o) => String(o.value)} keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable style={styles.option} onPress={() => { onChange(item.value); close(); }}>
                <Text style={styles.fieldText}>{item.label}</Text>
                {item.detail ? <Text style={styles.note}>{item.detail}</Text> : null}
              </Pressable>
            )} />
          <Button kind="secondary" label="✕" onPress={close} style={{ margin: 12 }} />
        </SafeAreaView>
      </Modal>
    </>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 10 },
  button: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primary: { backgroundColor: colors.accent },
  secondary: { borderWidth: 1, borderColor: colors.accent },
  danger: { backgroundColor: colors.up },
  dim: { opacity: 0.55 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.line },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  label: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 8 },
  note: { fontSize: 13, color: colors.muted },
  warn: { color: colors.warn },
  good: { color: colors.down },
  field: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldText: { fontSize: 16, color: colors.text, flexShrink: 1 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  option: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
