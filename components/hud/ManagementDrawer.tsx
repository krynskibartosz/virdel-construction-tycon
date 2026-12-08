'use client';

import React, { useMemo, useState } from 'react';
import {
  BrainCircuit,
  Building2,
  Calculator,
  ChevronDown,
  ChevronUp,
  Compass,
  HardHat,
  Package,
  Receipt,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  emptyStock,
  EQUIPMENT_CATALOG,
  HQ_POS,
  MATERIAL_META,
  MATERIAL_TYPES,
  sumStock,
  VEHICLE_CATALOG,
} from '@/lib/sim/catalog';
import {
  calculateEstimatePreview,
  generateLocalAdvice,
  getMaterialUnitPrice,
  getSiteMissingMaterialsForPhase,
  getSiteRemainingMaterials,
} from '@/lib/sim/engine';
import type {
  AdvisorReport,
  GameState,
  MaterialStock,
  MaterialType,
  SitePace,
  WorkerSpecialty,
} from '@/lib/sim/types';

export type DrawerTab =
  | 'sites'
  | 'quotes'
  | 'crew'
  | 'materials'
  | 'finance'
  | 'company'
  | 'advisor';

interface ManagementDrawerProps {
  gameState: GameState;
  activeTab: DrawerTab | null;
  dockHidden: boolean;
  selectedSiteId: string | null;
  onSelectTab: (tab: DrawerTab | null) => void;
  onToggleDockHidden: () => void;
  onFocusWorld: (x: number, z: number, siteId?: string) => void;
  onSubmitEstimate: (siteId: string, marginPct: number, pace: SitePace) => void;
  onAssignWorker: (workerId: string, siteId: string | null) => void;
  onAssignEquipment: (equipId: string, siteId: string | null) => void;
  onSetSitePace: (siteId: string, pace: SitePace) => void;
  onPrioritizePhase: (siteId: string, phaseIdx: number) => void;
  onOrderMaterials: (
    supplierId: string,
    targetId: string,
    order: MaterialStock,
    vehicleId: string
  ) => void;
  onDispatchTransfer: (targetSiteId: string, transfer: MaterialStock, vehicleId: string) => void;
  onIssueInvoice: (siteId: string, kind: 'milestone' | 'final') => void;
  onHireWorker: (candidateId: string) => void;
  onBuyEquipment: (catalogIdx: number) => void;
  onRepairEquipment: (equipId: string) => void;
  onBuyVehicle: (vehId: string) => void;
  onUpgradeWarehouse: () => void;
  onDismissTutorial: () => void;
}

const SPECIALTY_LABELS: Record<WorkerSpecialty, string> = {
  masonry: 'Maçonnerie',
  carpentry: 'Charpente & Toit',
  technical: 'Élec. & Sanitaire',
  general: 'Polyvalent',
};

const TABS: { id: DrawerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'sites', label: 'Chantiers', icon: HardHat },
  { id: 'quotes', label: 'Devis', icon: Calculator },
  { id: 'crew', label: 'Équipe', icon: Users },
  { id: 'materials', label: 'Logistique', icon: Truck },
  { id: 'finance', label: 'Finances', icon: Receipt },
  { id: 'company', label: 'Entreprise', icon: Building2 },
  { id: 'advisor', label: 'Conseiller', icon: BrainCircuit },
];

const TUTORIAL_HINTS: { step: number; text: string; actionLabel: string; targetTab: DrawerTab }[] = [
  {
    step: 0,
    text: 'Étape 1/4 : Préparez et soumettez votre premier devis pour lancer un chantier.',
    actionLabel: 'Ouvrir Devis',
    targetTab: 'quotes',
  },
  {
    step: 1,
    text: 'Étape 2/4 : Affectez vos ouvriers et votre échafaudage à votre chantier actif.',
    actionLabel: 'Ouvrir Équipe',
    targetTab: 'crew',
  },
  {
    step: 2,
    text: 'Étape 3/4 : Livrez les matériaux depuis le dépôt ou commandez chez un fournisseur.',
    actionLabel: 'Ouvrir Logistique',
    targetTab: 'materials',
  },
  {
    step: 3,
    text: 'Étape 4/4 : Lancez le temps (1× ou 3×), observez l’évolution 3D puis facturez dès 50 % et 100 %.',
    actionLabel: 'Voir Chantiers',
    targetTab: 'sites',
  },
];

export default function ManagementDrawer({
  gameState,
  activeTab,
  dockHidden,
  selectedSiteId,
  onSelectTab,
  onToggleDockHidden,
  onFocusWorld,
  onSubmitEstimate,
  onAssignWorker,
  onAssignEquipment,
  onSetSitePace,
  onPrioritizePhase,
  onOrderMaterials,
  onDispatchTransfer,
  onIssueInvoice,
  onHireWorker,
  onBuyEquipment,
  onRepairEquipment,
  onBuyVehicle,
  onUpgradeWarehouse,
  onDismissTutorial,
}: ManagementDrawerProps) {
  // Quote workbench local state
  const availableSites = useMemo(
    () => gameState.sites.filter((s) => s.status === 'available'),
    [gameState.sites]
  );
  const activeSites = useMemo(
    () => gameState.sites.filter((s) => s.status === 'active'),
    [gameState.sites]
  );

  const [quoteSiteId, setQuoteSiteId] = useState<string>(availableSites[0]?.id || 'site-rue-de-fer');
  const [quoteMargin, setQuoteMargin] = useState<number>(20);
  const [quotePace, setQuotePace] = useState<SitePace>('standard');

  // Logistics order local state
  const [logisticsMode, setLogisticsMode] = useState<'buy' | 'transfer'>('buy');
  const [supplierId, setSupplierId] = useState<string>(gameState.suppliers[0]?.id || 'sup-bricomat');
  const [deliveryTarget, setDeliveryTarget] = useState<string>('');
  const [vehicleId, setVehicleId] = useState<string>(gameState.vehicles[0]?.id || 'veh-van-1');
  const [cart, setCart] = useState<MaterialStock>(emptyStock());

  // Advisor local state
  const [advisorReport, setAdvisorReport] = useState<AdvisorReport | null>(null);
  const [advisorQuestion, setAdvisorQuestion] = useState('');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);

  const effectiveQuoteSite =
    availableSites.find((s) => s.id === quoteSiteId) || availableSites[0] || null;
  const estimatePreview = useMemo(() => {
    if (!effectiveQuoteSite) return null;
    return calculateEstimatePreview(gameState, effectiveQuoteSite, quoteMargin, quotePace);
  }, [gameState, effectiveQuoteSite, quoteMargin, quotePace]);

  const effectiveDeliveryTarget =
    logisticsMode === 'transfer'
      ? activeSites.some((s) => s.id === deliveryTarget)
        ? deliveryTarget
        : activeSites[0]?.id || ''
      : deliveryTarget === 'warehouse' || activeSites.some((s) => s.id === deliveryTarget)
        ? deliveryTarget
        : activeSites[0]?.id || 'warehouse';

  const selectedSupplier =
    gameState.suppliers.find((s) => s.id === supplierId) || gameState.suppliers[0];

  const selectedVehicle =
    gameState.vehicles.find((v) => v.id === vehicleId) || gameState.vehicles[0];

  const cartUnits = sumStock(cart);
  const cartCost = useMemo(() => {
    if (!selectedSupplier) return 0;
    return MATERIAL_TYPES.reduce(
      (sum, m) => sum + (cart[m] || 0) * getMaterialUnitPrice(selectedSupplier, m),
      0
    );
  }, [cart, selectedSupplier]);

  const fillMissingForSite = (siteId: string, onlyCurrentPhase: boolean) => {
    const site = gameState.sites.find((s) => s.id === siteId);
    if (!site) return;
    const cap = selectedVehicle?.capacity ?? 12;
    const needed = onlyCurrentPhase
      ? getSiteMissingMaterialsForPhase(site, site.activePhaseIndex)
      : getSiteRemainingMaterials(site);
    const next = emptyStock();
    let used = 0;
    for (const m of MATERIAL_TYPES) {
      const avail =
        logisticsMode === 'transfer'
          ? Math.min(needed[m], gameState.warehouseStock[m] || 0)
          : needed[m];
      const take = Math.min(avail, cap - used);
      if (take > 0) {
        next[m] = take;
        used += take;
      }
    }
    setCart(next);
  };

  const adjustCart = (mat: MaterialType, delta: number) => {
    setCart((prev) => {
      const cur = prev[mat] || 0;
      const maxStock = logisticsMode === 'transfer' ? gameState.warehouseStock[mat] || 0 : 99;
      const nextVal = Math.max(0, Math.min(maxStock, cur + delta));
      const next = { ...prev, [mat]: nextVal };
      if (sumStock(next) > (selectedVehicle?.capacity ?? 12) && delta > 0) {
        return prev;
      }
      return next;
    });
  };

  const runLocalAdvisor = () => {
    setAdvisorError(null);
    setAdvisorReport(generateLocalAdvice(gameState));
  };

  const runGeminiAdvisor = async () => {
    setAdvisorLoading(true);
    setAdvisorError(null);
    try {
      const res = await fetch('/api/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: gameState, question: advisorQuestion }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdvisorError(data.error || 'Le service IA est actuellement indisponible.');
      } else if (data.report) {
        setAdvisorReport(data.report);
      }
    } catch {
      setAdvisorError(
        'Impossible de joindre le serveur du conseiller IA. Utilisez l’analyse locale déterministe.'
      );
    } finally {
      setAdvisorLoading(false);
    }
  };

  const currentHint =
    gameState.tutorialStep >= 0
      ? TUTORIAL_HINTS.find((h) => h.step === gameState.tutorialStep) || null
      : null;

  const inspectSite =
    (selectedSiteId ? gameState.sites.find((s) => s.id === selectedSiteId) : null) ||
    activeSites[0] ||
    gameState.sites[0];

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(1100px,96vw)] flex flex-col items-center">
      {/* Subtle inline tutorial coach strip (only when active & dock visible) */}
      {!dockHidden && currentHint && !activeTab && (
        <div className="pointer-events-auto mb-2 w-full max-w-2xl bg-[#16202C]/96 border border-[#E69F24]/70 rounded-lg px-3.5 py-2 shadow-lg flex items-center justify-between gap-3">
          <p className="text-xs text-[#F4F1EA] leading-snug">{currentHint.text}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab(currentHint.targetTab)}
              className="px-2.5 py-1 rounded bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] text-xs font-semibold whitespace-nowrap"
            >
              {currentHint.actionLabel}
            </button>
            <button
              type="button"
              onClick={onDismissTutorial}
              aria-label="Fermer le guide"
              className="p-1 text-[#9AA8B8] hover:text-[#F4F1EA]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Collapse / Expand toggle tab */}
      <button
        type="button"
        onClick={onToggleDockHidden}
        aria-expanded={!dockHidden}
        className="pointer-events-auto mb-1 px-3.5 py-1 rounded-t-lg bg-[#141B24]/95 border border-b-0 border-[#2F3D4E] text-[11px] font-medium text-[#CBD5E1] hover:text-[#E69F24] transition-colors flex items-center gap-1.5"
      >
        {dockHidden ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            Ouvrir le poste de gestion (H)
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            Masquer le dock (H)
          </>
        )}
      </button>

      {!dockHidden && (
        <div className="pointer-events-auto w-full bg-[#141B24]/96 border border-[#2F3D4E] rounded-xl shadow-2xl overflow-hidden">
          {/* Expanded Drawer Content Panel */}
          {activeTab && (
            <div className="border-b border-[#263242] max-h-[45vh] overflow-y-auto p-4 md:p-5 bg-[#111822]">
              {/* Header row inside drawer */}
              <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-[#222E3D]">
                <h2 className="text-sm font-bold text-[#F7F4EC] tracking-tight">
                  {activeTab === 'sites' && 'Suivi des chantiers & planification'}
                  {activeTab === 'quotes' && 'Préparation de devis & appels d’offres'}
                  {activeTab === 'crew' && 'Affectation de l’équipe & du matériel'}
                  {activeTab === 'materials' && 'Achats matériaux, dépôt & livraisons'}
                  {activeTab === 'finance' && 'Facturation, trésorerie & rentabilité'}
                  {activeTab === 'company' && 'Développement de l’entreprise Virdel'}
                  {activeTab === 'advisor' && 'Conseiller stratégique (local & IA optionnelle)'}
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectTab(null)}
                  aria-label="Réduire le panneau"
                  className="px-2.5 py-1 rounded text-xs text-[#9AA8B8] hover:text-[#F4F1EA] hover:bg-[#1E2836] flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  Réduire
                </button>
              </div>

              {/* TAB 1: CHANTIERS */}
              {activeTab === 'sites' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 space-y-2">
                    {gameState.sites.map((site) => {
                      const isSel = inspectSite?.id === site.id;
                      const statusLabel =
                        site.status === 'completed'
                          ? 'Terminé'
                          : site.status === 'active'
                            ? site.blockedReason
                              ? 'Bloqué'
                              : 'En cours'
                            : 'Appel d’offres';
                      return (
                        <button
                          key={site.id}
                          type="button"
                          onClick={() => onFocusWorld(site.worldPos.x, site.worldPos.z, site.id)}
                          className={`w-full text-left p-3 rounded-lg border transition-colors ${
                            isSel
                              ? 'bg-[#1B2635] border-[#E69F24]'
                              : 'bg-[#161F2B] border-[#263343] hover:border-[#495B70]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#F4F1EA] truncate">
                              {site.name}
                            </span>
                            <span
                              className={`text-xs font-mono tabular-nums font-semibold ${
                                site.status === 'completed'
                                  ? 'text-[#5FD090]'
                                  : site.blockedReason
                                    ? 'text-[#F17A6D]'
                                    : site.status === 'active'
                                      ? 'text-[#E69F24]'
                                      : 'text-[#9AA8B8]'
                              }`}
                            >
                              {site.status === 'active' ? `${site.progress}% · ` : ''}
                              {statusLabel}
                            </span>
                          </div>
                          <div className="text-xs text-[#94A3B4] mt-0.5 flex items-center justify-between">
                            <span>
                              {site.district} · {site.clientName}
                            </span>
                            <span className="font-mono tabular-nums">
                              {site.status === 'available'
                                ? `Budget ~${site.marketBudget.toLocaleString('fr-BE')} €`
                                : `${(site.quotedPrice + site.extraWorkBonus).toLocaleString('fr-BE')} €`}
                            </span>
                          </div>
                          {site.status === 'active' && (
                            <div className="mt-2 h-1.5 w-full rounded bg-[#0E141C] overflow-hidden">
                              <div
                                className={`h-full ${
                                  site.blockedReason ? 'bg-[#E05344]' : 'bg-[#E69F24]'
                                }`}
                                style={{ width: `${site.progress}%` }}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {inspectSite && (
                    <div className="lg:col-span-7 bg-[#161F2B] border border-[#283546] rounded-lg p-4 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-[#94A3B4]">
                            {inspectSite.district} · Client : {inspectSite.clientName}
                          </div>
                          <h3 className="text-base font-bold text-[#F7F4EC]">{inspectSite.name}</h3>
                          <p className="text-xs text-[#B6C2CF] mt-1">{inspectSite.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onFocusWorld(inspectSite.worldPos.x, inspectSite.worldPos.z, inspectSite.id)
                          }
                          className="px-2.5 py-1.5 rounded bg-[#212D3C] hover:bg-[#2A394C] text-xs text-[#E5ECF4] flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Compass className="w-3.5 h-3.5 text-[#E69F24]" />
                          Centrer 3D
                        </button>
                      </div>

                      {inspectSite.status === 'available' ? (
                        <div className="bg-[#111822] border border-[#263242] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-[#C6D0DC]">
                            Budget indicatif client :{' '}
                            <strong className="font-mono text-[#E69F24]">
                              {inspectSite.marketBudget.toLocaleString('fr-BE')} €
                            </strong>{' '}
                            · Délai cible : {inspectSite.durationTargetDays} j
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setQuoteSiteId(inspectSite.id);
                              onSelectTab('quotes');
                            }}
                            className="px-3.5 py-1.5 rounded bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] text-xs font-semibold whitespace-nowrap"
                          >
                            Préparer un devis
                          </button>
                        </div>
                      ) : (
                        <>
                          {inspectSite.blockedReason && (
                            <div className="p-2.5 rounded-lg bg-[#331917] border border-[#7D352E] text-xs text-[#FBD5D0] flex items-center justify-between gap-2">
                              <span>Chantier bloqué : {inspectSite.blockedReason}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeliveryTarget(inspectSite.id);
                                  onSelectTab(
                                    inspectSite.blockedReason?.includes('ouvrier')
                                      ? 'crew'
                                      : 'materials'
                                  );
                                }}
                                className="px-2.5 py-1 rounded bg-[#E05344] text-white font-semibold whitespace-nowrap"
                              >
                                Résoudre
                              </button>
                            </div>
                          )}

                          {/* Key metrics */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Avancement</div>
                              <div className="font-mono font-bold text-[#F4F1EA] mt-0.5 tabular-nums">
                                {inspectSite.progress} %
                              </div>
                            </div>
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Qualité</div>
                              <div className="font-mono font-bold text-[#E69F24] mt-0.5 tabular-nums">
                                {Math.round(inspectSite.qualityScore)}/100
                              </div>
                            </div>
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Dépensé / Devis</div>
                              <div className="font-mono font-semibold text-[#F4F1EA] mt-0.5 tabular-nums">
                                {Math.round(inspectSite.costSpent / 1000)}k /{' '}
                                {Math.round((inspectSite.quotedPrice + inspectSite.extraWorkBonus) / 1000)}k €
                              </div>
                            </div>
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Échéance</div>
                              <div className="font-mono font-semibold text-[#F4F1EA] mt-0.5 tabular-nums">
                                Jour {inspectSite.deadlineDay ?? '-'}
                              </div>
                            </div>
                          </div>

                          {/* Pace & Invoice controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {inspectSite.status === 'active' && (
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="text-[#94A3B4]">Cadence :</span>
                                <button
                                  type="button"
                                  onClick={() => onSetSitePace(inspectSite.id, 'standard')}
                                  className={`px-2.5 py-1 rounded font-medium ${
                                    inspectSite.pace === 'standard'
                                      ? 'bg-[#E69F24] text-[#111720]'
                                      : 'bg-[#111822] text-[#C6D0DC] border border-[#2A3747]'
                                  }`}
                                >
                                  Standard
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSetSitePace(inspectSite.id, 'intensive')}
                                  className={`px-2.5 py-1 rounded font-medium ${
                                    inspectSite.pace === 'intensive'
                                      ? 'bg-[#E69F24] text-[#111720]'
                                      : 'bg-[#111822] text-[#C6D0DC] border border-[#2A3747]'
                                  }`}
                                >
                                  Intensive (+20 %)
                                </button>
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                              {inspectSite.status === 'active' &&
                                inspectSite.progress >= 50 &&
                                !inspectSite.milestoneInvoiced && (
                                  <button
                                    type="button"
                                    onClick={() => onIssueInvoice(inspectSite.id, 'milestone')}
                                    className="px-3 py-1.5 rounded bg-[#2F8F5B] hover:bg-[#38A469] text-white text-xs font-semibold whitespace-nowrap"
                                  >
                                    Facturer acompte (40 %)
                                  </button>
                                )}
                              {inspectSite.status === 'completed' && !inspectSite.finalInvoiced && (
                                <button
                                  type="button"
                                  onClick={() => onIssueInvoice(inspectSite.id, 'final')}
                                  className="px-3.5 py-1.5 rounded bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] text-xs font-semibold whitespace-nowrap"
                                >
                                  Émettre la facture finale
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Phase Schedule */}
                          <div className="space-y-1.5">
                            <div className="text-xs font-medium text-[#94A3B4]">
                              Phases d’exécution & matériaux requis
                            </div>
                            {inspectSite.phases.map((phase, idx) => {
                              const pct = Math.min(
                                100,
                                Math.round((phase.completedHours / phase.requiredHours) * 100)
                              );
                              const missing = getSiteMissingMaterialsForPhase(inspectSite, idx);
                              const missingStr = MATERIAL_TYPES.filter((m) => missing[m] > 0)
                                .map((m) => `${missing[m]} ${MATERIAL_META[m].short}`)
                                .join(', ');
                              return (
                                <div
                                  key={phase.key}
                                  className="p-2.5 rounded bg-[#111822] border border-[#232F3E] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <div className="font-semibold text-[#F4F1EA]">
                                      {idx + 1}. {phase.label}{' '}
                                      <span className="text-[#8FA0B2] font-normal">
                                        ({SPECIALTY_LABELS[phase.specialty]})
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#95A4B4] mt-0.5">
                                      {missingStr ? (
                                        <span className="text-[#F17A6D]">Manque : {missingStr}</span>
                                      ) : (
                                        <span className="text-[#5FD090]">Matériaux approvisionnés</span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2.5 shrink-0">
                                    {inspectSite.status === 'active' && pct < 100 && (
                                      <button
                                        type="button"
                                        onClick={() => onPrioritizePhase(inspectSite.id, idx)}
                                        className={`px-2 py-0.5 rounded text-[11px] border ${
                                          phase.priority === 2
                                            ? 'border-[#E69F24] text-[#E69F24]'
                                            : 'border-[#2E3C4E] text-[#94A3B4] hover:text-[#F4F1EA]'
                                        }`}
                                      >
                                        {phase.priority === 2 ? 'Prioritaire' : 'Prioriser'}
                                      </button>
                                    )}
                                    <span className="font-mono tabular-nums font-semibold text-[#F4F1EA] w-11 text-right">
                                      {pct} %
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: DEVIS */}
              {activeTab === 'quotes' && (
                <div>
                  {availableSites.length === 0 ? (
                    <p className="text-sm text-[#9AA8B8] py-4">
                      Tous les chantiers de la région ont déjà été remportés ! Concentrez-vous sur
                      l’exécution et la facturation.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-5 space-y-2">
                        {availableSites.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setQuoteSiteId(s.id);
                              onFocusWorld(s.worldPos.x, s.worldPos.z, s.id);
                            }}
                            className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                              effectiveQuoteSite?.id === s.id
                                ? 'bg-[#1B2635] border-[#E69F24]'
                                : 'bg-[#161F2B] border-[#263343] hover:border-[#495B70]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold text-[#F4F1EA]">{s.name}</span>
                              <span className="text-xs font-mono tabular-nums text-[#E69F24]">
                                ~{s.marketBudget.toLocaleString('fr-BE')} €
                              </span>
                            </div>
                            <div className="text-xs text-[#94A3B4] mt-0.5">
                              {s.district} · {s.clientName} · {s.durationTargetDays} jours
                            </div>
                          </button>
                        ))}
                      </div>

                      {effectiveQuoteSite && estimatePreview && (
                        <div className="lg:col-span-7 bg-[#161F2B] border border-[#283546] rounded-lg p-4 space-y-4">
                          <div>
                            <h3 className="text-base font-bold text-[#F7F4EC]">
                              Devis : {effectiveQuoteSite.name}
                            </h3>
                            <p className="text-xs text-[#A9B6C4] mt-0.5">
                              {effectiveQuoteSite.description}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label
                                htmlFor="margin-slider"
                                className="flex items-center justify-between text-xs text-[#C6D0DC] mb-1.5"
                              >
                                <span>Marge commerciale visée</span>
                                <span className="font-mono font-bold text-[#E69F24]">
                                  {quoteMargin} %
                                </span>
                              </label>
                              <input
                                id="margin-slider"
                                type="range"
                                min={8}
                                max={38}
                                step={1}
                                value={quoteMargin}
                                onChange={(e) => setQuoteMargin(Number(e.target.value))}
                                className="w-full accent-[#E69F24]"
                              />
                              <div className="flex justify-between text-[10px] text-[#8494A6] font-mono">
                                <span>8 % (agressif)</span>
                                <span>22 % (équilibré)</span>
                                <span>38 % (élevé)</span>
                              </div>
                            </div>

                            <div>
                              <div className="text-xs text-[#C6D0DC] mb-1.5">Cadence planifiée</div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setQuotePace('standard')}
                                  className={`py-2 px-3 rounded-lg text-xs font-medium border ${
                                    quotePace === 'standard'
                                      ? 'bg-[#E69F24] text-[#111720] border-[#E69F24]'
                                      : 'bg-[#111822] text-[#C6D0DC] border-[#2A3747]'
                                  }`}
                                >
                                  Standard
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuotePace('intensive')}
                                  className={`py-2 px-3 rounded-lg text-xs font-medium border ${
                                    quotePace === 'intensive'
                                      ? 'bg-[#E69F24] text-[#111720] border-[#E69F24]'
                                      : 'bg-[#111822] text-[#C6D0DC] border-[#2A3747]'
                                  }`}
                                >
                                  Intensive
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Main-d’œuvre est.</div>
                              <div className="font-mono font-semibold text-[#F4F1EA] mt-0.5 tabular-nums">
                                {estimatePreview.estimatedLabor.toLocaleString('fr-BE')} €
                              </div>
                            </div>
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Matériaux est.</div>
                              <div className="font-mono font-semibold text-[#F4F1EA] mt-0.5 tabular-nums">
                                {estimatePreview.estimatedMaterials.toLocaleString('fr-BE')} €
                              </div>
                            </div>
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Coût complet est.</div>
                              <div className="font-mono font-semibold text-[#F4F1EA] mt-0.5 tabular-nums">
                                {estimatePreview.estimatedTotalCost.toLocaleString('fr-BE')} €
                              </div>
                            </div>
                            <div className="bg-[#111822] rounded p-2.5 border border-[#232F3E]">
                              <div className="text-[#8FA0B2]">Profit projeté</div>
                              <div className="font-mono font-bold text-[#5FD090] mt-0.5 tabular-nums">
                                +{estimatePreview.projectedProfit.toLocaleString('fr-BE')} €
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#263344]">
                            <div className="space-y-0.5">
                              <div className="text-xs text-[#94A3B4]">
                                Offre finale :{' '}
                                <strong className="text-base font-mono text-[#F7F4EC] tabular-nums">
                                  {estimatePreview.quotedPrice.toLocaleString('fr-BE')} €
                                </strong>
                              </div>
                              <div className="text-xs text-[#A5B3C2]">
                                Chances d’acceptation :{' '}
                                <strong className="font-mono text-[#E69F24]">
                                  {Math.round(estimatePreview.acceptanceProbability * 100)} %
                                </strong>{' '}
                                · Durée est. {estimatePreview.estimatedDays} j · Risque{' '}
                                {estimatePreview.riskLabel}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onSubmitEstimate(effectiveQuoteSite.id, quoteMargin, quotePace)
                              }
                              className="px-4 py-2.5 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] font-semibold text-sm transition-colors whitespace-nowrap"
                            >
                              Soumettre le devis
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: ÉQUIPE & MATÉRIEL */}
              {activeTab === 'crew' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#A5B3C2]">
                      Ouvriers ({gameState.workers.length})
                    </div>
                    {gameState.workers.map((w) => (
                      <div
                        key={w.id}
                        className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#F4F1EA]">
                            {w.name}{' '}
                            <span className="text-xs font-normal text-[#E69F24]">
                              · Niv. {w.skill}
                            </span>
                          </div>
                          <div className="text-xs text-[#94A3B4] font-mono tabular-nums">
                            {SPECIALTY_LABELS[w.specialty]} · {w.dailyWage} €/j · Moral {w.morale}%
                            {w.status === 'absent' ? ` · Absent (${w.absenceDaysLeft}j)` : ''}
                          </div>
                        </div>
                        <select
                          aria-label={`Affectation de ${w.name}`}
                          value={w.assignedSiteId || ''}
                          onChange={(e) => onAssignWorker(w.id, e.target.value || null)}
                          className="bg-[#101720] border border-[#344457] rounded-md px-2.5 py-1.5 text-xs text-[#F4F1EA] focus:border-[#E69F24] focus:outline-none"
                        >
                          <option value="">Au dépôt (disponible)</option>
                          {activeSites.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.progress}%)
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#A5B3C2]">
                      Matériel de chantier ({gameState.equipment.length})
                    </div>
                    {gameState.equipment.map((eq) => (
                      <div
                        key={eq.id}
                        className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#F4F1EA]">{eq.name}</div>
                          <div className="text-xs text-[#94A3B4] font-mono tabular-nums">
                            +{Math.round(eq.efficiencyBonus * 100)}% vitesse · +{eq.qualityBonus}{' '}
                            qualité · État {Math.round(eq.condition)}%
                            {eq.broken && (
                              <span className="text-[#F17A6D] font-semibold"> · EN PANNE</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {eq.broken ? (
                            <button
                              type="button"
                              onClick={() => onRepairEquipment(eq.id)}
                              className="px-2.5 py-1.5 rounded bg-[#E05344] hover:bg-[#EC6355] text-white text-xs font-semibold flex items-center gap-1"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              Réparer
                            </button>
                          ) : (
                            <select
                              aria-label={`Affectation de ${eq.name}`}
                              value={eq.assignedSiteId || ''}
                              onChange={(e) => onAssignEquipment(eq.id, e.target.value || null)}
                              className="bg-[#101720] border border-[#344457] rounded-md px-2.5 py-1.5 text-xs text-[#F4F1EA] focus:border-[#E69F24] focus:outline-none"
                            >
                              <option value="">Stocké au dépôt</option>
                              {activeSites.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: LOGISTIQUE & MATÉRIAUX */}
              {activeTab === 'materials' && (
                <div className="space-y-4">
                  {/* Top controls row */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161F2B] border border-[#263343]">
                      <button
                        type="button"
                        onClick={() => {
                          setLogisticsMode('buy');
                          setCart(emptyStock());
                        }}
                        className={`px-3 py-1.5 rounded text-xs font-semibold ${
                          logisticsMode === 'buy'
                            ? 'bg-[#E69F24] text-[#111720]'
                            : 'text-[#C6D0DC] hover:text-[#F4F1EA]'
                        }`}
                      >
                        Acheter chez un fournisseur
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLogisticsMode('transfer');
                          setCart(emptyStock());
                        }}
                        className={`px-3 py-1.5 rounded text-xs font-semibold ${
                          logisticsMode === 'transfer'
                            ? 'bg-[#E69F24] text-[#111720]'
                            : 'text-[#C6D0DC] hover:text-[#F4F1EA]'
                        }`}
                      >
                        Transférer depuis le dépôt ({sumStock(gameState.warehouseStock)}/
                        {gameState.warehouseCapacity})
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {logisticsMode === 'buy' && (
                        <select
                          aria-label="Choisir le fournisseur"
                          value={supplierId}
                          onChange={(e) => setSupplierId(e.target.value)}
                          className="bg-[#161F2B] border border-[#344457] rounded-md px-2.5 py-1.5 text-[#F4F1EA]"
                        >
                          {gameState.suppliers.map((sup) => (
                            <option key={sup.id} value={sup.id}>
                              {sup.name}
                              {sup.delayDaysRemaining > 0 ? ` (Retard ${sup.delayDaysRemaining}j)` : ''}
                            </option>
                          ))}
                        </select>
                      )}

                      <select
                        aria-label="Destination de livraison"
                        value={effectiveDeliveryTarget}
                        onChange={(e) => setDeliveryTarget(e.target.value)}
                        className="bg-[#161F2B] border border-[#344457] rounded-md px-2.5 py-1.5 text-[#F4F1EA]"
                      >
                        {activeSites.map((s) => (
                          <option key={s.id} value={s.id}>
                            Livrer → {s.name}
                          </option>
                        ))}
                        {logisticsMode === 'buy' && (
                          <option value="warehouse">Stocker → Dépôt Virdel</option>
                        )}
                      </select>

                      <select
                        aria-label="Véhicule de livraison"
                        value={vehicleId}
                        onChange={(e) => setVehicleId(e.target.value)}
                        className="bg-[#161F2B] border border-[#344457] rounded-md px-2.5 py-1.5 text-[#F4F1EA]"
                      >
                        {gameState.vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} (cap. {v.capacity} ·{' '}
                            {v.status === 'parked' ? 'Prêt' : 'En tournée'})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Quick-fill helpers for active site */}
                  {effectiveDeliveryTarget && effectiveDeliveryTarget !== 'warehouse' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161F2B] border border-[#263343] rounded-lg px-3.5 py-2 text-xs">
                      <span className="text-[#B8C4D2]">
                        Remplissage rapide pour le chantier sélectionné (capacité{' '}
                        {selectedVehicle?.capacity ?? 12} u.) :
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fillMissingForSite(effectiveDeliveryTarget, true)}
                          className="px-2.5 py-1 rounded bg-[#233142] hover:bg-[#2D3F54] text-[#F4F1EA] font-medium"
                        >
                          Phase active
                        </button>
                        <button
                          type="button"
                          onClick={() => fillMissingForSite(effectiveDeliveryTarget, false)}
                          className="px-2.5 py-1 rounded bg-[#233142] hover:bg-[#2D3F54] text-[#E69F24] font-medium"
                        >
                          Tout le chantier (max camion)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Material quantity cards */}
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {MATERIAL_TYPES.map((mat) => {
                      const meta = MATERIAL_META[mat];
                      const unitPrice = selectedSupplier
                        ? getMaterialUnitPrice(selectedSupplier, mat)
                        : meta.basePrice;
                      const isShortage =
                        logisticsMode === 'buy' && selectedSupplier?.shortageMaterial === mat;
                      const qty = cart[mat] || 0;
                      const whStock = gameState.warehouseStock[mat] || 0;

                      return (
                        <div
                          key={mat}
                          className="p-2.5 rounded-lg bg-[#161F2B] border border-[#263343] flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-semibold text-[#F4F1EA]">{meta.short}</div>
                            <div className="text-[11px] font-mono tabular-nums text-[#9AA8B8]">
                              {logisticsMode === 'buy'
                                ? `${unitPrice} €/${meta.unit}`
                                : `Dépôt : ${whStock} ${meta.unit}`}
                            </div>
                            {isShortage && (
                              <div className="text-[10px] text-[#F17A6D] font-medium">
                                Pénurie +35 %
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => adjustCart(mat, -1)}
                              aria-label={`Retirer ${meta.short}`}
                              className="w-7 h-7 rounded bg-[#101720] border border-[#2D3B4D] text-[#F4F1EA] hover:border-[#E69F24]"
                            >
                              -
                            </button>
                            <span className="font-mono font-bold tabular-nums text-sm text-[#F4F1EA]">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustCart(mat, 1)}
                              aria-label={`Ajouter ${meta.short}`}
                              className="w-7 h-7 rounded bg-[#101720] border border-[#2D3B4D] text-[#F4F1EA] hover:border-[#E69F24]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Dispatch bar + live fleet telemetry */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#243140]">
                    <div className="text-xs text-[#B6C2CF] space-y-0.5">
                      <div>
                        Chargement :{' '}
                        <strong className="font-mono text-[#F4F1EA] tabular-nums">
                          {cartUnits}/{selectedVehicle?.capacity ?? 12} unités
                        </strong>
                        {logisticsMode === 'buy' && (
                          <>
                            {' '}
                            · Total :{' '}
                            <strong className="font-mono text-[#E69F24] tabular-nums">
                              {cartCost.toLocaleString('fr-BE')} €
                            </strong>
                          </>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8FA0B2]">
                        Flotte :{' '}
                        {gameState.vehicles.map((v) => `${v.name} (${v.tripLabel})`).join(' · ')}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={
                        cartUnits <= 0 ||
                        !selectedVehicle ||
                        selectedVehicle.status !== 'parked' ||
                        !effectiveDeliveryTarget ||
                        (logisticsMode === 'transfer' && effectiveDeliveryTarget === 'warehouse')
                      }
                      onClick={() => {
                        if (logisticsMode === 'buy' && selectedSupplier && selectedVehicle) {
                          onOrderMaterials(
                            selectedSupplier.id,
                            effectiveDeliveryTarget,
                            cart,
                            selectedVehicle.id
                          );
                        } else if (
                          logisticsMode === 'transfer' &&
                          effectiveDeliveryTarget !== 'warehouse' &&
                          selectedVehicle
                        ) {
                          onDispatchTransfer(effectiveDeliveryTarget, cart, selectedVehicle.id);
                        }
                        setCart(emptyStock());
                      }}
                      className="px-4 py-2 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] disabled:opacity-40 text-[#111720] font-semibold text-xs transition-colors whitespace-nowrap"
                    >
                      {logisticsMode === 'buy' ? 'Commander et livrer' : 'Expédier depuis le dépôt'}
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 5: FINANCES */}
              {activeTab === 'finance' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="text-xs font-semibold text-[#A5B3C2]">
                      Factures clients ({gameState.invoices.length})
                    </div>
                    {gameState.invoices.length === 0 ? (
                      <p className="text-xs text-[#8FA0B2] bg-[#161F2B] border border-[#263343] rounded-lg p-3.5">
                        Aucune facture émise pour l’instant. Vous pouvez facturer 40 % d’acompte dès
                        50 % d’avancement, puis le solde à 100 %.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#232F3E] border border-[#263343] rounded-lg bg-[#161F2B] max-h-48 overflow-y-auto">
                        {gameState.invoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-[#F4F1EA]">
                                {inv.id} · {inv.siteName} ({inv.label})
                              </div>
                              <div className="text-[11px] text-[#94A3B4]">
                                {inv.clientName} · Émise J{inv.issuedDay} · Échéance J{inv.dueDay}
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums">
                              <div className="font-semibold text-[#F4F1EA]">
                                {inv.amount.toLocaleString('fr-BE')} €
                              </div>
                              <div
                                className={`text-[11px] ${
                                  inv.status === 'paid'
                                    ? 'text-[#5FD090]'
                                    : inv.status === 'overdue'
                                      ? 'text-[#F17A6D]'
                                      : 'text-[#E69F24]'
                                }`}
                              >
                                {inv.status === 'paid'
                                  ? `Payée J${inv.paidDay}`
                                  : inv.status === 'overdue'
                                    ? 'En retard'
                                    : 'En attente'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Project cost monitoring */}
                    <div className="text-xs font-semibold text-[#A5B3C2] pt-1">
                      Suivi des coûts par chantier
                    </div>
                    <div className="border border-[#263343] rounded-lg bg-[#161F2B] overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="text-[11px] text-[#8FA0B2] border-b border-[#232F3E]">
                          <tr>
                            <th className="py-2 px-3">Chantier</th>
                            <th className="py-2 px-3 text-right">Devis</th>
                            <th className="py-2 px-3 text-right">Coûts engagés</th>
                            <th className="py-2 px-3 text-right">Marge est.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#232F3E] font-mono tabular-nums">
                          {gameState.sites
                            .filter((s) => s.status !== 'available')
                            .map((s) => {
                              const rev = s.quotedPrice + s.extraWorkBonus;
                              const margin = rev - s.costSpent;
                              return (
                                <tr key={s.id}>
                                  <td className="py-2 px-3 font-sans font-medium text-[#F4F1EA]">
                                    {s.name}
                                  </td>
                                  <td className="py-2 px-3 text-right text-[#D6DEE8]">
                                    {rev.toLocaleString('fr-BE')} €
                                  </td>
                                  <td className="py-2 px-3 text-right text-[#D6DEE8]">
                                    {Math.round(s.costSpent).toLocaleString('fr-BE')} €
                                  </td>
                                  <td
                                    className={`py-2 px-3 text-right font-semibold ${
                                      margin >= 0 ? 'text-[#5FD090]' : 'text-[#F17A6D]'
                                    }`}
                                  >
                                    {margin >= 0 ? '+' : ''}
                                    {Math.round(margin).toLocaleString('fr-BE')} €
                                  </td>
                                </tr>
                              );
                            })}
                          {gameState.sites.every((s) => s.status === 'available') && (
                            <tr>
                              <td colSpan={4} className="py-3 px-3 font-sans text-[#8FA0B2]">
                                Aucun chantier engagé pour le moment.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Right: Journal */}
                  <div className="lg:col-span-5 space-y-2.5">
                    <div className="text-xs font-semibold text-[#A5B3C2]">Journal d’activité</div>
                    <div className="border border-[#263343] rounded-lg bg-[#161F2B] divide-y divide-[#222E3D] max-h-64 overflow-y-auto">
                      {gameState.logs.slice(0, 14).map((log) => (
                        <div key={log.id} className="px-3 py-2 text-xs">
                          <span className="font-mono text-[10px] text-[#E69F24] mr-2">
                            J{log.day} {String(Math.floor(log.hour)).padStart(2, '0')}h
                          </span>
                          <span className="text-[#CBD4DF]">{log.message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: ENTREPRISE & EXPANSION */}
              {activeTab === 'company' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Recruitment */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#A5B3C2]">Recrutement</div>
                    {gameState.candidates.length === 0 ? (
                      <p className="text-xs text-[#8FA0B2]">Tous les candidats ont été recrutés.</p>
                    ) : (
                      gameState.candidates.map((cand) => (
                        <div
                          key={cand.id}
                          className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#F4F1EA]">{cand.name}</span>
                            <span className="text-[11px] font-mono text-[#E69F24]">
                              {cand.hiringFee.toLocaleString('fr-BE')} €
                            </span>
                          </div>
                          <div className="text-[11px] text-[#94A3B4]">
                            {SPECIALTY_LABELS[cand.specialty]} · Niv. {cand.skill} · {cand.dailyWage}{' '}
                            €/j
                          </div>
                          <p className="text-[11px] text-[#B6C2CF]">{cand.bio}</p>
                          <button
                            type="button"
                            disabled={gameState.cash < cand.hiringFee}
                            onClick={() => onHireWorker(cand.id)}
                            className="w-full py-1.5 rounded bg-[#233142] hover:bg-[#E69F24] hover:text-[#111720] disabled:opacity-40 text-[#F4F1EA] text-xs font-semibold transition-colors"
                          >
                            Recruter
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Equipment shop */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#A5B3C2]">Parc matériel</div>
                    {EQUIPMENT_CATALOG.map((item, idx) => (
                      <div
                        key={item.name}
                        className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#F4F1EA]">{item.name}</span>
                          <span className="text-[11px] font-mono text-[#E69F24] whitespace-nowrap">
                            {item.purchaseCost.toLocaleString('fr-BE')} €
                          </span>
                        </div>
                        <div className="text-[11px] text-[#94A3B4] font-mono">
                          +{Math.round(item.efficiencyBonus * 100)}% vitesse · +{item.qualityBonus}{' '}
                          qualité · {item.dailyUpkeep} €/j
                        </div>
                        <button
                          type="button"
                          disabled={gameState.cash < item.purchaseCost}
                          onClick={() => onBuyEquipment(idx)}
                          className="w-full py-1.5 rounded bg-[#233142] hover:bg-[#E69F24] hover:text-[#111720] disabled:opacity-40 text-[#F4F1EA] text-xs font-semibold transition-colors"
                        >
                          Acheter
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Fleet & Warehouse */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#A5B3C2]">Flotte & Dépôt 3D</div>
                    <div className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#F4F1EA]">
                          Dépôt Virdel · Niveau {gameState.warehouseLevel}/3
                        </span>
                        <button
                          type="button"
                          onClick={() => onFocusWorld(HQ_POS.x, HQ_POS.z)}
                          className="text-[11px] text-[#E69F24] hover:underline"
                        >
                          Voir 3D
                        </button>
                      </div>
                      <div className="text-[11px] text-[#94A3B4]">
                        Capacité actuelle : {gameState.warehouseCapacity} unités (+22 unités par
                        agrandissement, extension visible en 3D).
                      </div>
                      {gameState.warehouseLevel < 3 ? (
                        <button
                          type="button"
                          disabled={gameState.cash < (gameState.warehouseLevel === 1 ? 6500 : 12000)}
                          onClick={onUpgradeWarehouse}
                          className="w-full py-1.5 rounded bg-[#E69F24] hover:bg-[#F0AD35] disabled:opacity-40 text-[#111720] text-xs font-semibold"
                        >
                          Agrandir ({gameState.warehouseLevel === 1 ? '6 500 €' : '12 000 €'})
                        </button>
                      ) : (
                        <div className="text-xs text-[#5FD090] font-medium">
                          Dépôt développé au niveau maximal
                        </div>
                      )}
                    </div>

                    {VEHICLE_CATALOG.map((veh) => {
                      const owned = gameState.vehicles.some((v) => v.id === veh.id);
                      return (
                        <div
                          key={veh.id}
                          className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#F4F1EA]">{veh.name}</span>
                            <span className="text-[11px] font-mono text-[#E69F24]">
                              {owned ? 'Acquis' : `${veh.purchaseCost.toLocaleString('fr-BE')} €`}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#94A3B4]">
                            Capacité {veh.capacity} u. · {veh.dailyUpkeep} €/j · {veh.description}
                          </div>
                          {!owned && (
                            <button
                              type="button"
                              disabled={gameState.cash < veh.purchaseCost}
                              onClick={() => onBuyVehicle(veh.id)}
                              className="w-full py-1.5 rounded bg-[#233142] hover:bg-[#E69F24] hover:text-[#111720] disabled:opacity-40 text-[#F4F1EA] text-xs font-semibold transition-colors"
                            >
                              Acheter ce véhicule
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 7: CONSEILLER (LOCAL DETERMINISTIC + OPTIONAL GEMINI AI) */}
              {activeTab === 'advisor' && (
                <div className="space-y-4">
                  <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                    <input
                      type="text"
                      value={advisorQuestion}
                      onChange={(e) => setAdvisorQuestion(e.target.value)}
                      placeholder="Question optionnelle (ex: Puis-je embaucher un 4e ouvrier sans risque ?)"
                      className="flex-1 bg-[#161F2B] border border-[#2E3C4E] rounded-lg px-3 py-2 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E69F24]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={runLocalAdvisor}
                        className="px-3.5 py-2 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] text-xs font-semibold whitespace-nowrap"
                      >
                        Analyse locale (hors-ligne)
                      </button>
                      <button
                        type="button"
                        disabled={advisorLoading}
                        onClick={runGeminiAdvisor}
                        className="px-3.5 py-2 rounded-lg bg-[#212E3F] hover:bg-[#2B3B50] border border-[#3B4E66] text-[#F4F1EA] text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        {advisorLoading ? 'Analyse IA en cours…' : 'Consulter l’IA (optionnel)'}
                      </button>
                    </div>
                  </div>

                  {advisorError && (
                    <div className="p-3 rounded-lg bg-[#331917] border border-[#7D352E] text-xs text-[#FBD5D0]">
                      {advisorError}
                    </div>
                  )}

                  {advisorReport ? (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-lg bg-[#161F2B] border border-[#283647] flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1 max-w-2xl">
                          <div className="text-[11px] font-mono text-[#E69F24]">
                            Source :{' '}
                            {advisorReport.source === 'gemini'
                              ? 'Conseiller IA (Gemini)'
                              : 'Moteur d’analyse locale déterministe'}{' '}
                            · Jour {advisorReport.generatedAtDay}
                          </div>
                          <p className="text-xs text-[#E5ECF4] leading-relaxed">
                            {advisorReport.summary}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums text-xs">
                          <div className="text-[#94A3B4]">Risque trésorerie</div>
                          <div
                            className={`text-sm font-bold ${
                              advisorReport.overallRisk === 'Critique'
                                ? 'text-[#F17A6D]'
                                : advisorReport.overallRisk === 'Vigilance'
                                  ? 'text-[#E69F24]'
                                  : 'text-[#5FD090]'
                            }`}
                          >
                            {advisorReport.overallRisk} ({advisorReport.cashRunwayDays} j)
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {advisorReport.recommendations.map((rec, i) => (
                          <div
                            key={i}
                            className="p-3 rounded-lg bg-[#161F2B] border border-[#263343] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#F4F1EA]">{rec.title}</span>
                              <span className="text-[11px] font-mono text-[#E69F24]">
                                Confiance : {rec.confidence}
                              </span>
                            </div>
                            <p className="text-xs text-[#D1DAE4]">{rec.action}</p>
                            <div className="text-[11px] text-[#5FD090]">
                              Impact : {rec.expectedImpact}
                            </div>
                            <div className="text-[11px] text-[#9AA8B8]">
                              Incertitude : {rec.uncertaintyNote}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="p-3 rounded-lg bg-[#101720] border border-[#232F3E] text-[11px] text-[#9AA8B8] space-y-1">
                        <div>
                          <strong className="text-[#CBD5E1]">Incertitude explicite :</strong>{' '}
                          {advisorReport.uncertaintyDisclosure}
                        </div>
                        <div>
                          <strong className="text-[#CBD5E1]">Hypothèses :</strong>{' '}
                          {advisorReport.assumptions.join(' · ')}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-[#161F2B] border border-[#263343] text-xs text-[#B6C2CF] flex items-center gap-3">
                      <Package className="w-5 h-5 text-[#E69F24] shrink-0" />
                      <span>
                        Cliquez sur <strong>Analyse locale (hors-ligne)</strong> pour obtenir un
                        diagnostic immédiat sans aucune clé API, ou sur{' '}
                        <strong>Consulter l’IA</strong> pour interroger le conseiller Gemini
                        optionnel.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Compact single-row Bottom Tab Strip */}
          <div
            role="tablist"
            aria-label="Modules de gestion"
            className="flex items-center justify-between gap-1 px-2 py-2 overflow-x-auto"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => onSelectTab(isActive ? null : tab.id)}
                  className={`flex-1 min-w-[96px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#E69F24] text-[#111720]'
                      : 'text-[#D0D9E3] hover:bg-[#1E2836] hover:text-[#F7F4EC]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
