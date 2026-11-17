import type { PathOptions } from 'leaflet';

import type { HabitatLayerId } from '../types';

export interface HabitatLayerDef {
  id: HabitatLayerId;
  /** GeoServer typeNames */
  typeName: string;
  short: string;
  label: string;
  hint: string;
  category: string;
  source: string;
  defaultName: string;
  style: PathOptions;
  /** Quick harm bump when permit intersects this layer */
  harmBoost: number;
}

/** All NGO / EELIS habitat rule layers used by the map + conflict engine. */
export const HABITAT_LAYERS: HabitatLayerDef[] = [
  {
    id: 'birds',
    typeName: 'eelis:kr_linnuala',
    short: 'EOÜ',
    label: 'Bird areas',
    hint: 'Natura SPA · Ornithological Society',
    category: 'Natura 2000 Bird Area',
    source: 'EELIS · EOÜ',
    defaultName: 'Protected bird habitat',
    style: {
      color: '#059669',
      fillColor: '#34d399',
      weight: 1.5,
      fillOpacity: 0.42,
      opacity: 0.85,
    },
    harmBoost: 12,
  },
  {
    id: 'peatlands',
    typeName: 'eelis:sood',
    short: 'SOO',
    label: 'Peatlands',
    hint: 'Wetland / Peatland NGO',
    category: 'Peatland / Wetland',
    source: 'EELIS · Peatlands',
    defaultName: 'Protected peatland',
    style: {
      color: '#0891b2',
      fillColor: '#22d3ee',
      weight: 1.5,
      fillOpacity: 0.4,
      opacity: 0.85,
    },
    harmBoost: 10,
  },
  {
    id: 'vep',
    typeName: 'eelis:kr_vep',
    short: 'VEP',
    label: 'Woodland key habitats',
    hint: 'Vääriselupaigad: small stands with rare species',
    category: 'Key habitat (VEP)',
    source: 'EELIS · VEP',
    defaultName: 'Key forest habitat',
    style: {
      color: '#a16207',
      fillColor: '#fbbf24',
      weight: 1.5,
      fillOpacity: 0.45,
      opacity: 0.9,
    },
    harmBoost: 14,
  },
  {
    id: 'natura',
    typeName: 'eelis:kr_loodusala',
    short: 'SCI',
    label: 'Natura habitat areas',
    hint: 'Natura 2000 loodusalad',
    category: 'Natura 2000 Habitat Site',
    source: 'EELIS · Natura',
    defaultName: 'Natura habitat site',
    style: {
      color: '#7c3aed',
      fillColor: '#a78bfa',
      weight: 1.5,
      fillOpacity: 0.38,
      opacity: 0.85,
    },
    harmBoost: 12,
  },
  {
    id: 'protected',
    typeName: 'eelis:kr_kaitseala',
    short: 'KA',
    label: 'Nature reserves and parks',
    hint: 'Kaitsealad',
    category: 'Protected area',
    source: 'EELIS · Kaitseala',
    defaultName: 'Protected area',
    style: {
      color: '#be123c',
      fillColor: '#fb7185',
      weight: 1.5,
      fillOpacity: 0.35,
      opacity: 0.85,
    },
    harmBoost: 13,
  },
  {
    id: 'hoiuala',
    typeName: 'eelis:kr_hoiuala',
    short: 'HOI',
    label: 'Conservation areas',
    hint: 'Hoiualad: light protection, felling allowed with limits',
    category: 'Limited-management zone',
    source: 'EELIS · Hoiuala',
    defaultName: 'Limited-management zone',
    style: {
      color: '#c2410c',
      fillColor: '#fdba74',
      weight: 1.5,
      fillOpacity: 0.38,
      opacity: 0.85,
    },
    harmBoost: 10,
  },
  {
    id: 'compensation',
    typeName: 'eelis:kr_hyvitusala',
    short: 'HYV',
    label: 'Offset forests',
    hint: 'Hüvitusalad: forest set aside to offset habitat lost elsewhere (for example capercaillie areas)',
    category: 'Compensation area',
    source: 'EELIS · Hüvitusala',
    defaultName: 'Compensation area',
    style: {
      color: '#0f766e',
      fillColor: '#5eead4',
      weight: 1.5,
      fillOpacity: 0.38,
      opacity: 0.85,
    },
    harmBoost: 10,
  },
];

export const HABITAT_LAYER_IDS: HabitatLayerId[] = HABITAT_LAYERS.map((l) => l.id);

export const HABITAT_LAYER_BY_ID: Record<HabitatLayerId, HabitatLayerDef> =
  Object.fromEntries(HABITAT_LAYERS.map((l) => [l.id, l])) as Record<
    HabitatLayerId,
    HabitatLayerDef
  >;

export function habitatLayerLabel(id: HabitatLayerId): string {
  return HABITAT_LAYER_BY_ID[id]?.label ?? id;
}

export function habitatLayerLabels(ids: HabitatLayerId[] | undefined): string {
  if (!ids?.length) return 'active protection layers';
  return ids.map(habitatLayerLabel).join(', ');
}
