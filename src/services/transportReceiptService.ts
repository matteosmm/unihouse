import { Alert, Platform } from 'react-native';
import { TransportBooking, formatTransportNgwee, formatTransportPrice } from './transportService';

let Print: typeof import('expo-print') | null = null;
let Sharing: typeof import('expo-sharing') | null = null;
let FileSystem: typeof import('expo-file-system') | null = null;

try {
  Print = require('expo-print');
  Sharing = require('expo-sharing');
  FileSystem = require('expo-file-system');
} catch (error) {
  console.warn('[transport-receipt] PDF modules are unavailable in this build.', error);
}

const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const dateTime = (value: string | null | undefined): string => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const dateOnly = (value: string | null | undefined): string => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const timeOnly = (value: string | null | undefined): string => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

export const transportReceiptNumber = (booking: TransportBooking): string => {
  const source = booking.ticket_number || booking.payment_reference || booking.id;
  return `UH-TR-${source.replace(/[^A-Za-z0-9]/g, '').slice(-10).toUpperCase()}`;
};

const detailRow = (label: string, value: string): string => `
  <tr>
    <td class="key">${esc(label)}</td>
    <td class="value">${esc(value)}</td>
  </tr>`;

export const buildTransportReceiptHtml = (booking: TransportBooking): string => {
  if (!booking.trip) throw new Error('Trip details are missing from this receipt.');

  const trip = booking.trip;
  const seats = (booking.seats ?? [])
    .map((seat) => seat.seat_number)
    .sort((a, b) => a - b);
  const seatCount = seats.length || booking.seats_requested || 1;
  const amountNgwee = booking.amount_ngwee ?? 0;
  const unitFare = seatCount > 0 ? amountNgwee / 100 / seatCount : Number(trip.price_per_seat ?? 0);
  const receiptNo = transportReceiptNumber(booking);
  const operator = trip.provider?.display_name ?? 'Verified transport provider';
  const vehicle = trip.vehicle
    ? `${trip.vehicle.make} ${trip.vehicle.model} - ${trip.vehicle.registration_number}`
    : 'Vehicle assigned by provider';
  const paid = booking.payment_status === 'paid';

  const details = [
    detailRow('Receipt number', receiptNo),
    detailRow('Ticket number', booking.ticket_number ?? 'Pending'),
    detailRow('Payment reference', booking.payment_reference ?? 'Not recorded'),
    detailRow('Payment date', dateTime(booking.paid_at)),
    detailRow('Payment method', booking.payment_method ? `${booking.payment_method.toUpperCase()} Mobile Money` : 'Mobile Money'),
    detailRow('Passenger', booking.passenger_name ?? 'Student passenger'),
    detailRow('Student ID', booking.student_number ?? 'Not provided'),
    detailRow('Seat number(s)', seats.length ? seats.join(', ') : String(booking.seats_requested)),
    detailRow('Transport provider', operator),
    detailRow('Vehicle', vehicle),
    detailRow('Boarding point', trip.pickup_area),
  ].join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 34px;
    background: #EEF5F2;
    color: #14211F;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    font-size: 12px;
    line-height: 1.48;
  }
  .paper {
    min-height: 760px;
    overflow: hidden;
    border: 1px solid #D7E5E1;
    border-radius: 22px;
    background: #FFFFFF;
    box-shadow: 0 18px 42px rgba(12, 59, 52, 0.12);
  }
  .topline { height: 7px; background: #F59E0B; }
  .header {
    padding: 26px 30px 24px;
    background: #103D36;
    color: #FFFFFF;
  }
  .header-table { width: 100%; border-collapse: collapse; }
  .header-table td { border: 0; padding: 0; vertical-align: top; }
  .brand { font-size: 25px; font-weight: 800; letter-spacing: -0.6px; }
  .brand-sub { margin-top: 3px; color: #A7F3D0; font-size: 9px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; }
  .status { text-align: right; }
  .status-pill {
    display: inline-block;
    padding: 7px 14px;
    border: 1px solid rgba(255,255,255,0.28);
    border-radius: 999px;
    background: rgba(255,255,255,0.10);
    color: #FFFFFF;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.2px;
  }
  .status-note { margin-top: 7px; color: #D1FAE5; font-size: 9px; }
  .title { margin-top: 28px; color: #A7F3D0; font-size: 10px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase; }
  .route { width: 100%; margin-top: 7px; border-collapse: collapse; }
  .route td { border: 0; padding: 0; vertical-align: middle; }
  .place { width: 38%; font-size: 21px; font-weight: 800; line-height: 1.15; }
  .place.right { text-align: right; }
  .route-line { text-align: center; color: #FBBF24; font-size: 17px; letter-spacing: 3px; }
  .route-meta { margin-top: 10px; color: #D1FAE5; font-size: 10px; }
  .body { padding: 27px 30px 30px; }
  .amount-card {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    border: 1px solid #D7E5E1;
    border-radius: 15px;
    background: #F5FAF8;
  }
  .amount-card td { border: 0; padding: 17px 19px; vertical-align: middle; }
  .amount-label { color: #5F716D; font-size: 9px; font-weight: 800; letter-spacing: 1.3px; text-transform: uppercase; }
  .amount-sub { margin-top: 4px; color: #71837F; font-size: 10px; }
  .amount { text-align: right; color: #103D36; font-size: 29px; font-weight: 900; letter-spacing: -0.5px; }
  .section-title { margin: 24px 0 8px; color: #103D36; font-size: 11px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; }
  .details { width: 100%; border-collapse: collapse; }
  .details td { padding: 7px 0; border-bottom: 1px solid #EDF2F0; vertical-align: top; }
  .key { width: 40%; color: #71837F; }
  .value { color: #1F302D; font-weight: 700; text-align: right; }
  .settlement {
    margin-top: 22px;
    padding: 15px 17px;
    border: 1px solid #BBE8D7;
    border-radius: 13px;
    background: #ECFDF5;
  }
  .settlement-title { color: #166534; font-size: 11px; font-weight: 800; }
  .settlement-copy { margin-top: 4px; color: #2F6F55; font-size: 10px; }
  .split { width: 100%; margin-top: 10px; border-collapse: collapse; }
  .split td { border: 0; padding: 4px 0; }
  .split .right { text-align: right; font-weight: 800; }
  .footer {
    margin-top: 25px;
    padding-top: 13px;
    border-top: 1px solid #E5ECE9;
    color: #7A8B87;
    font-size: 9px;
  }
  .footer strong { color: #103D36; }
</style>
</head>
<body>
  <div class="paper">
    <div class="topline"></div>
    <div class="header">
      <table class="header-table"><tr>
        <td>
          <div class="brand">UniHouse Ride</div>
          <div class="brand-sub">Official transport payment receipt</div>
        </td>
        <td class="status">
          <div class="status-pill">${paid ? 'PAYMENT RECEIVED' : 'PAYMENT PENDING'}</div>
          <div class="status-note">${esc(receiptNo)}</div>
        </td>
      </tr></table>
      <div class="title">Your journey</div>
      <table class="route"><tr>
        <td class="place">${esc(trip.origin)}</td>
        <td class="route-line">- - - &gt;</td>
        <td class="place right">${esc(trip.destination)}</td>
      </tr></table>
      <div class="route-meta">${esc(dateOnly(trip.departure_at))} at ${esc(timeOnly(trip.departure_at))} - ${esc(operator)}</div>
    </div>

    <div class="body">
      <table class="amount-card"><tr>
        <td>
          <div class="amount-label">Amount paid</div>
          <div class="amount-sub">${seatCount} seat${seatCount === 1 ? '' : 's'} at ${esc(formatTransportPrice(unitFare))} each</div>
        </td>
        <td class="amount">${esc(formatTransportNgwee(amountNgwee))}</td>
      </tr></table>

      <div class="section-title">Payment and passenger details</div>
      <table class="details">${details}</table>

      <div class="settlement">
        <div class="settlement-title">Transport fare payment</div>
        <div class="settlement-copy">This receipt confirms the passenger payment. The full fare belongs to the provider; confirmation of their wallet transfer is tracked separately.</div>
        <table class="split">
          <tr><td>Transport provider</td><td class="right">${esc(formatTransportNgwee(amountNgwee))}</td></tr>
          <tr><td>UniHouse transport fee</td><td class="right">K0.00</td></tr>
        </table>
      </div>

      <div class="footer">
        <strong>Keep this receipt for your records.</strong><br />
        This document was generated automatically after payment verification and is valid without a signature.
        Present the separate digital ticket when boarding. For support, quote ${esc(receiptNo)}.
      </div>
    </div>
  </div>
</body>
</html>`;
};

const needsNewBuild = () =>
  Alert.alert(
    'App update required',
    'PDF receipts need the latest UniHouse app build. Your digital ticket remains available.'
  );

export const saveTransportReceiptPdf = async (booking: TransportBooking): Promise<void> => {
  if (!Print || !Sharing || !FileSystem) {
    needsNewBuild();
    return;
  }
  if (booking.payment_status !== 'paid') {
    Alert.alert('Payment pending', 'A receipt becomes available after the payment is verified.');
    return;
  }

  try {
    const receiptNo = transportReceiptNumber(booking);
    const { uri } = await Print.printToFileAsync({
      html: buildTransportReceiptHtml(booking),
      base64: false,
    });
    const fileName = `${receiptNo}.pdf`;
    const fs = FileSystem as unknown as {
      documentDirectory?: string | null;
      copyAsync: (options: { from: string; to: string }) => Promise<void>;
    };
    const destination = fs.documentDirectory ? `${fs.documentDirectory}${fileName}` : uri;

    if (destination !== uri) {
      await fs.copyAsync({ from: uri, to: destination });
    }

    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Receipt saved', `The PDF was saved as ${fileName}.`);
      return;
    }

    await Sharing.shareAsync(destination, {
      mimeType: 'application/pdf',
      dialogTitle: `Save ${receiptNo}`,
      UTI: 'com.adobe.pdf',
    });
  } catch (error) {
    console.error('Failed to save transport receipt:', error);
    Alert.alert('Could not create receipt', 'Please try downloading the PDF again.');
  }
};

export const printTransportReceipt = async (booking: TransportBooking): Promise<void> => {
  if (!Print) {
    needsNewBuild();
    return;
  }
  try {
    await Print.printAsync({ html: buildTransportReceiptHtml(booking) });
  } catch (error: any) {
    if (String(error?.message ?? '').toLowerCase().includes('cancel')) return;
    console.error('Failed to print transport receipt:', error);
    Alert.alert(
      'Could not print receipt',
      Platform.OS === 'android'
        ? 'Download the PDF and choose a print or files app instead.'
        : 'Download the PDF and try again.'
    );
  }
};
