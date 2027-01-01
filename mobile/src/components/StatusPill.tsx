import { StyleSheet, Text, View } from 'react-native';
import { Palette } from '../constants/palette';
import type { ChequeStatus, TimingCategory } from '../types/cheque';

export function StatusPill({ status }: { status: ChequeStatus }) {
  const palette =
    status === 'cleared'
      ? { bg: Palette.emeraldBg, border: Palette.emeraldBorder, text: Palette.emeraldText, label: 'Cleared' }
      : status === 'bounced'
        ? { bg: Palette.roseBg, border: Palette.roseBorder, text: Palette.roseText, label: 'Bounced' }
        : status === 'cancelled'
          ? { bg: Palette.slateBg, border: Palette.border, text: Palette.muted, label: 'Cancelled' }
          : { bg: Palette.amberBg, border: Palette.amberBorder, text: Palette.amberText, label: 'Pending' };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.label, { color: palette.text }]}>{palette.label}</Text>
    </View>
  );
}

export function TimingPill({ category, label }: { category: TimingCategory; label: string }) {
  const palette =
    category === 'overdue'
      ? { bg: Palette.roseBg, border: Palette.roseBorder, text: Palette.roseText }
      : category === 'due_today'
        ? { bg: Palette.amberBg, border: Palette.amberBorder, text: Palette.amberText }
        : category === 'post_dated'
          ? { bg: Palette.accentSoft, border: Palette.accentBorder, text: Palette.accent }
          : { bg: Palette.slateBg, border: Palette.border, text: Palette.muted };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
