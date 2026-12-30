export type TradeId =
  | 'roofing_solar'
  | 'hvac'
  | 'plumbing'
  | 'electrical'
  | 'real_estate'
  | 'pest_control'
  | 'landscaping'
  | 'painting'
  | 'windows_doors'
  | 'flooring'
  | 'pool_service'
  | 'insurance'
  | 'general_contractor'
  | 'moving'
  | 'home_security'
  | 'cleaning';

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
    name: 'Restoration & Roofing',
    shortName: 'Restoration & Roofing',
    tagline: 'Storm roofing, water mitigation, interior build-back & insurance restoration',
    appointmentLabel: 'Restoration Inspection',
    inspectionLabel: 'Inspections Scheduled',
    defaultCommissionRate: 10,
    accentLabel: 'Renova Restoration Pipeline',
    scriptOpening: [
      'Hi folks, how are we doing today? This is {{rep}} calling with {{company}}.',
      'We are the local Restoration & Roofing specialists helping homeowners in your neighborhood inspect roofs for wind or hail damage, stop active water leaks, and restore damaged ceilings, drywall, and flooring.',
      'Our certified project estimators are already out in your area tomorrow and wanted to offer a complimentary roof, attic, and interior moisture inspection with a full photo report.'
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
        title: 'Roof Leak Mitigation & Interior Ceiling Restore',
        items: [
          { description: 'Emergency tarp dry-in & thermal moisture mapping', qty: 1, unit: 'Job', unitPrice: 895 },
          { description: 'Commercial dehumidifiers, air movers & antimicrobial wash (3 days)', qty: 3, unit: 'Day', unitPrice: 285 },
          { description: 'Damaged ceiling drywall & wet insulation removal/replace', qty: 180, unit: 'SF', unitPrice: 11.25 },
          { description: 'Texture match, stain-blocking primer & 2 coats ceiling paint', qty: 420, unit: 'SF', unitPrice: 2.6 },
        ],
      },
    ],
    jobChecklist: [
      'Roof measurements & thermal moisture map uploaded',
      'Emergency tarp / dry-out readings logged (if active leak)',
      'Permit & HOA approval uploaded',
      'Tear-off, decking & interior containment photos taken',
      'Interior build-back, final magnetic nail sweep & homeowner sign-off',
    ],
    crmHighlights: ['Roof Age & Material', 'Active Leak / Moisture Risk', 'Interior Scope Needed', 'Insurance Carrier'],
    voicemailDropScript:
      'Hi, this is {{rep}} calling from {{company}}, your local Restoration & Roofing team. Our estimators are in your neighborhood tomorrow offering complimentary roof, attic, and interior moisture inspections. Call us back whenever is convenient!',
  },
  hvac: {
    id: 'hvac',
    name: 'HVAC & Climate',
    shortName: 'HVAC',
    tagline: 'AC replacements, seasonal tune-ups, service plans & technician dispatch',
    appointmentLabel: 'Comfort Consult',
    inspectionLabel: 'Tech Dispatches',
    defaultCommissionRate: 8,
    accentLabel: 'HVAC Service & Install',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. We are servicing homeowners in your zip code this week with our seasonal AC performance check and high-SEER replacement rebates.',
      'If your air conditioner or heat pump is over 8 years old, our technicians can check coil efficiency and static pressure before peak summer rates hit.'
    ],
    scriptTransition:
      'We have a certified comfort technician near your street tomorrow afternoon. Can I verify a couple quick details about your system?',
    qualificationLabels: {
      roof: 'HVAC unit confirmed 8+ years old or having cooling/heating issues',
      insurance: 'Homeowner confirmed & utility/warranty details noted',
      both: 'All property decision-makers available for quote review',
      sole: 'Sole homeowner available on-site',
      datetime: 'Technician arrival window confirmed',
      verified: 'Address, phone, and system location verified',
    },
    qualificationQuestions: [
      {
        title: '1. System age & performance',
        say: 'About how old is your AC or furnace unit, and are any rooms struggling to stay cool?',
        rule: 'Capture tonnage, brand, and age if known.',
      },
      {
        title: '2. Service agreement or replacement interest',
        say: 'Are you looking for a seasonal maintenance tune-up, repair, or a high-efficiency replacement quote?',
        rule: 'Note rebate & financing eligibility.',
      },
      {
        title: '3. Decision-maker & access',
        say: 'Will you be home during the 2-hour arrival window with access to the air handler and thermostat?',
        rule: 'Confirm attic/garage access.',
      },
    ],
    estimateTemplates: [
      {
        title: '4-Ton 16-SEER2 Heat Pump Replacement',
        items: [
          { description: '4-Ton 16-SEER2 Condenser & Variable-Speed Air Handler', qty: 1, unit: 'System', unitPrice: 8650 },
          { description: 'Line-set flush, float switch, drain pan & UV light prep', qty: 1, unit: 'Kit', unitPrice: 890 },
          { description: 'Smart Wi-Fi Thermostat & commissioning', qty: 1, unit: 'Unit', unitPrice: 420 },
          { description: 'Removal of legacy unit, permit & 10-yr warranty registration', qty: 1, unit: 'Job', unitPrice: 740 },
        ],
      },
      {
        title: 'Annual Dual-Season Maintenance Agreement',
        items: [
          { description: 'Spring & Fall 24-Point Tune-Up + Coil Cleaning', qty: 2, unit: 'Visits', unitPrice: 149 },
          { description: 'Priority 24/7 emergency dispatch & 15% parts discount', qty: 1, unit: 'Year', unitPrice: 99 },
        ],
      },
    ],
    jobChecklist: [
      'Equipment serial numbers logged',
      'Old refrigerant recovered per EPA rules',
      'Static pressure & superheat calibrated',
      'Warranty registered with manufacturer',
      'Maintenance plan offered to homeowner',
    ],
    crmHighlights: ['Unit Age & Brand', 'Equipment Serial #', 'Maintenance Plan', 'Warranty Expiry'],
    voicemailDropScript:
      'Hi, this is {{rep}} from {{company}}. Our HVAC techs are in your neighborhood this week for AC tune-ups and rebate replacement quotes. Call us back to grab a spot!',
  },
  plumbing: {
    id: 'plumbing',
    name: 'Plumbing Services',
    shortName: 'Plumbing',
    tagline: 'Water heaters, repiping, leak detection, emergency dispatch & service plans',
    appointmentLabel: 'Plumbing Dispatch',
    inspectionLabel: 'Jobs Dispatched',
    defaultCommissionRate: 8,
    accentLabel: 'Plumbing & Drain Ops',
    scriptOpening: [
      'Hello! This is {{rep}} calling from {{company}}. We help homeowners in your area prevent costly slab leaks and replace aging water heaters before they fail.',
      'We have a licensed master plumber in your neighborhood tomorrow offering a complimentary whole-home water pressure and heater safety check.'
    ],
    scriptTransition:
      'We can swing by tomorrow between 1 and 3 PM. Let me ask two quick questions so our truck arrives stocked.',
    qualificationLabels: {
      roof: 'Water heater 8+ yrs old, leak signs, or repipe need confirmed',
      insurance: 'Property owner status confirmed',
      both: 'Both homeowners available for estimate review',
      sole: 'Sole owner present to approve work',
      datetime: 'Service window confirmed',
      verified: 'Address, phone, and shutoff access verified',
    },
    qualificationQuestions: [
      {
        title: '1. Water heater & pipe status',
        say: 'How old is your water heater, and have you noticed low pressure, rusty water, or slow drains?',
        rule: 'Identify tank vs tankless and gas vs electric.',
      },
      {
        title: '2. Urgency level',
        say: 'Is there any active leak today requiring emergency dispatch, or is this proactive replacement?',
        rule: 'Escalate active leaks immediately.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Tankless Water Heater Upgrade',
        items: [
          { description: 'High-Efficiency Condensing Tankless Water Heater', qty: 1, unit: 'Unit', unitPrice: 2450 },
          { description: 'Expansion tank, isolation valve kit & venting', qty: 1, unit: 'Kit', unitPrice: 680 },
          { description: 'Installation labor, haul-away & city permit', qty: 1, unit: 'Job', unitPrice: 1250 },
        ],
      },
    ],
    jobChecklist: [
      'Main shutoff valve tested',
      'Water pressure gauge logged (PSI)',
      'Leak & pressure test passed',
      'Permit inspection scheduled',
      'Site cleaned & invoice signed',
    ],
    crmHighlights: ['Water Heater Age', 'Pipe Material', 'Emergency Priority', 'Maintenance Tier'],
    voicemailDropScript:
      'Hi, this is {{rep}} with {{company}}. We have licensed plumbers nearby offering free water heater and pressure inspections this week. Give us a ring back!',
  },
  electrical: {
    id: 'electrical',
    name: 'Electrical & EV',
    shortName: 'Electrical',
    tagline: '200A panel upgrades, standby generators, EV chargers & permit tracking',
    appointmentLabel: 'Electrical Audit',
    inspectionLabel: 'Panel Audits Set',
    defaultCommissionRate: 9,
    accentLabel: 'Panels, EV & Generators',
    scriptOpening: [
      'Hi there, this is {{rep}} with {{company}}. We are helping homeowners in your area upgrade legacy breaker panels for insurance compliance, EV chargers, and whole-home standby generators.',
      'Our licensed electricians are in your neighborhood tomorrow offering a free 15-minute load and panel safety audit.'
    ],
    scriptTransition:
      'We have an afternoon slot tomorrow. Let me confirm two quick items about your electrical panel.',
    qualificationLabels: {
      roof: 'Legacy panel, EV charger, or generator project confirmed',
      insurance: 'Insurance 4-point requirement or homeowner status confirmed',
      both: 'Decision-makers available for proposal review',
      sole: 'Sole decision-maker present',
      datetime: 'Electrician appointment confirmed',
      verified: 'Name, address, and panel location verified',
    },
    qualificationQuestions: [
      {
        title: '1. Panel brand & amperage',
        say: 'Do you know if your home has a 100A/150A/200A panel or an older brand your insurer flagged?',
        rule: 'Flag Federal Pacific, Zinsco, or Challenger panels.',
      },
      {
        title: '2. Project scope',
        say: 'Are you looking at a 200A panel upgrade, Level-2 EV charger, or standby generator interlock?',
        rule: 'Note permit & utility disconnect timeline.',
      },
    ],
    estimateTemplates: [
      {
        title: '200A Main Breaker Panel Upgrade',
        items: [
          { description: '200A Copper-Bus Load Center & AFCI/GFCI Breakers', qty: 1, unit: 'Panel', unitPrice: 1850 },
          { description: 'Whole-home surge protector & dual ground rods', qty: 1, unit: 'Kit', unitPrice: 540 },
          { description: 'Utility coordination, master electrician labor & permit', qty: 1, unit: 'Job', unitPrice: 1750 },
        ],
      },
      {
        title: 'Level-2 EV Charger Hardwire Install',
        items: [
          { description: '60A dedicated circuit, 6-AWG copper run & breaker', qty: 1, unit: 'Circuit', unitPrice: 950 },
          { description: 'Wall Connector mounting, commissioning & permit', qty: 1, unit: 'Job', unitPrice: 550 },
        ],
      },
    ],
    jobChecklist: [
      'Load calculation completed',
      'Electrical permit approved',
      'Utility disconnect/reconnect coordinated',
      'Panel directory clearly labeled',
      'Final municipal inspection passed',
    ],
    crmHighlights: ['Panel Amperage', 'EV / Generator Interest', 'Permit Status', '4-Point Deadline'],
    voicemailDropScript:
      'Hi, this is {{rep}} from {{company}}. Our licensed electricians are in your area for panel upgrades, EV chargers, and generator quotes. Call us back for a free audit!',
  },
  real_estate: {
    id: 'real_estate',
    name: 'Real Estate & Brokerage',
    shortName: 'Real Estate',
    tagline: 'Seller/buyer pipelines, CMA valuations, listing presentations & closings',
    appointmentLabel: 'Listing Consult',
    inspectionLabel: 'Showings & CMAs',
    defaultCommissionRate: 3,
    accentLabel: 'Listings & Acquisitions',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. Homes in your subdivision have seen strong buyer demand this quarter, and several qualified buyers are actively searching your street.',
      'Even if you are just curious about your current equity and off-market value, I would love to drop off a complimentary neighborhood CMA.'
    ],
    scriptTransition:
      'I have 15 minutes tomorrow afternoon to walk through recent neighborhood comps. Let me ask two quick questions first.',
    qualificationLabels: {
      roof: 'Timeline to sell/buy within 1–12 months discussed',
      insurance: 'Property ownership & approximate equity verified',
      both: 'All titleholders available for consultation',
      sole: 'Sole owner available',
      datetime: 'Listing / buyer consultation time confirmed',
      verified: 'Property address, email, and phone verified',
    },
    qualificationQuestions: [
      {
        title: '1. Timeline & motivation',
        say: 'If the numbers made sense, would you consider making a move in the next 3 to 6 months?',
        rule: 'Identify relocation, downsizing, or investor goal.',
      },
      {
        title: '2. Property condition & equity',
        say: 'Have you made major upgrades recently like roof, kitchen, or baths that boost market value?',
        rule: 'Log upgrades for accurate CMA.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Full-Service Listing Marketing Package',
        items: [
          { description: 'Professional HDR photography, drone aerials & 3D tour', qty: 1, unit: 'Package', unitPrice: 850 },
          { description: 'MLS syndication, digital ad campaign & open house launch', qty: 1, unit: 'Campaign', unitPrice: 1200 },
          { description: 'Transaction coordination & staging consultation', qty: 1, unit: 'Service', unitPrice: 650 },
        ],
      },
    ],
    jobChecklist: [
      'Comparable Market Analysis prepared',
      'Listing agreement e-signed',
      'Photography & drone shoot complete',
      'Active on MLS & syndicated portals',
      'Under contract -> Inspection -> Closing',
    ],
    crmHighlights: ['Estimated Market Value', 'Estimated Equity', 'Last Sale Date', 'Target Timeline'],
    voicemailDropScript:
      'Hi, this is {{rep}} with {{company}}. Buyer demand in your neighborhood is strong and I put together an updated home value estimate for your property. Call me back anytime!',
  },
  pest_control: {
    id: 'pest_control',
    name: 'Pest & Termite Control',
    shortName: 'Pest Control',
    tagline: 'Recurring quarterly routes, termite barriers, rodent exclusion & inspections',
    appointmentLabel: 'Pest Inspection',
    inspectionLabel: 'Route Stops Set',
    defaultCommissionRate: 15,
    accentLabel: 'Recurring Route Growth',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. Our route technician is servicing several neighbors on your block tomorrow for ants, mosquitoes, and subterranean termite protection.',
      'Because the truck is already in your neighborhood, we can include a free perimeter inspection and waive the initial setup fee.'
    ],
    scriptTransition:
      'Our tech is right down the street tomorrow morning. Let me quickly check what pests you want protected against.',
    qualificationLabels: {
      roof: 'Pest/termite pressure or recurring service need confirmed',
      insurance: 'Homeowner / tenant authorization confirmed',
      both: 'Pet & family safety preferences noted',
      sole: 'Decision-maker approved initial visit',
      datetime: 'Route arrival window confirmed',
      verified: 'Gate code, address, and phone verified',
    },
    qualificationQuestions: [
      {
        title: '1. Current pest activity',
        say: 'Have you seen ants, roaches, mosquitoes, or termite swarms around the foundation or yard?',
        rule: 'Identify interior vs exterior treatment.',
      },
      {
        title: '2. Recurring plan preference',
        say: 'Most neighbors lock in our quarterly barrier plan with free re-services—would quarterly or monthly fit best?',
        rule: 'Confirm pet-friendly barrier options.',
      },
    ],
    estimateTemplates: [
      {
        title: 'Quarterly Perimeter Pest Shield (Annual)',
        items: [
          { description: 'Initial interior/exterior flush & eaves web removal', qty: 1, unit: 'Visit', unitPrice: 199 },
          { description: 'Quarterly exterior liquid & granular barrier treatments', qty: 4, unit: 'Visits', unitPrice: 129 },
        ],
      },
    ],
    jobChecklist: [
      'Perimeter & foundation inspected',
      'Bait stations placed & mapped',
      'Eaves swept & entry points sealed',
      'Recurring billing & route cadence active',
    ],
    crmHighlights: ['Lot Size', 'Pest Pressure', 'Recurring Cadence', 'Gate / Pet Notes'],
    voicemailDropScript:
      'Hi, this is {{rep}} with {{company}}. Our technician is servicing your street tomorrow and we have a neighbor discount available for pest & termite protection. Give us a call!',
  },
  landscaping: {
    id: 'landscaping',
    name: 'Landscaping & Hardscape',
    shortName: 'Landscaping',
    tagline: 'Lawn care routes, paver patios, irrigation & outdoor lighting proposals',
    appointmentLabel: 'Site Walkthrough',
    inspectionLabel: 'Walkthroughs Set',
    defaultCommissionRate: 10,
    accentLabel: 'Design & Maintenance',
    scriptOpening: [
      'Hi, this is {{rep}} calling from {{company}}. Our design and turf crew is working in your neighborhood this week on paver patios, sod refresh, and weekly lawn maintenance.',
      'We would be happy to swing by for a 15-minute yard walkthrough and send a clean itemized estimate.'
    ],
    scriptTransition: 'Let me confirm your lot priorities and a quick time to walk the yard.',
    qualificationLabels: {
      roof: 'Project scope (maintenance, hardscape, or irrigation) confirmed',
      insurance: 'HOA guidelines or budget range discussed',
      both: 'Both homeowners available for walkthrough',
      sole: 'Sole owner present',
      datetime: 'Walkthrough date/time confirmed',
      verified: 'Address & contact info verified',
    },
    qualificationQuestions: [
      { title: '1. Scope', say: 'Are you looking for recurring lawn care, sod/mulch refresh, or a hardscape project?', rule: 'Capture rough square footage.' },
    ],
    estimateTemplates: [
      {
        title: 'Backyard Paver Patio & Border Refresh',
        items: [
          { description: 'Excavation, compacted crushed stone base & grading', qty: 400, unit: 'SqFt', unitPrice: 7 },
          { description: 'Travertine/concrete pavers laid with polymeric sand', qty: 400, unit: 'SqFt', unitPrice: 14 },
          { description: 'Low-voltage LED landscape lighting kit (8 fixtures)', qty: 1, unit: 'Kit', unitPrice: 1650 },
        ],
      },
    ],
    jobChecklist: ['Utility locate (811) cleared', 'HOA architectural form approved', 'Materials delivered', 'Final walkthrough & irrigation test'],
    crmHighlights: ['Lot Size SqFt', 'HOA Rules', 'Irrigation Status', 'Service Frequency'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. Our landscaping crew is in your neighborhood this week and offering free yard design estimates. Call us back!',
  },
  painting: {
    id: 'painting',
    name: 'Painting & Coatings',
    shortName: 'Painting',
    tagline: 'Exterior repaints, interior makeovers, cabinet refinishing & HOA compliance',
    appointmentLabel: 'Color & Quote Visit',
    inspectionLabel: 'Quotes Booked',
    defaultCommissionRate: 10,
    accentLabel: 'Interior & Exterior',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. We just finished an exterior stucco repaint in your subdivision and have a crew opening next week with neighbor pricing.',
      'Would you like a complimentary exterior wash & paint quote with color swatches?'
    ],
    scriptTransition: 'Let me grab two quick details about your home so our estimator arrives ready.',
    qualificationLabels: {
      roof: 'Exterior/interior painting scope confirmed',
      insurance: 'HOA color palette or timeline discussed',
      both: 'Both homeowners available for estimate',
      sole: 'Sole owner present',
      datetime: 'Estimator time confirmed',
      verified: 'Address & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Surface & stories', say: 'Is this an exterior repaint, interior rooms, or kitchen cabinets?', rule: 'Note 1-story vs 2-story and stucco/wood.' },
    ],
    estimateTemplates: [
      {
        title: 'Full Exterior Stucco & Trim Repaint',
        items: [
          { description: '3,500 PSI pressure wash, stucco crack caulk & masking', qty: 1, unit: 'Home', unitPrice: 1200 },
          { description: '2 coats elastomeric exterior acrylic paint (body & trim)', qty: 2400, unit: 'SqFt', unitPrice: 2.25 },
        ],
      },
    ],
    jobChecklist: ['Color swatches signed off', 'Pressure wash & caulking complete', 'Primer & 2 finish coats applied', 'Blue-tape touchup walkthrough'],
    crmHighlights: ['Living SqFt', 'Stories', 'Exterior Material', 'HOA Palette'],
    voicemailDropScript: 'Hi, this is {{rep}} from {{company}}. Our painters are in your neighborhood this week offering free exterior and interior painting quotes!',
  },
  windows_doors: {
    id: 'windows_doors',
    name: 'Windows & Impact Doors',
    shortName: 'Windows & Doors',
    tagline: 'Hurricane impact glass, energy-efficient replacements & financing proposals',
    appointmentLabel: 'Measurement Visit',
    inspectionLabel: 'Measure Visits',
    defaultCommissionRate: 10,
    accentLabel: 'Impact Glass & Doors',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. We are helping homeowners in your area lower insurance premiums and energy bills with hurricane-rated impact windows and doors.',
      'We have a measurement specialist nearby tomorrow offering a complimentary opening-by-opening quote.'
    ],
    scriptTransition: 'Let me verify your approximate window count and a convenient time tomorrow.',
    qualificationLabels: {
      roof: 'Window/door replacement count discussed',
      insurance: 'Insurance mitigation / financing interest noted',
      both: 'Both homeowners present for design review',
      sole: 'Sole owner present',
      datetime: 'Measurement appointment confirmed',
      verified: 'Address & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Openings', say: 'Roughly how many windows or sliding glass doors are you looking to upgrade?', rule: 'Capture single-hung vs sliders.' },
    ],
    estimateTemplates: [
      {
        title: '12-Opening Impact Window Package',
        items: [
          { description: 'Low-E Hurricane Impact Vinyl Windows (HVHZ rated)', qty: 12, unit: 'Opening', unitPrice: 1180 },
          { description: 'Engineering, city permit & certified installation', qty: 1, unit: 'Job', unitPrice: 2400 },
        ],
      },
    ],
    jobChecklist: ['Final laser measurements confirmed', 'NOA engineering & permit approved', 'Glass ordered from factory', 'Install & inspection sign-off'],
    crmHighlights: ['Opening Count', 'Year Built', 'Insurance Wind Credit', 'Financing Option'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. Call us back for a complimentary impact window & door quote with wind-mitigation savings!',
  },
  flooring: {
    id: 'flooring',
    name: 'Flooring & Remodel',
    shortName: 'Flooring',
    tagline: 'LVP, hardwood, tile installation, in-home showroom & square-foot estimating',
    appointmentLabel: 'Showroom Visit',
    inspectionLabel: 'Measures Set',
    defaultCommissionRate: 9,
    accentLabel: 'Flooring & Tile',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. Our mobile flooring showroom is in your neighborhood tomorrow with waterproof LVP, engineered hardwood, and porcelain tile samples.',
      'We can laser-measure your rooms in 15 minutes and leave an exact all-in quote.'
    ],
    scriptTransition: 'Let me quickly check which rooms you are updating so we load the right sample boards.',
    qualificationLabels: {
      roof: 'Rooms & approximate square footage noted',
      insurance: 'Material style preference (LVP/tile/wood) captured',
      both: 'All decision-makers present for sample selection',
      sole: 'Sole owner present',
      datetime: 'Showroom appointment confirmed',
      verified: 'Address & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Rooms & material', say: 'Which rooms are you replacing and what existing flooring needs to come up?', rule: 'Note carpet vs tile demo.' },
    ],
    estimateTemplates: [
      {
        title: '1,200 SqFt Waterproof LVP Install',
        items: [
          { description: 'Existing flooring demo & subfloor leveling', qty: 1200, unit: 'SqFt', unitPrice: 2.25 },
          { description: '20-mil Rigid Core Waterproof LVP + installation', qty: 1200, unit: 'SqFt', unitPrice: 6.75 },
          { description: 'Quarter-round / baseboard transitions & trim', qty: 1, unit: 'Lot', unitPrice: 850 },
        ],
      },
    ],
    jobChecklist: ['Moisture test passed', 'Material acclimated 48h', 'Demo & floor prep complete', 'Install & trim walkthrough'],
    crmHighlights: ['Living SqFt', 'Material Preference', 'Demo Required', 'Target Install Date'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. Our mobile flooring showroom is nearby tomorrow—call us back for a free in-home measure!',
  },
  pool_service: {
    id: 'pool_service',
    name: 'Pool Service & Resurfacing',
    shortName: 'Pool Service',
    tagline: 'Weekly chemical routes, variable-speed pumps, heaters & pebble resurfacing',
    appointmentLabel: 'Pool Inspection',
    inspectionLabel: 'Pool Checks Set',
    defaultCommissionRate: 10,
    accentLabel: 'Pool Care & Remodel',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. We service several pools in your neighborhood and noticed your property has a pool—we are offering free water chemistry and equipment audits this week.'
    ],
    scriptTransition: 'Our pool tech is on your route tomorrow. Let me confirm gate access and what you need checked.',
    qualificationLabels: {
      roof: 'Pool service, equipment repair, or resurfacing need confirmed',
      insurance: 'Property owner status verified',
      both: 'Decision-maker available',
      sole: 'Sole owner approved visit',
      datetime: 'Inspection window confirmed',
      verified: 'Address, gate access, and phone verified',
    },
    qualificationQuestions: [
      { title: '1. Equipment & finish', say: 'Are you looking for weekly maintenance, a new variable-speed pump/heater, or resurfacing?', rule: 'Check chlorine vs salt cell.' },
    ],
    estimateTemplates: [
      {
        title: 'Pebble Interior Resurface & Pump Upgrade',
        items: [
          { description: 'Drain, chip-out & aggregate pebble finish application', qty: 1, unit: 'Pool', unitPrice: 7800 },
          { description: 'Variable-speed energy-saving pool pump installed', qty: 1, unit: 'Unit', unitPrice: 1850 },
        ],
      },
    ],
    jobChecklist: ['Water chemistry logged', 'Filter & pump pressure checked', 'Equipment serials recorded', 'Customer route day assigned'],
    crmHighlights: ['Pool Confirmed', 'Salt vs Chlorine', 'Equipment Age', 'Weekly Route Day'],
    voicemailDropScript: 'Hi, this is {{rep}} from {{company}}. We have pool routes on your street this week—call us for a free chemistry & pump check!',
  },
  insurance: {
    id: 'insurance',
    name: 'Insurance Agency',
    shortName: 'Insurance',
    tagline: 'Home, auto & commercial policy reviews, renewals & cross-sell pipelines',
    appointmentLabel: 'Policy Review',
    inspectionLabel: 'Reviews Booked',
    defaultCommissionRate: 12,
    accentLabel: 'Policy & Renewal Book',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. Many homeowners in your county saw sharp renewal increases this year—we shop 25+ A-rated carriers to find better coverage and wind-mitigation credits.',
      'If your renewal is coming up in the next 90 days, I can run a side-by-side comparison in 10 minutes.'
    ],
    scriptTransition: 'Let me verify your renewal month and roof/home specs so I can pull accurate quotes.',
    qualificationLabels: {
      roof: 'Renewal month & current carrier captured',
      insurance: 'Home/auto bundle opportunity confirmed',
      both: 'Named insured decision-maker available',
      sole: 'Sole policyholder available',
      datetime: 'Quote review call confirmed',
      verified: 'Address, email, and phone verified',
    },
    qualificationQuestions: [
      { title: '1. Current carrier & renewal', say: 'Who is your current homeowners carrier and what month does your policy renew?', rule: 'Capture wind-mitigation / 4-point dates.' },
    ],
    estimateTemplates: [
      {
        title: 'Home + Auto Annual Bundle Proposal',
        items: [
          { description: 'HO-3 Homeowners Policy (Replacement Cost + Wind Mit Credit)', qty: 1, unit: 'Year', unitPrice: 2840 },
          { description: 'Multi-Vehicle Auto Policy (100/300/100 Bundled)', qty: 1, unit: 'Year', unitPrice: 1620 },
        ],
      },
    ],
    jobChecklist: ['Dec pages received', '4-point & wind mit attached', 'Carrier quotes compared', 'Policy bound & mortgagee updated'],
    crmHighlights: ['Current Carrier', 'Renewal Month', 'Roof Age', 'Flood Zone'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. Call us back for a quick multi-carrier homeowners & auto rate review before your next renewal!',
  },
  general_contractor: {
    id: 'general_contractor',
    name: 'General Contracting',
    shortName: 'General Contractor',
    tagline: 'Kitchen/bath remodels, room additions, draw schedules & sub coordination',
    appointmentLabel: 'Project Consult',
    inspectionLabel: 'Site Visits Set',
    defaultCommissionRate: 8,
    accentLabel: 'Remodels & Builds',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. We handle licensed kitchen, bath, and full-home renovations in your area with fixed-price milestones and dedicated project managers.'
    ],
    scriptTransition: 'Let me learn a bit about your remodel scope and lock in a quick on-site walkthrough.',
    qualificationLabels: {
      roof: 'Remodel scope & timeline confirmed',
      insurance: 'Target investment range discussed',
      both: 'Both homeowners attending consult',
      sole: 'Sole owner attending',
      datetime: 'Site walkthrough confirmed',
      verified: 'Property address & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Project scope', say: 'Which spaces are you remodeling and when are you hoping to break ground?', rule: 'Identify structural vs cosmetic scope.' },
    ],
    estimateTemplates: [
      {
        title: 'Full Kitchen Renovation Package',
        items: [
          { description: 'Demo, framing adjustments & rough electrical/plumbing', qty: 1, unit: 'Phase', unitPrice: 6800 },
          { description: 'Custom shaker cabinetry & quartz countertops', qty: 1, unit: 'Lot', unitPrice: 16500 },
          { description: 'Tile backsplash, fixtures, trim & final paint', qty: 1, unit: 'Phase', unitPrice: 5400 },
        ],
      },
    ],
    jobChecklist: ['Architectural plans finalized', 'Building permits issued', 'Rough-in inspections passed', 'Finish punch list signed'],
    crmHighlights: ['Year Built', 'Living SqFt', 'Estimated Equity', 'Permit Scope'],
    voicemailDropScript: 'Hi, this is {{rep}} from {{company}}. Call us back to schedule your complimentary remodeling consultation and itemized estimate!',
  },
  moving: {
    id: 'moving',
    name: 'Moving & Relocation',
    shortName: 'Moving',
    tagline: 'Local/long-distance quotes, cube inventory, packing crews & truck dispatch',
    appointmentLabel: 'Inventory Survey',
    inspectionLabel: 'Surveys Booked',
    defaultCommissionRate: 10,
    accentLabel: 'Moves & Logistics',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. Congrats on the upcoming move! We provide licensed, insured local and interstate moving crews with guaranteed binding estimates.'
    ],
    scriptTransition: 'Let me confirm your move date and bedroom count so I can lock in crew availability.',
    qualificationLabels: {
      roof: 'Origin/destination & move date confirmed',
      insurance: 'Packing & valuation coverage discussed',
      both: 'Move coordinator confirmed',
      sole: 'Sole decision-maker confirmed',
      datetime: 'Video/on-site survey confirmed',
      verified: 'Addresses & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Move details', say: 'What is your target move date, bedroom count, and destination city?', rule: 'Check stairs/elevator access.' },
    ],
    estimateTemplates: [
      {
        title: '3-Bedroom Full-Service Local Move',
        items: [
          { description: '26ft Moving Truck + 3 Licensed Movers (6 hrs)', qty: 6, unit: 'Hrs', unitPrice: 215 },
          { description: 'Full-home wrapping, wardrobe boxes & furniture assembly', qty: 1, unit: 'Kit', unitPrice: 420 },
        ],
      },
    ],
    jobChecklist: ['Inventory cube sheet locked', 'COI sent to HOA/building', 'Crew & truck assigned', 'Final bill of lading signed'],
    crmHighlights: ['Bedrooms/SqFt', 'Target Move Date', 'Origin / Dest', 'Packing Tier'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. We have moving crew openings for your target date—call us back for a binding quote!',
  },
  home_security: {
    id: 'home_security',
    name: 'Home Security & Smart Home',
    shortName: 'Home Security',
    tagline: 'Smart cameras, alarm monitoring, access control & recurring RMR sales',
    appointmentLabel: 'Security Audit',
    inspectionLabel: 'Audits Booked',
    defaultCommissionRate: 15,
    accentLabel: 'Smart Security & RMR',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. We are helping new and established homeowners in your neighborhood upgrade to 4K AI outdoor cameras and 24/7 monitored smart alarms with zero upfront equipment fees.'
    ],
    scriptTransition: 'Let me check how many entry doors you have and book a quick 15-minute security walkthrough.',
    qualificationLabels: {
      roof: 'Entry points & camera zones discussed',
      insurance: 'Homeowner monitoring eligibility verified',
      both: 'Decision-makers present',
      sole: 'Sole owner present',
      datetime: 'Install/audit slot confirmed',
      verified: 'Address & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Coverage goals', say: 'Are you looking for doorbell + driveway cameras, door/window sensors, or smart locks?', rule: 'Note Wi-Fi strength & monitoring tier.' },
    ],
    estimateTemplates: [
      {
        title: 'Smart Perimeter Security + 24/7 Monitoring',
        items: [
          { description: 'Smart Touchscreen Hub, 4 Door/Window Sensors & Motion', qty: 1, unit: 'Kit', unitPrice: 499 },
          { description: '2× 4K Spotlight Wi-Fi Cameras + Video Doorbell', qty: 3, unit: 'Cam', unitPrice: 229 },
          { description: 'Pro installation & 24/7 dispatch activation', qty: 1, unit: 'Job', unitPrice: 199 },
        ],
      },
    ],
    jobChecklist: ['Wi-Fi signal verified', 'Sensors & cameras mounted', 'Central station test passed', 'Mobile app paired for homeowner'],
    crmHighlights: ['Entry Doors', 'Camera Zones', 'Monitoring Plan', 'Insurance Discount'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. Call us back to claim a complimentary smart security camera & alarm assessment in your area!',
  },
  cleaning: {
    id: 'cleaning',
    name: 'Cleaning & Restoration',
    shortName: 'Cleaning Services',
    tagline: 'Recurring home/commercial cleaning, move-out deep cleans & crew dispatch',
    appointmentLabel: 'Walkthrough / Clean',
    inspectionLabel: 'Cleans Booked',
    defaultCommissionRate: 12,
    accentLabel: 'Recurring Crew Routes',
    scriptOpening: [
      'Hi, this is {{rep}} with {{company}}. Our bonded cleaning teams are expanding bi-weekly and deep-clean routes in your neighborhood with a first-visit discount.'
    ],
    scriptTransition: 'Let me confirm your square footage and preferred day of the week.',
    qualificationLabels: {
      roof: 'Bed/bath count & cleaning tier confirmed',
      insurance: 'Recurring cadence (weekly/bi-weekly/one-time) chosen',
      both: 'Entry instructions & pet notes logged',
      sole: 'Decision-maker approved rate',
      datetime: 'First service date confirmed',
      verified: 'Address & phone verified',
    },
    qualificationQuestions: [
      { title: '1. Home size & cadence', say: 'How many bedrooms and bathrooms do you have, and are you looking for a deep clean or bi-weekly service?', rule: 'Check pets & eco-friendly product requests.' },
    ],
    estimateTemplates: [
      {
        title: 'Initial Deep Clean + Bi-Weekly Recurring',
        items: [
          { description: 'Top-to-bottom initial deep clean (baseboards, blinds, kitchen)', qty: 1, unit: 'Visit', unitPrice: 340 },
          { description: 'Bi-weekly maintenance clean (2-person team)', qty: 2, unit: 'Visits', unitPrice: 185 },
        ],
      },
    ],
    jobChecklist: ['Entry code & pet notes confirmed', 'Checklist completed room-by-room', 'Before/after photos logged', 'Next recurring visit confirmed'],
    crmHighlights: ['Bed / Bath Count', 'Living SqFt', 'Recurring Cadence', 'Key / Code Access'],
    voicemailDropScript: 'Hi, this is {{rep}} with {{company}}. We have bi-weekly and deep-clean crew openings in your area this week—give us a call back!',
  },
};

export const ALL_TRADES: TradeProfile[] = Object.values(TRADE_PROFILES);

export function getTradeProfile(tradeId?: string): TradeProfile {
  if (tradeId && tradeId in TRADE_PROFILES) {
    return TRADE_PROFILES[tradeId as TradeId];
  }
  return TRADE_PROFILES.roofing_solar;
}
