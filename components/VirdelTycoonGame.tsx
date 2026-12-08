'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SCENARIOS } from '@/lib/sim/catalog';
import {
  advanceSimulationTick,
  assignEquipmentToSite,
  assignWorkerToSite,
  buyEquipment,
  buyVehicle,
  createInitialState,
  dispatchWarehouseTransfer,
  hireWorker,
  issueInvoice,
  orderMaterials,
  prioritizePhase,
  repairEquipment,
  resolveRandomEvent,
  SAVE_STORAGE_KEY,
  setSitePace,
  submitEstimate,
  upgradeWarehouse,
} from '@/lib/sim/engine';
import type { GameState, MaterialStock, SitePace } from '@/lib/sim/types';
import {
  DailySummaryModal,
  InfoModal,
  OutcomeModal,
  PauseModal,
  RandomEventModal,
} from './hud/GameModals';
import ManagementDrawer, { DrawerTab } from './hud/ManagementDrawer';
import TitleOverlay from './hud/TitleOverlay';
import TopHudBar from './hud/TopHudBar';
import ConstructionWorld3D, { WorldSelection } from './world/ConstructionWorld3D';

export default function VirdelTycoonGame() {
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(SCENARIOS[0].id);
  const [seedInput, setSeedInput] = useState<string>(SCENARIOS[0].defaultSeed);
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialState(SCENARIOS[0].id, SCENARIOS[0].defaultSeed)
  );

  const [selectedWorld, setSelectedWorld] = useState<WorldSelection>(null);
  const [focusTarget, setFocusTarget] = useState<{ x: number; z: number; nonce: number } | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<DrawerTab | null>(null);
  const [dockHidden, setDockHidden] = useState(false);
  const [infoModal, setInfoModal] = useState<'objectives' | 'assumptions' | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'success' | 'warn' } | null>(
    null
  );
  const [hasLocalSave, setHasLocalSave] = useState(false);
  const [savedSummary, setSavedSummary] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Detect existing localStorage save & support ?autostart=1
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as GameState;
          if (parsed && typeof parsed.day === 'number' && typeof parsed.cash === 'number') {
            setHasLocalSave(true);
            setSavedSummary(
              `Jour ${parsed.day} · ${Math.round(parsed.cash).toLocaleString('fr-BE')} € · ${parsed.completedSitesCount}/5 chantiers`
            );
          }
        }
      } catch {
        // ignore invalid storage
      }

      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        setGameState((prev) => ({ ...prev, phase: 'playing', speed: 1 }));
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Mirror game phase onto document.body.dataset.state
  useEffect(() => {
    const mapped =
      gameState.phase === 'victory' || gameState.phase === 'bankrupt'
        ? 'gameover'
        : gameState.phase;
    document.body.dataset.state = mapped;
  }, [gameState.phase]);

  // Deterministic simulation tick interval (decoupled from 3D render loop)
  useEffect(() => {
    if (
      gameState.phase !== 'playing' ||
      gameState.speed === 0 ||
      gameState.activeEvent !== null ||
      gameState.pendingDailyReport !== null ||
      infoModal !== null
    ) {
      return;
    }

    const hoursPerTick = gameState.speed === 1 ? 0.12 : gameState.speed === 2 ? 0.28 : 0.65;
    const intervalId = window.setInterval(() => {
      setGameState((prev) => advanceSimulationTick(prev, hoursPerTick));
    }, 320);

    return () => window.clearInterval(intervalId);
  }, [
    gameState.phase,
    gameState.speed,
    gameState.activeEvent,
    gameState.pendingDailyReport,
    infoModal,
  ]);

  const handleStartNew = useCallback(() => {
    const activeEl = document.activeElement as HTMLElement | null;
    activeEl?.blur?.();
    const fresh = createInitialState(selectedScenarioId, seedInput);
    fresh.phase = 'playing';
    fresh.speed = 1;
    setGameState(fresh);
    setSelectedWorld(null);
    setActiveTab(null);
    setDockHidden(false);
    setInfoModal(null);
    document.body.dataset.state = 'playing';
    showToast(`Entreprise lancée (${fresh.seed}). Commencez par soumettre un devis !`, 'success');
  }, [selectedScenarioId, seedInput, showToast]);

  const handleResumeSave = useCallback(() => {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as GameState;
      parsed.phase = 'playing';
      setGameState(parsed);
      setSelectedScenarioId(parsed.scenarioId);
      setSeedInput(parsed.seed);
      setActiveTab(null);
      setInfoModal(null);
      document.body.dataset.state = 'playing';
      showToast(`Sauvegarde chargée (Jour ${parsed.day}).`, 'success');
    } catch {
      showToast('Impossible de charger la sauvegarde locale.', 'warn');
    }
  }, [showToast]);

  const handleSaveLocal = useCallback(() => {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(gameState));
      setHasLocalSave(true);
      setSavedSummary(
        `Jour ${gameState.day} · ${Math.round(gameState.cash).toLocaleString('fr-BE')} € · ${gameState.completedSitesCount}/5 chantiers`
      );
      showToast(`Partie sauvegardée localement (Jour ${gameState.day}).`, 'success');
    } catch {
      showToast('Échec de la sauvegarde dans le navigateur.', 'warn');
    }
  }, [gameState, showToast]);

  // Global keyboard shortcuts (Enter/Space on Title, Space pause/play, Escape/P pause menu, H hide dock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (gameState.phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartNew();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (infoModal) {
          setInfoModal(null);
          return;
        }
        if (gameState.phase === 'playing') {
          setGameState((prev) => ({ ...prev, phase: 'paused' }));
        } else if (gameState.phase === 'paused') {
          setGameState((prev) => ({ ...prev, phase: 'playing' }));
        }
        return;
      }

      if (gameState.phase === 'playing') {
        if (e.code === 'Space') {
          e.preventDefault();
          setGameState((prev) => ({ ...prev, speed: prev.speed === 0 ? 1 : 0 }));
        } else if (e.code === 'KeyH') {
          e.preventDefault();
          setDockHidden((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.phase, infoModal, handleStartNew]);

  const handleWorldSelect = useCallback((sel: WorldSelection) => {
    setSelectedWorld(sel);
    if (!sel) return;
    setDockHidden(false);
    if (sel.kind === 'site') {
      setActiveTab('sites');
    } else if (sel.kind === 'supplier') {
      setActiveTab('materials');
    } else if (sel.kind === 'hq') {
      setActiveTab('company');
    }
  }, []);

  const handleFocusWorld = useCallback((x: number, z: number, siteId?: string) => {
    setFocusTarget({ x, z, nonce: Date.now() });
    if (siteId) {
      setSelectedWorld({ kind: 'site', id: siteId });
    }
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#D5E3EE]">
      {/* Isolated Full-Viewport 3D Belgian Construction World */}
      <ConstructionWorld3D
        gameState={gameState}
        selected={selectedWorld}
        focusTarget={focusTarget}
        onSelect={handleWorldSelect}
      />

      {/* Title Screen Overlay */}
      {gameState.phase === 'title' && (
        <TitleOverlay
          selectedScenarioId={selectedScenarioId}
          seedInput={seedInput}
          hasLocalSave={hasLocalSave}
          savedSummary={savedSummary}
          onSelectScenario={(id) => {
            setSelectedScenarioId(id);
            const sc = SCENARIOS.find((s) => s.id === id);
            if (sc) setSeedInput(sc.defaultSeed);
          }}
          onSeedChange={setSeedInput}
          onRandomizeSeed={() => {
            const rnd = `VIRDEL-${Math.floor(1000 + Math.random() * 9000)}`;
            setSeedInput(rnd);
          }}
          onStartNew={handleStartNew}
          onResumeSave={handleResumeSave}
        />
      )}

      {/* Playing HUD */}
      {gameState.phase === 'playing' && (
        <>
          <TopHudBar
            gameState={gameState}
            onSetSpeed={(speed) => setGameState((prev) => ({ ...prev, speed }))}
            onSaveLocal={handleSaveLocal}
            onOpenObjectives={() => setInfoModal('objectives')}
            onOpenAssumptions={() => setInfoModal('assumptions')}
            onOpenPauseMenu={() => setGameState((prev) => ({ ...prev, phase: 'paused' }))}
          />

          {/* Compact Feedback Toast */}
          {toast && (
            <div
              role="status"
              className={`pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg border text-xs font-medium shadow-xl ${
                toast.tone === 'warn'
                  ? 'bg-[#361614] border-[#E05344] text-[#FDEAE8]'
                  : toast.tone === 'success'
                    ? 'bg-[#122D21] border-[#38A86C] text-[#E8F8EF]'
                    : 'bg-[#161E29] border-[#E69F24] text-[#F4F1EA]'
              }`}
            >
              {toast.text}
            </div>
          )}

          <ManagementDrawer
            gameState={gameState}
            activeTab={activeTab}
            dockHidden={dockHidden}
            selectedSiteId={selectedWorld?.kind === 'site' ? selectedWorld.id : null}
            onSelectTab={setActiveTab}
            onToggleDockHidden={() => setDockHidden((v) => !v)}
            onFocusWorld={handleFocusWorld}
            onSubmitEstimate={(siteId, marginPct, pace: SitePace) => {
              const res = submitEstimate(gameState, siteId, marginPct, pace);
              setGameState(res.state);
              showToast(res.message, res.accepted ? 'success' : 'warn');
              if (res.accepted) {
                const site = res.state.sites.find((s) => s.id === siteId);
                if (site) handleFocusWorld(site.worldPos.x, site.worldPos.z, site.id);
                setActiveTab('sites');
              }
            }}
            onAssignWorker={(wId, sId) => {
              setGameState((prev) => assignWorkerToSite(prev, wId, sId));
            }}
            onAssignEquipment={(eId, sId) => {
              setGameState((prev) => assignEquipmentToSite(prev, eId, sId));
            }}
            onSetSitePace={(sId, pace) => {
              setGameState((prev) => setSitePace(prev, sId, pace));
            }}
            onPrioritizePhase={(sId, phaseIdx) => {
              setGameState((prev) => prioritizePhase(prev, sId, phaseIdx));
            }}
            onOrderMaterials={(supId, targetId, order: MaterialStock, vehId) => {
              const res = orderMaterials(gameState, supId, targetId, order, vehId);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onDispatchTransfer={(targetSiteId, transfer: MaterialStock, vehId) => {
              const res = dispatchWarehouseTransfer(gameState, targetSiteId, transfer, vehId);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onIssueInvoice={(siteId, kind) => {
              const res = issueInvoice(gameState, siteId, kind);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onHireWorker={(candId) => {
              const res = hireWorker(gameState, candId);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onBuyEquipment={(idx) => {
              const res = buyEquipment(gameState, idx);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onRepairEquipment={(eqId) => {
              const res = repairEquipment(gameState, eqId);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onBuyVehicle={(vehId) => {
              const res = buyVehicle(gameState, vehId);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onUpgradeWarehouse={() => {
              const res = upgradeWarehouse(gameState);
              setGameState(res.state);
              showToast(res.message, res.ok ? 'success' : 'warn');
            }}
            onDismissTutorial={() =>
              setGameState((prev) => ({ ...prev, tutorialStep: -1 }))
            }
          />
        </>
      )}

      {/* Random Event Decision Modal */}
      {gameState.phase === 'playing' && gameState.activeEvent && (
        <RandomEventModal
          event={gameState.activeEvent}
          onResolve={(choiceId) => {
            setGameState((prev) => resolveRandomEvent(prev, choiceId));
            showToast('Décision enregistrée et appliquée au chantier.', 'info');
          }}
        />
      )}

      {/* Daily Business Summary Modal */}
      {gameState.phase === 'playing' &&
        !gameState.activeEvent &&
        gameState.pendingDailyReport && (
          <DailySummaryModal
            report={gameState.pendingDailyReport}
            autoPause={gameState.autoPauseDailySummary}
            onToggleAutoPause={(val) =>
              setGameState((prev) => ({ ...prev, autoPauseDailySummary: val }))
            }
            onContinue={() =>
              setGameState((prev) => ({ ...prev, pendingDailyReport: null }))
            }
          />
        )}

      {/* Pause Modal */}
      {gameState.phase === 'paused' && (
        <PauseModal
          gameState={gameState}
          hasLocalSave={hasLocalSave}
          onResume={() => setGameState((prev) => ({ ...prev, phase: 'playing' }))}
          onSave={handleSaveLocal}
          onLoad={handleResumeSave}
          onRestart={handleStartNew}
          onReturnTitle={() =>
            setGameState((prev) => ({ ...prev, phase: 'title' }))
          }
        />
      )}

      {/* Objectives / Assumptions Modal */}
      {infoModal && (
        <InfoModal
          mode={infoModal}
          gameState={gameState}
          onClose={() => setInfoModal(null)}
        />
      )}

      {/* Victory / Bankruptcy Modal */}
      {(gameState.phase === 'victory' || gameState.phase === 'bankrupt') && (
        <OutcomeModal
          gameState={gameState}
          onRestart={handleStartNew}
          onReturnTitle={() => {
            const fresh = createInitialState(selectedScenarioId, seedInput);
            setGameState(fresh);
          }}
        />
      )}
    </main>
  );
}
