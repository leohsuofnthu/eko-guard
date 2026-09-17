import type { PermitProperties } from '../types';

export function generateLegalDraft(permit: Pick<
  PermitProperties,
  'id' | 'type' | 'area' | 'conflictZoneName' | 'reason' | 'cadastralNr' | 'decision'
>): string {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const habitat =
    permit.conflictZoneName ?? 'a Natura 2000 bird area (EELIS kr_linnuala)';
  const reasonBlock = permit.reason
    ? `
    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">Official decision excerpt (Metsaregister):</h4>
    <div class="bg-gray-50 border border-gray-200 p-4 mb-5 rounded text-sm whitespace-pre-wrap max-h-48 overflow-y-auto">${escapeHtml(permit.reason)}</div>
  `
    : '';

  return `
    <div class="mb-6 text-right text-gray-600 text-sm">
      <p class="mb-1"><strong>To:</strong> Keskkonnaamet (Environmental Board)</p>
      <p class="mb-1"><strong>Date:</strong> ${today}</p>
      <p><strong>Re:</strong> Administrative Injunction Request - Permit <span class="bg-gray-100 px-1 rounded border border-gray-200 font-sans font-medium text-gray-800">#${escapeHtml(permit.id)}</span></p>
    </div>

    <p class="mb-5">To the Environmental Board,</p>

    <p class="mb-5">On behalf of the Estonian Ornithological Society (EOÜ), we hereby submit a formal request to suspend the execution of the forest notification (Metsateatis) <strong>#${escapeHtml(permit.id)}</strong>${permit.type ? ` (${escapeHtml(permit.type)})` : ''}${permit.area ? ` covering ${escapeHtml(permit.area)}` : ''}${permit.cadastralNr ? `, cadastral unit ${escapeHtml(permit.cadastralNr)}` : ''}.</p>

    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">Grounds for Injunction:</h4>

    <p class="mb-4">According to spatial cross-referencing utilizing the official EELIS WFS layer <em>kr_linnuala</em>, the designated logging polygon intersects with <strong>${escapeHtml(habitat)}</strong> under the Estonian Nature Conservation Act (Looduskaitseseadus).${permit.decision ? ` The current Metsaregister decision status is <strong>${escapeHtml(permit.decision)}</strong>.` : ''}</p>

    <div class="bg-amber-50 border-l-4 border-amber-400 p-4 mb-5 rounded-r">
      <p class="italic text-sm text-amber-900">
        "Under § 48 of the Nature Conservation Act, activities that disrupt Category I species during their sensitive lifecycle phases, or alter their immediate habitat without a prior exhaustive Natura Assessment, are strictly prohibited."
      </p>
    </div>

    ${reasonBlock}

    <h4 class="font-bold font-sans text-gray-900 mt-6 mb-3 text-sm tracking-wide uppercase">Requested Actions:</h4>

    <ul class="list-disc pl-6 mb-6 space-y-2 text-gray-700">
      <li>Immediate administrative suspension of the aforementioned logging permit.</li>
      <li>Initiation of an independent on-site ecological assessment to verify nest integrity.</li>
    </ul>

    <p class="mb-8">We trust you will act swiftly in accordance with environmental law.</p>

    <div class="text-sm">
      <p>Sincerely,</p>
      <p class="mt-4 font-bold text-gray-900">EKO-Guard Autonomous Agent</p>
      <p class="text-gray-500 font-sans mt-1">Acting on behalf of EOÜ</p>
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
