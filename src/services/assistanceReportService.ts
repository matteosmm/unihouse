import { Alert } from 'react-native';
import { User } from '../types';
import { resolveUri } from '../components/RemoteImage';

let Print: typeof import('expo-print') | null = null;
let Sharing: typeof import('expo-sharing') | null = null;

try {
  Print = require('expo-print');
  Sharing = require('expo-sharing');
} catch (error) {
  console.warn('[assistance-report] PDF modules are unavailable in this build.', error);
}

const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const subscriptionLabel = (agent: User): string => {
  if (agent.agent_subscription_status === 'active') return 'Premium';
  if (agent.agent_subscription_status === 'trial') return 'Trial';
  return 'Inactive';
};

type AgentPhotoMap = Record<string, string>;

const initials = (name?: string | null): string =>
  (name || 'BH')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'BH';

const avatarMarkup = (agent: User, photos: AgentPhotoMap): string => {
  const source = photos[agent.id] || resolveUri(agent.avatar_url, 'avatars');
  const fallback = `<div class="avatar avatar-fallback">${esc(initials(agent.full_name))}</div>`;

  // Full-resolution Base64 photos made Android hold the encoded string, the
  // decoded bitmap and the PDF page bitmap at the same time. A roster could
  // therefore exceed the app heap before the first page was written. Remote
  // image resources let the print WebView decode directly at the constrained
  // thumbnail size. Inline data images are deliberately rejected because they
  // recreate the same memory spike.
  if (!source || /^data:/i.test(source)) return fallback;
  return `<div class="avatar-shell">${fallback}<img class="avatar avatar-photo" width="38" height="38" src="${esc(source)}" alt="${esc(agent.full_name || 'BH Assistance')}" onerror="this.style.display='none'" /></div>`;
};

export const buildAssistanceRosterHtml = (
  agents: User[],
  scopeLabel: string,
  photos: AgentPhotoMap = {}
): string => {
  const generatedAt = new Date().toLocaleString();
  const activeCount = agents.filter((agent) => agent.is_active !== false).length;
  const rows = agents
    .map(
      (agent, index) => `
        <tr>
          <td>${index + 1}</td>
          <td class="identity"><div class="identity-wrap">${avatarMarkup(agent, photos)}<div><strong>${esc(agent.full_name || 'Unnamed')}</strong><br/><span>${esc(agent.email)}</span></div></div></td>
          <td>${esc(agent.phone || '—')}</td>
          <td>${esc(agent.university || '—')}</td>
          <td>${agent.is_active === false ? 'Suspended' : 'Active'}</td>
          <td>${esc(subscriptionLabel(agent))}</td>
          <td>${esc(new Date(agent.created_at).toLocaleDateString())}</td>
        </tr>`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 landscape; margin: 28px; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: #17211f; margin: 0; font-size: 10px; }
  .header { border-bottom: 4px solid #1A3C34; padding-bottom: 14px; display: flex; justify-content: space-between; }
  .brand { font-size: 25px; font-weight: 800; color: #1A3C34; }
  .brand small { display: block; color: #64748b; font-size: 9px; letter-spacing: 1.8px; text-transform: uppercase; margin-top: 3px; }
  .meta { text-align: right; color: #64748b; line-height: 1.6; }
  h1 { font-size: 20px; margin: 20px 0 4px; color: #111827; }
  .scope { color: #64748b; margin-bottom: 16px; }
  .summary { display: flex; gap: 10px; margin-bottom: 16px; }
  .pill { border: 1px solid #d9e2df; background: #f3f6f5; border-radius: 8px; padding: 8px 12px; }
  .pill b { color: #1A3C34; font-size: 16px; margin-right: 5px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { text-align: left; background: #1A3C34; color: white; padding: 9px 7px; font-size: 9px; text-transform: uppercase; letter-spacing: .4px; }
  td { padding: 8px 7px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
  tr:nth-child(even) { background: #f8faf9; }
  td span { color: #64748b; font-size: 9px; }
  .identity { min-width: 190px; }
  .identity-wrap { display: flex; align-items: center; gap: 9px; }
  .avatar-shell { position: relative; width: 38px; height: 38px; flex: 0 0 38px; }
  .avatar { width: 38px; height: 38px; border-radius: 50%; border: 2px solid #d9e2df; }
  .avatar-photo { position: absolute; inset: 0; z-index: 1; object-fit: cover; background: #dcece7; }
  .avatar-fallback { display: flex; align-items: center; justify-content: center; background: #dcece7; color: #1A3C34; font-weight: 800; font-size: 11px; }
  .footer { margin-top: 18px; border-top: 1px solid #d9e2df; padding-top: 10px; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">UniHouse<small>BH Assistance Oversight</small></div>
    <div class="meta">Official management report<br/>Generated ${esc(generatedAt)}</div>
  </div>
  <h1>BH Assistance Roster</h1>
  <div class="scope">Scope: ${esc(scopeLabel)}</div>
  <div class="summary">
    <div class="pill"><b>${agents.length}</b> total Assistants</div>
    <div class="pill"><b>${activeCount}</b> active</div>
    <div class="pill"><b>${agents.length - activeCount}</b> suspended</div>
  </div>
  <table>
    <thead><tr><th>#</th><th>BH Assistance</th><th>Phone</th><th>University</th><th>Status</th><th>Plan</th><th>Joined</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7">No BH Assistance records found.</td></tr>'}</tbody>
  </table>
  <div class="footer"><span>Generated by UniHouse</span><span>For authorised oversight use only</span></div>
</body>
</html>`;
};

export const shareAssistanceRosterPdf = async (
  agents: User[],
  scopeLabel: string
): Promise<void> => {
  if (!Print || !Sharing) {
    Alert.alert('Update needed', 'PDF export needs the latest UniHouse preview build.');
    return;
  }

  const { uri } = await Print.printToFileAsync({
    html: buildAssistanceRosterHtml(agents, scopeLabel),
    base64: false,
  });

  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert('PDF created', `The report was saved to:\n${uri}`);
    return;
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `${scopeLabel} BH Assistance report`,
    UTI: 'com.adobe.pdf',
  });
};
