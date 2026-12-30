import type { EstimateLineItem, TradeId } from '../types';

export type EstimateTradeKey =
  | 'roofing'
  | 'interior'
  | 'water_mitigation'
  | 'flooding';

export interface TradeEstimateTemplate {
  id: string;
  catalogTrade: EstimateTradeKey;
  tradeLabel: string;
  firestoreTradeId: TradeId;
  title: string;
  summary: string;
  defaultNotes: string;
  defaultTaxRate: number;
  defaultDepositPct: number;
  warrantyTerms: string;
  estimatedTimeline: string;
  items: EstimateLineItem[];
}

export interface EstimateTradeGroup {
  key: EstimateTradeKey;
  label: string;
  firestoreTradeId: TradeId;
  licenseLabel: string;
  templates: TradeEstimateTemplate[];
}

export const ESTIMATE_TRADE_GROUPS: EstimateTradeGroup[] = [
  {
    key: 'roofing',
    label: 'Roofing',
    firestoreTradeId: 'roofing_solar',
    licenseLabel: 'Licensed & Insured Roofing Contractor',
    templates: [
      {
        id: 'roof-shingle-30sq',
        catalogTrade: 'roofing',
        tradeLabel: 'Roofing',
        firestoreTradeId: 'roofing_solar',
        title: 'Architectural Shingle Re-Roof (30 SQ)',
        summary: 'Complete tear-off, synthetic underlayment, flashing replacement & Class 4 architectural shingles.',
        defaultNotes:
          'Includes full tear-off to bare deck, nail-off inspection, debris haul-away with magnetic yard sweep, permit filing, and final county inspection.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '10-Year Workmanship Warranty & Limited Lifetime Manufacturer Shingle Warranty',
        estimatedTimeline: '2–3 Business Days (weather permitting)',
        items: [
          { description: 'Tear-off existing shingles, felt & haul-away (30 SQ)', qty: 30, unit: 'SQ', unitPrice: 125 },
          { description: 'Ice & water shield + high-temp synthetic underlayment', qty: 30, unit: 'SQ', unitPrice: 85 },
          { description: 'Architectural Class-4 laminated shingle install', qty: 30, unit: 'SQ', unitPrice: 360 },
          { description: 'Drip edge, pipe boots, valley & step flashing package', qty: 1, unit: 'Lot', unitPrice: 1150 },
          { description: 'Ridge vent ventilation upgrade & starter strip', qty: 1, unit: 'Lot', unitPrice: 950 },
          { description: 'Municipal building permit, dump trailer & magnetic sweep', qty: 1, unit: 'Job', unitPrice: 850 },
        ],
      },
      {
        id: 'roof-metal-28sq',
        catalogTrade: 'roofing',
        tradeLabel: 'Roofing',
        firestoreTradeId: 'roofing_solar',
        title: 'Standing Seam Metal Roof (28 SQ)',
        summary: '24-gauge concealed-fastener standing seam metal roof system engineered for high-wind zones.',
        defaultNotes:
          'Includes peel-and-stick high-temp underlayment over entire deck, custom-bent flashing, and Miami-Dade/high-wind uplift compliance.',
        defaultTaxRate: 0,
        defaultDepositPct: 40,
        warrantyTerms: '15-Year Workmanship Warranty & 40-Year Kynar 500 Paint Finish Warranty',
        estimatedTimeline: '4–6 Business Days (after panel fabrication)',
        items: [
          { description: 'Existing roof tear-off, deck re-nail & disposal (28 SQ)', qty: 28, unit: 'SQ', unitPrice: 145 },
          { description: 'Self-adhered high-temp peel-and-stick underlayment', qty: 28, unit: 'SQ', unitPrice: 135 },
          { description: '24-Gauge Kynar standing seam panels (concealed clip)', qty: 28, unit: 'SQ', unitPrice: 740 },
          { description: 'Custom hemmed trim, rake, eave, valley & transition metal', qty: 1, unit: 'Lot', unitPrice: 2400 },
          { description: 'High-wind engineering, permitting & inspections', qty: 1, unit: 'Job', unitPrice: 1250 },
        ],
      },
      {
        id: 'roof-storm-repair',
        catalogTrade: 'roofing',
        tradeLabel: 'Roofing',
        firestoreTradeId: 'roofing_solar',
        title: 'Storm Damage Repair & Insurance Supplement',
        summary: 'Targeted shingle/flashing repair, moisture remediation & carrier-ready photo documentation.',
        defaultNotes:
          'Covers emergency dry-in stabilization, matching shingle/tile repair, damaged plywood decking replacement, and adjuster scope documentation.',
        defaultTaxRate: 0,
        defaultDepositPct: 25,
        warrantyTerms: '5-Year Leak-Free Repair Workmanship Warranty on repaired areas',
        estimatedTimeline: '1–2 Business Days',
        items: [
          { description: 'Emergency tarping & storm dry-in stabilization', qty: 1, unit: 'Job', unitPrice: 650 },
          { description: 'Damaged shingle slope removal & matching replacement', qty: 6, unit: 'SQ', unitPrice: 440 },
          { description: 'Rotted OSB/CDX plywood decking replacement', qty: 4, unit: 'Sheet', unitPrice: 115 },
          { description: 'Pipe boot, chimney & skylight flashing reseal/replace', qty: 1, unit: 'Lot', unitPrice: 780 },
          { description: 'Insurance scope photo report & moisture meter log', qty: 1, unit: 'Job', unitPrice: 350 },
        ],
      },
    ],
  },
  {
    key: 'interior',
    label: 'Interior Restoration',
    firestoreTradeId: 'interior',
    licenseLabel: 'Licensed Interior Build-Back & Restoration Contractor',
    templates: [
      {
        id: 'interior-drywall-ceiling',
        catalogTrade: 'interior',
        tradeLabel: 'Interior Restoration',
        firestoreTradeId: 'interior',
        title: 'Roof-Leak Ceiling & Drywall Restoration',
        summary: 'Containment, damaged drywall & wet insulation removal, hanging, texture match & ceiling paint.',
        defaultNotes:
          'Designed to pair with roofing repairs or full replacements after water intrusion. Includes HEPA dust containment, stain-blocking oil/shellac primer, knock-down/orange-peel texture blending, and two coats ceiling paint.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '3-Year Interior Drywall, Texture & Finish Warranty',
        estimatedTimeline: '2–4 Business Days (after dry-out clearance)',
        items: [
          { description: 'Zip-wall dust containment & floor/furniture protection', qty: 1, unit: 'Job', unitPrice: 480 },
          { description: 'Demo wet drywall ceiling & soiled blown/batt insulation', qty: 180, unit: 'SF', unitPrice: 4.5 },
          { description: 'Install R-30 batt insulation & 5/8" moisture-resistant drywall', qty: 180, unit: 'SF', unitPrice: 6.75 },
          { description: 'Tape, mud, float & ceiling texture blend (match existing)', qty: 180, unit: 'SF', unitPrice: 3.5 },
          { description: 'Stain-blocking primer & 2 coats flat white ceiling paint', qty: 420, unit: 'SF', unitPrice: 2.6 },
          { description: 'Debris bag-out, wipe-down & HEPA vacuum cleanup', qty: 1, unit: 'Job', unitPrice: 340 },
        ],
      },
      {
        id: 'interior-flooring-trim',
        catalogTrade: 'interior',
        tradeLabel: 'Interior Restoration',
        firestoreTradeId: 'interior',
        title: 'LVP Flooring, Baseboards & Interior Trim Build-Back',
        summary: 'Subfloor leveling, waterproof luxury vinyl plank install, new baseboards & door casing finish.',
        defaultNotes:
          'Ideal for living areas, hallways, or bedrooms affected by roof leaks, water intrusion, or flooding. Includes moisture barrier underlayment and quarter-round shoe molding.',
        defaultTaxRate: 0,
        defaultDepositPct: 35,
        warrantyTerms: '5-Year Installation & Workmanship Warranty + Mfg Plank Warranty',
        estimatedTimeline: '3–5 Business Days',
        items: [
          { description: 'Remove damaged flooring, tack strips & haul away', qty: 650, unit: 'SF', unitPrice: 2.75 },
          { description: 'Subfloor prep, self-leveling compound & moisture barrier', qty: 650, unit: 'SF', unitPrice: 2.1 },
          { description: 'Waterproof 20-mil LVP flooring supply & installation', qty: 650, unit: 'SF', unitPrice: 6.4 },
          { description: 'Install 5.25" primed MDF baseboards, caulk & semi-gloss paint', qty: 180, unit: 'LF', unitPrice: 6.5 },
          { description: 'Transition strips, door undercut & final trim touch-up', qty: 1, unit: 'Lot', unitPrice: 520 },
        ],
      },
      {
        id: 'interior-full-room-rehab',
        catalogTrade: 'interior',
        tradeLabel: 'Interior Restoration',
        firestoreTradeId: 'interior',
        title: 'Storm-Claim Full Room Interior Rebuild',
        summary: 'Complete post-mitigation interior room restore: drywall, walls, ceiling, lighting trim & finish paint.',
        defaultNotes:
          'Comprehensive interior build-back package structured for insurance supplements alongside a roof replacement or flood claim. Includes detached/reset recessed lights & ceiling fan.',
        defaultTaxRate: 0,
        defaultDepositPct: 35,
        warrantyTerms: '5-Year Interior Build-Back Workmanship Warranty',
        estimatedTimeline: '5–8 Business Days',
        items: [
          { description: 'Full room drywall hang, finish (Level 4) & texture match', qty: 550, unit: 'SF', unitPrice: 5.8 },
          { description: 'R-30/R-13 thermal & acoustic insulation replacement', qty: 320, unit: 'SF', unitPrice: 2.85 },
          { description: 'Crown molding, casing & baseboard package + paint', qty: 1, unit: 'Lot', unitPrice: 1450 },
          { description: 'Prime & paint walls + ceiling (2 coats premium low-VOC)', qty: 1, unit: 'Job', unitPrice: 1850 },
          { description: 'Detach & reset ceiling fan, smoke alarms & light trims', qty: 1, unit: 'Lot', unitPrice: 460 },
          { description: 'Final walkthrough punch-list & post-remodel detail clean', qty: 1, unit: 'Job', unitPrice: 390 },
        ],
      },
    ],
  },
  {
    key: 'water_mitigation',
    label: 'Water Mitigation',
    firestoreTradeId: 'water_mitigation',
    licenseLabel: 'IICRC-Aligned Emergency Water Mitigation & Dry-Out',
    templates: [
      {
        id: 'mit-emergency-tarp-dry',
        catalogTrade: 'water_mitigation',
        tradeLabel: 'Water Mitigation',
        firestoreTradeId: 'water_mitigation',
        title: 'Emergency Water Extraction & Structural Dry-Out',
        summary: 'Rapid standing water extraction, antimicrobial wash, LGR dehumidifiers & daily moisture logging.',
        defaultNotes:
          'Supports insurance claim documentation with thermal imaging, photo log, and IICRC-style daily psychrometric moisture readings until materials reach dry standard.',
        defaultTaxRate: 0,
        defaultDepositPct: 0,
        warrantyTerms: 'Documented Dry-Standard Verification Report (Claim Ready)',
        estimatedTimeline: '3–5 Days Continuous Monitoring',
        items: [
          { description: 'Emergency dispatch, moisture mapping & thermal inspection', qty: 1, unit: 'Job', unitPrice: 495 },
          { description: 'Truck-mount water extraction & cavity drying setup', qty: 1, unit: 'Job', unitPrice: 680 },
          { description: 'High-velocity air movers (4 units x 4 days)', qty: 16, unit: 'Day', unitPrice: 48 },
          { description: 'Commercial LGR dehumidifier rental (2 units x 4 days)', qty: 8, unit: 'Day', unitPrice: 115 },
          { description: 'EPA-registered antimicrobial & botanical sanitizing treatment', qty: 450, unit: 'SF', unitPrice: 1.45 },
          { description: 'Daily moisture readings, psychrometric log & photo packet', qty: 4, unit: 'Visit', unitPrice: 125 },
        ],
      },
      {
        id: 'mit-roof-leak-containment',
        catalogTrade: 'water_mitigation',
        tradeLabel: 'Water Mitigation',
        firestoreTradeId: 'water_mitigation',
        title: 'Roof Intrusion Emergency Tarp & Attic Dry-Out',
        summary: 'Immediate storm tarp dry-in, wet attic insulation removal, deck framing dry-out & HEPA scrub.',
        defaultNotes:
          'Designed to bundle directly with a Roofing replacement or repair agreement to stop active interior leaks and prevent secondary mold growth while awaiting permits/materials.',
        defaultTaxRate: 0,
        defaultDepositPct: 25,
        warrantyTerms: 'Active Leak Containment Until Roof Replacement Commences',
        estimatedTimeline: 'Same-Day Tarp · 3-Day Attic Dry-Out',
        items: [
          { description: 'Emergency roof tarp installation (battens & sandbags, up to 400 SF)', qty: 1, unit: 'Job', unitPrice: 895 },
          { description: 'Attic containment, photo documentation & moisture probe map', qty: 1, unit: 'Job', unitPrice: 420 },
          { description: 'Wet blown-in/batt attic insulation vacuum & haul-off', qty: 240, unit: 'SF', unitPrice: 4.25 },
          { description: 'Rafter/deck antimicrobial treatment & air-scrubber HEPA filtration', qty: 3, unit: 'Day', unitPrice: 165 },
          { description: 'Commercial dehumidifier + axial fans in attic & ceiling plenum', qty: 3, unit: 'Day', unitPrice: 190 },
        ],
      },
      {
        id: 'mit-mold-remediation-prep',
        catalogTrade: 'water_mitigation',
        tradeLabel: 'Water Mitigation',
        firestoreTradeId: 'water_mitigation',
        title: 'Targeted Containment, Tear-Out & Mold Prevention',
        summary: 'Negative-air containment chamber, selective flood-cut demolition, HEPA sanding & clearance swab prep.',
        defaultNotes:
          'Used when roof or plumbing leaks sat longer than 48 hours and secondary microbial growth is suspected. Includes sealed debris disposal and clearance-ready surfaces.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '1-Year Dry-Zone Guarantee (with completed roof/source repair)',
        estimatedTimeline: '2–4 Business Days',
        items: [
          { description: 'Negative-air containment barrier with zipper entry', qty: 1, unit: 'Job', unitPrice: 650 },
          { description: 'Commercial HEPA air scrubber continuous operation', qty: 4, unit: 'Day', unitPrice: 145 },
          { description: 'Selective drywall flood-cut, baseboard pull & bagging', qty: 160, unit: 'SF', unitPrice: 5.5 },
          { description: 'HEPA vacuum, damp wipe & botanical fungicidal encapsulation', qty: 320, unit: 'SF', unitPrice: 2.9 },
          { description: 'Sealed hazardous-grade waste haul-off & final wipe-down', qty: 1, unit: 'Job', unitPrice: 440 },
        ],
      },
    ],
  },
  {
    key: 'flooding',
    label: 'Flooding',
    firestoreTradeId: 'flooding',
    licenseLabel: 'Certified Flood Extraction & Category-3 Recovery Specialist',
    templates: [
      {
        id: 'flood-emergency-pumpout',
        catalogTrade: 'flooding',
        tradeLabel: 'Flooding',
        firestoreTradeId: 'flooding',
        title: 'Emergency Flood Water Extraction & Pump-Out',
        summary: 'Submersible pump-out, truck-mount extraction, silt removal, high-water logging & LGR drying setup.',
        defaultNotes:
          'Rapid stabilization for storm surge, groundwater intrusion, or standing floodwater inside living spaces or garages. Includes high-water mark photo documentation for NFIP and private flood claims.',
        defaultTaxRate: 0,
        defaultDepositPct: 0,
        warrantyTerms: 'Documented Flood Extraction & Dry-Standard Claim Packet',
        estimatedTimeline: 'Same-Day Pump-Out · 4-Day Monitored Drying',
        items: [
          { description: 'Emergency dispatch, electrical hazard check & high-water photo log', qty: 1, unit: 'Job', unitPrice: 495 },
          { description: 'Submersible pump-out & heavy truck-mount floodwater extraction', qty: 1, unit: 'Job', unitPrice: 1450 },
          { description: 'Silt, mud & storm debris removal + pressurized wash-down', qty: 1, unit: 'Job', unitPrice: 920 },
          { description: 'Commercial LGR dehumidifiers (3 units x 4 days)', qty: 12, unit: 'Day', unitPrice: 125 },
          { description: 'High-velocity axial air movers (6 units x 4 days)', qty: 24, unit: 'Day', unitPrice: 48 },
          { description: 'Daily psychrometric moisture monitoring & adjuster log', qty: 4, unit: 'Visit', unitPrice: 125 },
        ],
      },
      {
        id: 'flood-cat3-decon-cut',
        catalogTrade: 'flooding',
        tradeLabel: 'Flooding',
        firestoreTradeId: 'flooding',
        title: 'Storm Surge / Category-3 Decontamination & Flood-Cut',
        summary: 'PPE containment, 2-ft/4-ft drywall flood-cuts, biocidal wash, HEPA scrubbing & debris haul-away.',
        defaultNotes:
          'Engineered for exterior rising floodwater and storm surge (Category 3). Removes porous contaminated materials above the high-water mark and sanitizes exposed wall framing.',
        defaultTaxRate: 0,
        defaultDepositPct: 25,
        warrantyTerms: 'Clearance-Ready Sanitized Framing Certificate (with completed drying)',
        estimatedTimeline: '3–5 Business Days',
        items: [
          { description: 'PPE safety setup, negative-air containment & photo documentation', qty: 1, unit: 'Job', unitPrice: 680 },
          { description: '2-ft / 4-ft drywall flood-cut, wet insulation & baseboard removal', qty: 240, unit: 'LF', unitPrice: 14.5 },
          { description: 'Non-salvageable carpet, pad & damaged underlayment pull-out', qty: 850, unit: 'SF', unitPrice: 2.85 },
          { description: 'EPA-registered Category-3 antimicrobial & biocidal wash', qty: 900, unit: 'SF', unitPrice: 2.35 },
          { description: 'Commercial HEPA air scrubbers & odor neutralization (4 days)', qty: 4, unit: 'Day', unitPrice: 210 },
          { description: 'Sealed contaminated debris load-out & dump disposal', qty: 1, unit: 'Load', unitPrice: 890 },
        ],
      },
      {
        id: 'flood-subfloor-rebuild-prep',
        catalogTrade: 'flooding',
        tradeLabel: 'Flooding',
        firestoreTradeId: 'flooding',
        title: 'Whole-Floor Flood Drying, Subfloor & Rebuild Prep',
        summary: 'Deep structural drying, damaged subfloor replacement, framing encapsulation & build-back handoff.',
        defaultNotes:
          'Bridges emergency flood cleanup into Interior Restoration by stabilizing concrete slabs/wood subfloors, sealing bottom plates, and preparing framing for drywall and LVP flooring.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '5-Year Structural Subfloor Workmanship & Dry-Zone Guarantee',
        estimatedTimeline: '4–6 Business Days',
        items: [
          { description: 'Deep concrete slab / wood subfloor injection drying system', qty: 4, unit: 'Day', unitPrice: 340 },
          { description: 'Damaged plywood subfloor demo & CDX tongue-and-groove replace', qty: 280, unit: 'SF', unitPrice: 8.75 },
          { description: 'Bottom-plate & stud framing fungicidal encapsulant coating', qty: 320, unit: 'LF', unitPrice: 3.4 },
          { description: 'Vapor barrier primer & anti-microbial slab sealer', qty: 900, unit: 'SF', unitPrice: 1.65 },
          { description: 'Final moisture meter clearance report & rebuild handoff', qty: 1, unit: 'Job', unitPrice: 395 },
        ],
      },
    ],
  },
];

export const ROOFING_BUNDLE_TRADE_KEYS: EstimateTradeKey[] = [
  'interior',
  'water_mitigation',
  'flooding',
];

export const ALL_ESTIMATE_TEMPLATES: TradeEstimateTemplate[] = ESTIMATE_TRADE_GROUPS.flatMap(
  (group) => group.templates
);

export function findEstimateTradeGroup(key: EstimateTradeKey): EstimateTradeGroup {
  return ESTIMATE_TRADE_GROUPS.find((g) => g.key === key) || ESTIMATE_TRADE_GROUPS[0];
}

export function inferEstimateTradeKey(tradeId?: string, title?: string): EstimateTradeKey {
  const t = (title || '').toLowerCase();
  if (
    tradeId === 'flooding' ||
    t.includes('flood') ||
    t.includes('surge') ||
    t.includes('pump-out') ||
    t.includes('cat 3') ||
    t.includes('category 3') ||
    t.includes('category-3')
  ) {
    return 'flooding';
  }
  if (
    tradeId === 'water_mitigation' ||
    t.includes('mitigation') ||
    t.includes('dry-out') ||
    t.includes('tarp') ||
    t.includes('extraction') ||
    t.includes('mold')
  ) {
    return 'water_mitigation';
  }
  if (
    tradeId === 'interior' ||
    t.includes('interior') ||
    t.includes('drywall') ||
    t.includes('lvp') ||
    t.includes('baseboard') ||
    t.includes('room rebuild')
  ) {
    return 'interior';
  }
  return 'roofing';
}
