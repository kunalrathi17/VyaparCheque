import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, Camera, Image as ImageIcon, Trash2, X } from 'lucide-react-native';
import {
  CHEQUE_STATUSES,
  MAX_BOUNCE_REASON_LENGTH,
  MAX_CHEQUE_NOTES_LENGTH,
  MAX_CURRENCY_AMOUNT,
  MAX_PAYEE_NAME_LENGTH,
  isValidChequeNumber,
  normalizeStatusFields,
  paiseToRupeesNumber,
  parseCurrencyToPaise,
} from '../../../shared/ledgerRules';
import { Palette } from '../constants/palette';
import { useLedger } from '../context/LedgerContext';
import type { ChequeRecord, ChequeStatus } from '../types/cheque';
import { formatDateIN, formatINR, getTodayISO } from '../utils/cashflow';
import {
  captureChequePhotoFromCamera,
  pickChequePhotoFromGallery,
} from '../utils/photoCapture';
import { DatePickerField } from './DatePickerField';

function createOperationId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = '0123456789abcdef';
  const bytes = new Array<number>(16);
  for (let i = 0; i < 16; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  let out = '';
  for (let i = 0; i < 16; i += 1) {
    if (i === 4 || i === 6 || i === 8 || i === 10) out += '-';
    out += hex[(bytes[i] >> 4) & 0x0f] + hex[bytes[i] & 0x0f];
  }
  return out;
}

interface DrawerTargetData {
  mode: 'create' | 'edit' | 'duplicate';
  cheque?: ChequeRecord;
  defaultDate?: string;
  defaultPayee?: string;
}

export function ChequeFormModal() {
  const { drawerTarget, closeDrawer } = useLedger();

  if (!drawerTarget) return null;

  const formKey = `${drawerTarget.mode}:${drawerTarget.cheque?.id ?? 'new'}:${drawerTarget.defaultDate ?? ''}:${drawerTarget.defaultPayee ?? ''}`;

  return (
    <ChequeFormModalContent
      key={formKey}
      drawerTarget={drawerTarget}
      onClose={closeDrawer}
    />
  );
}

function ChequeFormModalContent({
  drawerTarget,
  onClose,
}: {
  drawerTarget: DrawerTargetData;
  onClose: () => void;
}) {
  const { cheques, knownParties, loadChequeDetail, saveCheque } = useLedger();

  const mode = drawerTarget.mode;
  const targetCheque = drawerTarget.cheque;
  const todayISO = getTodayISO();

  const isEdit = mode === 'edit' && Boolean(targetCheque);
  const isDuplicate = mode === 'duplicate' && Boolean(targetCheque);

  const [chequeNumber, setChequeNumber] = useState(() =>
    isEdit && targetCheque ? targetCheque.chequeNumber : ''
  );
  const [payeeName, setPayeeName] = useState(() =>
    (isEdit || isDuplicate) && targetCheque
      ? targetCheque.payeeName
      : drawerTarget.defaultPayee ?? ''
  );
  const [amountInput, setAmountInput] = useState(() =>
    (isEdit || isDuplicate) && targetCheque ? String(targetCheque.amount) : ''
  );
  const [issueDate, setIssueDate] = useState(() =>
    isEdit && targetCheque ? targetCheque.issueDate : todayISO
  );
  const [chequeDate, setChequeDate] = useState(() =>
    isEdit && targetCheque
      ? targetCheque.chequeDate
      : drawerTarget.defaultDate || todayISO
  );
  const [status, setStatus] = useState<ChequeStatus>(() =>
    isEdit && targetCheque ? targetCheque.status : 'pending'
  );
  const [clearedDate, setClearedDate] = useState(() =>
    isEdit && targetCheque?.clearedDate ? targetCheque.clearedDate : todayISO
  );
  const [bounceDate, setBounceDate] = useState(() =>
    isEdit && targetCheque?.bounceDate ? targetCheque.bounceDate : todayISO
  );
  const [bounceReason, setBounceReason] = useState(() =>
    isEdit && targetCheque?.bounceReason ? targetCheque.bounceReason : ''
  );
  const [notes, setNotes] = useState(() =>
    (isEdit || isDuplicate) && targetCheque ? targetCheque.notes : ''
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(() =>
    isEdit && targetCheque ? targetCheque.photoDataUrl : undefined
  );
  const [photoName, setPhotoName] = useState<string | undefined>(() =>
    isEdit && targetCheque ? targetCheque.photoName : undefined
  );
  const [photoModified, setPhotoModified] = useState(false);
  const [loadingPhoto, setLoadingPhoto] = useState(() =>
    Boolean(isEdit && targetCheque?.hasPhoto && !targetCheque?.photoDataUrl)
  );
  const [photoBusy, setPhotoBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictLatest, setConflictLatest] = useState<ChequeRecord | null>(null);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | undefined>(() =>
    isEdit && targetCheque ? targetCheque.updatedAt : undefined
  );
  const [isSaving, setIsSaving] = useState(false);

  const pendingOperationIdRef = useRef<string | undefined>(
    isEdit ? undefined : createOperationId()
  );

  const editPhotoChequeId =
    isEdit && targetCheque?.hasPhoto && !targetCheque?.photoDataUrl ? targetCheque.id : null;

  useEffect(() => {
    if (!editPhotoChequeId) return;
    let active = true;
    void loadChequeDetail(editPhotoChequeId)
      .then((detail) => {
        if (!active || !detail.photoDataUrl) return;
        setPhotoDataUrl(detail.photoDataUrl);
        setPhotoName(detail.photoName ?? undefined);
      })
      .finally(() => {
        if (active) setLoadingPhoto(false);
      });
    return () => {
      active = false;
    };
  }, [editPhotoChequeId, loadChequeDetail]);

  const parsedAmountPaise = useMemo(
    () => parseCurrencyToPaise(amountInput),
    [amountInput]
  );

  const duplicateChequeWarning = useMemo(() => {
    const clean = chequeNumber.trim();
    if (!isValidChequeNumber(clean)) return null;
    const match = cheques.find(
      (c) => c.chequeNumber === clean && (mode !== 'edit' || c.id !== targetCheque?.id)
    );
    if (!match) return null;
    return `Cheque #${clean} is already recorded for ${match.payeeName} (${formatINR(match.amount)}).`;
  }, [chequeNumber, cheques, mode, targetCheque?.id]);

  const filteredPayeeSuggestions = useMemo(() => {
    const q = payeeName.trim().toLowerCase();
    if (!q) return knownParties.slice(0, 6);
    const matches = knownParties.filter(
      (name) => name.toLowerCase().includes(q) && name.toLowerCase() !== q
    );
    return matches.slice(0, 6);
  }, [knownParties, payeeName]);

  const handleCaptureCamera = async () => {
    setFormError(null);
    setPhotoBusy(true);
    try {
      const res = await captureChequePhotoFromCamera();
      if (res) {
        setPhotoDataUrl(res.dataUrl);
        setPhotoName(res.fileName);
        setPhotoModified(true);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Camera capture failed.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePickGallery = async () => {
    setFormError(null);
    setPhotoBusy(true);
    try {
      const res = await pickChequePhotoFromGallery();
      if (res) {
        setPhotoDataUrl(res.dataUrl);
        setPhotoName(res.fileName);
        setPhotoModified(true);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not select photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl(undefined);
    setPhotoName(undefined);
    setPhotoModified(true);
  };

  const handleReloadLatestAfterConflict = () => {
    if (!conflictLatest) return;
    setChequeNumber(conflictLatest.chequeNumber);
    setPayeeName(conflictLatest.payeeName);
    setAmountInput(String(conflictLatest.amount));
    setIssueDate(conflictLatest.issueDate);
    setChequeDate(conflictLatest.chequeDate);
    setStatus(conflictLatest.status);
    setClearedDate(conflictLatest.clearedDate || todayISO);
    setBounceDate(conflictLatest.bounceDate || todayISO);
    setBounceReason(conflictLatest.bounceReason || '');
    setNotes(conflictLatest.notes);
    setExpectedUpdatedAt(conflictLatest.updatedAt);
    setConflictLatest(null);
    setFormError(null);
  };

  const handleSubmit = async () => {
    if (isSaving) return;
    setFormError(null);

    const cleanChequeNumber = chequeNumber.replace(/\D/g, '').trim();
    if (!isValidChequeNumber(cleanChequeNumber)) {
      setFormError('Cheque number must be exactly 6 digits.');
      return;
    }

    const cleanPayee = payeeName.trim();
    if (!cleanPayee) {
      setFormError('Enter the payee / vendor name.');
      return;
    }
    if (cleanPayee.length > MAX_PAYEE_NAME_LENGTH) {
      setFormError(`Payee name must be ${MAX_PAYEE_NAME_LENGTH} characters or less.`);
      return;
    }

    const paise = parseCurrencyToPaise(amountInput);
    if (paise === null) {
      setFormError(
        `Enter a valid cheque amount greater than ₹0 up to ${formatINR(MAX_CURRENCY_AMOUNT)}.`
      );
      return;
    }

    const cleanNotes = notes.trim();
    if (cleanNotes.length > MAX_CHEQUE_NOTES_LENGTH) {
      setFormError(`Notes must be ${MAX_CHEQUE_NOTES_LENGTH} characters or less.`);
      return;
    }

    const statusCheck = normalizeStatusFields({
      status,
      clearedDate: status === 'cleared' ? clearedDate : undefined,
      bounceDate: status === 'bounced' ? bounceDate : undefined,
      bounceReason: status === 'bounced' ? bounceReason : undefined,
    });
    if (!statusCheck.ok) {
      setFormError(statusCheck.error);
      return;
    }

    setIsSaving(true);
    try {
      const existingId = mode === 'edit' ? targetCheque?.id : undefined;
      const preserveExistingPhoto =
        mode === 'edit' && Boolean(targetCheque?.hasPhoto) && !photoModified;

      const res = await saveCheque(
        {
          chequeNumber: cleanChequeNumber,
          payeeName: cleanPayee,
          amount: paiseToRupeesNumber(paise),
          issueDate,
          chequeDate,
          status: statusCheck.value.status,
          clearedDate: statusCheck.value.clearedDate ?? undefined,
          bounceDate: statusCheck.value.bounceDate ?? undefined,
          bounceReason: statusCheck.value.bounceReason ?? undefined,
          notes: cleanNotes,
          photoDataUrl: preserveExistingPhoto ? undefined : photoDataUrl,
          photoName: preserveExistingPhoto ? undefined : photoName,
          preserveExistingPhoto,
          operationId: existingId ? undefined : pendingOperationIdRef.current,
        },
        existingId,
        {
          operationId: existingId ? undefined : pendingOperationIdRef.current,
          expectedUpdatedAt,
        }
      );

      if (res.cheque) {
        onClose();
        return;
      }

      if (res.conflictLatest) {
        setConflictLatest(res.conflictLatest);
        setExpectedUpdatedAt(res.conflictLatest.updatedAt);
      }
      setFormError(res.error || 'Could not save cheque.');
    } finally {
      setIsSaving(false);
    }
  };

  const title =
    mode === 'edit' && targetCheque
      ? `Edit Cheque #${targetCheque.chequeNumber}`
      : mode === 'duplicate'
        ? 'Duplicate Cheque'
        : 'Record New Cheque';

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>{title}</Text>
            <Text style={styles.headerSub}>
              {mode === 'edit'
                ? 'Update details, status, or cheque leaf image.'
                : 'Log an issued cheque to track bank balance coverage.'}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityLabel="Close form"
          >
            <X size={20} color={Palette.ink} />
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {conflictLatest && (
              <View style={styles.conflictCard}>
                <View style={styles.conflictHeader}>
                  <AlertTriangle size={16} color={Palette.amberText} />
                  <Text style={styles.conflictTitle}>
                    Updated elsewhere before your save
                  </Text>
                </View>
                <Text style={styles.conflictBody}>
                  Latest server copy: {conflictLatest.payeeName} ·{' '}
                  {formatINR(conflictLatest.amount)} · {conflictLatest.status.toUpperCase()} (due{' '}
                  {formatDateIN(conflictLatest.chequeDate)}). Saving again will overwrite it, or
                  load the latest values first.
                </Text>
                <Pressable
                  onPress={handleReloadLatestAfterConflict}
                  style={styles.conflictBtn}
                >
                  <Text style={styles.conflictBtnText}>Load latest values into form</Text>
                </Pressable>
              </View>
            )}

            {formError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Cheque Number (6 digits) *</Text>
              <TextInput
                value={chequeNumber}
                onChangeText={(val) => setChequeNumber(val.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="e.g. 482910"
                placeholderTextColor={Palette.placeholder}
                style={[styles.input, styles.monoInput]}
              />
              {duplicateChequeWarning && (
                <Text style={styles.warnHint}>{duplicateChequeWarning}</Text>
              )}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Payee / Party Name *</Text>
              <TextInput
                value={payeeName}
                onChangeText={setPayeeName}
                maxLength={MAX_PAYEE_NAME_LENGTH}
                placeholder="Vendor or supplier name"
                placeholderTextColor={Palette.placeholder}
                style={styles.input}
              />
              {filteredPayeeSuggestions.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                  keyboardShouldPersistTaps="handled"
                >
                  {filteredPayeeSuggestions.map((party) => (
                    <Pressable
                      key={party}
                      onPress={() => setPayeeName(party)}
                      style={styles.suggestionChip}
                    >
                      <Text style={styles.suggestionChipText}>{party}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Amount (₹ INR) *</Text>
              <TextInput
                value={amountInput}
                onChangeText={setAmountInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Palette.placeholder}
                style={[styles.input, styles.monoInput]}
              />
              {parsedAmountPaise !== null && (
                <Text style={styles.amountPreview}>
                  Formatted: {formatINR(paiseToRupeesNumber(parsedAmountPaise))}
                </Text>
              )}
            </View>

            <View style={styles.dateRow}>
              <View style={styles.dateCol}>
                <DatePickerField
                  label="Issue Date *"
                  value={issueDate}
                  onChange={setIssueDate}
                />
              </View>
              <View style={styles.dateCol}>
                <DatePickerField
                  label="Cheque Date *"
                  value={chequeDate}
                  onChange={setChequeDate}
                />
              </View>
            </View>

            {chequeDate < issueDate && (
              <Text style={styles.warnHint}>
                Cheque Date is earlier than Issue Date — double check if intentional.
              </Text>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Status</Text>
              <View style={styles.statusGrid}>
                {CHEQUE_STATUSES.map((opt) => {
                  const active = status === opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => setStatus(opt)}
                      style={[styles.statusOption, active && styles.statusOptionActive]}
                    >
                      <Text
                        style={[
                          styles.statusOptionText,
                          active && styles.statusOptionTextActive,
                        ]}
                      >
                        {opt.charAt(0).toUpperCase() + opt.slice(1)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {status === 'cleared' && (
              <View style={styles.subCard}>
                <DatePickerField
                  label="Cleared Date *"
                  value={clearedDate}
                  onChange={setClearedDate}
                />
              </View>
            )}

            {status === 'bounced' && (
              <View style={styles.subCard}>
                <DatePickerField
                  label="Bounce Date *"
                  value={bounceDate}
                  onChange={setBounceDate}
                />
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Bounce Reason *</Text>
                  <TextInput
                    value={bounceReason}
                    onChangeText={setBounceReason}
                    maxLength={MAX_BOUNCE_REASON_LENGTH}
                    placeholder="e.g. Insufficient funds, signature differs"
                    placeholderTextColor={Palette.placeholder}
                    style={styles.input}
                  />
                </View>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Invoice / Reference Notes</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                maxLength={MAX_CHEQUE_NOTES_LENGTH}
                multiline
                numberOfLines={3}
                placeholder="Bill number, bank remarks, or reminder..."
                placeholderTextColor={Palette.placeholder}
                style={[styles.input, styles.notesInput]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Cheque Leaf Photo (Optional)</Text>
              <View style={styles.photoBtnRow}>
                <Pressable
                  onPress={handleCaptureCamera}
                  disabled={photoBusy || loadingPhoto}
                  style={styles.photoBtn}
                >
                  <Camera size={16} color={Palette.accent} />
                  <Text style={styles.photoBtnText}>Camera</Text>
                </Pressable>
                <Pressable
                  onPress={handlePickGallery}
                  disabled={photoBusy || loadingPhoto}
                  style={styles.photoBtn}
                >
                  <ImageIcon size={16} color={Palette.accent} />
                  <Text style={styles.photoBtnText}>Gallery</Text>
                </Pressable>
                {photoDataUrl && (
                  <Pressable onPress={handleRemovePhoto} style={styles.photoRemoveBtn}>
                    <Trash2 size={15} color={Palette.roseText} />
                    <Text style={styles.photoRemoveText}>Remove</Text>
                  </Pressable>
                )}
              </View>

              {(photoBusy || loadingPhoto) && (
                <View style={styles.photoLoading}>
                  <ActivityIndicator size="small" color={Palette.accent} />
                  <Text style={styles.photoLoadingText}>
                    {loadingPhoto ? 'Loading existing photo...' : 'Compressing cheque photo...'}
                  </Text>
                </View>
              )}

              {photoDataUrl && !photoBusy && (
                <View style={styles.photoPreviewBox}>
                  <Image
                    source={{ uri: photoDataUrl }}
                    style={styles.photoPreview}
                    resizeMode="cover"
                  />
                  {photoName ? (
                    <Text style={styles.photoCaption} numberOfLines={1}>
                      {photoName}
                    </Text>
                  ) : null}
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={isSaving || photoBusy}
              style={[styles.saveBtn, (isSaving || photoBusy) && styles.btnDisabled]}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={Palette.white} />
              ) : (
                <Text style={styles.saveBtnText}>
                  {mode === 'edit' ? 'Save Changes' : 'Save Cheque'}
                </Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Palette.surface },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Palette.borderSubtle,
  },
  headerTextWrap: { flex: 1 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: Palette.ink },
  headerSub: { fontSize: 12, color: Palette.muted, marginTop: 2 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  conflictCard: {
    backgroundColor: Palette.amberBg,
    borderWidth: 1,
    borderColor: Palette.amberBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  conflictHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  conflictTitle: { fontSize: 13, fontWeight: '700', color: Palette.amberText },
  conflictBody: { fontSize: 12, lineHeight: 17, color: Palette.amberText },
  conflictBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.amberBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  conflictBtnText: { fontSize: 12, fontWeight: '700', color: Palette.amberText },
  errorBox: {
    backgroundColor: Palette.roseBg,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    borderRadius: 10,
    padding: 10,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: Palette.roseText },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Palette.ink },
  input: {
    minHeight: 42,
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderColor: Palette.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Palette.ink,
  },
  monoInput: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  notesInput: { minHeight: 80, textAlignVertical: 'top' },
  warnHint: { fontSize: 12, fontWeight: '500', color: Palette.amberText },
  amountPreview: { fontSize: 12, fontWeight: '600', color: Palette.emeraldText },
  chipsRow: { gap: 8, paddingTop: 2 },
  suggestionChip: {
    backgroundColor: Palette.accentSoft,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  suggestionChipText: { fontSize: 12, fontWeight: '600', color: Palette.accent },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateCol: { flex: 1 },
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusOption: {
    flexGrow: 1,
    minWidth: '22%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    backgroundColor: Palette.surfaceSubtle,
  },
  statusOptionActive: {
    backgroundColor: Palette.accent,
    borderColor: Palette.accent,
  },
  statusOptionText: { fontSize: 13, fontWeight: '600', color: Palette.muted },
  statusOptionTextActive: { color: Palette.white },
  subCard: {
    backgroundColor: Palette.surfaceSubtle,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  photoBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.accentBorder,
    backgroundColor: Palette.accentSoft,
  },
  photoBtnText: { fontSize: 13, fontWeight: '600', color: Palette.accent },
  photoRemoveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.roseBorder,
    backgroundColor: Palette.roseBg,
  },
  photoRemoveText: { fontSize: 13, fontWeight: '600', color: Palette.roseText },
  photoLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  photoLoadingText: { fontSize: 12, color: Palette.muted },
  photoPreviewBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.border,
    overflow: 'hidden',
    backgroundColor: Palette.surfaceSubtle,
  },
  photoPreview: { width: '100%', height: 180 },
  photoCaption: {
    fontSize: 11,
    color: Palette.muted,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
    backgroundColor: Palette.surface,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.white,
  },
  cancelBtnText: { fontSize: 14, fontWeight: '600', color: Palette.ink },
  saveBtn: {
    flex: 2,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.accent,
  },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: Palette.white },
});
