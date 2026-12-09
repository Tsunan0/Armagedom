import React from 'react';
import { BookOpen, Compass, Sparkles, UserPlus } from 'lucide-react';
import { RoadEventDefinition } from '../game/types';

interface RoadEventModalProps {
  event: RoadEventDefinition;
  rosterCount: number;
  onSelectChoice: (choiceId: string) => void;
}

const REGION_ACCENT: Record<RoadEventDefinition['clue']['regionTag'], string> = {
  Glastheim: 'text-violet-300',
  Rekenber: 'text-sky-300',
  Morroc: 'text-amber-300',
};

export const RoadEventModal: React.FC<RoadEventModalProps> = ({
  event,
  rosterCount,
  onSelectChoice,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#090706]/85 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-amber-500/55 bg-[#14110f] p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-[#2e2217] pb-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/15 text-amber-300 shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              {event.subtitle}
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#f7f1e3] mt-0.5">
              {event.title}
            </h2>
          </div>
        </div>

        {/* Narrative */}
        <p className="text-xs sm:text-sm text-[#e7ded0] leading-relaxed">
          {event.narrative}
        </p>

        {/* Lore Clue Preview */}
        <div className="rounded-lg border border-[#3c2f21] bg-[#1a1510] px-3.5 py-2.5 space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="text-[#f4efe6]">Pista para o Diário de Rumores:</span>
            <span className={REGION_ACCENT[event.clue.regionTag]}>
              {event.clue.regionTag} · {event.clue.title}
            </span>
          </div>
          <p className="text-[11px] text-[#b7ab98] leading-snug">
            {event.clue.summary}
          </p>
        </div>

        {/* Choices */}
        <div className="space-y-2.5 pt-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
            Escolha como a companhia reage:
          </div>
          {event.choices.map((choice) => {
            const isRecruitFull = choice.kind === 'recruit_hero' && rosterCount >= 6;
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => onSelectChoice(choice.id)}
                className="w-full rounded-lg border border-[#4a3723] bg-[#1b1510] p-3.5 text-left hover:border-amber-400 hover:bg-[#241c14] transition cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-amber-200 flex items-center gap-1.5">
                    {choice.kind === 'recruit_hero' ? (
                      <UserPlus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    )}
                    {choice.label}
                  </span>
                </div>
                <p className="text-[11px] text-[#cbbca6] leading-snug">
                  {isRecruitFull
                    ? 'Elenco já completo (6/6): recebe +25 Ouro e +2 Fragmentos de Forja em agradecimento.'
                    : choice.effectHint}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
