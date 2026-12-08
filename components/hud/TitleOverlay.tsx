'use client';

import React from 'react';
import { Play, RotateCcw, Shuffle } from 'lucide-react';
import { SCENARIOS } from '@/lib/sim/catalog';

interface TitleOverlayProps {
  selectedScenarioId: string;
  seedInput: string;
  hasLocalSave: boolean;
  savedSummary: string | null;
  onSelectScenario: (id: string) => void;
  onSeedChange: (seed: string) => void;
  onRandomizeSeed: () => void;
  onStartNew: () => void;
  onResumeSave: () => void;
}

export default function TitleOverlay({
  selectedScenarioId,
  seedInput,
  hasLocalSave,
  savedSummary,
  onSelectScenario,
  onSeedChange,
  onRandomizeSeed,
  onStartNew,
  onResumeSave,
}: TitleOverlayProps) {
  const activeScenario = SCENARIOS.find((s) => s.id === selectedScenarioId) || SCENARIOS[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-10">
      {/* Subtle left architectural scrim so title lockup reads effortlessly over the live 3D Belgian district */}
      <div
        aria-hidden="true"
        className="fixed inset-y-0 left-0 w-full md:w-[540px] bg-gradient-to-r from-[#101720]/94 via-[#101720]/82 to-transparent pointer-events-none"
      />

      {/* Main asymmetric left-third title panel */}
      <div className="relative z-10 max-w-[430px] my-auto pointer-events-auto">
        {/* Custom inline SVG architectural crest lockup */}
        <div className="flex items-center gap-3.5 mb-5">
          <svg
            viewBox="0 0 48 48"
            className="w-12 h-12 shrink-0"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="2"
              width="44"
              height="44"
              rx="8"
              fill="#18222F"
              stroke="#E69F24"
              strokeWidth="2.5"
            />
            {/* Isometric Belgian gable + crane boom emblem */}
            <path d="M11 33V22L24 12L37 22V33H11Z" fill="#273649" stroke="#F4F1EA" strokeWidth="2" />
            <path d="M18 33V24H25V33" fill="#E69F24" />
            <path d="M29 18L39 11M35 14V24" stroke="#E69F24" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="29" y="24" width="5" height="5" fill="#F4F1EA" />
          </svg>
          <div>
            <h1
              className="text-3xl md:text-4xl font-bold tracking-tight text-[#F7F4EC] leading-[1.05]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Virdel Construction
              <span className="block text-[#E69F24]">Tycoon</span>
            </h1>
          </div>
        </div>

        <p className="text-sm text-[#D1D9E2] leading-relaxed mb-6">
          Dirigez une PME belge de rénovation à Namur : préparez vos devis, gérez vos équipes,
          commandez vos matériaux et faites évoluer vos chantiers en 3D.
        </p>

        {/* Scenario selector */}
        <div className="space-y-2 mb-5">
          <div className="text-xs font-medium text-[#A8B4C2]">Scénario de départ</div>
          <div className="grid grid-cols-1 gap-2">
            {SCENARIOS.map((sc) => {
              const selected = sc.id === selectedScenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScenario(sc.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                    selected
                      ? 'bg-[#1D2836] border-[#E69F24] text-[#F7F4EC]'
                      : 'bg-[#141C26]/90 border-[#2B3746] text-[#C6D0DC] hover:border-[#536478]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{sc.name}</span>
                    <span className="text-xs font-mono tabular-nums text-[#E69F24]">
                      {sc.startingCash.toLocaleString('fr-BE')} € · {sc.difficultyLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#9BA8B7] mt-0.5 leading-snug">{sc.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Deterministic seed field */}
        <div className="mb-6">
          <label htmlFor="seed-input" className="block text-xs font-medium text-[#A8B4C2] mb-1.5">
            Graine déterministe (scénario reproductible)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="seed-input"
              type="text"
              value={seedInput}
              onChange={(e) => onSeedChange(e.target.value)}
              placeholder={activeScenario.defaultSeed}
              className="flex-1 bg-[#121923] border border-[#2E3B4B] rounded-lg px-3 py-2 text-sm font-mono text-[#F4F1EA] focus:outline-none focus:border-[#E69F24]"
            />
            <button
              type="button"
              onClick={onRandomizeSeed}
              aria-label="Générer une nouvelle graine"
              className="px-3 py-2 rounded-lg bg-[#1C2532] border border-[#2E3B4B] text-[#D7DFE8] hover:border-[#E69F24] transition-colors flex items-center gap-1.5 text-xs whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Aléatoire
            </button>
          </div>
        </div>

        {/* Primary & Secondary CTAs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStartNew}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#E69F24] hover:bg-[#F0AD35] text-[#111720] font-semibold text-sm shadow-lg transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Lancer la partie
          </button>

          {hasLocalSave && (
            <button
              type="button"
              onClick={onResumeSave}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#1B2532] hover:bg-[#243244] border border-[#3B4C60] text-[#F4F1EA] font-medium text-sm transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reprendre
            </button>
          )}
        </div>

        {hasLocalSave && savedSummary && (
          <p className="text-xs text-[#9BA8B7] mt-2 font-mono tabular-nums">
            Sauvegarde locale : {savedSummary}
          </p>
        )}
      </div>

      {/* Bottom borderless control hint */}
      <div className="relative z-10 flex justify-end">
        <div className="text-xs font-medium text-[#182330] tracking-wide bg-[#E8EFF5]/85 px-3 py-1 rounded">
          Glisser : Caméra · Molette : Zoom · Clic : Inspecter · Espace : Pause · H : Masquer l’interface
        </div>
      </div>
    </div>
  );
}
