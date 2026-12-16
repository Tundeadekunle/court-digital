'use client';

import React, { useState } from 'react';
import { ArrowUpRight, Flame, Plus, Search, Shield, ThumbsUp, Users } from 'lucide-react';
import type { CourtCase, CourtCategory } from '@/types';
import { CATEGORY_LABELS } from '@/data/seedData';
import { soundEngine } from '@/utils/soundEngine';

interface DocketFeedProps {
  cases: CourtCase[];
  activeCaseId: string;
  onEnterCase: (caseId: string) => void;
  onUpvoteCase: (caseId: string) => void;
  onFileNew: () => void;
  onAcceptDefender: (caseId: string) => void;
}

export const DocketFeed: React.FC<DocketFeedProps> = ({
  cases,
  activeCaseId,
  onEnterCase,
  onUpvoteCase,
  onFileNew,
  onAcceptDefender,
}) => {
  const [selectedCat, setSelectedCat] = useState<'all' | CourtCategory>('all');
  const [query, setQuery] = useState('');

  const filtered = cases.filter((c) => {
    const matchesCat = selectedCat === 'all' || c.category === selectedCat;
    const q = query.trim().toLowerCase();
    const matchesQ =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.courtName.toLowerCase().includes(q) ||
      c.plaintiffHandle.toLowerCase().includes(q) ||
      c.defenseHandle.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const defenderCase = cases.find((c) => c.needsDefender) ?? cases[cases.length - 1];

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <section className="rounded-3xl court-stage-bg border border-[#d4a44f]/30 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono-code text-[#f5c25b] uppercase tracking-wider">
              <Flame className="w-4 h-4" />
              Public Intake &amp; Live Chambers
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#fbf6ee] mt-1">
              Today’s Court Docket
            </h1>
            <p className="text-xs sm:text-sm text-[#f4e8d6]/75 mt-1">
              Pick any everyday dispute below to load it straight into the 3-zone Holographic Courtroom.
            </p>
          </div>
          <button
            onClick={() => {
              soundEngine.playPing(720);
              onFileNew();
            }}
            className="px-4 py-2.5 rounded-xl hud-teal text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-110 transition-all"
          >
            <Plus className="w-4 h-4" />
            File a New Case
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', 'etiquette', 'food', 'roommate', 'dating', 'chat'] as const).map((cat) => {
              const active = selectedCat === cat;
              return (
                <button
                  key={cat}
                  onClick={() => {
                    soundEngine.playPing(580);
                    setSelectedCat(cat);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border ${
                    active
                      ? 'hud-amber'
                      : 'bg-black/35 border-white/15 text-[#f4e8d6]/75 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#f4e8d6]/50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cases or handles..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-[#fbf6ee] placeholder:text-[#f4e8d6]/45 focus:outline-none focus:border-[#2dd4bf]"
            />
          </div>
        </div>
      </section>

      {/* Cases Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => {
          const isLive = c.status === 'LIVE NOW';
          const isCurrent = c.id === activeCaseId;
          return (
            <article
              key={c.id}
              className={`rounded-2xl bg-[#1a110b] border p-5 flex flex-col justify-between gap-4 transition-all hover:border-[#d4a44f]/60 ${
                isCurrent ? 'border-[#2dd4bf]/70 shadow-[0_0_24px_rgba(45,212,191,0.12)]' : 'border-[#d4a44f]/20'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                        isLive ? 'hud-coral' : 'hud-teal'
                      }`}
                    >
                      {c.status}
                    </span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/20 text-[#2dd4bf] font-bold">
                        On Stage
                      </span>
                    )}
                  </div>
                  <span className="font-mono-code text-[#f4e8d6]/65">
                    CASE #{c.id} · {c.mode}
                  </span>
                </div>

                <h2 className="text-base font-extrabold text-[#fbf6ee] leading-snug">"{c.title}"</h2>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#f4e8d6]/75">
                  <span className="font-semibold text-[#2dd4bf]">{c.plaintiffHandle}</span>
                  <span>vs.</span>
                  <span className="font-semibold text-[#f47284]">{c.defenseHandle}</span>
                  <span className="text-[#f4e8d6]/45">·</span>
                  <span>{c.courtName}</span>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-white/10">
                {/* Live Verdict Split Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#f4e8d6]/70">Live Courtroom Lean</span>
                    <span className="font-mono-code font-bold text-[#fb7185]">{c.guiltyPct}% Guilty</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden flex border border-white/10">
                    <div className="h-full bg-[#f47284]" style={{ width: `${c.guiltyPct}%` }} />
                    <div className="h-full bg-[#2dd4bf]" style={{ width: `${100 - c.guiltyPct}%` }} />
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs text-[#f4e8d6]/65">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#f5c25b]" />
                      {c.galleryCount.toLocaleString()}
                    </span>
                    <button
                      onClick={() => {
                        soundEngine.playPing(680);
                        onUpvoteCase(c.id);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-[#fbf6ee] font-semibold transition-colors"
                    >
                      <ThumbsUp className="w-3 h-3 text-[#2dd4bf]" />
                      {c.upvotes}
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      soundEngine.playGavel();
                      onEnterCase(c.id);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
                      isLive ? 'hud-amber hover:brightness-110' : 'bg-white/10 hover:bg-white/20 text-[#fbf6ee] border border-white/15'
                    }`}
                  >
                    Enter Holo-Court
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl bg-[#1a110b] border border-white/10 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[#fbf6ee]">No cases match "{query}".</p>
          <p className="text-xs text-[#f4e8d6]/65">Bring your own everyday dispute to the bench!</p>
        </div>
      )}

      {/* Volunteer Defense Counsel Callout */}
      {defenderCase && (
        <section className="rounded-2xl holo-glass border border-[#f5c25b]/45 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#f5c25b]">
              <Shield className="w-4 h-4" />
              Public Defender Needed · +150 Legal Career XP
            </div>
            <h3 className="text-base font-extrabold text-[#fbf6ee]">"{defenderCase.title}"</h3>
            <p className="text-xs text-[#f4e8d6]/75">
              Plaintiff {defenderCase.plaintiffHandle} has submitted Exhibits. Step up to the Right Holographic Podium as Defense Counsel!
            </p>
          </div>
          <button
            onClick={() => {
              soundEngine.playSustained();
              onAcceptDefender(defenderCase.id);
            }}
            className="px-4 py-2.5 rounded-xl hud-amber text-xs font-extrabold hover:brightness-110 transition-all shrink-0"
          >
            Take Defense Podium (+150 XP)
          </button>
        </section>
      )}
    </div>
  );
};
