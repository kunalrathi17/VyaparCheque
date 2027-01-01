import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { ChequeRecord, DateBasis, MonthlyReportRow } from '../types/cheque';
import { formatDateBasisLabel, formatDateIN, formatINR } from './cashflow';
import { getDateForBasis } from '../../../shared/ledgerRules';

export async function shareCsvFile(filename: string, csvContent: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create();
  await file.write(csvContent);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('System share sheet is unavailable on this device.');
  }

  await Sharing.shareAsync(file.uri, {
    dialogTitle: 'Export Cheque Statement CSV',
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function printChequeStatement(options: {
  cheques: ChequeRecord[];
  monthlyRows: MonthlyReportRow[];
  scopeLabel: string;
  dateBasis: DateBasis;
  todayISO: string;
  totals: {
    count: number;
    issued: number;
    cleared: number;
    pending: number;
    bounced: number;
    cancelled: number;
  };
}): Promise<void> {
  const { cheques, monthlyRows, scopeLabel, dateBasis, todayISO, totals } = options;
  const basisLabel = escapeHtml(formatDateBasisLabel(dateBasis));

  const monthlyHtml = monthlyRows
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.monthLabel)}</td>
        <td style="text-align:right">${r.totalCount}</td>
        <td style="text-align:right">${escapeHtml(formatINR(r.totalIssuedAmount))}</td>
        <td style="text-align:right">${escapeHtml(formatINR(r.clearedAmount))}</td>
        <td style="text-align:right">${escapeHtml(formatINR(r.pendingAmount))}</td>
        <td style="text-align:right">${escapeHtml(formatINR(r.bouncedAmount))}</td>
      </tr>`
    )
    .join('');

  const itemsHtml = cheques
    .map((c) => {
      const basisDate = getDateForBasis(c, dateBasis);
      return `
      <tr>
        <td>#${escapeHtml(c.chequeNumber)}</td>
        <td>${escapeHtml(basisDate ? formatDateIN(basisDate) : 'Unknown')}</td>
        <td>${escapeHtml(c.payeeName)}</td>
        <td>${escapeHtml(c.status.toUpperCase())}</td>
        <td style="text-align:right">${escapeHtml(formatINR(c.amount))}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; padding: 20px; font-size: 12px; }
        h1 { font-size: 18px; margin: 0 0 4px 0; }
        .meta { color: #4B5563; margin-bottom: 14px; font-size: 11px; }
        .kpis { display: flex; flex-wrap: wrap; gap: 12px; background: #F4F7FB; border: 1px solid #DCE3EC; border-radius: 6px; padding: 10px; margin-bottom: 16px; }
        .kpi { min-width: 110px; }
        .kpi-label { color: #4B5563; font-size: 10px; }
        .kpi-val { font-weight: 600; font-size: 13px; margin-top: 2px; }
        h2 { font-size: 13px; margin: 16px 0 6px 0; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
        th, td { border-bottom: 1px solid #E5E7EB; padding: 6px 8px; text-align: left; }
        th { background: #F1F5F9; color: #4B5563; font-size: 11px; }
      </style>
    </head>
    <body>
      <h1>VyaparCheque — Cheque Statement</h1>
      <div class="meta">${escapeHtml(scopeLabel)} · Generated ${escapeHtml(formatDateIN(todayISO))} · ${totals.count} entries</div>
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Total Issued</div><div class="kpi-val">${escapeHtml(formatINR(totals.issued))}</div></div>
        <div class="kpi"><div class="kpi-label">Cleared</div><div class="kpi-val">${escapeHtml(formatINR(totals.cleared))}</div></div>
        <div class="kpi"><div class="kpi-label">Pending</div><div class="kpi-val">${escapeHtml(formatINR(totals.pending))}</div></div>
        <div class="kpi"><div class="kpi-label">Bounced</div><div class="kpi-val">${escapeHtml(formatINR(totals.bounced))}</div></div>
        <div class="kpi"><div class="kpi-label">Cancelled</div><div class="kpi-val">${escapeHtml(formatINR(totals.cancelled))}</div></div>
      </div>
      <h2>Monthly Summary (${basisLabel})</h2>
      <table>
        <thead><tr><th>Month</th><th style="text-align:right">Count</th><th style="text-align:right">Issued</th><th style="text-align:right">Cleared</th><th style="text-align:right">Pending</th><th style="text-align:right">Bounced</th></tr></thead>
        <tbody>${monthlyHtml}</tbody>
      </table>
      <h2>Itemized Register</h2>
      <table>
        <thead><tr><th>Cheque #</th><th>${basisLabel}</th><th>Payee</th><th>Status</th><th style="text-align:right">Amount</th></tr></thead>
        <tbody>${itemsHtml}</tbody>
      </table>
    </body>
  </html>`;

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      dialogTitle: 'Share Cheque Statement PDF',
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}
