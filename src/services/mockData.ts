import type { PermitCollection, ProtectedZoneCollection } from '../types';

/** Layer A — fallback when EELIS WFS is unavailable */
export const protectedZoneGeoJSON: ProtectedZoneCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        name: 'Black Stork (Ciconia nigra) Buffer',
        category: 'Natura 2000 Bird Area',
        source: 'EELIS · EOÜ',
        layerId: 'birds',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [26.46, 57.73],
            [26.53, 57.73],
            [26.52, 57.69],
            [26.45, 57.69],
            [26.46, 57.73],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        name: 'Karula Peatland Complex',
        category: 'Peatland / Wetland',
        source: 'EELIS · Peatlands',
        layerId: 'peatlands',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [26.48, 57.71],
            [26.54, 57.71],
            [26.53, 57.675],
            [26.47, 57.675],
            [26.48, 57.71],
          ],
        ],
      },
    },
  ],
};

/** Layer B — fallback when Metsaregister WFS is unavailable */
export const loggingPermitsGeoJSON: PermitCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        id: 'PRMT-2026-8894',
        status: 'safe',
        type: 'Lageraie (Clear-cutting)',
        workCode: 'LR',
        area: '8.5 ha',
        applicant: 'State Forest Management Centre (RMK)',
        ownership: 'state',
        decision: 'JAH',
        volumeM3: 520,
        approvedAt: new Date(Date.now() - 2 * 86400000).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        approvedAtMs: Date.now() - 2 * 86400000,
        reason:
          'Keskkonnaamet annab nõusoleku lageraie teostamiseks. EELIS andmetel asub kavandatav raieala osaliselt I kategooria kaitsealuse linnuliigi must-toonekure elupaigas. Kuivendussüsteemi mõju ei ole hinnatud.',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [26.51, 57.72],
            [26.56, 57.72],
            [26.55, 57.7],
            [26.5, 57.7],
            [26.51, 57.72],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        id: 'PRMT-2026-8896',
        status: 'safe',
        type: 'Lageraie (Clear-cutting)',
        workCode: 'LR',
        area: '3.1 ha',
        applicant: 'Metsa OÜ',
        ownership: 'company',
        decision: 'JAH',
        volumeM3: 210,
        approvedAt: new Date(Date.now() - 8 * 86400000).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        approvedAtMs: Date.now() - 8 * 86400000,
        reason: 'Naabereraldise lageraie. Kumulatiivne mõju samas maastikus.',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [26.525, 57.715],
            [26.545, 57.715],
            [26.54, 57.705],
            [26.52, 57.705],
            [26.525, 57.715],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        id: 'PRMT-2026-8895',
        status: 'safe',
        type: 'Harvendusraie (Thinning)',
        workCode: 'HR',
        area: '4.2 ha',
        applicant: 'Private Owner',
        ownership: 'private',
        decision: 'JAH',
        volumeM3: 180,
        approvedAt: new Date(Date.now() - 5 * 86400000).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        approvedAtMs: Date.now() - 5 * 86400000,
        reason: 'Harvendusraie registreeritud. Ruumilist konflikti kaitstavate lindude aladega ei tuvastatud.',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [26.38, 57.74],
            [26.42, 57.74],
            [26.41, 57.72],
            [26.37, 57.72],
            [26.38, 57.74],
          ],
        ],
      },
    },
  ],
};
