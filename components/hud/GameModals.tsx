'use client';

import React from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  HelpCircle,
  Play,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { BANKRUPTCY_LIMIT } from '@/lib/sim/engine';
import type { DailyReport, GameState, RandomEvent } from '@/lib/sim/types';

interface EventModalProps {
  event: RandomEvent;
  onResolve: (choiceId: string) => void;
}

export function RandomEventModal({ event, onResolve }: EventModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1017]/75 p-4"
    >
      <div className="w-full max-w-lg bg-[#161E29] border border-[#3B4B5E] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#221A17] border-b border-[#4A2E25] flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-[#E88438] shrink-0" />
          <div>
            <div className="text-xs text-[#E8A068] font-medium">
              Aléa de chantier · Jour {event.day}
            </div>
            <h2 id="event-modal-title" className="text-lg font-bold text-[#F7F4EC]">
              {event.title}
            </h2>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-[#D1DAE4] leading-relaxed">{event.description}</p>

          <div className="space-y-2.5">
            {event.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onResolve(c.id)}
                className="w-full text-left p-4 rounded-lg bg-[#1D2735] hover:bg-[#253244] border border-[#344457] hover:border-[#E69F24] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F7F4EC]">{c.label}</span>
                  {c.cashDelta !== 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        c.cashDelta < 0 ? 'text-[#F17A6D]' : 'text-[#5FD090]'
                      }`}
                    >
                      {c.cashDelta > 0 ? '+' : ''}
                      {c.cashDelta.toLocaleString('fr-BE')} €
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#A5B3C2] mt-1">{c.consequenceSummary}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface DailySummaryModalProps {
  report: DailyReport;
  autoPause: boolean;
  onToggleAutoPause: (val: boolean) => void;
  onContinue: () => void;
}

export function DailySummaryModal({
  report,
  autoPause,
  onToggleAutoPause,
  onContinue,
}: DailySummaryModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-summary-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1017]/70 p-4"
    >
      <div className="w-full max-w-xl bg-[#161E29] border border-[#324154] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2A3747] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="w-5 h-5 text-[#E69F24]" />
            <div>
              <div className="text-xs text-[#9AA8B8]">Clôture journalière (17:00)</div>
              <h2 id="daily-summary-title" className="text-lg font-bold text-[#F7F4EC]">
                Bilan du Jour {report.day}
              </h2>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#9AA8B8]">Flux net du jour</div>
            <div
              className={`text-base font-mono font-bold tabular-nums ${
                report.netCashFlow >= 0 ? 'text-[#5FD090]' : 'text-[#F17A6D]'
              }`}
            >
              {report.netCashFlow >= 0 ? '+' : ''}
              {Math.round(report.netCashFlow).toLocaleString('fr-BE')} €
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Financial breakdown grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
              <div className="text-[11px] text-[#95A4B4]">Encaissements</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-[#5FD090] mt-1">
                +{Math.round(report.revenueCollected).toLocaleString('fr-BE')} €
              </div>
            </div>
            <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
              <div className="text-[11px] text-[#95A4B4]">Salaires équipe</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-[#F4F1EA] mt-1">
                -{Math.round(report.laborCost).toLocaleString('fr-BE')} €
              </div>
            </div>
            <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
              <div className="text-[11px] text-[#95A4B4]">Achats matériaux</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-[#F4F1EA] mt-1">
                -{Math.round(report.materialCost).toLocaleString('fr-BE')} €
              </div>
            </div>
            <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
              <div className="text-[11px] text-[#95A4B4]">Charges fixes & parc</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-[#F4F1EA] mt-1">
                -{Math.round(report.fixedOverhead).toLocaleString('fr-BE')} €
              </div>
            </div>
            <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
              <div className="text-[11px] text-[#95A4B4]">Coûts aléas</div>
              <div className="text-sm font-mono font-semibold tabular-nums text-[#F4F1EA] mt-1">
                -{Math.round(report.eventCosts).toLocaleString('fr-BE')} €
              </div>
            </div>
            <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
              <div className="text-[11px] text-[#95A4B4]">Trésorerie clôture</div>
              <div className="text-sm font-mono font-bold tabular-nums text-[#E69F24] mt-1">
                {Math.round(report.closingCash).toLocaleString('fr-BE')} €
              </div>
            </div>
          </div>

          {/* Site progress snapshots */}
          {report.siteSnapshots.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#A5B3C2]">Avancement des chantiers</div>
              <div className="divide-y divide-[#253140] border border-[#253140] rounded-lg bg-[#111822]">
                {report.siteSnapshots.map((snap) => (
                  <div key={snap.siteId} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#F4F1EA]">{snap.name}</div>
                      {snap.blockedReason && (
                        <div className="text-[11px] text-[#F17A6D]">{snap.blockedReason}</div>
                      )}
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs">
                      <span className="text-[#F4F1EA] font-semibold">{snap.progress} %</span>
                      {snap.deltaProgress > 0 && (
                        <span className="text-[#5FD090] ml-2">+{snap.deltaProgress} %</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#A5B3C2]">Faits marquants</div>
            <ul className="text-xs text-[#CED7E0] space-y-1">
              {report.notes.slice(0, 4).map((n, i) => (
                <li key={i}>• {n}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#263242]">
            <label className="flex items-center gap-2 text-xs text-[#A5B3C2] cursor-pointer">
              <input
                type="checkbox"
                checked={autoPause}
                onChange={(e) => onToggleAutoPause(e.target.checked)}
                className="rounded border-[#46576B] bg-[#10161F] accent-[#E69F24]"
              />
              Afficher le bilan chaque soir
            </label>

            <button
              type="button"
              onClick={onContinue}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Démarrer le Jour {report.day + 1}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PauseModalProps {
  gameState: GameState;
  hasLocalSave: boolean;
  onResume: () => void;
  onSave: () => void;
  onLoad: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  gameState,
  hasLocalSave,
  onResume,
  onSave,
  onLoad,
  onRestart,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1017]/75 p-4"
    >
      <div className="w-full max-w-md bg-[#161E29] border border-[#324154] rounded-xl shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-[#9AA8B8] font-mono">Graine : {gameState.seed}</div>
            <h2 id="pause-modal-title" className="text-xl font-bold text-[#F7F4EC]">
              Simulation en pause
            </h2>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Fermer la pause"
            className="p-2 rounded-lg text-[#9AA8B8] hover:text-[#F4F1EA] hover:bg-[#232F3F]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
            <div className="text-[11px] text-[#95A4B4]">Jour</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#F4F1EA]">
              {gameState.day}
            </div>
          </div>
          <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
            <div className="text-[11px] text-[#95A4B4]">Trésorerie</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#E69F24]">
              {Math.round(gameState.cash / 1000)}k €
            </div>
          </div>
          <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
            <div className="text-[11px] text-[#95A4B4]">Livrés</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#5FD090]">
              {gameState.completedSitesCount}/5
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] font-semibold text-sm transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            Reprendre la partie
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSave}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#1E2937] hover:bg-[#273547] border border-[#344457] text-[#F4F1EA] text-xs font-medium"
            >
              <Save className="w-3.5 h-3.5" />
              Sauvegarder
            </button>
            <button
              type="button"
              disabled={!hasLocalSave}
              onClick={onLoad}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#1E2937] hover:bg-[#273547] disabled:opacity-40 border border-[#344457] text-[#F4F1EA] text-xs font-medium"
            >
              <Upload className="w-3.5 h-3.5" />
              Charger sauvegarde
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-transparent hover:bg-[#202B3A] border border-[#2F3D4F] text-[#C8D2DE] text-xs font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Recommencer
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-transparent hover:bg-[#202B3A] border border-[#2F3D4F] text-[#C8D2DE] text-xs font-medium"
            >
              Écran titre
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface InfoModalProps {
  mode: 'objectives' | 'assumptions';
  gameState: GameState;
  onClose: () => void;
}

export function InfoModal({ mode, gameState, onClose }: InfoModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1017]/75 p-4"
    >
      <div className="w-full max-w-2xl max-h-[84vh] flex flex-col bg-[#161E29] border border-[#324154] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2A3747] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {mode === 'objectives' ? (
              <BookOpen className="w-5 h-5 text-[#E69F24]" />
            ) : (
              <HelpCircle className="w-5 h-5 text-[#E69F24]" />
            )}
            <h2 id="info-modal-title" className="text-lg font-bold text-[#F7F4EC]">
              {mode === 'objectives'
                ? 'Objectifs & Guide de démarrage'
                : 'Hypothèses & Règles de la simulation'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="p-2 rounded-lg text-[#9AA8B8] hover:text-[#F4F1EA] hover:bg-[#232F3F]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm text-[#D1DAE4]">
          {mode === 'objectives' ? (
            <>
              <div className="bg-[#111822] border border-[#253140] rounded-lg p-4 space-y-2">
                <div className="text-xs font-semibold text-[#E69F24]">
                  Démarrage rapide en 4 étapes
                </div>
                <ol className="text-xs space-y-1.5 text-[#CBD4DF] list-decimal list-inside">
                  <li>
                    Ouvrez l’onglet <strong>Devis</strong>, ajustez votre marge (16–22 % conseillé) et
                    soumettez une offre sur un premier chantier.
                  </li>
                  <li>
                    Dans <strong>Chantiers</strong> ou <strong>Équipe</strong>, affectez 2 ou 3
                    ouvriers et votre échafaudage au chantier actif.
                  </li>
                  <li>
                    Dans <strong>Logistique</strong>, transférez les matériaux du dépôt ou commandez
                    chez BricoMat / TechniPro : votre camionnette les livre en 3D.
                  </li>
                  <li>
                    Facturez l’acompte dès <strong>50 %</strong> puis le solde final à{' '}
                    <strong>100 %</strong> pour financer vos prochains recrutements.
                  </li>
                </ol>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#A5B3C2]">
                  Jalons de progression de l’entreprise
                </div>
                {gameState.objectives.map((obj) => (
                  <div
                    key={obj.id}
                    className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
                      obj.completed
                        ? 'bg-[#132920] border-[#2E6E4E]'
                        : 'bg-[#111822] border-[#263242]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          obj.completed ? 'text-[#5FD090]' : 'text-[#546476]'
                        }`}
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#F4F1EA]">{obj.title}</div>
                        <div className="text-xs text-[#A5B3C2] mt-0.5">{obj.description}</div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs shrink-0">
                      <div className="text-[#E69F24]">
                        +{obj.rewardCash.toLocaleString('fr-BE')} €
                      </div>
                      <div className="text-[#9AA8B8]">+{obj.rewardReputation} rép.</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="bg-[#111822] border border-[#253140] rounded-lg p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#F4F1EA]">
                  1. Déterminisme & Graines reproductibles
                </h3>
                <p className="text-[#B8C4D2]">
                  Toutes les probabilités (acceptation des devis, déclenchement d’aléas) utilisent un
                  générateur pseudo-aléatoire Mulberry32 initialisé par le scénario et la graine ({gameState.seed}).
                  Deux parties lancées avec la même graine et les mêmes décisions produisent exactement
                  les mêmes résultats.
                </p>
              </div>

              <div className="bg-[#111822] border border-[#253140] rounded-lg p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#F4F1EA]">
                  2. Productivité des chantiers & Matériaux
                </h3>
                <p className="text-[#B8C4D2]">
                  Chaque chantier comporte 4 phases séquentielles. Un ouvrier dont la spécialité
                  correspond à la phase active travaille <strong>+24 %</strong> plus vite. Chaque niveau
                  de compétence ajoute <strong>+16 %</strong>. Les matériaux de la phase doivent être
                  présents sur place avant que le travail n’avance. La cadence <em>Intensive</em>{' '}
                  accélère le rythme de +20 %, mais augmente les salaires de +14 % et réduit légèrement
                  le moral et la qualité cible.
                </p>
              </div>

              <div className="bg-[#111822] border border-[#253140] rounded-lg p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#F4F1EA]">
                  3. Trésorerie, Facturation & Faillite
                </h3>
                <p className="text-[#B8C4D2]">
                  À 17h00 chaque jour ouvré (08:00–17:00), les salaires journaliers, frais fixes du
                  dépôt et entretien du matériel sont prélevés. Les acomptes (40 % dès 50 % d’avancement)
                  sont réglés sous 2 jours ; les soldes finaux sous 3 jours, avec bonus qualité (+4 % si
                  qualité ≥ 90) ou pénalité par jour de retard. Si votre trésorerie descend sous{' '}
                  <strong>{BANKRUPTCY_LIMIT.toLocaleString('fr-BE')} €</strong>, l’entreprise fait faillite.
                </p>
              </div>

              <div className="bg-[#111822] border border-[#253140] rounded-lg p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#F4F1EA]">
                  4. Fictions & Confidentialité
                </h3>
                <p className="text-[#B8C4D2]">
                  Toutes les entreprises, personnes, adresses et montants sont entièrement fictifs. Les
                  sauvegardes sont stockées uniquement dans votre navigateur (<code>localStorage</code>).
                  Aucune donnée n’est envoyée vers un service externe, sauf si vous cliquez explicitement
                  sur le conseiller IA optionnel.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface OutcomeModalProps {
  gameState: GameState;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export function OutcomeModal({ gameState, onRestart, onReturnTitle }: OutcomeModalProps) {
  const isVictory = gameState.phase === 'victory';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1017]/82 p-4"
    >
      <div className="w-full max-w-lg bg-[#161E29] border border-[#3B4B5E] rounded-xl shadow-2xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          {isVictory ? (
            <Award className="w-8 h-8 text-[#E69F24] shrink-0" />
          ) : (
            <AlertTriangle className="w-8 h-8 text-[#F17165] shrink-0" />
          )}
          <div>
            <div className="text-xs font-medium text-[#A5B3C2]">
              {isVictory ? 'Objectif stratégique atteint' : 'Cessation de paiement'}
            </div>
            <h2 id="outcome-modal-title" className="text-2xl font-bold text-[#F7F4EC]">
              {isVictory ? 'Virdel devient référence régionale !' : 'Faillite de l’entreprise'}
            </h2>
          </div>
        </div>

        <p className="text-sm text-[#CFD8E2] leading-relaxed">
          {isVictory
            ? `En ${gameState.day} jours ouvrés, vous avez transformé votre petit dépôt en entreprise de rénovation reconnue en Wallonie avec ${gameState.completedSitesCount} chantiers livrés.`
            : `Votre découvert a dépassé le seuil autorisé de ${BANKRUPTCY_LIMIT.toLocaleString(
                'fr-BE'
              )} € au Jour ${gameState.day}. Surveillez le décalage entre achats de matériaux et encaissements clients.`}
        </p>

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
            <div className="text-[11px] text-[#95A4B4]">Trésorerie finale</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#E69F24] mt-1">
              {Math.round(gameState.cash).toLocaleString('fr-BE')} €
            </div>
          </div>
          <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
            <div className="text-[11px] text-[#95A4B4]">Chantiers livrés</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#5FD090] mt-1">
              {gameState.completedSitesCount}/5
            </div>
          </div>
          <div className="bg-[#111822] border border-[#253140] rounded-lg p-3">
            <div className="text-[11px] text-[#95A4B4]">Réputation</div>
            <div className="text-base font-mono font-bold tabular-nums text-[#F4F1EA] mt-1">
              {Math.round(gameState.reputation)}/100
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] font-semibold text-sm transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Rejouer la graine
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-4 py-2.5 rounded-lg bg-[#1E2937] hover:bg-[#273547] border border-[#344457] text-[#F4F1EA] text-sm font-medium"
          >
            Écran titre
          </button>
        </div>
      </div>
    </div>
  );
}
