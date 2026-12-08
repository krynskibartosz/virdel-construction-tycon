import {
  buildRoadRoute,
  createInitialEquipment,
  createInitialObjectives,
  createInitialSites,
  createInitialSuppliers,
  createInitialVehicles,
  createInitialWorkers,
  createWorkerCandidates,
  emptyStock,
  EQUIPMENT_CATALOG,
  HQ_POS,
  MATERIAL_META,
  MATERIAL_TYPES,
  routeLength,
  sampleRoute,
  SCENARIOS,
  sumStock,
  VEHICLE_CATALOG,
} from './catalog';
import { hashSeed, nextInt, nextRandom } from './rng';
import {
  AdvisorRecommendation,
  AdvisorReport,
  DailyReport,
  EstimatePreview,
  GameState,
  Invoice,
  LogEntry,
  MaterialStock,
  MaterialType,
  ProjectSite,
  RandomEvent,
  SitePace,
  Supplier,
} from './types';

export const WORKDAY_START_HOUR = 8;
export const WORKDAY_END_HOUR = 17;
export const WORKDAY_HOURS = WORKDAY_END_HOUR - WORKDAY_START_HOUR; // 9h
export const BANKRUPTCY_LIMIT = -10000;
export const SAVE_STORAGE_KEY = 'virdel_construction_tycoon_save_v1';

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function createInitialState(scenarioId = 'namur-start', customSeed?: string): GameState {
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  const seed = (customSeed && customSeed.trim()) || scenario.defaultSeed;
  const rngState = hashSeed(`${scenario.id}:${seed}`);

  const sites = createInitialSites();
  const initialStartProgress: Record<string, number> = {};
  for (const s of sites) initialStartProgress[s.id] = s.progress;

  return {
    version: 1,
    scenarioId: scenario.id,
    seed,
    rngState,
    phase: 'title',
    day: 1,
    hour: WORKDAY_START_HOUR,
    speed: 1,
    autoPauseDailySummary: true,

    companyName: 'Virdel Rénovation SRL',
    warehouseLevel: 1,
    warehouseCapacity: 24,
    cash: scenario.startingCash,
    totalRevenue: 0,
    totalExpenses: 0,
    reputation: scenario.startingReputation,
    dailyFixedOverhead: 260,

    warehouseStock: {
      bricks: 3,
      timber: 2,
      concrete: 3,
      insulation: 2,
      roofing: 1,
      electrical: 1,
    },
    workers: createInitialWorkers(),
    candidates: createWorkerCandidates(),
    equipment: createInitialEquipment(),
    vehicles: createInitialVehicles(),
    suppliers: createInitialSuppliers(scenario.materialCostFactor),
    sites,
    invoices: [],
    objectives: createInitialObjectives(),
    logs: [
      {
        id: 'log-init-1',
        day: 1,
        hour: 8,
        category: 'company',
        message: `Démarrage de ${scenario.name} (graine ${seed}). 3 ouvriers et 1 camionnette prêts au dépôt.`,
      },
    ],

    activeEvent: null,
    pendingDailyReport: null,
    history: [],

    todayRevenue: 0,
    todayInvoicesIssued: 0,
    todayMaterialCost: 0,
    todayEventCost: 0,
    todayStartProgress: initialStartProgress,
    todayNotes: [],

    tutorialStep: 0,
    completedSitesCount: 0,
  };
}

function addLog(
  state: GameState,
  category: LogEntry['category'],
  message: string
): void {
  state.logs.unshift({
    id: `log-${state.day}-${Math.round(state.hour * 10)}-${state.logs.length}`,
    day: state.day,
    hour: state.hour,
    category,
    message,
  });
  if (state.logs.length > 60) {
    state.logs.length = 60;
  }
}

export function getMaterialUnitPrice(supplier: Supplier, mat: MaterialType): number {
  const base = MATERIAL_META[mat].basePrice;
  const mult = supplier.priceMultiplier[mat] ?? 1.0;
  const shortageFactor = supplier.shortageMaterial === mat ? 1.35 : 1.0;
  return Math.round(base * mult * shortageFactor);
}

export function getSiteTotalRequiredMaterials(site: ProjectSite): MaterialStock {
  const totals = emptyStock();
  for (const phase of site.phases) {
    for (const mat of MATERIAL_TYPES) {
      totals[mat] += phase.requiredMaterials[mat] || 0;
    }
  }
  return totals;
}

export function getSiteMissingMaterialsForPhase(site: ProjectSite, phaseIdx: number): MaterialStock {
  const missing = emptyStock();
  const phase = site.phases[phaseIdx];
  if (!phase) return missing;

  // Materials needed up to and including this phase
  const cumulativeNeed = emptyStock();
  for (let i = 0; i <= phaseIdx; i++) {
    for (const mat of MATERIAL_TYPES) {
      cumulativeNeed[mat] += site.phases[i].requiredMaterials[mat] || 0;
    }
  }
  for (const mat of MATERIAL_TYPES) {
    const deficit = cumulativeNeed[mat] - (site.materialsOnSite[mat] || 0);
    if (deficit > 0) missing[mat] = deficit;
  }
  return missing;
}

export function getSiteRemainingMaterials(site: ProjectSite): MaterialStock {
  const req = getSiteTotalRequiredMaterials(site);
  const rem = emptyStock();
  for (const mat of MATERIAL_TYPES) {
    rem[mat] = Math.max(0, req[mat] - (site.materialsOnSite[mat] || 0));
  }
  return rem;
}

export function calculateEstimatePreview(
  state: GameState,
  site: ProjectSite,
  marginPct: number,
  pace: SitePace
): EstimatePreview {
  const totalHours = site.phases.reduce((sum, p) => sum + p.requiredHours, 0);
  const avgDailyWage =
    state.workers.length > 0
      ? state.workers.reduce((s, w) => s + w.dailyWage, 0) / state.workers.length
      : 235;
  const hourlyLabor = avgDailyWage / WORKDAY_HOURS;
  const paceCostMult = pace === 'intensive' ? 1.14 : 1.0;
  const estimatedLabor = Math.round(totalHours * hourlyLabor * paceCostMult);

  const reqMats = getSiteTotalRequiredMaterials(site);
  let estimatedMaterials = 0;
  for (const mat of MATERIAL_TYPES) {
    // Best current supplier price
    const bestPrice = Math.min(...state.suppliers.map((sup) => getMaterialUnitPrice(sup, mat)));
    estimatedMaterials += reqMats[mat] * bestPrice;
  }

  const crewAssumed = Math.max(2, Math.min(3, state.workers.length));
  const paceSpeed = pace === 'intensive' ? 1.2 : 1.0;
  const estimatedDays = Math.max(
    3,
    Math.ceil(totalHours / (crewAssumed * WORKDAY_HOURS * 0.92 * paceSpeed))
  );
  const estimatedOverhead = Math.round(estimatedDays * (state.dailyFixedOverhead * 0.65));
  const estimatedTotalCost = estimatedLabor + estimatedMaterials + estimatedOverhead;

  const clampedMargin = Math.max(5, Math.min(45, Math.round(marginPct)));
  const quotedPrice = Math.round(estimatedTotalCost * (1 + clampedMargin / 100));
  const projectedProfit = quotedPrice - estimatedTotalCost;

  // Deterministic acceptance probability based on ratio to client market budget + reputation
  const priceRatio = quotedPrice / Math.max(1, site.marketBudget);
  const repBonus = (state.reputation - 50) * 0.0055; // +/- 0.27
  let prob = 0.92 - Math.max(0, priceRatio - 0.92) * 2.15 + repBonus;
  if (priceRatio <= 0.95) prob = Math.min(0.98, prob + 0.06);
  prob = Math.max(0.08, Math.min(0.98, Number(prob.toFixed(2))));

  const riskLabel: EstimatePreview['riskLabel'] =
    clampedMargin < 14 || estimatedDays > site.durationTargetDays
      ? 'Élevé'
      : clampedMargin < 20
        ? 'Modéré'
        : 'Faible';

  return {
    estimatedLabor,
    estimatedMaterials,
    estimatedOverhead,
    estimatedTotalCost,
    quotedPrice,
    projectedProfit,
    marginPct: clampedMargin,
    acceptanceProbability: prob,
    estimatedDays,
    riskLabel,
  };
}

export function submitEstimate(
  prevState: GameState,
  siteId: string,
  marginPct: number,
  pace: SitePace
): { state: GameState; accepted: boolean; message: string } {
  const state = cloneState(prevState);
  const site = state.sites.find((s) => s.id === siteId);
  if (!site || site.status !== 'available') {
    return { state: prevState, accepted: false, message: 'Ce chantier n’est plus disponible.' };
  }

  const preview = calculateEstimatePreview(state, site, marginPct, pace);
  const roll = nextRandom(state.rngState);
  state.rngState = roll.nextState;

  if (roll.value <= preview.acceptanceProbability) {
    site.status = 'active';
    site.pace = pace;
    site.marginPct = preview.marginPct;
    site.quotedPrice = preview.quotedPrice;
    site.acceptedDay = state.day;
    site.deadlineDay = state.day + site.durationTargetDays + (pace === 'standard' ? 1 : 0);
    site.blockedReason = 'Aucun ouvrier affecté';
    addLog(
      state,
      'contract',
      `Devis accepté pour ${site.name} (${site.quotedPrice.toLocaleString('fr-BE')} €, marge cible ${site.marginPct} %).`
    );
    state.todayNotes.push(`Contrat signé : ${site.name} (${site.quotedPrice.toLocaleString('fr-BE')} €).`);

    if (state.tutorialStep === 0) state.tutorialStep = 1;
    evaluateObjectives(state);
    return {
      state,
      accepted: true,
      message: `Marché remporté ! ${site.clientName} valide votre devis de ${site.quotedPrice.toLocaleString('fr-BE')} €.`,
    };
  } else {
    state.reputation = Math.max(10, state.reputation - 1);
    addLog(
      state,
      'contract',
      `Devis refusé pour ${site.name} (${preview.quotedPrice.toLocaleString('fr-BE')} € jugé trop élevé). Vous pouvez ajuster votre marge.`
    );
    return {
      state,
      accepted: false,
      message: `${site.clientName} trouve votre offre de ${preview.quotedPrice.toLocaleString('fr-BE')} € trop élevée. Réduisez la marge et resoumettez.`,
    };
  }
}

export function assignWorkerToSite(
  prevState: GameState,
  workerId: string,
  siteId: string | null
): GameState {
  const state = cloneState(prevState);
  const worker = state.workers.find((w) => w.id === workerId);
  if (!worker) return prevState;

  if (siteId !== null) {
    const site = state.sites.find((s) => s.id === siteId && s.status === 'active');
    if (!site) return prevState;
  }

  worker.assignedSiteId = siteId;
  if (worker.status !== 'absent') {
    worker.status = siteId ? 'working' : 'idle';
  }

  refreshSiteBlockedReasons(state);
  if (siteId && state.tutorialStep === 1) {
    state.tutorialStep = 2;
  }
  return state;
}

export function assignEquipmentToSite(
  prevState: GameState,
  equipId: string,
  siteId: string | null
): GameState {
  const state = cloneState(prevState);
  const eq = state.equipment.find((e) => e.id === equipId);
  if (!eq) return prevState;
  if (siteId !== null) {
    const site = state.sites.find((s) => s.id === siteId && s.status === 'active');
    if (!site) return prevState;
  }
  eq.assignedSiteId = siteId;
  return state;
}

export function setSitePace(prevState: GameState, siteId: string, pace: SitePace): GameState {
  const state = cloneState(prevState);
  const site = state.sites.find((s) => s.id === siteId && s.status === 'active');
  if (!site) return prevState;
  site.pace = pace;
  addLog(
    state,
    'contract',
    `Cadence de ${site.name} réglée sur ${pace === 'intensive' ? 'Intensive (+20 % vitesse, +14 % coût)' : 'Standard'}.`
  );
  return state;
}

export function prioritizePhase(prevState: GameState, siteId: string, phaseIndex: number): GameState {
  const state = cloneState(prevState);
  const site = state.sites.find((s) => s.id === siteId && s.status === 'active');
  if (!site || !site.phases[phaseIndex]) return prevState;
  site.phases[phaseIndex].priority = site.phases[phaseIndex].priority === 2 ? 1 : 2;
  return state;
}

export function orderMaterials(
  prevState: GameState,
  supplierId: string,
  targetId: string, // active site id or 'warehouse'
  order: MaterialStock,
  vehicleId: string
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const supplier = state.suppliers.find((s) => s.id === supplierId);
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);

  if (!supplier) return { state: prevState, ok: false, message: 'Fournisseur introuvable.' };
  if (!vehicle || vehicle.status !== 'parked') {
    return { state: prevState, ok: false, message: 'Ce véhicule est actuellement en tournée.' };
  }

  const totalUnits = sumStock(order);
  if (totalUnits <= 0) {
    return { state: prevState, ok: false, message: 'Sélectionnez au moins un matériau.' };
  }
  if (totalUnits > vehicle.capacity) {
    return {
      state: prevState,
      ok: false,
      message: `Capacité dépassée (${totalUnits}/${vehicle.capacity} unités pour ${vehicle.name}).`,
    };
  }

  if (targetId === 'warehouse') {
    const currentWarehouseTotal = sumStock(state.warehouseStock);
    if (currentWarehouseTotal + totalUnits > state.warehouseCapacity) {
      return {
        state: prevState,
        ok: false,
        message: `Espace insuffisant au dépôt (${currentWarehouseTotal + totalUnits}/${state.warehouseCapacity}).`,
      };
    }
  } else {
    const site = state.sites.find((s) => s.id === targetId && s.status === 'active');
    if (!site) return { state: prevState, ok: false, message: 'Chantier cible inactif.' };
  }

  let totalCost = 0;
  for (const mat of MATERIAL_TYPES) {
    const qty = order[mat] || 0;
    if (qty > 0) {
      totalCost += qty * getMaterialUnitPrice(supplier, mat);
    }
  }

  if (state.cash - totalCost < BANKRUPTCY_LIMIT + 500) {
    return {
      state: prevState,
      ok: false,
      message: `Trésorerie insuffisante pour régler cette commande (${totalCost.toLocaleString('fr-BE')} €).`,
    };
  }

  state.cash -= totalCost;
  state.totalExpenses += totalCost;
  state.todayMaterialCost += totalCost;

  if (targetId !== 'warehouse') {
    const site = state.sites.find((s) => s.id === targetId);
    if (site) site.costSpent += totalCost;
  }

  vehicle.status = 'to_supplier';
  vehicle.cargo = { ...order };
  vehicle.targetSupplierId = supplier.id;
  vehicle.targetSiteId = targetId;
  vehicle.route = buildRoadRoute(vehicle.currentPos, supplier.worldPos);
  vehicle.routeProgress = 0;
  vehicle.delayedHours = supplier.delayDaysRemaining > 0 ? supplier.delayDaysRemaining * 3.5 : 0;
  const targetName =
    targetId === 'warehouse'
      ? 'Dépôt Virdel'
      : state.sites.find((s) => s.id === targetId)?.name || 'Chantier';
  vehicle.tripLabel = `En route vers ${supplier.name} → ${targetName}`;

  addLog(
    state,
    'delivery',
    `Commande de ${totalUnits} unités chez ${supplier.name} (${totalCost.toLocaleString('fr-BE')} €) via ${vehicle.name} → ${targetName}.`
  );

  if (state.tutorialStep === 2) state.tutorialStep = 3;
  evaluateObjectives(state);

  return {
    state,
    ok: true,
    message: `${vehicle.name} part charger ${totalUnits} unités chez ${supplier.name} (${totalCost.toLocaleString('fr-BE')} €).`,
  };
}

export function dispatchWarehouseTransfer(
  prevState: GameState,
  targetSiteId: string,
  transfer: MaterialStock,
  vehicleId: string
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const site = state.sites.find((s) => s.id === targetSiteId && s.status === 'active');
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);

  if (!site) return { state: prevState, ok: false, message: 'Chantier cible introuvable.' };
  if (!vehicle || vehicle.status !== 'parked') {
    return { state: prevState, ok: false, message: 'Véhicule indisponible.' };
  }

  const totalUnits = sumStock(transfer);
  if (totalUnits <= 0) {
    return { state: prevState, ok: false, message: 'Aucun matériau sélectionné.' };
  }
  if (totalUnits > vehicle.capacity) {
    return {
      state: prevState,
      ok: false,
      message: `Capacité du véhicule dépassée (${totalUnits}/${vehicle.capacity}).`,
    };
  }

  for (const mat of MATERIAL_TYPES) {
    if ((transfer[mat] || 0) > (state.warehouseStock[mat] || 0)) {
      return {
        state: prevState,
        ok: false,
        message: `Stock dépôt insuffisant en ${MATERIAL_META[mat].short}.`,
      };
    }
  }

  for (const mat of MATERIAL_TYPES) {
    state.warehouseStock[mat] -= transfer[mat] || 0;
  }

  vehicle.status = 'to_site';
  vehicle.cargo = { ...transfer };
  vehicle.targetSupplierId = null;
  vehicle.targetSiteId = site.id;
  vehicle.route = buildRoadRoute(vehicle.currentPos, site.worldPos);
  vehicle.routeProgress = 0;
  vehicle.delayedHours = 0;
  vehicle.tripLabel = `Livraison dépôt → ${site.name}`;

  addLog(
    state,
    'delivery',
    `${vehicle.name} transfère ${totalUnits} unités du dépôt vers ${site.name}.`
  );

  if (state.tutorialStep === 2) state.tutorialStep = 3;
  evaluateObjectives(state);

  return {
    state,
    ok: true,
    message: `Transfert lancé : ${totalUnits} unités en route vers ${site.name}.`,
  };
}

export function issueInvoice(
  prevState: GameState,
  siteId: string,
  kind: 'milestone' | 'final'
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const site = state.sites.find((s) => s.id === siteId);
  if (!site) return { state: prevState, ok: false, message: 'Chantier introuvable.' };

  const totalContractValue = site.quotedPrice + site.extraWorkBonus;

  if (kind === 'milestone') {
    if (site.milestoneInvoiced || site.progress < 50) {
      return {
        state: prevState,
        ok: false,
        message: 'L’acompte d’avancement est facturable dès 50 % des travaux.',
      };
    }
    const amount = Math.round(totalContractValue * 0.4);
    site.milestoneInvoiced = true;
    site.invoicedAmount += amount;
    const inv: Invoice = {
      id: `FAC-${state.day}-${state.invoices.length + 1}`,
      siteId: site.id,
      siteName: site.name,
      clientName: site.clientName,
      label: 'Acompte 50 %',
      amount,
      issuedDay: state.day,
      dueDay: state.day + 2,
      paidDay: null,
      status: 'pending',
    };
    state.invoices.unshift(inv);
    state.todayInvoicesIssued += amount;
    addLog(
      state,
      'finance',
      `Facture d'acompte émise pour ${site.name} : ${amount.toLocaleString('fr-BE')} € (échéance J+${inv.dueDay}).`
    );
    return { state, ok: true, message: `Acompte de ${amount.toLocaleString('fr-BE')} € facturé.` };
  }

  // Final invoice
  if (site.finalInvoiced || site.status !== 'completed') {
    return {
      state: prevState,
      ok: false,
      message: 'La facture de solde s’émet une fois le chantier terminé à 100 %.',
    };
  }

  let lateDays = 0;
  if (site.deadlineDay !== null && site.completedDay !== null && site.completedDay > site.deadlineDay) {
    lateDays = site.completedDay - site.deadlineDay;
  }
  const latePenalty = lateDays * site.penaltyPerLateDay;
  const qualityBonus = site.qualityScore >= 90 ? Math.round(totalContractValue * 0.04) : 0;
  const remaining = Math.max(0, totalContractValue - site.invoicedAmount - latePenalty + qualityBonus);

  site.finalInvoiced = true;
  site.invoicedAmount += remaining;

  const inv: Invoice = {
    id: `FAC-${state.day}-${state.invoices.length + 1}`,
    siteId: site.id,
    siteName: site.name,
    clientName: site.clientName,
    label: latePenalty > 0 ? `Solde (-${latePenalty} € pénalité)` : 'Solde final',
    amount: remaining,
    issuedDay: state.day,
    dueDay: state.day + 3,
    paidDay: null,
    status: 'pending',
  };
  state.invoices.unshift(inv);
  state.todayInvoicesIssued += remaining;

  addLog(
    state,
    'finance',
    `Facture finale émise pour ${site.name} : ${remaining.toLocaleString('fr-BE')} €${
      qualityBonus > 0 ? ` (bonus qualité +${qualityBonus} €)` : ''
    }${latePenalty > 0 ? ` (pénalité retard -${latePenalty} €)` : ''}.`
  );

  evaluateObjectives(state);
  return { state, ok: true, message: `Solde de ${remaining.toLocaleString('fr-BE')} € facturé.` };
}

export function hireWorker(
  prevState: GameState,
  candidateId: string
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const idx = state.candidates.findIndex((c) => c.id === candidateId);
  if (idx === -1) return { state: prevState, ok: false, message: 'Candidat introuvable.' };

  const cand = state.candidates[idx];
  if (state.cash < cand.hiringFee) {
    return {
      state: prevState,
      ok: false,
      message: `Trésorerie insuffisante (${cand.hiringFee.toLocaleString('fr-BE')} € requis).`,
    };
  }

  state.cash -= cand.hiringFee;
  state.totalExpenses += cand.hiringFee;
  state.candidates.splice(idx, 1);
  state.workers.push({
    id: `w-${cand.id}`,
    name: cand.name,
    specialty: cand.specialty,
    skill: cand.skill,
    dailyWage: cand.dailyWage,
    morale: 88,
    assignedSiteId: null,
    status: 'idle',
    absenceDaysLeft: 0,
  });

  addLog(
    state,
    'company',
    `${cand.name} rejoint l'équipe (${cand.dailyWage} €/jour, frais ${cand.hiringFee} €).`
  );
  evaluateObjectives(state);
  return { state, ok: true, message: `${cand.name} a été recruté(e) !` };
}

export function buyEquipment(
  prevState: GameState,
  catalogIndex: number
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const template = EQUIPMENT_CATALOG[catalogIndex];
  if (!template) return { state: prevState, ok: false, message: 'Équipement introuvable.' };

  if (state.cash < template.purchaseCost) {
    return {
      state: prevState,
      ok: false,
      message: `Trésorerie insuffisante (${template.purchaseCost.toLocaleString('fr-BE')} € requis).`,
    };
  }

  state.cash -= template.purchaseCost;
  state.totalExpenses += template.purchaseCost;
  state.equipment.push({
    ...template,
    id: `eq-${template.type}-${state.equipment.length + 1}`,
    condition: 100,
    broken: false,
    assignedSiteId: null,
  });

  addLog(
    state,
    'company',
    `Achat équipement : ${template.name} (${template.purchaseCost.toLocaleString('fr-BE')} €).`
  );
  evaluateObjectives(state);
  return { state, ok: true, message: `${template.name} ajouté à votre parc matériel.` };
}

export function repairEquipment(
  prevState: GameState,
  equipId: string
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const eq = state.equipment.find((e) => e.id === equipId);
  if (!eq) return { state: prevState, ok: false, message: 'Matériel introuvable.' };

  const cost = Math.max(220, Math.round(eq.purchaseCost * 0.14));
  if (state.cash - cost < BANKRUPTCY_LIMIT) {
    return { state: prevState, ok: false, message: 'Fonds insuffisants pour la réparation.' };
  }

  state.cash -= cost;
  state.totalExpenses += cost;
  state.todayEventCost += cost;
  eq.broken = false;
  eq.condition = 96;

  addLog(state, 'company', `${eq.name} réparé et remis en service (${cost} €).`);
  return { state, ok: true, message: `${eq.name} est de nouveau opérationnel (${cost} €).` };
}

export function buyVehicle(
  prevState: GameState,
  vehicleCatalogId: string
): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  const template = VEHICLE_CATALOG.find((v) => v.id === vehicleCatalogId);
  if (!template) return { state: prevState, ok: false, message: 'Véhicule introuvable.' };
  if (state.vehicles.some((v) => v.id === template.id)) {
    return { state: prevState, ok: false, message: 'Ce véhicule fait déjà partie de la flotte.' };
  }
  if (state.cash < template.purchaseCost) {
    return {
      state: prevState,
      ok: false,
      message: `Trésorerie insuffisante (${template.purchaseCost.toLocaleString('fr-BE')} € requis).`,
    };
  }

  state.cash -= template.purchaseCost;
  state.totalExpenses += template.purchaseCost;
  const slotOffset = state.vehicles.length * 2.6;
  state.vehicles.push({
    id: template.id,
    name: template.name,
    type: template.type,
    capacity: template.capacity,
    speed: template.speed,
    dailyUpkeep: template.dailyUpkeep,
    status: 'parked',
    cargo: emptyStock(),
    targetSupplierId: null,
    targetSiteId: null,
    route: [],
    routeProgress: 0,
    currentPos: { x: HQ_POS.x + 3.5 + slotOffset, z: HQ_POS.z + 2.5 },
    tripLabel: 'Stationné au dépôt',
    delayedHours: 0,
  });

  addLog(
    state,
    'company',
    `Flotte agrandie : ${template.name} acquis pour ${template.purchaseCost.toLocaleString('fr-BE')} €.`
  );
  evaluateObjectives(state);
  return { state, ok: true, message: `${template.name} est arrivé au dépôt !` };
}

export function upgradeWarehouse(prevState: GameState): { state: GameState; ok: boolean; message: string } {
  const state = cloneState(prevState);
  if (state.warehouseLevel >= 3) {
    return { state: prevState, ok: false, message: 'Le dépôt est déjà au niveau maximal.' };
  }
  const upgradeCost = state.warehouseLevel === 1 ? 6500 : 12000;
  if (state.cash < upgradeCost) {
    return {
      state: prevState,
      ok: false,
      message: `Trésorerie insuffisante (${upgradeCost.toLocaleString('fr-BE')} € requis).`,
    };
  }

  state.cash -= upgradeCost;
  state.totalExpenses += upgradeCost;
  state.warehouseLevel += 1;
  state.warehouseCapacity += 22;
  state.dailyFixedOverhead += 55;

  addLog(
    state,
    'company',
    `Dépôt Virdel agrandi au niveau ${state.warehouseLevel} (capacité ${state.warehouseCapacity} unités).`
  );
  evaluateObjectives(state);
  return {
    state,
    ok: true,
    message: `Dépôt agrandi au niveau ${state.warehouseLevel} ! Capacité portée à ${state.warehouseCapacity} unités.`,
  };
}

export function resolveRandomEvent(prevState: GameState, choiceId: string): GameState {
  const state = cloneState(prevState);
  const ev = state.activeEvent;
  if (!ev) return prevState;

  const choice = ev.choices.find((c) => c.id === choiceId) || ev.choices[0];
  if (!choice) return prevState;

  if (choice.cashDelta !== 0) {
    state.cash += choice.cashDelta;
    if (choice.cashDelta < 0) {
      state.totalExpenses += Math.abs(choice.cashDelta);
      state.todayEventCost += Math.abs(choice.cashDelta);
    } else {
      state.totalRevenue += choice.cashDelta;
      state.todayRevenue += choice.cashDelta;
    }
  }

  if (choice.reputationDelta) {
    state.reputation = Math.max(0, Math.min(100, state.reputation + choice.reputationDelta));
  }

  if (choice.moraleDelta) {
    for (const w of state.workers) {
      w.morale = Math.max(25, Math.min(100, w.morale + choice.moraleDelta));
    }
  }

  const site = ev.affectedSiteId ? state.sites.find((s) => s.id === ev.affectedSiteId) : undefined;
  if (site) {
    if (choice.qualityDelta) {
      site.qualityScore = Math.max(30, Math.min(100, site.qualityScore + choice.qualityDelta));
      site.qualityAlert = site.qualityScore < 65;
    }
    if (choice.extraRevenue) {
      site.extraWorkBonus += choice.extraRevenue;
    }
    if (choice.extraHours) {
      const p = site.phases[site.activePhaseIndex] || site.phases[site.phases.length - 1];
      if (p) p.requiredHours += choice.extraHours;
    }
    if (choice.delayDays && site.deadlineDay !== null) {
      site.deadlineDay += choice.delayDays;
    }
  }

  if (ev.type === 'supplier_delay' && ev.affectedEntityId) {
    const sup = state.suppliers.find((s) => s.id === ev.affectedEntityId);
    if (sup && choice.rushMaterial) {
      sup.delayDaysRemaining = 0;
    } else if (sup) {
      sup.delayDaysRemaining = Math.max(sup.delayDaysRemaining, 2);
    }
  }

  if (ev.type === 'equipment_breakdown' && ev.affectedEntityId) {
    const eq = state.equipment.find((e) => e.id === ev.affectedEntityId);
    if (eq) {
      if (choice.repairEquip) {
        eq.broken = false;
        eq.condition = 92;
      } else {
        eq.broken = true;
        eq.condition = 25;
      }
    }
  }

  if (ev.type === 'worker_absence' && ev.affectedEntityId) {
    const w = state.workers.find((worker) => worker.id === ev.affectedEntityId);
    if (w) {
      if (choice.cashDelta < 0) {
        // Temporary agency replacement covers work -> worker stays active proxy
        w.absenceDaysLeft = 0;
        w.status = w.assignedSiteId ? 'working' : 'idle';
      } else {
        w.status = 'absent';
        w.absenceDaysLeft = 2;
      }
    }
  }

  if (ev.type === 'late_payment' && ev.affectedEntityId) {
    const inv = state.invoices.find((i) => i.id === ev.affectedEntityId);
    if (inv) {
      if (choice.cashDelta < 0) {
        // Factoring / fast collection fee -> settles tomorrow
        inv.dueDay = state.day + 1;
      } else {
        inv.dueDay += 3;
        inv.status = 'overdue';
      }
    }
  }

  if (ev.type === 'material_shortage' && ev.affectedEntityId) {
    const sup = state.suppliers.find((s) => s.id === ev.affectedEntityId);
    if (sup) {
      if (choice.rushMaterial) {
        sup.shortageMaterial = null;
        sup.shortageDaysRemaining = 0;
      } else {
        sup.shortageDaysRemaining = 3;
      }
    }
  }

  addLog(state, 'event', `Décision prise (${ev.title}) : ${choice.label}.`);
  state.todayNotes.push(`${ev.title} — ${choice.label}`);
  state.activeEvent = null;

  refreshSiteBlockedReasons(state);
  checkEndConditions(state);
  return state;
}

export function refreshSiteBlockedReasons(state: GameState): void {
  for (const site of state.sites) {
    if (site.status !== 'active') {
      site.blockedReason = null;
      continue;
    }
    const activeWorkers = state.workers.filter(
      (w) => w.assignedSiteId === site.id && w.status !== 'absent'
    );
    if (activeWorkers.length === 0) {
      site.blockedReason = 'Aucun ouvrier actif affecté';
      continue;
    }
    const missing = getSiteMissingMaterialsForPhase(site, site.activePhaseIndex);
    const missingList = MATERIAL_TYPES.filter((m) => missing[m] > 0).map(
      (m) => `${missing[m]} ${MATERIAL_META[m].short}`
    );
    if (missingList.length > 0) {
      site.blockedReason = `Matériaux manquants : ${missingList.join(', ')}`;
      continue;
    }
    site.blockedReason = null;
  }
}

function advanceVehicles(state: GameState, simHoursDelta: number): void {
  for (const veh of state.vehicles) {
    if (veh.status === 'parked') continue;

    if (veh.delayedHours > 0) {
      veh.delayedHours = Math.max(0, veh.delayedHours - simHoursDelta);
      continue;
    }

    const len = routeLength(veh.route);
    const step = (veh.speed * simHoursDelta) / len;
    veh.routeProgress = Math.min(1, veh.routeProgress + step);
    const sampled = sampleRoute(veh.route, veh.routeProgress);
    veh.currentPos = sampled.pos;

    if (veh.routeProgress >= 1) {
      if (veh.status === 'to_supplier') {
        // Loaded at supplier -> drive to target site or warehouse
        const targetPoint =
          veh.targetSiteId === 'warehouse'
            ? { x: HQ_POS.x + 3.5, z: HQ_POS.z + 2.5 }
            : state.sites.find((s) => s.id === veh.targetSiteId)?.worldPos || HQ_POS;
        veh.status = 'to_site';
        veh.route = buildRoadRoute(veh.currentPos, targetPoint);
        veh.routeProgress = 0;
        const targetName =
          veh.targetSiteId === 'warehouse'
            ? 'Dépôt Virdel'
            : state.sites.find((s) => s.id === veh.targetSiteId)?.name || 'Chantier';
        veh.tripLabel = `Livraison en cours → ${targetName}`;
      } else if (veh.status === 'to_site') {
        // Unload cargo
        if (veh.targetSiteId === 'warehouse') {
          for (const mat of MATERIAL_TYPES) {
            state.warehouseStock[mat] += veh.cargo[mat] || 0;
          }
          addLog(state, 'delivery', `${veh.name} a déchargé ${sumStock(veh.cargo)} unités au dépôt.`);
        } else {
          const site = state.sites.find((s) => s.id === veh.targetSiteId);
          if (site) {
            for (const mat of MATERIAL_TYPES) {
              site.materialsOnSite[mat] += veh.cargo[mat] || 0;
            }
            addLog(
              state,
              'delivery',
              `${veh.name} a livré ${sumStock(veh.cargo)} unités sur ${site.name}.`
            );
          }
        }
        veh.cargo = emptyStock();
        const parkIdx = state.vehicles.findIndex((v) => v.id === veh.id);
        const parkSpot = { x: HQ_POS.x + 3.5 + parkIdx * 2.6, z: HQ_POS.z + 2.5 };
        if (Math.hypot(veh.currentPos.x - parkSpot.x, veh.currentPos.z - parkSpot.z) < 1.5) {
          veh.status = 'parked';
          veh.route = [];
          veh.routeProgress = 0;
          veh.currentPos = parkSpot;
          veh.tripLabel = 'Stationné au dépôt';
        } else {
          veh.status = 'returning';
          veh.route = buildRoadRoute(veh.currentPos, parkSpot);
          veh.routeProgress = 0;
          veh.tripLabel = 'Retour au dépôt';
        }
      } else if (veh.status === 'returning') {
        veh.status = 'parked';
        veh.route = [];
        veh.routeProgress = 0;
        veh.targetSiteId = null;
        veh.targetSupplierId = null;
        veh.tripLabel = 'Stationné au dépôt';
      }
    }
  }
}

function advanceSites(state: GameState, simHoursDelta: number): void {
  for (const site of state.sites) {
    if (site.status !== 'active') continue;

    // Ensure activePhaseIndex points to first incomplete phase
    let phaseIdx = site.phases.findIndex((p) => p.completedHours < p.requiredHours);
    if (phaseIdx === -1) phaseIdx = site.phases.length - 1;
    site.activePhaseIndex = phaseIdx;

    const currentPhase = site.phases[phaseIdx];
    const missing = getSiteMissingMaterialsForPhase(site, phaseIdx);
    const hasAllMaterials = MATERIAL_TYPES.every((m) => missing[m] === 0);

    const activeWorkers = state.workers.filter(
      (w) => w.assignedSiteId === site.id && w.status !== 'absent'
    );

    if (activeWorkers.length === 0) {
      site.blockedReason = 'Aucun ouvrier actif affecté';
      continue;
    }

    if (!hasAllMaterials) {
      const missingText = MATERIAL_TYPES.filter((m) => missing[m] > 0)
        .map((m) => `${missing[m]} ${MATERIAL_META[m].short}`)
        .join(', ');
      site.blockedReason = `Matériaux manquants : ${missingText}`;
      continue;
    }

    site.blockedReason = null;

    // Calculate effective work-hours delivered during this tick
    const assignedEquip = state.equipment.filter((e) => e.assignedSiteId === site.id && !e.broken);
    const equipMult = 1 + assignedEquip.reduce((acc, e) => acc + e.efficiencyBonus, 0);
    const paceMult = site.pace === 'intensive' ? 1.2 : 1.0;
    const priorityMult = currentPhase.priority === 2 ? 1.08 : 1.0;

    let workerOutputPerHour = 0;
    let avgSkill = 0;
    for (const w of activeWorkers) {
      const specialtyMult = w.specialty === currentPhase.specialty ? 1.24 : w.specialty === 'general' ? 1.05 : 0.92;
      const skillMult = 0.85 + w.skill * 0.16;
      const moraleMult = 0.72 + (w.morale / 100) * 0.34;
      workerOutputPerHour += specialtyMult * skillMult * moraleMult;
      avgSkill += w.skill;
    }
    avgSkill /= activeWorkers.length;

    const workDelta = workerOutputPerHour * equipMult * paceMult * priorityMult * simHoursDelta;
    currentPhase.completedHours = Math.min(
      currentPhase.requiredHours,
      currentPhase.completedHours + workDelta
    );

    // Quality drifts gently toward target based on skill, equipment, and pace
    const equipQuality = assignedEquip.reduce((acc, e) => acc + e.qualityBonus, 0);
    const targetQuality = Math.min(
      98,
      72 + avgSkill * 6 + equipQuality - (site.pace === 'intensive' ? 7 : 0)
    );
    site.qualityScore = Math.max(
      35,
      Math.min(100, site.qualityScore + (targetQuality - site.qualityScore) * 0.035 * simHoursDelta)
    );
    site.qualityAlert = site.qualityScore < 65;

    // Gentle wear on equipment
    for (const eq of assignedEquip) {
      eq.condition = Math.max(15, eq.condition - 0.35 * simHoursDelta);
    }

    // Recompute site progress
    const totalReq = site.phases.reduce((s, p) => s + p.requiredHours, 0);
    const totalDone = site.phases.reduce((s, p) => s + p.completedHours, 0);
    site.progress = Math.min(100, Math.round((totalDone / Math.max(1, totalReq)) * 100));

    // Check completion
    if (totalDone >= totalReq - 0.01) {
      site.progress = 100;
      site.status = 'completed';
      site.completedDay = state.day;
      site.blockedReason = null;
      state.completedSitesCount += 1;

      const onTime = site.deadlineDay === null || state.day <= site.deadlineDay;
      const repGain = (onTime ? 6 : -2) + (site.qualityScore >= 85 ? 4 : site.qualityScore < 68 ? -4 : 1);
      state.reputation = Math.max(5, Math.min(100, state.reputation + repGain));

      // Free workers & equipment back to idle
      for (const w of state.workers) {
        if (w.assignedSiteId === site.id) {
          w.assignedSiteId = null;
          if (w.status !== 'absent') w.status = 'idle';
        }
      }
      for (const eq of state.equipment) {
        if (eq.assignedSiteId === site.id) eq.assignedSiteId = null;
      }

      addLog(
        state,
        'milestone',
        `Chantier terminé : ${site.name} (Qualité ${Math.round(site.qualityScore)}/100${
          onTime ? ', livré dans les temps' : ', livré en retard'
        }). Pensez à émettre la facture finale !`
      );
      state.todayNotes.push(`Chantier livré : ${site.name} (${Math.round(site.qualityScore)}/100).`);
      if (state.tutorialStep === 3) state.tutorialStep = 4;
    }
  }
}

function maybeTriggerRandomEvent(state: GameState): void {
  if (state.activeEvent) return;
  if (state.day < 2) return; // Keep day 1 calm for onboarding

  const scenario = SCENARIOS.find((s) => s.id === state.scenarioId) || SCENARIOS[0];
  const roll = nextRandom(state.rngState);
  state.rngState = roll.nextState;
  if (roll.value > scenario.eventFrequency) return;

  const activeSites = state.sites.filter((s) => s.status === 'active');
  const pool: RandomEvent['type'][] = ['supplier_delay', 'material_shortage'];

  if (state.equipment.some((e) => !e.broken)) pool.push('equipment_breakdown');
  if (state.workers.some((w) => w.status !== 'absent')) pool.push('worker_absence');
  if (activeSites.length > 0) {
    pool.push('extra_work', 'quality_issue');
  }
  if (state.invoices.some((i) => i.status === 'pending')) {
    pool.push('late_payment');
  }

  const pick = nextInt(state.rngState, 0, pool.length - 1);
  state.rngState = pick.nextState;
  const type = pool[pick.value];

  const eventId = `ev-d${state.day}-${type}`;

  if (type === 'supplier_delay') {
    const supPick = nextInt(state.rngState, 0, state.suppliers.length - 1);
    state.rngState = supPick.nextState;
    const sup = state.suppliers[supPick.value];
    state.activeEvent = {
      id: eventId,
      type,
      day: state.day,
      title: `Retard logistique chez ${sup.name}`,
      description: `Un blocage sur l'E411 perturbe les expéditions de ${sup.name}. Vos prochaines commandes subiront 2 jours de délai sans transport express.`,
      affectedEntityId: sup.id,
      choices: [
        {
          id: 'express',
          label: 'Affréter un coursier express (-650 €)',
          consequenceSummary: 'Annule le retard immédiatement pour 650 €.',
          cashDelta: -650,
          rushMaterial: true,
        },
        {
          id: 'accept-delay',
          label: 'Accepter le délai de 2 jours (0 €)',
          consequenceSummary: 'Économise la trésorerie mais ralentit les livraisons chez ce fournisseur.',
          cashDelta: 0,
          delayDays: 2,
        },
      ],
    };
  } else if (type === 'equipment_breakdown') {
    const workingEquip = state.equipment.filter((e) => !e.broken);
    const eqPick = nextInt(state.rngState, 0, workingEquip.length - 1);
    state.rngState = eqPick.nextState;
    const eq = workingEquip[eqPick.value];
    const repairCost = Math.max(380, Math.round(eq.purchaseCost * 0.16));
    state.activeEvent = {
      id: eventId,
      type,
      day: state.day,
      title: `Panne mécanique : ${eq.name}`,
      description: `${eq.name} nécessite une intervention technique urgente. Sans réparation, il n’apportera plus son bonus de productivité.`,
      affectedEntityId: eq.id,
      choices: [
        {
          id: 'repair-now',
          label: `Réparation sur place (-${repairCost} €)`,
          consequenceSummary: 'Remet l’équipement en service immédiatement à 92 %.',
          cashDelta: -repairCost,
          repairEquip: true,
        },
        {
          id: 'defer',
          label: 'Mettre hors service temporairement (0 €)',
          consequenceSummary: 'L’équipement reste en panne jusqu’à réparation manuelle dans Entreprise.',
          cashDelta: 0,
          repairEquip: false,
        },
      ],
    };
  } else if (type === 'worker_absence') {
    const present = state.workers.filter((w) => w.status !== 'absent');
    const wPick = nextInt(state.rngState, 0, present.length - 1);
    state.rngState = wPick.nextState;
    const worker = present[wPick.value];
    state.activeEvent = {
      id: eventId,
      type,
      day: state.day,
      title: `Absence imprévue : ${worker.name}`,
      description: `${worker.name} est indisponible pour raison médicale pendant 2 jours. Vous pouvez recruter un intérimaire ou réorganiser le planning.`,
      affectedEntityId: worker.id,
      choices: [
        {
          id: 'interim',
          label: 'Faire appel à un intérimaire (-540 €)',
          consequenceSummary: 'Maintient la cadence du chantier sans interruption.',
          cashDelta: -540,
          moraleDelta: 2,
        },
        {
          id: 'absorb',
          label: 'Réorganiser en interne (0 €)',
          consequenceSummary: `${worker.name} reste absent(e) 2 jours ; le chantier ralentit.`,
          cashDelta: 0,
          moraleDelta: -2,
        },
      ],
    };
  } else if (type === 'extra_work' && activeSites.length > 0) {
    const sPick = nextInt(state.rngState, 0, activeSites.length - 1);
    state.rngState = sPick.nextState;
    const site = activeSites[sPick.value];
    state.activeEvent = {
      id: eventId,
      type,
      day: state.day,
      title: `Travaux supplémentaires sur ${site.name}`,
      description: `L’ouverture d’une paroi révèle une poutre humide à renforcer. ${site.clientName} accepte un avenant de +2 600 € si vous traitez le problème (+14 h de travail).`,
      affectedSiteId: site.id,
      choices: [
        {
          id: 'accept-avenant',
          label: 'Signer l’avenant (+2 600 € CA, +14 h)',
          consequenceSummary: '+2 600 € à la facturation, +4 qualité, +2 réputation, +1 jour de délai.',
          cashDelta: -420,
          extraRevenue: 2600,
          extraHours: 14,
          qualityDelta: 4,
          reputationDelta: 2,
          delayDays: 1,
        },
        {
          id: 'minimal-patch',
          label: 'Consolidation minimale (-250 €)',
          consequenceSummary: 'Pas de délai supplémentaire, mais -6 points de qualité.',
          cashDelta: -250,
          qualityDelta: -6,
          reputationDelta: -2,
        },
      ],
    };
  } else if (type === 'late_payment') {
    const pendingInv = state.invoices.filter((i) => i.status === 'pending');
    const inv = pendingInv[0];
    if (inv) {
      state.activeEvent = {
        id: eventId,
        type,
        day: state.day,
        title: `Retard de paiement : ${inv.clientName}`,
        description: `${inv.clientName} demande un report de 3 jours sur la facture ${inv.id} (${inv.amount.toLocaleString('fr-BE')} €).`,
        affectedEntityId: inv.id,
        choices: [
          {
            id: 'factor',
            label: 'Escompte bancaire immédiat (-320 €)',
            consequenceSummary: 'Encaissement sécurisé dès demain moyennant 320 € de frais.',
            cashDelta: -320,
          },
          {
            id: 'grant-delay',
            label: 'Accorder le délai de 3 jours (0 €)',
            consequenceSummary: 'Préserve la relation client (+2 réputation) mais décale la trésorerie.',
            cashDelta: 0,
            reputationDelta: 2,
          },
        ],
      };
    }
  } else if (type === 'material_shortage') {
    const supPick = nextInt(state.rngState, 0, state.suppliers.length - 1);
    state.rngState = supPick.nextState;
    const sup = state.suppliers[supPick.value];
    const matPick = nextInt(state.rngState, 0, MATERIAL_TYPES.length - 1);
    state.rngState = matPick.nextState;
    const mat = MATERIAL_TYPES[matPick.value];
    sup.shortageMaterial = mat;
    state.activeEvent = {
      id: eventId,
      type,
      day: state.day,
      title: `Pénurie de ${MATERIAL_META[mat].short} chez ${sup.name}`,
      description: `Une forte demande régionale fait grimper le prix de ${MATERIAL_META[mat].label} de +35 % chez ${sup.name} pendant 3 jours.`,
      affectedEntityId: sup.id,
      choices: [
        {
          id: 'lock-contract',
          label: 'Bloquer un tarif négocié (-480 €)',
          consequenceSummary: 'Supprime immédiatement la surtaxe chez ce fournisseur.',
          cashDelta: -480,
          rushMaterial: true,
        },
        {
          id: 'adapt-supplier',
          label: 'S’adapter via l’autre fournisseur (0 €)',
          consequenceSummary: 'La hausse reste active 3 jours chez ce fournisseur.',
          cashDelta: 0,
        },
      ],
    };
  } else if (type === 'quality_issue' && activeSites.length > 0) {
    const sPick = nextInt(state.rngState, 0, activeSites.length - 1);
    state.rngState = sPick.nextState;
    const site = activeSites[sPick.value];
    state.activeEvent = {
      id: eventId,
      type,
      day: state.day,
      title: `Défaut qualité détecté sur ${site.name}`,
      description: `Votre contrôle de chantier repère une malfaçon d'étanchéité sur ${site.name}. Corriger maintenant protège votre réputation.`,
      affectedSiteId: site.id,
      choices: [
        {
          id: 'rework',
          label: 'Reprendre l’ouvrage proprement (-580 €, +8 h)',
          consequenceSummary: '+6 qualité, +3 réputation, garantit une réception sans réserve.',
          cashDelta: -580,
          extraHours: 8,
          qualityDelta: 6,
          reputationDelta: 3,
        },
        {
          id: 'ignore-defect',
          label: 'Laisser en l’état (0 €)',
          consequenceSummary: 'Aucun retard, mais -12 qualité et -5 réputation.',
          cashDelta: 0,
          qualityDelta: -12,
          reputationDelta: -5,
        },
      ],
    };
  }
}

function finalizeDay(state: GameState): void {
  // 1. Daily labor costs (absent workers still cost 50% guaranteed Belgian sick pay)
  let laborCost = 0;
  for (const w of state.workers) {
    const site = w.assignedSiteId ? state.sites.find((s) => s.id === w.assignedSiteId) : null;
    const intensivePremium = site && site.pace === 'intensive' && w.status === 'working' ? 1.14 : 1.0;
    const wage = w.status === 'absent' ? Math.round(w.dailyWage * 0.5) : Math.round(w.dailyWage * intensivePremium);
    laborCost += wage;
    if (site && site.status === 'active') {
      site.costSpent += wage;
    }
    // Morale update
    if (site && site.pace === 'intensive') {
      w.morale = Math.max(35, w.morale - 3);
    } else {
      w.morale = Math.min(95, w.morale + 1);
    }
    // Advance absence recovery
    if (w.absenceDaysLeft > 0) {
      w.absenceDaysLeft -= 1;
      if (w.absenceDaysLeft === 0) {
        w.status = w.assignedSiteId ? 'working' : 'idle';
        state.todayNotes.push(`${w.name} reprend le travail demain.`);
      }
    }
  }

  // 2. Fixed overhead + equipment/vehicle upkeep
  const equipUpkeep = state.equipment.reduce((s, e) => s + e.dailyUpkeep, 0);
  const fleetUpkeep = state.vehicles.reduce((s, v) => s + v.dailyUpkeep, 0);
  const fixedOverhead = state.dailyFixedOverhead + equipUpkeep + fleetUpkeep;

  const dailyOutflow = laborCost + fixedOverhead;
  state.cash -= dailyOutflow;
  state.totalExpenses += dailyOutflow;

  // 3. Settle due invoices
  for (const inv of state.invoices) {
    if (inv.status !== 'paid' && state.day >= inv.dueDay) {
      inv.status = 'paid';
      inv.paidDay = state.day;
      state.cash += inv.amount;
      state.totalRevenue += inv.amount;
      state.todayRevenue += inv.amount;
      const site = state.sites.find((s) => s.id === inv.siteId);
      if (site) site.paidAmount += inv.amount;
      addLog(
        state,
        'finance',
        `Encaissement reçu : ${inv.amount.toLocaleString('fr-BE')} € (${inv.clientName} — ${inv.label}).`
      );
      state.todayNotes.push(`Paiement encaissé : +${inv.amount.toLocaleString('fr-BE')} € (${inv.siteName}).`);
    }
  }

  // 4. Tick supplier delays/shortages
  for (const sup of state.suppliers) {
    if (sup.delayDaysRemaining > 0) sup.delayDaysRemaining -= 1;
    if (sup.shortageDaysRemaining > 0) {
      sup.shortageDaysRemaining -= 1;
      if (sup.shortageDaysRemaining === 0) sup.shortageMaterial = null;
    }
  }

  // 5. Build DailyReport
  const netCashFlow =
    state.todayRevenue - (laborCost + state.todayMaterialCost + fixedOverhead + state.todayEventCost);

  const report: DailyReport = {
    day: state.day,
    revenueCollected: state.todayRevenue,
    invoicesIssued: state.todayInvoicesIssued,
    laborCost,
    materialCost: state.todayMaterialCost,
    fixedOverhead,
    eventCosts: state.todayEventCost,
    netCashFlow,
    closingCash: state.cash,
    siteSnapshots: state.sites
      .filter((s) => s.status === 'active' || s.completedDay === state.day)
      .map((s) => ({
        siteId: s.id,
        name: s.name,
        progress: s.progress,
        deltaProgress: Math.max(0, s.progress - (state.todayStartProgress[s.id] ?? 0)),
        blockedReason: s.blockedReason,
      })),
    notes: state.todayNotes.length > 0 ? [...state.todayNotes] : ['Journée de chantier régulière.'],
  };

  state.history.unshift(report);
  if (state.history.length > 30) state.history.length = 30;
  state.pendingDailyReport = state.autoPauseDailySummary ? report : null;

  // Advance to next workday morning
  state.day += 1;
  state.hour = WORKDAY_START_HOUR;
  state.todayRevenue = 0;
  state.todayInvoicesIssued = 0;
  state.todayMaterialCost = 0;
  state.todayEventCost = 0;
  state.todayNotes = [];
  state.todayStartProgress = {};
  for (const s of state.sites) {
    state.todayStartProgress[s.id] = s.progress;
  }

  evaluateObjectives(state);
  checkEndConditions(state);

  // Possibly trigger a random event for the new morning if no modal blocks victory/bankrupt
  if (state.phase === 'playing') {
    maybeTriggerRandomEvent(state);
  }
}

export function evaluateObjectives(state: GameState): void {
  const anyAccepted = state.sites.some((s) => s.status === 'active' || s.status === 'completed');
  const anyDelivered =
    state.vehicles.some((v) => v.status !== 'parked') ||
    state.sites.some((s) => sumStock(s.materialsOnSite) > 0);
  const anyCompletedAndInvoiced = state.sites.some((s) => s.status === 'completed' && s.finalInvoiced);
  const expanded =
    state.workers.length >= 4 ||
    state.equipment.length >= 3 ||
    state.vehicles.length >= 2 ||
    state.warehouseLevel >= 2;
  const masterBuilder =
    state.completedSitesCount >= 3 && state.reputation >= 75 && state.cash >= 55000;

  const checks: Record<string, boolean> = {
    'obj-first-contract': anyAccepted,
    'obj-first-delivery': anyDelivered,
    'obj-first-complete': anyCompletedAndInvoiced,
    'obj-expand-team': expanded,
    'obj-master-builder': masterBuilder,
  };

  for (const obj of state.objectives) {
    if (!obj.completed && checks[obj.id]) {
      obj.completed = true;
      state.cash += obj.rewardCash;
      state.totalRevenue += obj.rewardCash;
      state.todayRevenue += obj.rewardCash;
      state.reputation = Math.min(100, state.reputation + obj.rewardReputation);
      addLog(
        state,
        'milestone',
        `Objectif atteint : « ${obj.title} » (+${obj.rewardCash.toLocaleString('fr-BE')} €, +${obj.rewardReputation} réputation).`
      );
      state.todayNotes.push(`Prime objectif : +${obj.rewardCash.toLocaleString('fr-BE')} € (${obj.title}).`);
    }
  }
}

export function checkEndConditions(state: GameState): void {
  if (state.cash < BANKRUPTCY_LIMIT) {
    state.phase = 'bankrupt';
    state.speed = 0;
    return;
  }
  const allCompleted = state.sites.every((s) => s.status === 'completed');
  const masterReached =
    state.completedSitesCount >= 4 && state.cash >= 75000 && state.reputation >= 75;
  if (allCompleted || masterReached) {
    state.phase = 'victory';
    state.speed = 0;
  }
}

/**
 * Advances simulation by `simHoursDelta` in-game hours.
 * Pure deterministic transition function.
 */
export function advanceSimulationTick(prevState: GameState, simHoursDelta: number): GameState {
  if (
    prevState.phase !== 'playing' ||
    prevState.speed === 0 ||
    prevState.activeEvent !== null ||
    prevState.pendingDailyReport !== null ||
    simHoursDelta <= 0
  ) {
    return prevState;
  }

  const state = cloneState(prevState);
  const clampedDelta = Math.min(simHoursDelta, 1.5);

  advanceVehicles(state, clampedDelta);
  advanceSites(state, clampedDelta);
  refreshSiteBlockedReasons(state);

  state.hour += clampedDelta;
  if (state.hour >= WORKDAY_END_HOUR) {
    finalizeDay(state);
  } else {
    evaluateObjectives(state);
    checkEndConditions(state);
  }

  return state;
}

/**
 * Deterministic offline business advisor analyzing the exact structured simulation state
 * and reporting explicit uncertainty bands.
 */
export function generateLocalAdvice(state: GameState): AdvisorReport {
  const dailyWages = state.workers.reduce((s, w) => s + w.dailyWage, 0);
  const dailyUpkeep =
    state.dailyFixedOverhead +
    state.equipment.reduce((s, e) => s + e.dailyUpkeep, 0) +
    state.vehicles.reduce((s, v) => s + v.dailyUpkeep, 0);
  const dailyBurn = dailyWages + dailyUpkeep;
  const effectiveLiquidity = Math.max(0, state.cash - BANKRUPTCY_LIMIT);
  const cashRunwayDays = dailyBurn > 0 ? Math.floor(effectiveLiquidity / dailyBurn) : 99;

  const activeSites = state.sites.filter((s) => s.status === 'active');
  const uninvoicedCompleted = state.sites.filter((s) => s.status === 'completed' && !s.finalInvoiced);
  const uninvoicedMilestones = activeSites.filter((s) => s.progress >= 50 && !s.milestoneInvoiced);
  const blockedSites = activeSites.filter((s) => s.blockedReason !== null);
  const idleWorkers = state.workers.filter((w) => w.status === 'idle' && !w.assignedSiteId);
  const brokenEquip = state.equipment.filter((e) => e.broken);
  const pendingReceivables = state.invoices
    .filter((i) => i.status !== 'paid')
    .reduce((s, i) => s + i.amount, 0);

  const recommendations: AdvisorRecommendation[] = [];

  if (uninvoicedCompleted.length > 0 || uninvoicedMilestones.length > 0) {
    const names = [...uninvoicedCompleted, ...uninvoicedMilestones].map((s) => s.name).join(', ');
    recommendations.push({
      title: 'Accélérer la facturation',
      action: `Émettez immédiatement vos factures en attente sur : ${names}.`,
      expectedImpact: 'Améliore la trésorerie sous 2 à 3 jours sans coût supplémentaire.',
      confidence: 'Élevée',
      uncertaintyNote: 'Un retard de paiement client (+3 jours) reste possible selon les aléas.',
    });
  }

  if (blockedSites.length > 0) {
    const first = blockedSites[0];
    recommendations.push({
      title: `Débloquer ${first.name}`,
      action: `Cause actuelle : ${first.blockedReason}. Affectez un ouvrier ou expédiez les matériaux requis.`,
      expectedImpact: 'Évite les pénalités de retard journalières et rentabilise les salaires fixes.',
      confidence: 'Élevée',
      uncertaintyNote: 'Les délais fournisseurs peuvent varier de 0 à 2 jours en cas d’incident routier.',
    });
  }

  if (activeSites.length === 0) {
    recommendations.push({
      title: 'Signer un premier marché',
      action:
        'Ouvrez l’onglet Devis et soumettez une offre sur Atelier Boulangerie ou Maison de Maître avec une marge de 18 à 22 %.',
      expectedImpact: 'Couvre vos charges fixes journalières et génère un premier acompte rapide.',
      confidence: 'Moyenne',
      uncertaintyNote:
        'L’acceptation du devis suit une probabilité liée au budget client et à votre réputation.',
    });
  } else if (idleWorkers.length > 0) {
    recommendations.push({
      title: 'Mobiliser la main-d’œuvre disponible',
      action: `${idleWorkers.length} ouvrier(s) sont inactifs au dépôt (${idleWorkers
        .map((w) => w.name)
        .join(', ')}). Affectez-les au chantier prioritaire.`,
      expectedImpact: `Réduit la durée restante d’environ 25–35 % sans alourdir la masse salariale.`,
      confidence: 'Élevée',
      uncertaintyNote: 'Le gain exact dépend de l’adéquation entre la spécialité et la phase active.',
    });
  }

  if (brokenEquip.length > 0) {
    recommendations.push({
      title: 'Remettre en état le matériel',
      action: `Réparez ${brokenEquip[0].name} dans l’onglet Entreprise pour restaurer son bonus de cadence.`,
      expectedImpact: `+${Math.round(brokenEquip[0].efficiencyBonus * 100)} % de vitesse sur le chantier équipé.`,
      confidence: 'Moyenne',
      uncertaintyNote: 'Rentable surtout si le chantier dure encore au moins 3 jours ouvrés.',
    });
  }

  if (recommendations.length < 3 && state.cash > 24000 && activeSites.length >= 1 && state.workers.length < 5) {
    recommendations.push({
      title: 'Préparer la montée en charge',
      action:
        'Votre trésorerie permet d’envisager un 4e ouvrier ou un second véhicule pour mener deux chantiers simultanément.',
      expectedImpact: 'Augmente la capacité hebdomadaire mais ajoute ~240 €/jour de charges fixes.',
      confidence: 'Incertaine',
      uncertaintyNote:
        'À n’engager que si votre carnet de commandes couvre au moins 8 jours de travail.',
    });
  }

  const overallRisk: AdvisorReport['overallRisk'] =
    state.cash < 5000 || cashRunwayDays < 7
      ? 'Critique'
      : blockedSites.length > 0 || cashRunwayDays < 14
        ? 'Vigilance'
        : 'Maîtrisé';

  const summary = `Jour ${state.day} — Trésorerie ${Math.round(state.cash).toLocaleString(
    'fr-BE'
  )} €, charges fixes & salaires ~${dailyBurn.toLocaleString(
    'fr-BE'
  )} €/j (autonomie estimée : ${cashRunwayDays} j hors nouveaux achats). Créances clients en attente : ${pendingReceivables.toLocaleString(
    'fr-BE'
  )} €.`;

  return {
    source: 'local',
    generatedAtDay: state.day,
    summary,
    cashRunwayDays,
    overallRisk,
    recommendations: recommendations.slice(0, 4),
    assumptions: [
      `Charges journalières fixes + salaires actuels : ${dailyBurn.toLocaleString('fr-BE')} €/j.`,
      `Découvert bancaire maximal autorisé avant faillite : ${Math.abs(BANKRUPTCY_LIMIT).toLocaleString('fr-BE')} €.`,
      `Productivité calculée selon spécialité (+24 % si adaptée), moral et matériel affecté.`,
    ],
    uncertaintyDisclosure:
      'Analyse locale déterministe : les projections d’autonomie et de marge excluent les aléas futurs (pannes, pénuries, retards de paiement, travaux imprévus) qui peuvent faire varier le résultat de ±15 à 25 %.',
  };
}
