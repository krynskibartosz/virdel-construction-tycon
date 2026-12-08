import {
  EquipmentItem,
  MaterialStock,
  MaterialType,
  Objective,
  ProjectSite,
  ScenarioConfig,
  Supplier,
  Vehicle,
  Worker,
  WorkerCandidate,
  WorldPoint,
} from './types';

export const MATERIAL_META: Record<
  MaterialType,
  { label: string; short: string; unit: string; basePrice: number; color: string }
> = {
  bricks: { label: 'Briques & Mortier', short: 'Briques', unit: 'pal.', basePrice: 280, color: '#B85A3A' },
  timber: { label: 'Bois de Charpente', short: 'Bois', unit: 'lot', basePrice: 340, color: '#B98746' },
  concrete: { label: 'Béton & Chape', short: 'Béton', unit: 'm³', basePrice: 220, color: '#8E949A' },
  insulation: { label: 'Isolation Thermique', short: 'Isolant', unit: 'lot', basePrice: 260, color: '#D8B44B' },
  roofing: { label: 'Ardoises & Zinguerie', short: 'Toiture', unit: 'lot', basePrice: 390, color: '#4B5E73' },
  electrical: { label: 'Électricité & Sanitaire', short: 'Technique', unit: 'kit', basePrice: 420, color: '#3E84A8' },
};

export const MATERIAL_TYPES: MaterialType[] = [
  'bricks',
  'timber',
  'concrete',
  'insulation',
  'roofing',
  'electrical',
];

export function emptyStock(): MaterialStock {
  return {
    bricks: 0,
    timber: 0,
    concrete: 0,
    insulation: 0,
    roofing: 0,
    electrical: 0,
  };
}

export function sumStock(stock: MaterialStock): number {
  return MATERIAL_TYPES.reduce((acc, k) => acc + (stock[k] || 0), 0);
}

export const HQ_POS: WorldPoint = { x: -18, z: 10 };

export const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'namur-start',
    name: 'Démarrage à Namur',
    subtitle: 'Équilibré · Idéal pour débuter',
    defaultSeed: 'NAMUR-2026',
    startingCash: 28500,
    startingReputation: 54,
    materialCostFactor: 1.0,
    eventFrequency: 0.42,
    difficultyLabel: 'Standard',
    description:
      'Vous reprenez un petit dépôt familial en bord de Meuse avec 3 ouvriers, une camionnette et 28 500 € de trésorerie.',
  },
  {
    id: 'tension-materiaux',
    name: 'Tension Matériaux',
    subtitle: 'Chaîne logistique tendue',
    defaultSeed: 'BRICO-CRISE-42',
    startingCash: 24000,
    startingReputation: 50,
    materialCostFactor: 1.18,
    eventFrequency: 0.62,
    difficultyLabel: 'Exigeant',
    description:
      'Les fournisseurs subissent des ruptures fréquentes et des délais serrés. Planifiez vos achats et vos marges avec rigueur.',
  },
  {
    id: 'croissance-wallonne',
    name: 'Croissance Rapide',
    subtitle: 'Capital renforcé · Expansion',
    defaultSeed: 'MEUSE-CROISSANCE-7',
    startingCash: 42000,
    startingReputation: 62,
    materialCostFactor: 1.02,
    eventFrequency: 0.48,
    difficultyLabel: 'Expansion',
    description:
      'Un capital de départ solide pour recruter rapidement, multiplier les chantiers simultanés et viser les grands marchés.',
  },
];

export function createInitialSuppliers(costFactor = 1.0): Supplier[] {
  return [
    {
      id: 'sup-bricomat',
      name: 'BricoMat Wallonie',
      specialtyLabel: 'Gros œuvre, briques & bois',
      worldPos: { x: -22, z: -14 },
      priceMultiplier: {
        bricks: +(0.94 * costFactor).toFixed(2),
        timber: +(0.95 * costFactor).toFixed(2),
        concrete: +(0.98 * costFactor).toFixed(2),
        insulation: +(1.04 * costFactor).toFixed(2),
        roofing: +(1.06 * costFactor).toFixed(2),
        electrical: +(1.1 * costFactor).toFixed(2),
      },
      reliability: 0.88,
      delayDaysRemaining: 0,
      shortageMaterial: null,
      shortageDaysRemaining: 0,
    },
    {
      id: 'sup-technipro',
      name: 'TechniPro Namur',
      specialtyLabel: 'Toiture, isolation & techniques',
      worldPos: { x: 22, z: -14 },
      priceMultiplier: {
        bricks: +(1.08 * costFactor).toFixed(2),
        timber: +(1.05 * costFactor).toFixed(2),
        concrete: +(1.02 * costFactor).toFixed(2),
        insulation: +(0.92 * costFactor).toFixed(2),
        roofing: +(0.93 * costFactor).toFixed(2),
        electrical: +(0.91 * costFactor).toFixed(2),
      },
      reliability: 0.92,
      delayDaysRemaining: 0,
      shortageMaterial: null,
      shortageDaysRemaining: 0,
    },
  ];
}

export function createInitialWorkers(): Worker[] {
  return [
    {
      id: 'w-lucas',
      name: 'Lucas Peeters',
      specialty: 'masonry',
      skill: 2,
      dailyWage: 235,
      morale: 84,
      assignedSiteId: null,
      status: 'idle',
      absenceDaysLeft: 0,
    },
    {
      id: 'w-camille',
      name: 'Camille Vermeulen',
      specialty: 'carpentry',
      skill: 2,
      dailyWage: 245,
      morale: 88,
      assignedSiteId: null,
      status: 'idle',
      absenceDaysLeft: 0,
    },
    {
      id: 'w-thomas',
      name: 'Thomas De Vries',
      specialty: 'technical',
      skill: 1,
      dailyWage: 215,
      morale: 82,
      assignedSiteId: null,
      status: 'idle',
      absenceDaysLeft: 0,
    },
  ];
}

export function createWorkerCandidates(): WorkerCandidate[] {
  return [
    {
      id: 'cand-mehdi',
      name: 'Mehdi Benali',
      specialty: 'masonry',
      skill: 2,
      dailyWage: 240,
      hiringFee: 1400,
      bio: 'Maçon qualifié, très régulier sur les façades en briques anciennes.',
    },
    {
      id: 'cand-sophie',
      name: 'Sophie Lambert',
      specialty: 'technical',
      skill: 3,
      dailyWage: 295,
      hiringFee: 2100,
      bio: 'Électricienne et chauffagiste certifiée RGIE, finition exemplaire.',
    },
    {
      id: 'cand-julien',
      name: 'Julien Maes',
      specialty: 'carpentry',
      skill: 3,
      dailyWage: 285,
      hiringFee: 1950,
      bio: 'Couvreur-charpentier expérimenté en ardoises naturelles et zinguerie.',
    },
    {
      id: 'cand-elise',
      name: 'Élise Wouters',
      specialty: 'general',
      skill: 2,
      dailyWage: 220,
      hiringFee: 1200,
      bio: 'Ouvrière polyvalente rapide en préparation de chantier et parachèvements.',
    },
  ];
}

export function createInitialEquipment(): EquipmentItem[] {
  return [
    {
      id: 'eq-scaff-1',
      name: 'Échafaudage Acier 12m',
      type: 'scaffolding',
      purchaseCost: 3200,
      dailyUpkeep: 25,
      efficiencyBonus: 0.16,
      qualityBonus: 3,
      condition: 92,
      broken: false,
      assignedSiteId: null,
    },
    {
      id: 'eq-mixer-1',
      name: 'Bétonnière Thermique Pro',
      type: 'mixer',
      purchaseCost: 1900,
      dailyUpkeep: 20,
      efficiencyBonus: 0.12,
      qualityBonus: 2,
      condition: 86,
      broken: false,
      assignedSiteId: null,
    },
  ];
}

export const EQUIPMENT_CATALOG: Omit<EquipmentItem, 'id' | 'condition' | 'broken' | 'assignedSiteId'>[] = [
  {
    name: 'Échafaudage Façadier 18m',
    type: 'scaffolding',
    purchaseCost: 4200,
    dailyUpkeep: 32,
    efficiencyBonus: 0.22,
    qualityBonus: 4,
  },
  {
    name: 'Niveau Laser & Diagnostic',
    type: 'laser',
    purchaseCost: 2600,
    dailyUpkeep: 15,
    efficiencyBonus: 0.12,
    qualityBonus: 7,
  },
  {
    name: 'Monte-Matériaux Électrique',
    type: 'hoist',
    purchaseCost: 5800,
    dailyUpkeep: 45,
    efficiencyBonus: 0.28,
    qualityBonus: 3,
  },
  {
    name: 'Mini-Pelle Compacte 2.5T',
    type: 'excavator',
    purchaseCost: 11500,
    dailyUpkeep: 75,
    efficiencyBonus: 0.36,
    qualityBonus: 4,
  },
];

export const VEHICLE_CATALOG: {
  id: string;
  name: string;
  type: 'van' | 'flatbed';
  capacity: number;
  speed: number;
  purchaseCost: number;
  dailyUpkeep: number;
  description: string;
}[] = [
  {
    id: 'veh-van-2',
    name: 'Camionnette Virdel #2',
    type: 'van',
    capacity: 12,
    speed: 36,
    purchaseCost: 8500,
    dailyUpkeep: 55,
    description: 'Rapide en centre-ville, idéale pour livrer deux chantiers en parallèle.',
  },
  {
    id: 'veh-flatbed-1',
    name: 'Camion Plateau Grue',
    type: 'flatbed',
    capacity: 26,
    speed: 26,
    purchaseCost: 16500,
    dailyUpkeep: 95,
    description: 'Grande capacité de palettes pour les gros chantiers industriels.',
  },
];

export function createInitialVehicles(): Vehicle[] {
  return [
    {
      id: 'veh-van-1',
      name: 'Camionnette Virdel #1',
      type: 'van',
      capacity: 12,
      speed: 36,
      dailyUpkeep: 55,
      status: 'parked',
      cargo: emptyStock(),
      targetSupplierId: null,
      targetSiteId: null,
      route: [],
      routeProgress: 0,
      currentPos: { x: HQ_POS.x + 3.5, z: HQ_POS.z + 2.5 },
      tripLabel: 'Stationnée au dépôt',
      delayedHours: 0,
    },
  ];
}

export function createInitialSites(): ProjectSite[] {
  return [
    {
      id: 'site-rue-de-fer',
      name: 'Maison de Maître',
      district: 'Rue de Fer',
      clientName: 'Famille Delacroix',
      description:
        'Rénovation complète de façade en briques, remplacement des ardoises et mise en conformité électrique.',
      buildingStyle: 'townhouse',
      worldPos: { x: -4, z: -4 },
      status: 'available',
      pace: 'standard',
      baseCostEstimate: 14200,
      marketBudget: 18500,
      quotedPrice: 0,
      marginPct: 22,
      durationTargetDays: 7,
      acceptedDay: null,
      deadlineDay: null,
      completedDay: null,
      progress: 0,
      qualityScore: 82,
      activePhaseIndex: 0,
      materialsOnSite: emptyStock(),
      costSpent: 0,
      invoicedAmount: 0,
      paidAmount: 0,
      milestoneInvoiced: false,
      finalInvoiced: false,
      penaltyPerLateDay: 320,
      blockedReason: null,
      qualityAlert: false,
      extraWorkBonus: 0,
      phases: [
        {
          key: 'prep',
          label: 'Préparation & Sécurisation',
          specialty: 'general',
          requiredHours: 14,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), concrete: 2 },
          priority: 1,
        },
        {
          key: 'structure',
          label: 'Rejointoiement & Maçonnerie',
          specialty: 'masonry',
          requiredHours: 24,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), bricks: 4, concrete: 2 },
          priority: 1,
        },
        {
          key: 'roofing',
          label: 'Charpente & Toiture Ardoise',
          specialty: 'carpentry',
          requiredHours: 22,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), timber: 3, roofing: 3 },
          priority: 1,
        },
        {
          key: 'finishing',
          label: 'Isolation & Finitions RGIE',
          specialty: 'technical',
          requiredHours: 18,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), insulation: 2, electrical: 2 },
          priority: 1,
        },
      ],
    },
    {
      id: 'site-boulangerie',
      name: 'Atelier Boulangerie',
      district: "Place d'Armes",
      clientName: 'Maison Lefèvre SPRL',
      description:
        'Transformation d’un rez-de-chaussée commercial : chape technique, isolation acoustique et vitrine bois.',
      buildingStyle: 'bakery',
      worldPos: { x: 10, z: -2 },
      status: 'available',
      pace: 'standard',
      baseCostEstimate: 11800,
      marketBudget: 15400,
      quotedPrice: 0,
      marginPct: 20,
      durationTargetDays: 6,
      acceptedDay: null,
      deadlineDay: null,
      completedDay: null,
      progress: 0,
      qualityScore: 84,
      activePhaseIndex: 0,
      materialsOnSite: emptyStock(),
      costSpent: 0,
      invoicedAmount: 0,
      paidAmount: 0,
      milestoneInvoiced: false,
      finalInvoiced: false,
      penaltyPerLateDay: 280,
      blockedReason: null,
      qualityAlert: false,
      extraWorkBonus: 0,
      phases: [
        {
          key: 'prep',
          label: 'Démolition & Chape Sol',
          specialty: 'masonry',
          requiredHours: 16,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), concrete: 3 },
          priority: 1,
        },
        {
          key: 'structure',
          label: 'Cloisons & Menuiserie Vitrine',
          specialty: 'carpentry',
          requiredHours: 20,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), timber: 3, bricks: 2 },
          priority: 1,
        },
        {
          key: 'roofing',
          label: 'Isolation & Ventilation',
          specialty: 'technical',
          requiredHours: 16,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), insulation: 3, electrical: 2 },
          priority: 1,
        },
        {
          key: 'finishing',
          label: 'Parachèvement & Comptoir',
          specialty: 'general',
          requiredHours: 14,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), timber: 2 },
          priority: 1,
        },
      ],
    },
    {
      id: 'site-villa-mosane',
      name: 'Villa Mosane',
      district: 'Quai de Jambes',
      clientName: 'Dr. & Mme Claessens',
      description:
        'Extension ossature bois avec terrasse panoramique sur la Meuse, isolation PEB A et domotique.',
      buildingStyle: 'villa',
      worldPos: { x: 14, z: 12 },
      status: 'available',
      pace: 'standard',
      baseCostEstimate: 22600,
      marketBudget: 29500,
      quotedPrice: 0,
      marginPct: 24,
      durationTargetDays: 9,
      acceptedDay: null,
      deadlineDay: null,
      completedDay: null,
      progress: 0,
      qualityScore: 80,
      activePhaseIndex: 0,
      materialsOnSite: emptyStock(),
      costSpent: 0,
      invoicedAmount: 0,
      paidAmount: 0,
      milestoneInvoiced: false,
      finalInvoiced: false,
      penaltyPerLateDay: 450,
      blockedReason: null,
      qualityAlert: false,
      extraWorkBonus: 0,
      phases: [
        {
          key: 'prep',
          label: 'Fondations & Dalle Béton',
          specialty: 'masonry',
          requiredHours: 24,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), concrete: 5, bricks: 3 },
          priority: 1,
        },
        {
          key: 'structure',
          label: 'Ossature & Bardage Bois',
          specialty: 'carpentry',
          requiredHours: 32,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), timber: 6 },
          priority: 1,
        },
        {
          key: 'roofing',
          label: 'Étanchéité & Toiture Zinc',
          specialty: 'carpentry',
          requiredHours: 24,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), roofing: 4, insulation: 4 },
          priority: 1,
        },
        {
          key: 'finishing',
          label: 'Techniques Spéciales & PEB',
          specialty: 'technical',
          requiredHours: 24,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), electrical: 4, insulation: 2 },
          priority: 1,
        },
      ],
    },
    {
      id: 'site-entrepot-fluvial',
      name: 'Entrepôt Fluvial',
      district: 'Port de Namur',
      clientName: 'LogiMeuse SA',
      description:
        'Reconversion d’une halle en briques en ateliers d’artisans : dalle lourde, charpente et tableau triphasé.',
      buildingStyle: 'warehouse',
      worldPos: { x: -4, z: 12 },
      status: 'available',
      pace: 'standard',
      baseCostEstimate: 28400,
      marketBudget: 36800,
      quotedPrice: 0,
      marginPct: 24,
      durationTargetDays: 10,
      acceptedDay: null,
      deadlineDay: null,
      completedDay: null,
      progress: 0,
      qualityScore: 80,
      activePhaseIndex: 0,
      materialsOnSite: emptyStock(),
      costSpent: 0,
      invoicedAmount: 0,
      paidAmount: 0,
      milestoneInvoiced: false,
      finalInvoiced: false,
      penaltyPerLateDay: 580,
      blockedReason: null,
      qualityAlert: false,
      extraWorkBonus: 0,
      phases: [
        {
          key: 'prep',
          label: 'Curage & Dalle Industrielle',
          specialty: 'masonry',
          requiredHours: 30,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), concrete: 7 },
          priority: 1,
        },
        {
          key: 'structure',
          label: 'Murs Porteurs & Ouvertures',
          specialty: 'masonry',
          requiredHours: 36,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), bricks: 7, concrete: 3 },
          priority: 1,
        },
        {
          key: 'roofing',
          label: 'Couverture & Isolation Toiture',
          specialty: 'carpentry',
          requiredHours: 30,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), timber: 5, roofing: 5, insulation: 4 },
          priority: 1,
        },
        {
          key: 'finishing',
          label: 'Tableau Triphasé & Réception',
          specialty: 'technical',
          requiredHours: 26,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), electrical: 5 },
          priority: 1,
        },
      ],
    },
    {
      id: 'site-residence-beffroi',
      name: 'Résidence du Beffroi',
      district: 'Centre Historique',
      clientName: 'Copropriété Beffroi',
      description:
        'Restauration patrimoniale d’un immeuble de 3 étages : maçonnerie de pierre, toiture mansardée et techniques.',
      buildingStyle: 'heritage',
      worldPos: { x: 2, z: -14 },
      status: 'available',
      pace: 'standard',
      baseCostEstimate: 36500,
      marketBudget: 48500,
      quotedPrice: 0,
      marginPct: 25,
      durationTargetDays: 12,
      acceptedDay: null,
      deadlineDay: null,
      completedDay: null,
      progress: 0,
      qualityScore: 78,
      activePhaseIndex: 0,
      materialsOnSite: emptyStock(),
      costSpent: 0,
      invoicedAmount: 0,
      paidAmount: 0,
      milestoneInvoiced: false,
      finalInvoiced: false,
      penaltyPerLateDay: 720,
      blockedReason: null,
      qualityAlert: false,
      extraWorkBonus: 0,
      phases: [
        {
          key: 'prep',
          label: 'Échafaudage & Purge Façades',
          specialty: 'general',
          requiredHours: 28,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), concrete: 4, timber: 3 },
          priority: 1,
        },
        {
          key: 'structure',
          label: 'Taille de Pierre & Briques',
          specialty: 'masonry',
          requiredHours: 44,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), bricks: 8, concrete: 4 },
          priority: 1,
        },
        {
          key: 'roofing',
          label: 'Mansarde Ardoises & Lucarnes',
          specialty: 'carpentry',
          requiredHours: 40,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), timber: 6, roofing: 7 },
          priority: 1,
        },
        {
          key: 'finishing',
          label: 'Isolation Patrimoine & Conformité',
          specialty: 'technical',
          requiredHours: 32,
          completedHours: 0,
          requiredMaterials: { ...emptyStock(), insulation: 5, electrical: 5 },
          priority: 1,
        },
      ],
    },
  ];
}

export function createInitialObjectives(): Objective[] {
  return [
    {
      id: 'obj-first-contract',
      title: 'Signer un premier marché',
      description: 'Préparez un devis rentable et remportez votre premier chantier de rénovation.',
      completed: false,
      rewardCash: 1000,
      rewardReputation: 3,
    },
    {
      id: 'obj-first-delivery',
      title: 'Approvisionner le chantier',
      description: 'Commandez des matériaux chez un fournisseur ou transférez le stock du dépôt.',
      completed: false,
      rewardCash: 750,
      rewardReputation: 2,
    },
    {
      id: 'obj-first-complete',
      title: 'Livrer votre premier chantier',
      description: 'Terminez à 100 % un premier chantier et émettez la facture finale.',
      completed: false,
      rewardCash: 3500,
      rewardReputation: 8,
    },
    {
      id: 'obj-expand-team',
      title: 'Développer l’entreprise',
      description: 'Recrutez un 4e ouvrier ou investissez dans un équipement/véhicule supplémentaire.',
      completed: false,
      rewardCash: 2500,
      rewardReputation: 5,
    },
    {
      id: 'obj-master-builder',
      title: 'Référence en Wallonie',
      description: 'Livrez 3 chantiers avec une réputation d’au moins 75 et 55 000 € de trésorerie.',
      completed: false,
      rewardCash: 8000,
      rewardReputation: 12,
    },
  ];
}

/**
 * Computes road-snapped polyline waypoints between any two world locations
 * using the main town avenues at x = -11, x = 4, z = 4, z = -9.
 */
export function buildRoadRoute(from: WorldPoint, to: WorldPoint): WorldPoint[] {
  const avenueZ = Math.abs(from.z - 4) + Math.abs(to.z - 4) <= Math.abs(from.z + 9) + Math.abs(to.z + 9)
    ? 4
    : -9;
  const pts: WorldPoint[] = [
    { x: from.x, z: from.z },
    { x: from.x, z: avenueZ },
    { x: to.x, z: avenueZ },
    { x: to.x, z: to.z },
  ];
  // Deduplicate adjacent nearly-identical waypoints
  return pts.filter((pt, idx) => {
    if (idx === 0) return true;
    const prev = pts[idx - 1];
    return Math.hypot(pt.x - prev.x, pt.z - prev.z) > 0.35;
  });
}

export function routeLength(route: WorldPoint[]): number {
  let len = 0;
  for (let i = 1; i < route.length; i++) {
    len += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
  }
  return Math.max(len, 1);
}

export function sampleRoute(route: WorldPoint[], progress: number): { pos: WorldPoint; heading: number } {
  if (route.length === 0) return { pos: { ...HQ_POS }, heading: 0 };
  if (route.length === 1) return { pos: { ...route[0] }, heading: 0 };

  const total = routeLength(route);
  const clamped = Math.max(0, Math.min(1, progress));
  let targetDist = clamped * total;

  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (targetDist <= segLen || i === route.length - 1) {
      const t = segLen > 0.0001 ? Math.max(0, Math.min(1, targetDist / segLen)) : 0;
      const pos = {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      };
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      return { pos, heading };
    }
    targetDist -= segLen;
  }

  const last = route[route.length - 1];
  const prev = route[route.length - 2];
  return {
    pos: { ...last },
    heading: Math.atan2(last.x - prev.x, last.z - prev.z),
  };
}
