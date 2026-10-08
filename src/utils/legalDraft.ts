import type { PermitProperties } from '../types';
import { analyzeLegalRisk, formatCitation } from '../services/legalAgent';

export function generateLegalDraft(permit: Pick<
  PermitProperties,
  | 'id'
  | 'type'
  | 'area'
  | 'conflictZoneName'
  | 'reason'
  | 'cadastralNr'
  | 'decision'
  | 'status'
  | 'conflictLayers'
  | 'overlapPercent'
>): string {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const brief = analyzeLegalRisk(permit as PermitProperties);
  const habitat =
    permit.conflictZoneName ?? 'a mapped EELIS protected habitat';

  if (brief.confidence === 'blocked') {
    return `
      <div class="rounded-lg border border-amber-300 bg-amber-50 p-5 font-sans text-sm text-amber-950">
        <p class="font-bold">Appeal draft withheld</p>
        <p class="mt-2">${escapeHtml(brief.citizenExplanation)}</p>
        <p class="mt-3 text-xs text-amber-800/80">${escapeHtml(brief.disclaimer)}</p>
      </div>
    `;
  }

  const reasonBlock = permit.reason
    ? `
    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">2 · Official decision excerpt (Board):</h4>
    <div class="bg-gray-50 border border-gray-200 p-4 mb-5 rounded text-sm whitespace-pre-wrap max-h-48 overflow-y-auto">${escapeHtml(permit.reason)}</div>
  `
    : `
    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">2 · Official decision excerpt (Board):</h4>
    <p class="mb-5 text-sm text-gray-500">No otsuse põhjendus in payload — note this gap in your submission.</p>
  `;

  const citationQuotes = brief.citations
    .slice(0, 3)
    .map(
      (c) => `
      <div class="bg-amber-50 border-l-4 border-amber-400 p-4 mb-3 rounded-r">
        <p class="text-xs font-sans font-semibold text-amber-900 mb-1">${escapeHtml(formatCitation(c))}</p>
        <p class="italic text-sm text-amber-900">${escapeHtml(c.text.slice(0, 320))}${c.text.length > 320 ? '…' : ''}</p>
        <p class="mt-2 text-[10px] font-sans text-amber-800/80"><a class="underline" href="${escapeHtml(c.url)}" target="_blank" rel="noreferrer">Source</a></p>
      </div>`,
    )
    .join('');

  const findingsList = brief.findings
    .map(
      (f) =>
        `<li class="mb-2"><strong>${escapeHtml(f.title)}:</strong> ${escapeHtml(f.detail)}</li>`,
    )
    .join('');

  const citizenBlock = `
    <div class="mb-5 rounded-lg border border-brand-200 bg-brand-50/60 p-4 font-sans text-sm text-gray-800">
      <p class="text-xs font-bold uppercase tracking-wide text-brand-800 mb-1">Why this matters (citizen)</p>
      <p class="whitespace-pre-wrap text-sm leading-relaxed">${escapeHtml(brief.citizenExplanation)}</p>
    </div>
  `;

  return `
    <div class="mb-6 text-right text-gray-600 text-sm">
      <p class="mb-1"><strong>To:</strong> Keskkonnaamet (Environmental Board)</p>
      <p class="mb-1"><strong>Date:</strong> ${today}</p>
      <p><strong>Re:</strong> Administrative Injunction Request - Permit <span class="bg-gray-100 px-1 rounded border border-gray-200 font-sans font-medium text-gray-800">#${escapeHtml(permit.id)}</span></p>
    </div>

    <div class="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 font-sans text-sm text-red-900">
      <p class="font-bold uppercase tracking-wide text-xs mb-1">EKO-Guard legal triage — ${escapeHtml(brief.risk)} risk · ${escapeHtml(brief.confidence)} confidence</p>
      <p>${escapeHtml(brief.summary)}</p>
      <p class="mt-2 text-[10px] text-red-800/80">${escapeHtml(brief.disclaimer)}</p>
    </div>

    ${citizenBlock}

    <p class="mb-5">To the Environmental Board,</p>

    <p class="mb-5">On behalf of the Estonian Ornithological Society (EOÜ) / wetland partners, we hereby submit a formal request to suspend the execution of the forest notification (Metsateatis) <strong>#${escapeHtml(permit.id)}</strong>${permit.type ? ` (${escapeHtml(permit.type)})` : ''}${permit.area ? ` covering ${escapeHtml(permit.area)}` : ''}${permit.cadastralNr ? `, cadastral unit ${escapeHtml(permit.cadastralNr)}` : ''}.</p>

    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">1 · Map conflict (grounds):</h4>

    <p class="mb-4">According to spatial cross-referencing of official EELIS WFS layers against Metsaregister geometry, the designated logging polygon intersects with <strong>${escapeHtml(habitat)}</strong>${
      permit.overlapPercent != null
        ? ` (approx. ${permit.overlapPercent}% overlap)`
        : ''
    }.${permit.decision ? ` The current Metsaregister decision status is <strong>${escapeHtml(permit.decision)}</strong>.` : ''}</p>

    <ul class="list-disc pl-6 mb-5 space-y-1 text-gray-700 text-sm">${findingsList}</ul>

    ${reasonBlock}

    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">3 · Legal references (curated corpus):</h4>
    ${citationQuotes}

    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">Requested Actions:</h4>

    <ul class="list-disc pl-6 mb-6 space-y-2 text-gray-700">
      <li>Immediate administrative suspension of the aforementioned logging permit.</li>
      <li>Confirmation whether Natura screening / appropriate assessment was completed (KeHJS; Habitats Directive Art. 6(3)).</li>
      <li>Independent on-site ecological assessment against site protection rules and species requirements.</li>
    </ul>

    <p class="mb-8">We trust you will act swiftly in accordance with environmental law.</p>

    <div class="text-sm">
      <p>Sincerely,</p>
      <p class="mt-4 font-bold text-gray-900">EKO-Guard Legal Triage Agent</p>
      <p class="text-gray-500 font-sans mt-1">Acting on behalf of EOÜ / partner NGOs — human review required</p>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
