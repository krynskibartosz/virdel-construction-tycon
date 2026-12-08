'use client';

import React from 'react';
import {
  BookOpen,
  FastForward,
  HelpCircle,
  Pause,
  Play,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import type { GameState } from '@/lib/sim/types';

interface TopHudBarProps {
  gameState: GameState;
  onSetSpeed: (speed: 0 | 1 | 2 | 3) => void;
  onSaveLocal: () => void;
  onOpenObjectives: () => void;
  onOpenAssumptions: () => void;
  onOpenPauseMenu: () => void;
}

function formatHour(h: number): string {
  const whole = Math.floor(h);
  const mins = Math.floor((h - whole) * 60);
  return `${String(whole).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export default function TopHudBar({
  gameState,
  onSetSpeed,
  onSaveLocal,
  onOpenObjectives,
  onOpenAssumptions,
  onOpenPauseMenu,
}: TopHudBarProps) {
  const activeSites = gameState.sites.filter((s) => s.status === 'active').length;
  const completedObj = gameState.objectives.filter((o) => o.completed).length;
  const cashCritical = gameState.cash < 3000;

  return (
    <div className="pointer-events-none fixed top-0 inset-x-0 z-20 p-3 flex items-start justify-between gap-3">
      {/* Left: World-native Virdel financial & reputation plate */}
      <div className="pointer-events-auto flex items-center gap-4 bg-[#141B24]/95 border border-[#2C394A] rounded-lg px-4 py-2 shadow-lg">
        <div className="flex items-center gap-2.5 pr-3 border-r border-[#2A3646]">
          <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
            <rect x="1" y="1" width="26" height="26" rx="5" fill="#1D2A3A" stroke="#E69F24" strokeWidth="1.8" />
            <path d="M6 20V13L14 7L22 13V20H6Z" fill="#2B3D52" stroke="#F4F1EA" strokeWidth="1.4" />
            <rect x="11" y="14" width="6" height="6" fill="#E69F24" />
          </svg>
          <span
            className="text-sm font-bold tracking-tight text-[#F4F1EA] whitespace-nowrap hidden sm:inline"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Virdel SRL
          </span>
        </div>

        <div className="flex items-center gap-5">
          <div>
            <div className="text-[10px] font-medium text-[#95A3B3] leading-none mb-1">Trésorerie</div>
            <div
              data-testid="hud-cash"
              className={`text-base font-semibold font-mono tabular-nums leading-none whitespace-nowrap ${
                cashCritical ? 'text-[#F17165]' : 'text-[#F5F2EB]'
              }`}
            >
              {Math.round(gameState.cash).toLocaleString('fr-BE')} €
            </div>
          </div>

          <div className="hidden sm:block">
            <div className="text-[10px] font-medium text-[#95A3B3] leading-none mb-1">Réputation</div>
            <div
              data-testid="hud-reputation"
              className="text-base font-semibold font-mono tabular-nums leading-none text-[#E69F24]"
            >
              {Math.round(gameState.reputation)}/100
            </div>
          </div>

          <div className="hidden md:block">
            <div className="text-[10px] font-medium text-[#95A3B3] leading-none mb-1">Chantiers</div>
            <div className="text-sm font-semibold font-mono tabular-nums leading-none text-[#D6DEE8] whitespace-nowrap">
              {activeSites} actifs · {gameState.completedSitesCount}/5 livrés
            </div>
          </div>
        </div>
      </div>

      {/* Center: Day, Clock & Interactive Time Controls */}
      <div className="pointer-events-auto flex items-center gap-2.5 bg-[#141B24]/95 border border-[#2C394A] rounded-lg px-3.5 py-2 shadow-lg">
        <div className="pr-2.5 border-r border-[#2A3646]">
          <div className="text-[10px] font-medium text-[#95A3B3] leading-none mb-1">Calendrier</div>
          <div
            data-testid="hud-day-clock"
            className="text-sm font-semibold font-mono tabular-nums leading-none text-[#F4F1EA] whitespace-nowrap"
          >
            Jour {gameState.day} · {formatHour(gameState.hour)}
          </div>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Contrôle du temps">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSpeed(0);
            }}
            aria-label="Mettre le temps en pause"
            className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1 whitespace-nowrap ${
              gameState.speed === 0
                ? 'bg-[#E69F24] text-[#111720]'
                : 'bg-[#1D2734] text-[#D0D9E3] hover:bg-[#273445]'
            }`}
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSpeed(1);
            }}
            aria-label="Vitesse normale 1x"
            className={`px-2.5 py-1.5 rounded text-xs font-mono font-semibold transition-colors flex items-center gap-1 whitespace-nowrap ${
              gameState.speed === 1
                ? 'bg-[#E69F24] text-[#111720]'
                : 'bg-[#1D2734] text-[#D0D9E3] hover:bg-[#273445]'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            1×
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSpeed(2);
            }}
            aria-label="Vitesse rapide 2x"
            className={`px-2 py-1.5 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap hidden sm:inline-flex ${
              gameState.speed === 2
                ? 'bg-[#E69F24] text-[#111720]'
                : 'bg-[#1D2734] text-[#D0D9E3] hover:bg-[#273445]'
            }`}
          >
            2×
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSetSpeed(3);
            }}
            aria-label="Avance rapide 3x"
            className={`px-2.5 py-1.5 rounded text-xs font-mono font-semibold transition-colors flex items-center gap-1 whitespace-nowrap ${
              gameState.speed === 3
                ? 'bg-[#E69F24] text-[#111720]'
                : 'bg-[#1D2734] text-[#D0D9E3] hover:bg-[#273445]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            3×
          </button>
        </div>
      </div>

      {/* Right: Utility Actions (Objectives, Assumptions, Save, Menu) */}
      <div className="pointer-events-auto flex items-center gap-1.5 bg-[#141B24]/95 border border-[#2C394A] rounded-lg p-1.5 shadow-lg">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenObjectives();
          }}
          aria-label="Objectifs et tutoriel"
          className="px-2.5 py-1.5 rounded text-xs font-medium text-[#E5ECF4] hover:bg-[#222E3D] transition-colors flex items-center gap-1.5 whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5 text-[#E69F24]" />
          <span className="hidden lg:inline">Objectifs</span>
          <span className="font-mono tabular-nums text-[#E69F24]">
            {completedObj}/{gameState.objectives.length}
          </span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenAssumptions();
          }}
          aria-label="Règles et hypothèses de simulation"
          className="p-2 rounded text-[#C7D1DC] hover:text-[#F4F1EA] hover:bg-[#222E3D] transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onSaveLocal();
          }}
          aria-label="Sauvegarder la partie localement"
          className="p-2 rounded text-[#C7D1DC] hover:text-[#F4F1EA] hover:bg-[#222E3D] transition-colors"
        >
          <Save className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenPauseMenu();
          }}
          aria-label="Menu pause et options"
          className="p-2 rounded text-[#C7D1DC] hover:text-[#F4F1EA] hover:bg-[#222E3D] transition-colors"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
