import { Alert, Platform } from 'react-native';
import {
  TransportBooking,
  TransportProvider,
  TransportTrip,
} from './transportService';

let Print: typeof import('expo-print') | null = null;
let Sharing: typeof import('expo-sharing') | null = null;
let FileSystem: typeof import('expo-file-system') | null = null;

try {
  Print = require('expo-print');
  Sharing = require('expo-sharing');
  FileSystem = require('expo-file-system');
} catch (error) {
  console.warn('[transport-manifest] PDF modules are unavailable in this build.', error);
}

const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeFilePart = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'trip';

const dateOnly = (value: string): string =>
  new Date(value).toLocaleDateString(undefined, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

const timeOnly = (value: string): string =>
  new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const manifestCode = (trip: TransportTrip): string =>
  `UH-MF-${trip.id.replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase()}`;

const needsNewBuild = () =>
  Alert.alert(
    'App update required',
    'Passenger-list PDFs need the latest UniHouse app build. The live boarding list is still available.'
  );

export const buildTransportManifestHtml = (
  provider: TransportProvider,
  trip: TransportTrip,
  bookings: TransportBooking[]
): string => {
  const passengers = [...bookings].sort((left, right) => {
    const leftSeat = Math.min(...(left.seats ?? []).map((seat) => seat.seat_number), 9999);
    const rightSeat = Math.min(...(right.seats ?? []).map((seat) => seat.seat_number), 9999);
    return leftSeat - rightSeat;
  });
  const boarded = passengers.filter((booking) => booking.boarded_at).length;
  const vehicle = trip.vehicle
    ? `${trip.vehicle.make} ${trip.vehicle.model} - ${trip.vehicle.registration_number}`
    : 'Vehicle details unavailable';
  const generatedAt = new Date().toLocaleString();

  const rows = passengers.map((booking, index) => {
    const seatNumbers = (booking.seats ?? [])
      .map((seat) => seat.seat_number)
      .sort((a, b) => a - b)
      .join(', ');
    const boardedTime = booking.boarded_at ? timeOnly(booking.boarded_at) : '';
    return `<tr>
      <td class="number">${index + 1}</td>
      <td>
        <strong>${esc(booking.passenger_name ?? booking.student?.full_name ?? 'Student passenger')}</strong>
        <span>${esc(booking.student_number ?? 'Student ID not provided')}</span>
      </td>
      <td>${esc(booking.student?.phone ?? 'Not provided')}</td>
      <td class="seat">${esc(seatNumbers || String(booking.seats_requested))}</td>
      <td><span class="ticket">${esc(booking.ticket_number ?? 'Pending')}</span></td>
      <td class="check-cell">
        <span class="check ${booking.boarded_at ? 'checked' : ''}">${booking.boarded_at ? '&#10003;' : ''}</span>
        <small>${esc(boardedTime)}</small>
      </td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { size: A4 landscape; margin: 18mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #14211F; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; font-size: 10px; }
  .topbar { height: 7px; margin-bottom: 20px; border-radius: 4px; background: linear-gradient(90deg, #103D36 0%, #187966 72%, #F59E0B 72%); }
  .header { width: 100%; border-collapse: collapse; }
  .header td { border: 0; padding: 0; vertical-align: top; }
  .brand { color: #103D36; font-size: 24px; font-weight: 900; letter-spacing: -0.6px; }
  .eyebrow { margin-top: 3px; color: #15806C; font-size: 8px; font-weight: 800; letter-spacing: 1.7px; text-transform: uppercase; }
  .doc { text-align: right; }
  .doc-title { color: #103D36; font-size: 16px; font-weight: 850; }
  .doc-code { margin-top: 5px; color: #687B76; font-size: 9px; }
  .route-card { margin-top: 19px; padding: 17px 19px; border: 1px solid #D5E4DF; border-radius: 14px; background: #F3F9F7; }
  .route { font-size: 22px; font-weight: 900; letter-spacing: -0.4px; }
  .arrow { padding: 0 10px; color: #F59E0B; }
  .meta { margin-top: 7px; color: #526661; font-size: 9px; }
  .meta strong { color: #243733; }
  .summary { width: 100%; margin: 15px 0 14px; border-collapse: separate; border-spacing: 8px 0; }
  .summary td { width: 25%; padding: 10px 12px; border: 1px solid #E2EBE8; border-radius: 10px; background: #FFFFFF; }
  .summary span { display: block; color: #71837F; font-size: 7px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; }
  .summary strong { display: block; margin-top: 3px; color: #103D36; font-size: 15px; }
  .section-title { margin: 10px 0 8px; color: #103D36; font-size: 10px; font-weight: 850; letter-spacing: 1.2px; text-transform: uppercase; }
  table.manifest { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .manifest thead { display: table-header-group; }
  .manifest tr { page-break-inside: avoid; }
  .manifest th { padding: 9px 8px; border-bottom: 2px solid #103D36; background: #103D36; color: #FFFFFF; font-size: 7px; font-weight: 800; letter-spacing: 1px; text-align: left; text-transform: uppercase; }
  .manifest th:first-child { border-radius: 8px 0 0 0; }
  .manifest th:last-child { border-radius: 0 8px 0 0; }
  .manifest td { height: 45px; padding: 8px; border-bottom: 1px solid #E4ECE9; vertical-align: middle; }
  .manifest tbody tr:nth-child(even) { background: #F8FBFA; }
  .manifest strong { display: block; font-size: 10px; }
  .manifest span:not(.check):not(.ticket) { display: block; margin-top: 2px; color: #70817D; font-size: 8px; }
  .number { width: 5%; color: #70817D; text-align: center; }
  .student { width: 27%; }
  .phone { width: 17%; }
  .seat { width: 9%; font-weight: 800; text-align: center; }
  .ticket-column { width: 18%; }
  .boarded-column { width: 16%; text-align: center; }
  .ticket { display: inline-block; padding: 4px 7px; border-radius: 6px; background: #EAF4F1; color: #145C50; font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-size: 8px; font-weight: 700; }
  .check-cell { text-align: center; }
  .check { display: inline-block; width: 19px; height: 19px; border: 1.5px solid #8EA39D; border-radius: 6px; color: #FFFFFF; font-size: 13px; font-weight: 900; line-height: 17px; text-align: center; vertical-align: middle; }
  .check.checked { border-color: #15803D; background: #15803D; }
  .check-cell small { display: inline-block; margin-left: 5px; color: #527068; font-size: 8px; vertical-align: middle; }
  .empty { padding: 28px; border: 1px dashed #B8CAC5; border-radius: 10px; color: #687B76; text-align: center; }
  .notes { margin-top: 17px; padding: 11px 13px; border-left: 4px solid #F59E0B; background: #FFF8E8; color: #725314; font-size: 8px; line-height: 1.5; }
  .signatures { width: 100%; margin-top: 25px; border-collapse: separate; border-spacing: 20px 0; }
  .signatures td { width: 50%; padding-top: 18px; border-top: 1px solid #97A9A4; color: #667A74; font-size: 8px; }
  .footer { margin-top: 18px; color: #84938F; font-size: 7px; text-align: center; }
</style>
</head>
<body>
  <div class="topbar"></div>
  <table class="header"><tr>
    <td><div class="brand">UniHouse Ride</div><div class="eyebrow">Verified transport operations</div></td>
    <td class="doc"><div class="doc-title">Passenger manifest</div><div class="doc-code">${esc(manifestCode(trip))}</div></td>
  </tr></table>

  <div class="route-card">
    <div class="route">${esc(trip.origin)} <span class="arrow">&#8594;</span> ${esc(trip.destination)}</div>
    <div class="meta"><strong>${esc(dateOnly(trip.departure_at))}</strong> at <strong>${esc(timeOnly(trip.departure_at))}</strong> &nbsp; | &nbsp; Pickup: ${esc(trip.pickup_area)} &nbsp; | &nbsp; ${esc(vehicle)}</div>
  </div>

  <table class="summary"><tr>
    <td><span>Provider</span><strong>${esc(provider.display_name)}</strong></td>
    <td><span>Booked students</span><strong>${passengers.length}</strong></td>
    <td><span>Boarded</span><strong>${boarded}</strong></td>
    <td><span>Still to board</span><strong>${Math.max(passengers.length - boarded, 0)}</strong></td>
  </tr></table>

  <div class="section-title">Boarding checklist</div>
  ${passengers.length ? `<table class="manifest">
    <thead><tr>
      <th class="number">No.</th><th class="student">Passenger / student ID</th><th class="phone">Phone</th><th class="seat">Seat</th><th class="ticket-column">Ticket</th><th class="boarded-column">Boarded</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>` : '<div class="empty">No paid passengers are currently booked on this trip.</div>'}

  <div class="notes"><strong>Boarding control:</strong> Match each passenger to their UniHouse ticket, then mark them as boarded in the provider app. The printed checkbox is available as an offline backup.</div>
  <table class="signatures"><tr><td>Driver / conductor signature</td><td>Departure supervisor signature</td></tr></table>
  <div class="footer">Generated ${esc(generatedAt)} by UniHouse. This manifest is for the transport provider's operational use.</div>
</body>
</html>`;
};

export const saveTransportManifestPdf = async (
  provider: TransportProvider,
  trip: TransportTrip,
  bookings: TransportBooking[]
): Promise<void> => {
  if (!Print || !Sharing || !FileSystem) {
    needsNewBuild();
    return;
  }

  try {
    const { uri } = await Print.printToFileAsync({
      html: buildTransportManifestHtml(provider, trip, bookings),
      base64: false,
    });
    const travelDate = new Date(trip.departure_at).toISOString().slice(0, 10).replace(/-/g, '');
    const fileName = `UniHouse-Manifest-${travelDate}-${safeFilePart(`${trip.origin}-${trip.destination}`)}.pdf`;
    const fs = FileSystem as unknown as {
      documentDirectory?: string | null;
      copyAsync: (options: { from: string; to: string }) => Promise<void>;
    };
    const destination = fs.documentDirectory ? `${fs.documentDirectory}${fileName}` : uri;

    if (destination !== uri) {
      await fs.copyAsync({ from: uri, to: destination });
    }

    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Passenger list saved', `The PDF was saved as ${fileName}.`);
      return;
    }

    await Sharing.shareAsync(destination, {
      mimeType: 'application/pdf',
      dialogTitle: `Save ${fileName}`,
      UTI: 'com.adobe.pdf',
    });
  } catch (error) {
    console.error('Failed to create transport manifest:', error);
    Alert.alert('Could not generate passenger list', 'Please try creating the PDF again.');
  }
};

export const printTransportManifest = async (
  provider: TransportProvider,
  trip: TransportTrip,
  bookings: TransportBooking[]
): Promise<void> => {
  if (!Print) {
    needsNewBuild();
    return;
  }

  try {
    await Print.printAsync({ html: buildTransportManifestHtml(provider, trip, bookings) });
  } catch (error: any) {
    if (String(error?.message ?? '').toLowerCase().includes('cancel')) return;
    console.error('Failed to print transport manifest:', error);
    Alert.alert(
      'Could not print passenger list',
      Platform.OS === 'android'
        ? 'Download the PDF and choose a print or files app instead.'
        : 'Download the PDF and try again.'
    );
  }
};
