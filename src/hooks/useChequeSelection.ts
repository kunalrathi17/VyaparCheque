import { useCallback, useMemo, useState } from 'react';
import { MAX_BULK_CHEQUE_IDS } from '../../shared/ledgerRules.js';

export function useChequeSelection(visibleIds: string[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const visibleIdSet = useMemo(() => new Set(visibleIds), [visibleIds]);

  const visibleSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet]
  );

  const maxSelectableCount = Math.min(visibleIds.length, MAX_BULK_CHEQUE_IDS);
  const allSelected = maxSelectableCount > 0 && visibleSelectedIds.length >= maxSelectableCount;
  const someSelected =
    visibleSelectedIds.length > 0 && visibleSelectedIds.length < visibleIds.length;

  const toggleOne = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= MAX_BULK_CHEQUE_IDS) {
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  }, []);

  const toggleAllVisible = useCallback((): { capped: boolean; count: number } => {
    if (allSelected || visibleSelectedIds.length > 0) {
      setSelectedIds(new Set());
      return { capped: false, count: 0 };
    }
    const capped = visibleIds.length > MAX_BULK_CHEQUE_IDS;
    const slice = visibleIds.slice(0, MAX_BULK_CHEQUE_IDS);
    setSelectedIds(new Set(slice));
    return { capped, count: slice.length };
  }, [allSelected, visibleIds, visibleSelectedIds.length]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const retainOnlyIds = useCallback((idsToKeep: string[]) => {
    setSelectedIds(new Set(idsToKeep));
  }, []);

  return {
    selectedIds,
    visibleSelectedIds,
    allSelected,
    someSelected,
    isAtLimit: visibleSelectedIds.length >= MAX_BULK_CHEQUE_IDS,
    toggleOne,
    toggleAllVisible,
    clearSelection,
    retainOnlyIds,
  };
}
