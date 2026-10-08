/**
 * Curated Estonian / EU nature–forest law corpus for RAG-style retrieval.
 * Official texts: Riigi Teataja. Always cite § + URL; verify before filing.
 *
 * role:
 *  - law — citeable §§ (Legal references)
 *  - explainer — plain-language citizen text (not a statute citation)
 *  - procedure — how to challenge / what to request
 */

export type LawTag =
  | 'species'
  | 'natura'
  | 'peat'
  | 'vep'
  | 'felling'
  | 'procedure'
  | 'protected-area';

export type CorpusRole = 'law' | 'explainer' | 'procedure';

export interface LawChunk {
  id: string;
  act: string;
  actShort: string;
  section: string;
  title: string;
  text: string;
  tags: LawTag[];
  role: CorpusRole;
  url: string;
  lang: 'et' | 'en' | 'eu';
}

export const LEGAL_CORPUS: LawChunk[] = [
  {
    id: 'lks-4-objects',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 4',
    title: 'Protected natural objects',
    text:
      'Protected natural objects include protected areas, limited-conservation areas, protected species and fossils, species protection sites, individual protected natural objects, and objects protected at local government level. Logging that affects these objects must be assessed against the protection regime applicable to that object.',
    tags: ['protected-area', 'species', 'procedure'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-30-conservation-zone',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 30',
    title: 'Conservation zone (loodusreservaat / sihtkaitsevöönd)',
    text:
      'In a conservation zone, economic activities and use of natural resources are generally prohibited, including logging for economic purposes. Rules of protection may allow limited exceptions (e.g. gathering forest by-products) but not commercial felling. Intersection of a Metsaregister felling notification with a conservation zone is a strong indicator that the activity is incompatible with the default protection regime unless a lawful exception is documented.',
    tags: ['protected-area', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-31-limited-management',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 31',
    title: 'Limited management zone (piiranguvöönd)',
    text:
      'In a limited management zone, clear felling (lageraie) and several other intensive uses are prohibited by default. Rules of protection may create exceptions; where they do not, clear-cutting intersecting this zone is presumptively unlawful. Thinning or other silvicultural methods may still require assessment against habitat and species objectives.',
    tags: ['protected-area', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-hoiuala-logging',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 32–33 (hoiuala)',
    title: 'Limited-conservation area — logging limits',
    text:
      'Logging in a limited-conservation area (hoiuala) is prohibited if it is likely to harm the structure and functions of protected habitats or endanger typical species. The manager may require timed felling or designated technologies. Spatial intersection with a hoiuala / Natura habitat therefore triggers a duty to show that habitat structure, functions, and conservation objectives are not harmed.',
    tags: ['protected-area', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-46-species-categories',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 46',
    title: 'Protected species categories',
    text:
      'Protected species are placed in categories I, II or III. Category I species receive the strictest protection; their specimens and habitats / finding places are protected. Activities that destroy or significantly degrade known habitats of Category I species (including forest-nesting birds such as black stork / must-toonekurg where listed) require heightened scrutiny and often a species protection site regime.',
    tags: ['species'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-50-species-sites',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 50',
    title: 'Species protection sites (püsielupaigad)',
    text:
      'Species protection sites protect habitats of protected species. Disturbance, habitat alteration, and felling within these sites are restricted according to the site’s protection rules and the species’ ecology (breeding, nesting, roosting). A logging polygon overlapping a known bird protection area or püsielupaik is a priority conflict for NGO challenge and board review.',
    tags: ['species', 'felling', 'protected-area'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-55-disturbance',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 55',
    title: 'Killing, damaging or disturbing specimens',
    text:
      'It is prohibited to kill, damage or deliberately disturb specimens of protected species, subject to statutory exceptions. Forestry operations during sensitive periods (nesting, rearing) that disturb Category I/II birds in mapped habitats may constitute unlawful disturbance even if the stand is outside a formal reserve boundary, when a protection site or known nesting habitat is affected.',
    tags: ['species', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'lks-natura-aim',
    act: 'Looduskaitseseadus (Nature Conservation Act)',
    actShort: 'LKS',
    section: '§ 69–70 (Natura)',
    title: 'Natura 2000 conservation objectives',
    text:
      'Natura 2000 sites are protected for their listed habitat types and species. Plans or projects likely to affect a site must be assessed against those conservation objectives. Felling that intersects a Natura bird area (SPA) or habitat site (SCI/SAC) cannot proceed on the mere existence of a forest notification if significant effects cannot be excluded.',
    tags: ['natura', 'procedure', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'kehjs-3-natura',
    act: 'Keskkonnamõju hindamise ja keskkonnajuhtimissüsteemi seadus (KeHJS)',
    actShort: 'KeHJS',
    section: '§ 3 (1) 2)',
    title: 'Duty to assess impact on Natura 2000',
    text:
      'Environmental impact must be assessed when a proposed activity may, alone or with other activities, significantly and adversely affect the protection purpose of a Natura 2000 site, and the activity is not directly connected with or necessary for the site’s protection management. A Metsaregister clear-cut overlapping EELIS bird or peatland layers typically cannot exclude such effects without Natura screening / appropriate assessment.',
    tags: ['natura', 'procedure', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/',
    lang: 'en',
  },
  {
    id: 'hd-6-3',
    act: 'Council Directive 92/43/EEC (Habitats Directive)',
    actShort: 'Habitats Directive',
    section: 'Art. 6(3)',
    title: 'Appropriate assessment',
    text:
      'Any plan or project not necessary for site management but likely to have a significant effect on a Natura 2000 site shall be subject to appropriate assessment of its implications for the site in view of the site’s conservation objectives. Authorities may agree to the plan only after ascertaining it will not adversely affect site integrity. Spatial intersection is objective information supporting “likely significant effect” screening.',
    tags: ['natura', 'procedure'],
    role: 'law',
    url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:31992L0043',
    lang: 'eu',
  },
  {
    id: 'bd-4-birds',
    act: 'Directive 2009/147/EC (Birds Directive)',
    actShort: 'Birds Directive',
    section: 'Art. 4',
    title: 'Special protection areas for birds',
    text:
      'Member States must classify the most suitable territories as special protection areas for Annex I species and regularly occurring migratory species. In these SPAs, Member States must take appropriate steps to avoid pollution or deterioration of habitats and disturbances affecting birds. Logging that degrades SPA forest or wetland habitat used by protected birds conflicts with these duties.',
    tags: ['species', 'natura', 'felling'],
    role: 'law',
    url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32009L0147',
    lang: 'eu',
  },
  {
    id: 'metsaseadus-teatis',
    act: 'Metsaseadus (Forest Act)',
    actShort: 'MS',
    section: 'Forest notification (metsateatis)',
    title: 'Felling notification vs nature constraints',
    text:
      'Forest felling is organised through notifications / permits in Metsaregister. A positive administrative decision (e.g. otsus JAH) does not override Nature Conservation Act restrictions, species protection sites, or Natura assessment duties. Where EELIS shows intersection with bird areas or peatlands, the forest notification should be checked for missing Natura screening, wrong felling type (especially lageraie), and conflict with site protection rules.',
    tags: ['felling', 'procedure'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/',
    lang: 'en',
  },
  {
    id: 'peat-habitat',
    act: 'Looduskaitseseadus + Natura habitat practice',
    actShort: 'LKS / Natura',
    section: 'Peatland / soo habitats',
    title: 'Peatland and wetland forest habitats',
    text:
      'Peatlands (sood) and related wetland/forest habitat types are sensitive to drainage, clear-cutting, and canopy removal. Logging that intersects mapped peatland layers risks harming habitat structure and hydrology. Such activity requires demonstration that habitat functions and typical species are preserved; absence of that demonstration supports a precautionary challenge.',
    tags: ['peat', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'vep-key-habitat',
    act: 'Forest key habitat practice (vääriselupaik) + LKS protected objects',
    actShort: 'VEP / LKS',
    section: 'Vääriselupaik (key habitat)',
    title: 'Key forest habitats (VEP)',
    text:
      'Vääriselupaik (VEP) marks forest stands with especially high biodiversity value. Commercial felling that destroys the structure of a mapped key habitat is a strong ground to request suspension and site verification. A Metsaregister notification intersecting a VEP layer should be checked against VEP status, any contracts or exceptions, and whether clear-cutting is compatible with keeping that habitat intact.',
    tags: ['vep', 'protected-area', 'felling'],
    role: 'law',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'procedure-challenge',
    act: 'Administrative procedure practice (Keskkonnaamet)',
    actShort: 'Procedure',
    section: 'Challenge / suspension',
    title: 'Requesting suspension and review',
    text:
      'NGOs may request Keskkonnaamet to suspend execution of a forest notification, require on-site verification, and open Natura / species-protection review when objective spatial data show intersection with protected bird areas, peatlands, or other protected objects. Evidence packs should include WFS layer names, feature identifiers, overlap metrics, decision text (otsuse põhjendus), and cited legal provisions.',
    tags: ['procedure'],
    role: 'procedure',
    url: 'https://keskkonnaamet.ee/en/wildlife-nature-protection/activities-protected-areas/assessment-natura',
    lang: 'en',
  },

  // --- Plain-language explainers (not statute citations) ---
  {
    id: 'explain-birds',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'Bird / SPA overlap',
    title: 'What a bird-area alert means',
    text:
      'The map shows this logging polygon overlapping a protected bird area. That does not automatically cancel the permit, but it means nature rules about nesting birds and habitat damage may apply. Compare what the Environmental Board wrote in its decision reason with what the map shows — if birds are not mentioned, ask for a review.',
    tags: ['species'],
    role: 'explainer',
    url: 'https://keskkonnaamet.ee/en/wildlife-nature-protection/activities-protected-areas/assessment-natura',
    lang: 'en',
  },
  {
    id: 'explain-peat',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'Peatland overlap',
    title: 'What a peatland alert means',
    text:
      'The map shows overlap with a peatland / wetland layer. Peat soils and wetland forests are easily damaged by clear-cutting and drainage. The Board should be able to show that habitat functions are not harmed. If the official reason is silent on peat or hydrology, that gap is itself a reason to request suspension and checks.',
    tags: ['peat'],
    role: 'explainer',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'explain-vep',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'VEP / key habitat',
    title: 'What a key-habitat (VEP) alert means',
    text:
      'Vääriselupaik (key habitat) marks forest that is especially valuable for biodiversity. Commercial felling there often destroys the structure that makes the habitat special. Ask whether VEP status and any contracts or exceptions were checked before the notification was accepted.',
    tags: ['vep'],
    role: 'explainer',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'explain-natura',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'Natura site',
    title: 'What a Natura overlap means',
    text:
      'Natura 2000 sites protect listed habitats and species for Europe-wide goals. If logging might affect the site, authorities usually need screening or a fuller assessment before saying yes. A forest notification alone is not proof that this step was done.',
    tags: ['natura'],
    role: 'explainer',
    url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:31992L0043',
    lang: 'en',
  },
  {
    id: 'explain-protected',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'Protected area / hoiuala',
    title: 'What a protected-area alert means',
    text:
      'This polygon touches a protected area or limited-conservation area (kaitseala / hoiuala). Site rules often limit or ban clear-cutting. Check the local protection rules (kaitse-eeskiri) and whether the Board’s reason addresses the site type you see on the map.',
    tags: ['protected-area'],
    role: 'explainer',
    url: 'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    lang: 'en',
  },
  {
    id: 'explain-compare-reason',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'Decision reason',
    title: 'How to read the official reason',
    text:
      'The otsuse põhjendus is the Board’s written justification. It may cite laws. Treat it as one voice in the network: compare it to the map conflict. Matching citations support the decision; silence about an obvious habitat overlap is a controversy worth documenting in an appeal.',
    tags: ['procedure', 'felling'],
    role: 'explainer',
    url: 'https://www.riigiteataja.ee/',
    lang: 'en',
  },
  {
    id: 'explain-next-steps',
    act: 'EKO-Guard citizen guide',
    actShort: 'Explain',
    section: 'What you can do',
    title: 'Practical next steps',
    text:
      'Save the permit id, map screenshot, overlap layers, and decision text. Ask Keskkonnaamet to suspend cutting until habitat and Natura checks are confirmed. Use the draft letter as a starting point — edit it and verify every citation on Riigi Teataja before sending.',
    tags: ['procedure'],
    role: 'explainer',
    url: 'https://keskkonnaamet.ee/en/wildlife-nature-protection/activities-protected-areas/assessment-natura',
    lang: 'en',
  },
];

export const LEGAL_CORPUS_BY_ID: Record<string, LawChunk> = Object.fromEntries(
  LEGAL_CORPUS.map((c) => [c.id, c]),
);

export const LEGAL_CORPUS_META = {
  version: '2026-10-08b',
  disclaimer:
    'Triage aid only — not legal advice. Verify current consolidations on Riigi Teataja before filing.',
  sources: [
    'https://www.riigiteataja.ee/en/eli/501072024005/consolide',
    'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:31992L0043',
    'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32009L0147',
    'https://keskkonnaamet.ee/en/wildlife-nature-protection/activities-protected-areas/assessment-natura',
  ],
};
