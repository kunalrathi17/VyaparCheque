import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar, X } from 'lucide-react-native';
import { parseISODateParts } from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { formatDateIN, formatLocalDateISO, getTodayISO } from '../utils/cashflow';

interface DatePickerFieldProps {
  label?: string;
  value: string;
  onChange: (nextIso: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  compact?: boolean;
}

function isoToLocalDate(iso: string): Date {
  const parts = parseISODateParts(iso || getTodayISO());
  if (!parts) return new Date();
  return new Date(parts.year, parts.month - 1, parts.day);
}

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  allowClear = false,
  compact = false,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const [iosDraft, setIosDraft] = useState<Date>(() => isoToLocalDate(value));

  const openPicker = () => {
    setIosDraft(isoToLocalDate(value));
    setOpen(true);
  };

  const handleNativeChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setOpen(false);
      if (event.type === 'set' && selected) {
        onChange(formatLocalDateISO(selected));
      }
      return;
    }
    if (selected) {
      setIosDraft(selected);
    }
  };

  return (
    <View style={compact ? styles.compactContainer : undefined}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        <Pressable
          onPress={openPicker}
          style={({ pressed }) => [
            styles.button,
            compact && styles.buttonCompact,
            pressed && styles.buttonPressed,
          ]}
        >
          <Calendar size={15} color={Palette.muted} />
          <Text
            numberOfLines={1}
            style={[styles.valueText, !value && styles.placeholderText]}
          >
            {value ? formatDateIN(value) : placeholder}
          </Text>
        </Pressable>

        {allowClear && value !== '' && (
          <Pressable
            onPress={() => onChange('')}
            accessibilityLabel="Clear date"
            style={styles.clearButton}
          >
            <X size={14} color={Palette.muted} />
          </Pressable>
        )}
      </View>

      {open && Platform.OS === 'android' && (
        <DateTimePicker
          value={isoToLocalDate(value)}
          mode="date"
          display="default"
          onChange={handleNativeChange}
        />
      )}

      {open && Platform.OS !== 'android' && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <View style={styles.iosOverlay}>
            <View style={styles.iosSheet}>
              <View style={styles.iosHeader}>
                <Pressable onPress={() => setOpen(false)}>
                  <Text style={styles.iosCancel}>Cancel</Text>
                </Pressable>
                <Text style={styles.iosTitle}>{label || 'Select Date'}</Text>
                <Pressable
                  onPress={() => {
                    onChange(formatLocalDateISO(iosDraft));
                    setOpen(false);
                  }}
                >
                  <Text style={styles.iosDone}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={iosDraft}
                mode="date"
                display="spinner"
                onChange={handleNativeChange}
                textColor={Palette.ink}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  compactContainer: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.muted,
    marginBottom: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  button: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 11,
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: 10,
  },
  buttonPressed: {
    backgroundColor: Palette.surfaceSubtle,
  },
  valueText: {
    fontSize: 14,
    fontWeight: '500',
    color: Palette.ink,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  placeholderText: {
    color: Palette.placeholder,
    fontWeight: '400',
  },
  clearButton: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surface,
  },
  iosOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.35)',
    justifyContent: 'flex-end',
  },
  iosSheet: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
  },
  iosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  iosTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Palette.ink,
  },
  iosCancel: {
    fontSize: 15,
    color: Palette.muted,
  },
  iosDone: {
    fontSize: 15,
    fontWeight: '600',
    color: Palette.accent,
  },
});
