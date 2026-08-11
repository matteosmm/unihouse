import { Alert, Platform } from 'react-native';
import { supabase } from '../config/supabase';

/**
 * Resolve the print/share modules ONCE, at module load, inside a try/catch.
 *
 * These are native modules. A static `import * as Print from 'expo-print'`
 * throws at evaluation time on any binary that does not contain them - and
 * because ReceiptScreen is imported by all four navigators, that evaluation
 * happens at app start, not when the receipt is opened. An OTA update carrying
 * this file to an older build would therefore not degrade, it would refuse to
 * launch.
 *
 * Guarded like this, an older build shows the receipt on screen and reports
 * that saving needs an update, which is the correct outcome. Same pattern the
 * ads SDK already uses in this repo, for the same reason.
 */
let Print: typeof import('expo-print') | null = null;
let Sharing: typeof import('expo-sharing') | null = null;

try {
  Print = require('expo-print');
  Sharing = require('expo-sharing');
} catch (error) {
  console.warn('[receipt] Printing is unavailable in this build.', error);
}

/** Whether this binary can turn a receipt into a PDF. */
export const canPrintReceipts = (): boolean => Boolean(Print);

const needsNewBuild = () =>
  Alert.alert(
    'Update needed',
    'Saving and printing receipts needs the latest version of the app. ' +
      'The receipt details are all on screen in the meantime.'
  );

/**
 * Payment receipts.
 *
 * The database decides who may open one - see get_payment_receipt in
 * SETUP_PAYMENT_RECEIPTS.sql. This file only fetches, formats and prints, so
 * nothing here can widen access by getting the checks wrong.
 */

export type ReceiptKind = 'reservation' | 'marketplace';

export interface PaymentReceipt {
  kind: ReceiptKind;
  reference: string;
  provider_ref: string | null;
  status: string;
  paid_at: string;
  amount_ngwee: number;
  currency: string;
  msisdn: string | null;
  network: string | null;
  payer_id: string;
  payer_name: string | null;
  payer_email: string | null;
  payer_phone: string | null;
  description: string;
  listing_id: string | null;
  listing_title: string | null;
  listing_location: string | null;
  reporting_date: string | null;
  agent_id: string | null;
  agent_name: string | null;
  agent_ngwee: number | null;
  platform_ngwee: number | null;
  period_end: string | null;
}

export interface ReceiptSummary {
  kind: ReceiptKind;
  reference: string;
  paid_at: string;
  amount_ngwee: number;
  description: string;
  status: string;
}

export const kwacha = (ngwee: number | null | undefined): string =>
  `K${((ngwee ?? 0) / 100).toFixed(2)}`;

export const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return 'â€”';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'â€”';
  return d.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTime = (iso: string | null | undefined): string => {
  if (!iso) return 'â€”';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'â€”';
  return `${formatDate(iso)} at ${d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
};

/**
 * A short, human-quotable number.
 *
 * The Bila reference is the real identity of the payment and appears on the
 * receipt too, but it is long and easy to mistype over the phone. This is what
 * someone reads out when querying a payment.
 */
export const receiptNumber = (reference: string): string =>
  `UH-R-${reference.replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase()}`;

export const getReceipt = async (reference: string): Promise<PaymentReceipt | null> => {
  const { data, error } = await supabase.rpc('get_payment_receipt', {
    p_reference: reference,
  });

  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  return (row as PaymentReceipt) ?? null;
};

export const listMyReceipts = async (limit = 50): Promise<ReceiptSummary[]> => {
  const { data, error } = await supabase.rpc('list_my_receipts', { p_limit: limit });
  if (error) throw error;
  return (data ?? []) as ReceiptSummary[];
};

const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const row = (label: string, value: string): string =>
  `<tr><td class="k">${esc(label)}</td><td class="v">${esc(value)}</td></tr>`;

/**
 * The printable document.
 *
 * Built as a plain HTML string on purpose: expo-print renders HTML to a real
 * PDF with selectable text and a proper page size, which is what makes the
 * result printable and archivable. Screenshotting the React view would give an
 * image at whatever the device's pixel density happens to be.
 *
 * Everything is inline - a PDF renderer has no network and no stylesheet.
 */
export const buildReceiptHtml = (r: PaymentReceipt): string => {
  const isReservation = r.kind === 'reservation';
  const settled = r.status === 'successful';

  const lines: string[] = [
    row('Receipt number', receiptNumber(r.reference)),
    row('Payment reference', r.reference),
    row('Date', formatDateTime(r.paid_at)),
  ];

  if (r.provider_ref) lines.push(row('Provider reference', r.provider_ref));

  lines.push(row('Paid by', r.payer_name || 'â€”'));
  if (r.payer_email) lines.push(row('Email', r.payer_email));
  if (r.msisdn) {
    lines.push(
      row(
        'Paid from',
        `${r.msisdn}${r.network ? ` (${String(r.network).toUpperCase()})` : ''}`
      )
    );
  }

  if (isReservation) {
    if (r.listing_title) lines.push(row('Boarding house', r.listing_title));
    if (r.listing_location) lines.push(row('Location', r.listing_location));
    if (r.agent_name) lines.push(row('BH Assistance', r.agent_name));
    if (r.reporting_date) lines.push(row('Reporting date', formatDate(r.reporting_date)));
  } else if (r.period_end) {
    lines.push(row('Access until', formatDate(r.period_end)));
  }

  // The split is on the receipt because all three parties can open this one
  // document, and each needs to see the same numbers.
  const split =
    isReservation && r.agent_ngwee != null
      ? `
      <div class="split">
        <div class="split-row">
          <span>Paid to the BH Assistance</span><b>${esc(kwacha(r.agent_ngwee))}</b>
        </div>
        <div class="split-row">
          <span>${r.platform_ngwee ? 'Platform service fee' : 'Kept by UniHouse'}</span><b>${esc(kwacha(r.platform_ngwee))}</b>
        </div>
      </div>`
      : '';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { margin: 28px; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Helvetica Neue", Roboto, sans-serif;
    color: #1F2937; margin: 0; padding: 8px 4px; font-size: 13px; line-height: 1.55;
  }
  .head { display: flex; justify-content: space-between; align-items: flex-start;
    border-bottom: 3px solid #1A3C34; padding-bottom: 14px; }
  .brand { font-size: 24px; font-weight: 800; color: #1A3C34; letter-spacing: -0.4px; }
  .brand small { display: block; font-size: 10px; font-weight: 600; letter-spacing: 2px;
    color: #6B7280; text-transform: uppercase; margin-top: 3px; }
  .stamp { text-align: right; }
  .stamp .word { display: inline-block; border: 2px solid ${settled ? '#166534' : '#B45309'};
    color: ${settled ? '#166534' : '#B45309'}; border-radius: 6px; padding: 4px 12px;
    font-weight: 800; font-size: 12px; letter-spacing: 1.5px; text-transform: uppercase; }
  h1 { font-size: 15px; margin: 22px 0 4px; }
  .sub { color: #6B7280; font-size: 12px; margin: 0 0 16px; }
  .total { background: #F3F6F5; border: 1px solid #D9E2DF; border-radius: 10px;
    padding: 16px 18px; margin: 4px 0 20px; display: flex; justify-content: space-between;
    align-items: baseline; }
  .total span { font-size: 11px; text-transform: uppercase; letter-spacing: 1.4px; color: #4B5563; }
  .total b { font-size: 28px; color: #1A3C34; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 7px 0; vertical-align: top; border-bottom: 1px solid #EEF1F0; }
  td.k { color: #6B7280; width: 42%; }
  td.v { font-weight: 600; text-align: right; }
  .split { margin-top: 18px; border: 1px dashed #D9E2DF; border-radius: 10px; padding: 12px 16px; }
  .split-row { display: flex; justify-content: space-between; padding: 4px 0; }
  .foot { margin-top: 26px; padding-top: 14px; border-top: 1px solid #E5E7EB;
    color: #9CA3AF; font-size: 10.5px; line-height: 1.6; }
</style>
</head>
<body>
  <div class="head">
    <div class="brand">UniHouse<small>Student Accommodation</small></div>
    <div class="stamp">
      <div class="word">${settled ? 'Paid' : esc(r.status)}</div>
      <div style="font-size:10px;color:#6B7280;margin-top:6px">${esc(formatDate(r.paid_at))}</div>
    </div>
  </div>

  <h1>${esc(r.description)}</h1>
  <p class="sub">Receipt ${esc(receiptNumber(r.reference))}</p>

  <div class="total">
    <span>Amount paid</span>
    <b>${esc(kwacha(r.amount_ngwee))}</b>
  </div>

  <table>${lines.join('')}</table>

  ${split}

  <div class="foot">
    Payment collected by Bila on behalf of UniHouse. This receipt is generated
    automatically and is valid without a signature. Quote the receipt number
    above when querying this payment.
  </div>
</body>
</html>`;
};

/** Open the OS print dialog (which offers "Save as PDF" on both platforms). */
export const printReceipt = async (r: PaymentReceipt): Promise<void> => {
  if (!Print) {
    needsNewBuild();
    return;
  }
  try {
    await Print.printAsync({ html: buildReceiptHtml(r) });
  } catch (error: any) {
    // A user dismissing the print sheet surfaces as an error on iOS. Nothing
    // went wrong, so it must not be reported as a failure.
    if (String(error?.message ?? '').toLowerCase().includes('cancel')) return;
    console.error('Failed to print receipt:', error);
    Alert.alert('Could not print', 'Try sharing the receipt as a PDF instead.');
  }
};

/**
 * Write the receipt to a PDF and hand it to the share sheet.
 *
 * This is the one that matters on Android, where many devices have no printer
 * configured at all but every device can share a file.
 */
export const shareReceipt = async (r: PaymentReceipt): Promise<void> => {
  if (!Print || !Sharing) {
    needsNewBuild();
    return;
  }
  try {
    const { uri } = await Print.printToFileAsync({
      html: buildReceiptHtml(r),
      base64: false,
    });

    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Saved', `The receipt PDF was saved to:\n${uri}`);
      return;
    }

    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Receipt ${receiptNumber(r.reference)}`,
      // iOS only; harmless elsewhere. Without it some apps refuse the file.
      UTI: 'com.adobe.pdf',
    });
  } catch (error) {
    console.error('Failed to share receipt:', error);
    Alert.alert(
      'Could not share',
      Platform.OS === 'android'
        ? 'The receipt could not be turned into a PDF. Try printing it instead.'
        : 'The receipt could not be shared. Try printing it instead.'
    );
  }
};
