export type TradeId =
  | 'roofing_solar'
  | 'interior'
  | 'water_mitigation'
  | 'flooding';

export interface TradeEstimateTemplate {
  title: string;
  items: Array<{ description: string; qty: number; unit: string; unitPrice: number }>;
}

export interface TradeProfile {
  id: TradeId;
  name: string;
  shortName: string;
  tagline: string;
  appointmentLabel: string;
  inspectionLabel: string;
  defaultCommissionRate: number;
  accentLabel: string;
  scriptOpening: string[];
  scriptTransition: string;
  qualificationLabels: {
    roof: string;
    insurance: string;
    both: string;
    sole: string;
    datetime: string;
    verified: string;
  };
  qualificationQuestions: Array<{ title: string; say: string; rule: string }>;
  estimateTemplates: TradeEstimateTemplate[];
  jobChecklist: string[];
  crmHighlights: string[];
  voicemailDropScript: string;
}

export const TRADE_PROFILES: Record<TradeId, TradeProfile> = {
  roofing_solar: {
    id: 'roofing_solar',
    name: 'Roofing',
    shortName: 'Roofing',
    tagline: 'Storm roofing, shingle/metal/tile replacement, leak response & insurance restoration',
    appointmentLabel: 'Roof & Restoration Inspection',
    inspectionLabel: 'Inspections Scheduled',
    defaultCommissionRate: 10,
    accentLabel: 'Renova Roofing Pipeline',
    scriptOpening: [
      'Hi folks, how are we doing today? This is {{rep}} calling with {{company}}.',
      'We are the local Restoration & Roofing specialists helping homeowners in your neighborhood inspect roofs for wind or hail damage, stop active water leaks, and restore damaged ceilings, drywall, and flooring.',
      'Our certified project estimators are already out in your area tomorrow and wanted to offer a complimentary roof, attic, and interior moisture inspection with a full photo report.',
    ],
    scriptTransition:
      'We have an opening near your neighborhood tomorrow around 3 PM. Before I lock in that inspection slot, let me ask two quick questions so we bring the right moisture meters and roofing crew.',
    qualificationLabels: {
      roof: 'Roof age (8+ yrs), storm wear, or water intrusion confirmed',
      insurance: 'Active homeowners insurance carrier confirmed',
      both: 'Both homeowners will be present, if applicable',
      sole: 'Otherwise, sole decision-maker will be present',
      datetime: 'Inspection date and time confirmed',
      verified: "Homeowner's name, address, and phone verified",
    },
    qualificationQuestions: [
      {
        title: '1. Roof condition & interior water damage',
        say: 'Approximately how old is your roof, and have you noticed any missing shingles, ceiling stains, damp drywall, or active leaks after recent storms?',
        rule: 'Flag active leaks for same-day emergency tarp & water mitigation priority.',
      },
      {
        title: '2. Insurance carrier & prior documentation',
        say: 'Do you currently carry active homeowners insurance on the property? Have you had anyone out to document the roof or interior moisture yet?',
        rule: 'Never guarantee claim approval — offer photo & moisture documentation only.',
      },
      {
        title: '3. Decision-makers present',
        say: 'Will all property decision-makers be home for the 20-minute roof and interior restoration walkthrough?',
        rule: 'Confirm decision-maker presence before reserving the estimator slot.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Architectural Shingle Re-Roof (30 SQ)',
        items: [
          { description: 'Tear-off existing shingles & haul-away disposal', qty: 30, unit: 'SQ', unitPrice: 125 },
          { description: 'Synthetic peel-and-stick underlayment & ice/water shield', qty: 30, unit: 'SQ', unitPrice: 95 },
          { description: 'Class-4 impact-resistant architectural shingles installed', qty: 30, unit: 'SQ', unitPrice: 365 },
          { description: 'Ridge vents, drip edge, pipe boots & flashing kit', qty: 1, unit: 'Lot', unitPrice: 1450 },
          { description: 'Municipal permit, wind mitigation & final inspection', qty: 1, unit: 'Job', unitPrice: 650 },
        ],
      },
      {
        title: 'Storm Damage Repair & Emergency Tarp Dry-In',
        items: [
          { description: 'Emergency tarp dry-in & thermal moisture mapping', qty: 1, unit: 'Job', unitPrice: 650 },
          { description: 'Damaged shingle slope removal & matching replacement', qty: 6, unit: 'SQ', unitPrice: 440 },
          { description: 'Rotted OSB/CDX plywood decking replacement', qty: 4, unit: 'Sheet', unitPrice: 115 },
          { description: 'Pipe boot, chimney & skylight flashing reseal/replace', qty: 1, unit: 'Lot', unitPrice: 780 },
        ],
      },
    ],
    jobChecklist: [
      'Roof measurements & thermal moisture map uploaded',
      'Emergency tarp / dry-out readings logged (if active leak)',
      'Permit & HOA approval uploaded',
      'Tear-off, decking & flashing progress photos taken',
      'Final magnetic nail sweep, county inspection & homeowner sign-off',
    ],
    crmHighlights: ['Roof Age & Material', 'Active Leak / Moisture Risk', 'Bundle Scope Needed', 'Insurance Carrier'],
    voicemailDropScript:
      'Hi, this is {{rep}} calling from {{company}}, your local Restoration & Roofing team. Our estimators are in your neighborhood tomorrow offering complimentary roof, attic, and interior moisture inspections. Call us back whenever is convenient!',
  },
  interior: {
    id: 'interior',
    name: 'Interior Restoration',
    shortName: 'Interior',
    tagline: 'Ceiling & drywall repair, waterproof LVP flooring, trim, paint & full interior build-back',
    appointmentLabel: 'Interior Walkthrough',
    inspectionLabel: 'Walkthroughs Set',
    defaultCommissionRate: 10,
    accentLabel: 'Interior Build-Back',
    scriptOpening: [
      'Hi, this is {{rep}} calling from {{company}}.',
      'We handle full interior restoration after roof leaks, water damage, and flooding — including ceiling and drywall replacement, texture matching, flooring, baseboards, and finish painting.',
      'Our restoration estimator is near your neighborhood tomorrow and can walk the affected rooms for a complimentary line-item rebuild quote and photo packet.',
    ],
    scriptTransition:
      'We can stop by tomorrow afternoon to measure the damaged areas. Let me ask two quick questions so our estimator arrives prepared.',
    qualificationLabels: {
      roof: 'Affected rooms (ceiling, drywall, flooring, or trim) confirmed',
      insurance: 'Active insurance claim status or dry-out clearance noted',
      both: 'Both homeowners present to review finishes & materials',
      sole: 'Otherwise, sole decision-maker will be present',
      datetime: 'Interior walkthrough date and time confirmed',
      verified: "Homeowner's name, address, and phone verified",
    },
    qualificationQuestions: [
      {
        title: '1. Rooms & damage scope',
        say: 'Which rooms were affected, and are you seeing ceiling stains, soft drywall, warped baseboards, or buckled flooring?',
        rule: 'Verify whether the active leak source has been repaired and dried out first.',
      },
      {
        title: '2. Insurance claim & prior mitigation',
        say: 'Was water mitigation or drying equipment already run in the space, and are you working with homeowners insurance for the rebuild?',
        rule: 'Flag wet materials needing Water Mitigation or Flooding extraction first.',
      },
      {
        title: '3. Material matching & decision-makers',
        say: 'Will all decision-makers be available so we can review texture, paint, and flooring match options during the walkthrough?',
        rule: 'Confirm decision-maker presence before locking the estimator slot.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Roof-Leak Ceiling & Drywall Restoration',
        items: [
          { description: 'Zip-wall dust containment & floor/furniture protection', qty: 1, unit: 'Job', unitPrice: 480 },
          { description: 'Demo wet drywall ceiling & soiled insulation', qty: 180, unit: 'SF', unitPrice: 4.5 },
          { description: 'Install R-30 insulation & 5/8" moisture-resistant drywall', qty: 180, unit: 'SF', unitPrice: 6.75 },
          { description: 'Tape, mud, float, texture blend & 2 coats ceiling paint', qty: 180, unit: 'SF', unitPrice: 6.1 },
        ],
      },
      {
        title: 'LVP Flooring, Baseboards & Trim Build-Back',
        items: [
          { description: 'Remove damaged flooring, tack strips & haul away', qty: 650, unit: 'SF', unitPrice: 2.75 },
          { description: 'Subfloor prep, leveling & moisture barrier', qty: 650, unit: 'SF', unitPrice: 2.1 },
          { description: 'Waterproof 20-mil LVP flooring supply & install', qty: 650, unit: 'SF', unitPrice: 6.4 },
          { description: '5.25" primed baseboards, caulk & semi-gloss paint', qty: 180, unit: 'LF', unitPrice: 6.5 },
        ],
      },
    ],
    jobChecklist: [
      'Dry-standard clearance verified before hanging drywall',
      'Dust containment barriers & floor protection installed',
      'Insulation, drywall, texture & flooring matched and approved',
      'Primer, finish coats & trim touch-ups completed',
      'Post-build clean & homeowner walkthrough sign-off',
    ],
    crmHighlights: ['Affected Rooms', 'Drywall / Flooring Scope', 'Dry-Out Cleared', 'Insurance Carrier'],
    voicemailDropScript:
      'Hi, this is {{rep}} calling from {{company}}. Our interior restoration team is nearby tomorrow offering complimentary walkthroughs and itemized rebuild quotes for ceilings, drywall, and flooring. Give us a call back anytime!',
  },
  water_mitigation: {
    id: 'water_mitigation',
    name: 'Water Mitigation',
    shortName: 'Water Mitigation',
    tagline: 'Emergency extraction, roof tarp dry-in, dehumidification, mold prevention & moisture logs',
    appointmentLabel: 'Moisture & Mitigation Dispatch',
    inspectionLabel: 'Mitigation Dispatches',
    defaultCommissionRate: 12,
    accentLabel: 'Emergency Dry-Out Ops',
    scriptOpening: [
      'Hi, this is {{rep}} calling with {{company}} Emergency Water Mitigation.',
      'We respond rapidly to stop active water intrusion, deploy commercial dehumidifiers and air movers, and document daily thermal moisture readings so your home dries safely before mold develops.',
      'If you have damp drywall, ceiling drips, or a recent pipe or roof leak, we can dispatch a certified mitigation technician for an immediate moisture inspection and photo packet.',
    ],
    scriptTransition:
      'Our mitigation truck has a dispatch window open near your area. Let me ask two quick questions so we bring the right extraction and drying gear.',
    qualificationLabels: {
      roof: 'Active moisture, wet materials, or leak source identified',
      insurance: 'Insurance claim status or homeowner authorization confirmed',
      both: 'Access to affected rooms & power panel confirmed',
      sole: 'Otherwise, sole decision-maker will be on-site',
      datetime: 'Mitigation dispatch arrival window confirmed',
      verified: "Homeowner's name, address, and phone verified",
    },
    qualificationQuestions: [
      {
        title: '1. Water source & elapsed time',
        say: 'Where is the water coming from — roof leak, AC line, or plumbing — and roughly how long has the area been wet?',
        rule: 'Over 48 hours or contaminated water requires containment & antimicrobial protocol.',
      },
      {
        title: '2. Affected building materials',
        say: 'Have you noticed sagging ceilings, swollen baseboards, wet carpet/padding, or standing water on the floor?',
        rule: 'If standing floodwater is present across rooms, escalate to Flooding team.',
      },
      {
        title: '3. Insurance & emergency authorization',
        say: 'Will you be filing with homeowners insurance so we can start thermal mapping, daily psychrometric logs, and claim photos right away?',
        rule: 'Require signed authorization before starting equipment or demolition.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Emergency Water Extraction & Structural Dry-Out',
        items: [
          { description: 'Emergency dispatch, moisture mapping & thermal inspection', qty: 1, unit: 'Job', unitPrice: 495 },
          { description: 'Truck-mount water extraction & cavity drying setup', qty: 1, unit: 'Job', unitPrice: 680 },
          { description: 'High-velocity air movers (4 units x 4 days)', qty: 16, unit: 'Day', unitPrice: 48 },
          { description: 'Commercial LGR dehumidifiers (2 units x 4 days)', qty: 8, unit: 'Day', unitPrice: 115 },
          { description: 'Daily moisture readings & photo packet', qty: 4, unit: 'Visit', unitPrice: 125 },
        ],
      },
      {
        title: 'Roof Intrusion Tarp & Attic Dry-Out',
        items: [
          { description: 'Emergency roof tarp dry-in (up to 400 SF)', qty: 1, unit: 'Job', unitPrice: 895 },
          { description: 'Wet attic insulation vacuum & haul-off', qty: 240, unit: 'SF', unitPrice: 4.25 },
          { description: 'Antimicrobial wash & HEPA air-scrubber (3 days)', qty: 3, unit: 'Day', unitPrice: 165 },
        ],
      },
    ],
    jobChecklist: [
      'Initial thermal images & baseline moisture map uploaded',
      'Active source stopped or temporary roof tarp installed',
      'Standing water extracted & antimicrobial treatment applied',
      'Daily psychrometric logs & dehumidifier readings recorded',
      'Final dry-standard verification & rebuild handoff complete',
    ],
    crmHighlights: ['Water Source', 'Hours Elapsed', 'Equipment Deployed', 'Insurance Claim #'],
    voicemailDropScript:
      'Hi, this is {{rep}} from {{company}} Water Mitigation. If you are dealing with an active roof leak, damp ceilings, or standing moisture, our technicians are ready for rapid dry-out and insurance documentation. Call us back right away!',
  },
  flooding: {
    id: 'flooding',
    name: 'Flooding',
    shortName: 'Flooding',
    tagline: 'Emergency floodwater pump-out, storm surge cleanup, Category 2/3 sanitation & structural drying',
    appointmentLabel: 'Flood Recovery Dispatch',
    inspectionLabel: 'Flood Dispatches',
    defaultCommissionRate: 12,
    accentLabel: 'Flood & Surge Recovery',
    scriptOpening: [
      'Hi, this is {{rep}} calling with {{company}} Flood Restoration.',
      'We provide rapid emergency floodwater pump-out, storm-surge and groundwater cleanup, Category 2/3 sanitation, flood-cut tear-out, and industrial structural drying for residential and commercial properties.',
      'Our recovery crew can arrive with extraction pumps, HEPA scrubbers, and thermal documentation to stabilize the property and prepare your insurance claim file.',
    ],
    scriptTransition:
      'We have an emergency flood recovery team standing by. Let me verify a few quick safety and access details so we load the right pumps and containment gear.',
    qualificationLabels: {
      roof: 'Flood depth, affected square footage, or storm surge confirmed',
      insurance: 'NFIP flood policy / homeowners carrier noted',
      both: 'Power safety & clear exterior access confirmed',
      sole: 'Authorized property decision-maker on-site',
      datetime: 'Emergency flood crew arrival window confirmed',
      verified: "Owner's name, property address, and phone verified",
    },
    qualificationQuestions: [
      {
        title: '1. Water depth & contamination category',
        say: 'Roughly how deep is the floodwater, which floors are affected, and did it come from storm surge, rising exterior water, or a burst main?',
        rule: 'Rising exterior/storm-surge water is treated as Category 3 (black water) requiring full PPE and flood-cuts.',
      },
      {
        title: '2. Electrical & structural safety',
        say: 'Has power been shut off to the flooded areas, and is there safe driveway access for our pump-out and debris trailer?',
        rule: 'Never send crews into energized standing water.',
      },
      {
        title: '3. Flood / homeowners coverage',
        say: 'Do you carry a separate flood policy (NFIP or private) alongside homeowners insurance so we can document high-water marks and itemized photos?',
        rule: 'Photograph high-water line before pump-out begins.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Emergency Floodwater Extraction & Pump-Out',
        items: [
          { description: 'Submersible pump-out & truck-mount flood extraction', qty: 1, unit: 'Job', unitPrice: 1450 },
          { description: 'Silt/mud removal, pressure rinse & standing water vac', qty: 1, unit: 'Job', unitPrice: 920 },
          { description: 'High-water mark documentation & moisture mapping', qty: 1, unit: 'Job', unitPrice: 450 },
          { description: 'Commercial LGR dehumidifiers & air movers (4 days)', qty: 4, unit: 'Day', unitPrice: 365 },
        ],
      },
      {
        title: 'Category-3 Flood Decontamination & 2-Ft Flood-Cut',
        items: [
          { description: '2-ft/4-ft drywall flood-cut, wet insulation & baseboard removal', qty: 240, unit: 'LF', unitPrice: 14.5 },
          { description: 'EPA-registered Category-3 antimicrobial & biocidal wash', qty: 900, unit: 'SF', unitPrice: 2.35 },
          { description: 'HEPA negative-air scrubbing & odor neutralization (4 days)', qty: 4, unit: 'Day', unitPrice: 210 },
          { description: 'Contaminated debris containment & haul-away disposal', qty: 1, unit: 'Load', unitPrice: 890 },
        ],
      },
    ],
    jobChecklist: [
      'Power safety confirmed & high-water marks photographed',
      'Standing floodwater pumped out & silt/debris cleared',
      'Non-salvageable drywall (flood-cut), flooring & insulation removed',
      'Category 2/3 antimicrobial sanitization & HEPA scrubbing complete',
      'Subfloor/framing dry-standard verified for interior rebuild',
    ],
    crmHighlights: ['Water Depth & Category', 'Flood Zone / Surge', 'Flood Policy #', 'Rebuild Scope Needed'],
    voicemailDropScript:
      'Hi, this is {{rep}} calling from {{company}} Flood Restoration. Our emergency extraction and structural drying crews are ready for storm surge, pump-out, and flood-cut recovery with full claim documentation. Call us back right away!',
  },
};

export const ALL_TRADES: TradeProfile[] = Object.values(TRADE_PROFILES);

export function getTradeProfile(tradeId?: string): TradeProfile {
  if (tradeId && tradeId in TRADE_PROFILES) {
    return TRADE_PROFILES[tradeId as TradeId];
  }
  return TRADE_PROFILES.roofing_solar;
}
