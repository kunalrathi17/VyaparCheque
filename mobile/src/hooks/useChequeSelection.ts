import { useCallback, useMemo, useState } from 'react';
import { MAX_BULK_CHEQUE_IDS } from '../../../shared/ledgerRules';
import type { ChequeRecord } from '../types/cheque';

export function useChequeSelection(availableCheques: ChequeRecord[]) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const availableIdSet = useMemo(
    () => new Set(availableCheques.map((c) => c.id)),
    [availableCheques]
  );

  // Keep only IDs still present in the current register view
  const effectiveSelectedIds = useMemo(
    () => selectedIds.filter((id) => availableIdSet.has(id)),
    [selectedIds, availableIdSet]
  );

  const selectedSet = useMemo(
    () => new Set(effectiveSelectedIds),
    [effectiveSelectedIds]
  );

  const toggleSelection = useCallback(
    (id: string) => {
      setLimitNotice(null);
      setSelectedIds((prev) => {
        const cleaned = prev.filter((item) => availableIdSet.has(item));
        if (cleaned.includes(id)) {
          return cleaned.filter((item) => item !== id);
        }
        if (cleaned.length >= MAX_BULK_CHEQUE_IDS) {
          setLimitNotice(
            `You can clear up to ${MAX_BULK_CHEQUE_IDS} cheques in one batch.`
          );
          return cleaned;
        }
        return [...cleaned, id];
      });
    },
    [availableIdSet]
  );

  const selectAllUpToLimit = useCallback((candidates: ChequeRecord[]) => {
    const eligible = candidates.filter((c) => c.status === 'pending');
    if (eligible.length > MAX_BULK_CHEQUE_IDS) {
      setLimitNotice(
        `Selected first ${MAX_BULK_CHEQUE_IDS} pending cheques (maximum batch size).`
      );
    } else {
      setLimitNotice(null);
    }
    setSelectedIds(eligible.slice(0, MAX_BULK_CHEQUE_IDS).map((c) => c.id));
  }, []);

  const clearSelection = useCallback(() => {
    setLimitNotice(null);
    setSelectedIds([]);
  }, []);

  const retainIds = useCallback((idsToKeep: string[]) => {
    setLimitNotice(null);
    setSelectedIds(idsToKeep.slice(0, MAX_BULK_CHEQUE_IDS));
  }, []);

  return {
    selectedIds: effectiveSelectedIds,
    selectedSet,
    selectedCount: effectiveSelectedIds.length,
    limitNotice,
    dismissLimitNotice: () => setLimitNotice(null),
    toggleSelection,
    selectAllUpToLimit,
    clearSelection,
    retainIds,
    maxBatchSize: MAX_BULK_CHEQUE_IDS,
  };
}
