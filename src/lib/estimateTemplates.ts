import type { EstimateLineItem, TradeId } from '../types';

export type EstimateTradeKey =
  | 'roofing'
  | 'interior'
  | 'water_mitigation'
  | 'solar'
  | 'hvac'
  | 'plumbing'
  | 'electrical'
  | 'windows_doors'
  | 'painting';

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
    key: 'solar',
    label: 'Solar',
    firestoreTradeId: 'roofing_solar',
    licenseLabel: 'Certified Solar & Electrical Energy Contractor',
    templates: [
      {
        id: 'solar-rooftop-96kw',
        catalogTrade: 'solar',
        tradeLabel: 'Solar',
        firestoreTradeId: 'roofing_solar',
        title: '9.6 kW Rooftop Solar PV System',
        summary: '24 high-efficiency monocrystalline panels with microinverters, racking & utility interconnection.',
        defaultNotes:
          'Turnkey design, structural PE stamp, utility net-metering application, monitoring app setup, and final AHJ inspection included.',
        defaultTaxRate: 0,
        defaultDepositPct: 25,
        warrantyTerms: '25-Year Panel Output, Microinverter & Roof Penetration Workmanship Warranty',
        estimatedTimeline: '2 Days On-Site Install (4–6 weeks permitting/utility)',
        items: [
          { description: '400W Tier-1 monocrystalline solar modules', qty: 24, unit: 'Panel', unitPrice: 420 },
          { description: 'Enphase IQ8+ microinverters & trunk cabling', qty: 24, unit: 'Unit', unitPrice: 245 },
          { description: 'Flashed aluminum roof racking & weatherproof standoffs', qty: 1, unit: 'Lot', unitPrice: 2650 },
          { description: 'AC/DC conduit, combiner box & production meter install', qty: 1, unit: 'Job', unitPrice: 3400 },
          { description: 'PE engineering stamp, permitting & utility interconnection', qty: 1, unit: 'Job', unitPrice: 2250 },
        ],
      },
      {
        id: 'solar-battery-128kw',
        catalogTrade: 'solar',
        tradeLabel: 'Solar',
        firestoreTradeId: 'roofing_solar',
        title: '12.8 kW Solar + Whole-Home Battery Backup',
        summary: 'High-output rooftop array paired with dual lithium battery storage and smart transfer gateway.',
        defaultNotes:
          'Includes whole-home/critical-loads backup gateway, automatic outage switchover testing, and mobile energy management onboarding.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '25-Year Solar Array & 10-Year Battery Storage Performance Warranty',
        estimatedTimeline: '3–4 Days On-Site Install (after utility & permit approval)',
        items: [
          { description: '400W high-efficiency solar panels & racking', qty: 32, unit: 'Panel', unitPrice: 495 },
          { description: 'Hybrid inverter & microinverter array kit', qty: 1, unit: 'Sys', unitPrice: 5400 },
          { description: 'Lithium battery storage packs (13.5 kWh each)', qty: 2, unit: 'Pack', unitPrice: 8200 },
          { description: 'Smart backup transfer switch & sub-panel load shedding', qty: 1, unit: 'Job', unitPrice: 4600 },
          { description: 'Engineering, fire-setback permits & commissioning', qty: 1, unit: 'Job', unitPrice: 2950 },
        ],
      },
      {
        id: 'solar-expansion-ground',
        catalogTrade: 'solar',
        tradeLabel: 'Solar',
        firestoreTradeId: 'roofing_solar',
        title: 'Solar Array Expansion & Monitoring Retrofit',
        summary: 'Add 6 kW ground-mount or secondary roof plane plus smart consumption monitoring.',
        defaultNotes:
          'Integrates seamlessly with existing inverter architecture where compatible; includes underground trenching up to 60 linear feet if ground-mounted.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '20-Year Structural Racking & 15-Year Installation Workmanship Warranty',
        estimatedTimeline: '2–3 Business Days On-Site',
        items: [
          { description: '400W monocrystalline expansion modules', qty: 15, unit: 'Panel', unitPrice: 410 },
          { description: 'Ground-mount galvanized racking & concrete piers', qty: 1, unit: 'Lot', unitPrice: 3850 },
          { description: 'Trenching, PVC conduit & feeder wire run (up to 60 ft)', qty: 1, unit: 'Job', unitPrice: 2100 },
          { description: 'Consumption CTs, monitoring bridge & utility amendment', qty: 1, unit: 'Job', unitPrice: 1450 },
        ],
      },
    ],
  },
  {
    key: 'hvac',
    label: 'HVAC',
    firestoreTradeId: 'hvac',
    licenseLabel: 'Licensed Mechanical & HVAC Contractor',
    templates: [
      {
        id: 'hvac-4ton-split',
        catalogTrade: 'hvac',
        tradeLabel: 'HVAC',
        firestoreTradeId: 'hvac',
        title: '4-Ton High-Efficiency AC & Air Handler Install',
        summary: '16+ SEER2 variable-speed condenser, matching air handler, smart thermostat & full startup.',
        defaultNotes:
          'Includes EPA-compliant refrigerant recovery, hurricane tie-downs, secondary float switch, plenum sealing, and removal of old equipment.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '10-Year Parts Manufacturer Warranty & 5-Year Labor Warranty',
        estimatedTimeline: '1 Business Day',
        items: [
          { description: '4-Ton 16.5 SEER2 condenser & matching air handler', qty: 1, unit: 'Sys', unitPrice: 6850 },
          { description: 'Composite hurricane pad, tie-downs & disconnect whip', qty: 1, unit: 'Lot', unitPrice: 480 },
          { description: 'Copper line-set flush, pressure test & deep vacuum pull', qty: 1, unit: 'Job', unitPrice: 650 },
          { description: 'Supply/return plenum transition, mastic seal & drain pan', qty: 1, unit: 'Lot', unitPrice: 790 },
          { description: 'Smart Wi-Fi thermostat, permit & old unit haul-away', qty: 1, unit: 'Job', unitPrice: 620 },
        ],
      },
      {
        id: 'hvac-minisplit-multizone',
        catalogTrade: 'hvac',
        tradeLabel: 'HVAC',
        firestoreTradeId: 'hvac',
        title: 'Ductless Mini-Split Multi-Zone Heat Pump (3-Zone)',
        summary: 'Whisper-quiet inverter outdoor condenser serving three independent room air handlers.',
        defaultNotes:
          'Includes exterior slim-duct line covers, wall brackets/pad, dedicated condensate routing, and room-by-room airflow calibration.',
        defaultTaxRate: 0,
        defaultDepositPct: 35,
        warrantyTerms: '10-Year Compressor/Parts Warranty & 3-Year Labor Warranty',
        estimatedTimeline: '2 Business Days',
        items: [
          { description: '36k BTU inverter multi-zone heat pump condenser', qty: 1, unit: 'Unit', unitPrice: 3650 },
          { description: 'Wall-mounted ductless air handler heads (12k BTU ea)', qty: 3, unit: 'Unit', unitPrice: 920 },
          { description: 'Insulated refrigerant line-sets & exterior line hides', qty: 3, unit: 'Zone', unitPrice: 540 },
          { description: 'Drain lines, surge protection & dedicated controls setup', qty: 1, unit: 'Job', unitPrice: 1250 },
          { description: 'Permitting, nitrogen pressure test & commissioning', qty: 1, unit: 'Job', unitPrice: 690 },
        ],
      },
      {
        id: 'hvac-maintenance-annual',
        catalogTrade: 'hvac',
        tradeLabel: 'HVAC',
        firestoreTradeId: 'hvac',
        title: 'Annual Preventative Maintenance & Coil Restoration',
        summary: 'Bi-annual precision tune-ups, evaporator/condenser deep coil clean & priority repair tier.',
        defaultNotes:
          'Includes spring & fall 21-point diagnostic visits, capacitor & amp-draw logging, drain line chemical treatment, and 15% member discount on repairs.',
        defaultTaxRate: 0,
        defaultDepositPct: 50,
        warrantyTerms: '90-Day Diagnostic Guarantee & No-Clog Condensate Drain Guarantee (1 Year)',
        estimatedTimeline: '2–3 Hours per Scheduled Visit (2 Visits/Year)',
        items: [
          { description: 'Deep chemical evaporator & condenser coil cleaning', qty: 1, unit: 'Sys', unitPrice: 340 },
          { description: 'Condensate line flush, algae pan tabs & float test', qty: 1, unit: 'Sys', unitPrice: 125 },
          { description: 'Bi-annual 21-point tune-up & refrigerant subcool check', qty: 2, unit: 'Visit', unitPrice: 145 },
          { description: 'UV-C air purifier lamp / pleated media filter kit', qty: 1, unit: 'Kit', unitPrice: 260 },
        ],
      },
    ],
  },
  {
    key: 'plumbing',
    label: 'Plumbing',
    firestoreTradeId: 'plumbing',
    licenseLabel: 'Licensed Master Plumbing Contractor',
    templates: [
      {
        id: 'plumb-tankless-wh',
        catalogTrade: 'plumbing',
        tradeLabel: 'Plumbing',
        firestoreTradeId: 'plumbing',
        title: 'Tankless Gas Water Heater Installation',
        summary: 'High-efficiency condensing tankless water heater, venting, isolation valves & haul-away.',
        defaultNotes:
          'Includes existing tank drain & disposal, scale-inhibitor filter cartridge, stainless steel venting, gas line pressure check, and county permit.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '12-Year Heat Exchanger, 5-Year Parts & 2-Year Labor Warranty',
        estimatedTimeline: '1 Business Day',
        items: [
          { description: '199k BTU condensing tankless gas water heater', qty: 1, unit: 'Unit', unitPrice: 2350 },
          { description: 'Service isolation valve kit & pressure relief valve', qty: 1, unit: 'Kit', unitPrice: 295 },
          { description: 'PVC/stainless intake & exhaust venting package', qty: 1, unit: 'Lot', unitPrice: 440 },
          { description: 'Dedicated gas supply whip, scale filter & condensate drain', qty: 1, unit: 'Job', unitPrice: 680 },
          { description: 'Old tank removal, municipal permit & final inspection', qty: 1, unit: 'Job', unitPrice: 550 },
        ],
      },
      {
        id: 'plumb-pex-repipe',
        catalogTrade: 'plumbing',
        tradeLabel: 'Plumbing',
        firestoreTradeId: 'plumbing',
        title: 'Whole-Home PEX-A Repipe Package (Up to 2.5 Bath)',
        summary: 'Replace aging polybutylene or galvanized supply lines with expansion PEX-A & new shutoffs.',
        defaultNotes:
          'Includes drywall access cut-outs, quarter-turn angle stops at all fixtures, full pressure test, flush, and permit sign-off. Patch/paint optional add-on.',
        defaultTaxRate: 0,
        defaultDepositPct: 35,
        warrantyTerms: '25-Year Material Manufacturer Warranty & 10-Year Workmanship Warranty',
        estimatedTimeline: '2–3 Business Days',
        items: [
          { description: 'PEX-A hot/cold trunk & branch supply lines (whole home)', qty: 1, unit: 'Job', unitPrice: 4600 },
          { description: 'Multi-port manifold & main quarter-turn brass ball valve', qty: 1, unit: 'Lot', unitPrice: 850 },
          { description: 'New braided supply hoses & quarter-turn fixture stops', qty: 12, unit: 'Stop', unitPrice: 65 },
          { description: 'Hose bibs / exterior spigot replacements', qty: 2, unit: 'Unit', unitPrice: 240 },
          { description: 'Pressure test, permit filing & inspection coordination', qty: 1, unit: 'Job', unitPrice: 690 },
        ],
      },
      {
        id: 'plumb-sewer-hydrojet',
        catalogTrade: 'plumbing',
        tradeLabel: 'Plumbing',
        firestoreTradeId: 'plumbing',
        title: 'Main Sewer Line Hydro-Jet & Spot Repair',
        summary: 'HD sewer camera inspection, high-pressure hydro-jetting, cleanout install & spot excavation.',
        defaultNotes:
          'Includes recorded USB/cloud camera video before and after service, root/grease scouring, and backfill/compaction of excavation area.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '5-Year Structural Warranty on Replaced PVC Sewer Section',
        estimatedTimeline: '1–2 Business Days',
        items: [
          { description: 'HD fiber-optic sewer camera locate & video recording', qty: 1, unit: 'Job', unitPrice: 325 },
          { description: '4000 PSI commercial hydro-jet root & scale scouring', qty: 1, unit: 'Job', unitPrice: 695 },
          { description: 'Two-way Schedule 40 PVC exterior cleanout install', qty: 1, unit: 'Job', unitPrice: 1250 },
          { description: 'Targeted sewer spot excavation & PVC pipe section replace', qty: 1, unit: 'Job', unitPrice: 2850 },
          { description: 'Bedrock gravel bedding, backfill & site restoration', qty: 1, unit: 'Job', unitPrice: 620 },
        ],
      },
    ],
  },
  {
    key: 'electrical',
    label: 'Electrical',
    firestoreTradeId: 'electrical',
    licenseLabel: 'Licensed Master Electrical Contractor',
    templates: [
      {
        id: 'elec-200a-panel',
        catalogTrade: 'electrical',
        tradeLabel: 'Electrical',
        firestoreTradeId: 'electrical',
        title: '200A Main Service Panel Upgrade',
        summary: 'Upgrade outdated fuse/100A panel to a 200A copper-bus load center with whole-home surge.',
        defaultNotes:
          'Includes utility disconnect/reconnect coordination, two 8-ft copper ground rods, cold-water bond, AFCI/GFCI breakers as required by NEC, and typed circuit directory.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '5-Year Labor Warranty & Manufacturer Lifetime Panel Bus Warranty',
        estimatedTimeline: '1 Business Day (6–8 hr power outage window)',
        items: [
          { description: '200A 40-space copper-bus main breaker load center', qty: 1, unit: 'Unit', unitPrice: 1650 },
          { description: 'New weatherhead, service mast riser & SEU feeder cable', qty: 1, unit: 'Lot', unitPrice: 920 },
          { description: 'Dual 8-ft grounding rods, intersystem bond & acorn clamps', qty: 1, unit: 'Lot', unitPrice: 440 },
          { description: 'Type-2 whole-home surge protection device (SPD)', qty: 1, unit: 'Unit', unitPrice: 385 },
          { description: 'AFCI/GFCI breaker kit, circuit labeling & city permit', qty: 1, unit: 'Job', unitPrice: 1050 },
        ],
      },
      {
        id: 'elec-standby-gen',
        catalogTrade: 'electrical',
        tradeLabel: 'Electrical',
        firestoreTradeId: 'electrical',
        title: 'Whole-Home Standby Generator & Transfer Switch',
        summary: '22kW air-cooled automatic standby generator, 200A ATS, concrete pad & load management.',
        defaultNotes:
          'Electrical scope includes ATS wiring, concrete/composite pad placement, Wi-Fi monitor pairing & simulated outage load test. Gas plumber connection coordinated separately if needed.',
        defaultTaxRate: 0,
        defaultDepositPct: 40,
        warrantyTerms: '5-Year Limited Manufacturer Warranty & 3-Year Installation Warranty',
        estimatedTimeline: '2–3 Business Days (electrical installation)',
        items: [
          { description: '22kW air-cooled automatic standby generator unit', qty: 1, unit: 'Unit', unitPrice: 6450 },
          { description: '200A NEMA-3R Automatic Transfer Switch (ATS)', qty: 1, unit: 'Unit', unitPrice: 1350 },
          { description: 'Pre-cast hurricane concrete pad & leveling gravel base', qty: 1, unit: 'Unit', unitPrice: 540 },
          { description: 'Conduit, feeder conductors & control wiring (up to 40 ft)', qty: 1, unit: 'Job', unitPrice: 2450 },
          { description: 'Permit, load-shed commissioning & outage simulation', qty: 1, unit: 'Job', unitPrice: 980 },
        ],
      },
      {
        id: 'elec-ev-charger',
        catalogTrade: 'electrical',
        tradeLabel: 'Electrical',
        firestoreTradeId: 'electrical',
        title: 'Level-2 EV Charger Dedicated Circuit Install',
        summary: '60A dedicated circuit, copper THHN/Romex run, wall connector mount & charging test.',
        defaultNotes:
          'Includes load calculation verification to confirm existing service panel capacity, hardwired or NEMA 14-50 industrial receptacle setup, and final inspection.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '3-Year Electrical Workmanship Warranty',
        estimatedTimeline: 'Half Day (3–4 Hours)',
        items: [
          { description: '60A 2-pole circuit breaker & load calculation check', qty: 1, unit: 'Job', unitPrice: 295 },
          { description: '#6 AWG copper wiring run & EMT conduit (up to 35 ft)', qty: 1, unit: 'Job', unitPrice: 780 },
          { description: 'EVSE wall charger mount, torque terminations & test', qty: 1, unit: 'Unit', unitPrice: 420 },
          { description: 'Electrical permit & municipal inspection sign-off', qty: 1, unit: 'Job', unitPrice: 265 },
        ],
      },
    ],
  },
  {
    key: 'windows_doors',
    label: 'Windows & Doors',
    firestoreTradeId: 'windows_doors',
    licenseLabel: 'Licensed Glazing & Fenestration Contractor',
    templates: [
      {
        id: 'wd-impact-10',
        catalogTrade: 'windows_doors',
        tradeLabel: 'Windows & Doors',
        firestoreTradeId: 'windows_doors',
        title: 'Impact-Resistant Window Package (10 Units)',
        summary: 'Laminated Low-E hurricane impact vinyl/aluminum windows with full waterproofing & trim.',
        defaultNotes:
          'Includes removal and disposal of existing windows, buck wood inspection, silicone/urethane perimeter sealing, stucco touch-up, and county wind-mitigation permit.',
        defaultTaxRate: 0,
        defaultDepositPct: 40,
        warrantyTerms: 'Limited Lifetime Frame & 10-Year Insulated Glass Seal Warranty',
        estimatedTimeline: '3–4 Business Days (after 4–6 week factory build)',
        items: [
          { description: 'Hurricane-rated laminated Low-E impact windows (installed)', qty: 10, unit: 'Win', unitPrice: 1180 },
          { description: 'Existing window removal, sill buck prep & flashing tape', qty: 10, unit: 'Win', unitPrice: 165 },
          { description: 'Exterior urethane caulking & minor stucco patch finish', qty: 1, unit: 'Lot', unitPrice: 850 },
          { description: 'Interior trim caulk, screen install & haul-away', qty: 1, unit: 'Job', unitPrice: 490 },
          { description: 'Engineering NOA packet, permit & final inspection', qty: 1, unit: 'Job', unitPrice: 920 },
        ],
      },
      {
        id: 'wd-doors-entry-patio',
        catalogTrade: 'windows_doors',
        tradeLabel: 'Windows & Doors',
        firestoreTradeId: 'windows_doors',
        title: 'Impact Entry Door & Sliding Patio Door Upgrade',
        summary: 'Fiberglass impact front entry door plus 8-ft heavy-duty laminated sliding glass door.',
        defaultNotes:
          'Includes multipoint stainless steel lock hardware, threshold pan flashing, interior/exterior casing alignment, and haul-away of removed door assemblies.',
        defaultTaxRate: 0,
        defaultDepositPct: 40,
        warrantyTerms: '10-Year Hardware & Finish Warranty; 5-Year Labor Warranty',
        estimatedTimeline: '2 Business Days On-Site',
        items: [
          { description: 'Impact fiberglass entry door w/ multipoint hardware', qty: 1, unit: 'Door', unitPrice: 3450 },
          { description: '8-ft impact laminated sliding glass patio door system', qty: 1, unit: 'Door', unitPrice: 4850 },
          { description: 'Sill pan waterproofing, structural shimming & anchoring', qty: 2, unit: 'Opn', unitPrice: 420 },
          { description: 'Stucco/trim finishing, permit & old door disposal', qty: 1, unit: 'Job', unitPrice: 960 },
        ],
      },
      {
        id: 'wd-glass-weather-retrofit',
        catalogTrade: 'windows_doors',
        tradeLabel: 'Windows & Doors',
        firestoreTradeId: 'windows_doors',
        title: 'Energy-Efficient Glass & Weather-Seal Retrofit',
        summary: 'Replace fogged insulated glass units (IGUs), upgrade weatherstripping & balance hardware.',
        defaultNotes:
          'Ideal for improving cooling efficiency and eliminating condensation between panes without replacing intact frames.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '10-Year Fog-Free Insulated Glass Warranty & 2-Year Hardware Warranty',
        estimatedTimeline: '1–2 Business Days',
        items: [
          { description: 'Argon-filled Low-E double-pane IGU replacements', qty: 6, unit: 'Unit', unitPrice: 460 },
          { description: 'Window balance springs, locks & operator crank tune-up', qty: 10, unit: 'Win', unitPrice: 75 },
          { description: 'Exterior silicone glazing bead & perimeter reseal', qty: 10, unit: 'Win', unitPrice: 65 },
          { description: 'Patio door roller replacement & track realignment', qty: 1, unit: 'Door', unitPrice: 320 },
        ],
      },
    ],
  },
  {
    key: 'painting',
    label: 'Painting & Exterior',
    firestoreTradeId: 'painting',
    licenseLabel: 'Licensed Painting & Surface Coating Contractor',
    templates: [
      {
        id: 'paint-exterior-stucco',
        catalogTrade: 'painting',
        tradeLabel: 'Painting & Exterior',
        firestoreTradeId: 'painting',
        title: 'Full Exterior Stucco Seal & Elastomeric Repaint',
        summary: 'Pressure wash, hairline crack patching, masonry primer & 2 coats UV elastomeric finish.',
        defaultNotes:
          'Includes full landscaping/window masking, caulking around all frames & trim, fascia/soffit painting, and daily site cleanup.',
        defaultTaxRate: 0,
        defaultDepositPct: 25,
        warrantyTerms: '7-Year No-Peel, No-Fade Exterior Coating Warranty',
        estimatedTimeline: '3–4 Business Days (weather permitting)',
        items: [
          { description: 'Soft/pressure wash with mildew inhibitor (up to 2,800 sq ft)', qty: 1, unit: 'Job', unitPrice: 650 },
          { description: 'Stucco crack patching, elastomeric caulk & masking', qty: 1, unit: 'Lot', unitPrice: 1150 },
          { description: 'Bonding masonry sealer / chalk-lock primer coat', qty: 1, unit: 'Job', unitPrice: 1200 },
          { description: '2 coats premium exterior elastomeric/acrylic finish', qty: 1, unit: 'Job', unitPrice: 3200 },
          { description: 'Fascia, soffit, garage door & front trim accent package', qty: 1, unit: 'Lot', unitPrice: 1100 },
        ],
      },
      {
        id: 'paint-interior-whole',
        catalogTrade: 'painting',
        tradeLabel: 'Painting & Exterior',
        firestoreTradeId: 'painting',
        title: 'Interior Whole-Home Paint & Trim Package',
        summary: 'Repaint walls, ceilings, baseboards & doors across living areas and bedrooms (2 coats).',
        defaultNotes:
          'Includes furniture center-grouping & plastic draping, nail-pop/drywall minor patch sanding, low-VOC matte/eggshell paint, and touch-up labeled cans.',
        defaultTaxRate: 0,
        defaultDepositPct: 25,
        warrantyTerms: '3-Year Interior Workmanship & Touch-Up Warranty',
        estimatedTimeline: '3–5 Business Days',
        items: [
          { description: 'Surface prep, floor protection, drywall skim & sand', qty: 1, unit: 'Job', unitPrice: 950 },
          { description: 'Wall painting (2 coats low-VOC eggshell, up to 2,200 sq ft)', qty: 1, unit: 'Job', unitPrice: 3450 },
          { description: 'Flat white ceiling refresh (main living & bedrooms)', qty: 1, unit: 'Job', unitPrice: 1250 },
          { description: 'Baseboards, door casings & interior doors (semi-gloss)', qty: 1, unit: 'Lot', unitPrice: 1650 },
        ],
      },
      {
        id: 'paint-deck-fence-cage',
        catalogTrade: 'painting',
        tradeLabel: 'Painting & Exterior',
        firestoreTradeId: 'painting',
        title: 'Deck, Fence & Pool Cage Restoration Coating',
        summary: 'Deep wash, oxidation strip, epoxy primer & electrostatic/spray restoration finish.',
        defaultNotes:
          'Restores weathered aluminum enclosures, pool decks, or privacy fences with non-slip deck coating and UV-blocking urethane topcoat.',
        defaultTaxRate: 0,
        defaultDepositPct: 30,
        warrantyTerms: '5-Year Coating Adhesion & Non-Slip Finish Warranty',
        estimatedTimeline: '2–3 Business Days',
        items: [
          { description: 'Degrease, mildew wash & aluminum/wood surface prep', qty: 1, unit: 'Job', unitPrice: 780 },
          { description: 'Rust/oxidation treatment & fast-dry bonding primer', qty: 1, unit: 'Lot', unitPrice: 950 },
          { description: 'HVLP spray restoration finish on pool cage / fencing', qty: 1, unit: 'Job', unitPrice: 2850 },
          { description: 'Non-slip acrylic sealer on concrete/paver pool deck', qty: 1, unit: 'Job', unitPrice: 1180 },
        ],
      },
    ],
  },
  {
    key: 'interior',
    label: 'Interior Restoration',
    firestoreTradeId: 'general_contractor',
    licenseLabel: 'Licensed Interior Build-Back & Restoration Contractor',
    templates: [
      {
        id: 'interior-drywall-ceiling',
        catalogTrade: 'interior',
        tradeLabel: 'Interior Restoration',
        firestoreTradeId: 'general_contractor',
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
        firestoreTradeId: 'general_contractor',
        title: 'LVP Flooring, Baseboards & Interior Trim Build-Back',
        summary: 'Subfloor leveling, waterproof luxury vinyl plank install, new baseboards & door casing finish.',
        defaultNotes:
          'Ideal for living areas, hallways, or bedrooms affected by roof or plumbing water leaks. Includes moisture barrier underlayment and quarter-round shoe molding.',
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
        firestoreTradeId: 'general_contractor',
        title: 'Storm-Claim Full Room Interior Rebuild',
        summary: 'Complete post-mitigation interior room restore: drywall, walls, ceiling, lighting trim & finish paint.',
        defaultNotes:
          'Comprehensive interior build-back package structured for insurance supplements alongside a roof replacement claim. Includes detached/reset recessed lights & ceiling fan.',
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
    firestoreTradeId: 'cleaning',
    licenseLabel: 'IICRC-Aligned Emergency Water Mitigation & Dry-Out',
    templates: [
      {
        id: 'mit-emergency-tarp-dry',
        catalogTrade: 'water_mitigation',
        tradeLabel: 'Water Mitigation',
        firestoreTradeId: 'cleaning',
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
        firestoreTradeId: 'cleaning',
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
        firestoreTradeId: 'cleaning',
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
];

export const ROOFING_BUNDLE_TRADE_KEYS: EstimateTradeKey[] = ['interior', 'water_mitigation'];

export const ALL_ESTIMATE_TEMPLATES: TradeEstimateTemplate[] = ESTIMATE_TRADE_GROUPS.flatMap(
  (group) => group.templates
);

export function findEstimateTradeGroup(key: EstimateTradeKey): EstimateTradeGroup {
  return ESTIMATE_TRADE_GROUPS.find((g) => g.key === key) || ESTIMATE_TRADE_GROUPS[0];
}

export function inferEstimateTradeKey(tradeId?: string, title?: string): EstimateTradeKey {
  const t = (title || '').toLowerCase();
  if (t.includes('mitigation') || t.includes('dry-out') || t.includes('tarp') || t.includes('extraction') || t.includes('mold')) {
    return 'water_mitigation';
  }
  if (t.includes('interior') || t.includes('drywall') || t.includes('lvp') || t.includes('baseboard') || t.includes('room rebuild')) {
    return 'interior';
  }
  if (t.includes('solar') || t.includes('kw ') || t.includes('battery') || t.includes('pv ')) {
    return 'solar';
  }
  if (t.includes('roof') || t.includes('shingle') || t.includes('metal') || t.includes('storm')) {
    return 'roofing';
  }
  if (tradeId === 'hvac' || t.includes('hvac') || t.includes('ac ') || t.includes('mini-split')) {
    return 'hvac';
  }
  if (tradeId === 'plumbing' || t.includes('plumb') || t.includes('sewer') || t.includes('water heater')) {
    return 'plumbing';
  }
  if (tradeId === 'electrical' || t.includes('panel') || t.includes('generator') || t.includes('ev charger')) {
    return 'electrical';
  }
  if (tradeId === 'windows_doors' || t.includes('window') || t.includes('door') || t.includes('glass')) {
    return 'windows_doors';
  }
  if (tradeId === 'painting' || t.includes('paint') || t.includes('stucco') || t.includes('pool cage')) {
    return 'painting';
  }
  return 'roofing';
}
