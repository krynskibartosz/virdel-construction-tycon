export type MaterialType =
  | 'bricks'
  | 'timber'
  | 'concrete'
  | 'insulation'
  | 'roofing'
  | 'electrical';

export type MaterialStock = Record<MaterialType, number>;

export type WorkerSpecialty = 'masonry' | 'carpentry' | 'technical' | 'general';

export type WorkerStatus = 'idle' | 'working' | 'absent';

export interface WorldPoint {
  x: number;
  z: number;
}

export interface Worker {
  id: string;
  name: string;
  specialty: WorkerSpecialty;
  skill: number; // 1 to 3
  dailyWage: number; // EUR per workday
  morale: number; // 0 to 100
  assignedSiteId: string | null;
  status: WorkerStatus;
  absenceDaysLeft: number;
}

export interface WorkerCandidate {
  id: string;
  name: string;
  specialty: WorkerSpecialty;
  skill: number;
  dailyWage: number;
  hiringFee: number;
  bio: string;
}

export type EquipmentType = 'scaffolding' | 'mixer' | 'laser' | 'hoist' | 'excavator';

export interface EquipmentItem {
  id: string;
  name: string;
  type: EquipmentType;
  purchaseCost: number;
  dailyUpkeep: number;
  efficiencyBonus: number; // e.g., 0.18 = +18% work speed
  qualityBonus: number; // e.g., +4 quality points
  condition: number; // 0 to 100
  broken: boolean;
  assignedSiteId: string | null;
}

export type VehicleType = 'van' | 'flatbed';
export type VehicleStatus = 'parked' | 'to_supplier' | 'to_site' | 'returning';

export interface Vehicle {
  id: string;
  name: string;
  type: VehicleType;
  capacity: number; // total material units
  speed: number; // world units per sim-hour
  dailyUpkeep: number;
  status: VehicleStatus;
  cargo: MaterialStock;
  targetSupplierId: string | null;
  targetSiteId: string | null; // site id or 'warehouse'
  route: WorldPoint[];
  routeProgress: number; // 0..1 across current leg
  currentPos: WorldPoint;
  tripLabel: string;
  delayedHours: number;
}

export interface Supplier {
  id: string;
  name: string;
  specialtyLabel: string;
  worldPos: WorldPoint;
  priceMultiplier: Record<MaterialType, number>;
  reliability: number; // 0..1
  delayDaysRemaining: number;
  shortageMaterial: MaterialType | null;
  shortageDaysRemaining: number;
}

export type TaskPhaseKey = 'prep' | 'structure' | 'roofing' | 'finishing';

export interface TaskPhase {
  key: TaskPhaseKey;
  label: string;
  specialty: WorkerSpecialty;
  requiredHours: number;
  completedHours: number;
  requiredMaterials: MaterialStock;
  priority: number; // 1 = normal, 2 = urgent
}

export type BuildingStyle = 'townhouse' | 'bakery' | 'villa' | 'warehouse' | 'heritage';
export type SiteStatus = 'available' | 'active' | 'completed' | 'failed';
export type SitePace = 'standard' | 'intensive';

export interface ProjectSite {
  id: string;
  name: string;
  district: string;
  clientName: string;
  description: string;
  buildingStyle: BuildingStyle;
  worldPos: WorldPoint;
  status: SiteStatus;
  pace: SitePace;
  baseCostEstimate: number;
  marketBudget: number;
  quotedPrice: number;
  marginPct: number;
  durationTargetDays: number;
  acceptedDay: number | null;
  deadlineDay: number | null;
  completedDay: number | null;
  progress: number; // 0..100
  qualityScore: number; // 0..100
  phases: TaskPhase[];
  activePhaseIndex: number;
  materialsOnSite: MaterialStock;
  costSpent: number;
  invoicedAmount: number;
  paidAmount: number;
  milestoneInvoiced: boolean;
  finalInvoiced: boolean;
  penaltyPerLateDay: number;
  blockedReason: string | null;
  qualityAlert: boolean;
  extraWorkBonus: number;
}

export type InvoiceStatus = 'pending' | 'overdue' | 'paid';

export interface Invoice {
  id: string;
  siteId: string;
  siteName: string;
  clientName: string;
  label: string;
  amount: number;
  issuedDay: number;
  dueDay: number;
  paidDay: number | null;
  status: InvoiceStatus;
}

export type RandomEventType =
  | 'supplier_delay'
  | 'equipment_breakdown'
  | 'worker_absence'
  | 'extra_work'
  | 'late_payment'
  | 'material_shortage'
  | 'quality_issue';

export interface EventChoice {
  id: string;
  label: string;
  consequenceSummary: string;
  cashDelta: number;
  qualityDelta?: number;
  reputationDelta?: number;
  delayDays?: number;
  moraleDelta?: number;
  extraRevenue?: number;
  extraHours?: number;
  repairEquip?: boolean;
  rushMaterial?: boolean;
}

export interface RandomEvent {
  id: string;
  type: RandomEventType;
  day: number;
  title: string;
  description: string;
  affectedSiteId?: string;
  affectedEntityId?: string;
  choices: EventChoice[];
}

export interface DailyReport {
  day: number;
  revenueCollected: number;
  invoicesIssued: number;
  laborCost: number;
  materialCost: number;
  fixedOverhead: number;
  eventCosts: number;
  netCashFlow: number;
  closingCash: number;
  siteSnapshots: {
    siteId: string;
    name: string;
    progress: number;
    deltaProgress: number;
    blockedReason: string | null;
  }[];
  notes: string[];
}

export interface Objective {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  rewardCash: number;
  rewardReputation: number;
}

export interface LogEntry {
  id: string;
  day: number;
  hour: number;
  category: 'contract' | 'delivery' | 'finance' | 'event' | 'milestone' | 'company';
  message: string;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  subtitle: string;
  defaultSeed: string;
  startingCash: number;
  startingReputation: number;
  materialCostFactor: number;
  eventFrequency: number; // probability per workday
  difficultyLabel: string;
  description: string;
}

export interface EstimatePreview {
  estimatedLabor: number;
  estimatedMaterials: number;
  estimatedOverhead: number;
  estimatedTotalCost: number;
  quotedPrice: number;
  projectedProfit: number;
  marginPct: number;
  acceptanceProbability: number; // 0..1
  estimatedDays: number;
  riskLabel: 'Faible' | 'Modéré' | 'Élevé';
}

export interface AdvisorRecommendation {
  title: string;
  action: string;
  expectedImpact: string;
  confidence: 'Élevée' | 'Moyenne' | 'Incertaine';
  uncertaintyNote: string;
}

export interface AdvisorReport {
  source: 'local' | 'gemini';
  generatedAtDay: number;
  summary: string;
  cashRunwayDays: number;
  overallRisk: 'Maîtrisé' | 'Vigilance' | 'Critique';
  recommendations: AdvisorRecommendation[];
  assumptions: string[];
  uncertaintyDisclosure: string;
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'bankrupt';

export interface GameState {
  version: number;
  scenarioId: string;
  seed: string;
  rngState: number;
  phase: GamePhase;
  day: number;
  hour: number; // 8.0 to 17.0 during workday
  speed: 0 | 1 | 2 | 3; // 0 = paused time, 1 = 1x, 2 = 2x, 3 = 3x
  autoPauseDailySummary: boolean;

  companyName: string;
  warehouseLevel: number; // 1..3
  warehouseCapacity: number;
  cash: number;
  totalRevenue: number;
  totalExpenses: number;
  reputation: number; // 0..100
  dailyFixedOverhead: number; // rent, insurance, admin

  warehouseStock: MaterialStock;
  workers: Worker[];
  candidates: WorkerCandidate[];
  equipment: EquipmentItem[];
  vehicles: Vehicle[];
  suppliers: Supplier[];
  sites: ProjectSite[];
  invoices: Invoice[];
  objectives: Objective[];
  logs: LogEntry[];

  activeEvent: RandomEvent | null;
  pendingDailyReport: DailyReport | null;
  history: DailyReport[];

  // Daily accumulators
  todayRevenue: number;
  todayInvoicesIssued: number;
  todayMaterialCost: number;
  todayEventCost: number;
  todayStartProgress: Record<string, number>;
  todayNotes: string[];

  tutorialStep: number; // 0..5, -1 = completed/dismissed
  completedSitesCount: number;
}
