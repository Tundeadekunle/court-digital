'use client';

import React, { useState } from 'react';
import { BookOpen, Download, RefreshCw, Scale, Search, Sparkles } from 'lucide-react';
import type { CourtCase, PrecedentItem } from '@/types';
import { soundEngine } from '@/utils/soundEngine';

interface VerdictPrecedentsProps {
  activeCase: CourtCase;
  guiltyPct: number;
  precedents: PrecedentItem[];
  onCitePrecedent: (p: PrecedentItem) => void;
  onCodifyCase: (isGuilty: boolean) => void;
  onToast: (msg: string) => void;
}

export const VerdictPrecedents: React.FC<VerdictPrecedentsProps> = ({
  activeCase,
  guiltyPct,
  precedents,
  onCitePrecedent,
  onCodifyCase,
  onToast,
}) => {
  const [flipPreview, setFlipPreview] = useState(false);
  const [search, setSearch] = useState('');

  const effectiveGuiltyPct = flipPreview ? 100 - guiltyPct : guiltyPct;
  const isGuilty = effectiveGuiltyPct >= 50;
  const winPct = isGuilty ? effectiveGuiltyPct : 100 - effectiveGuiltyPct;
  const juryGuiltySeats = Math.max(1, Math.min(11, Math.round((effectiveGuiltyPct / 100) * 12)));

  const filteredPrecedents = precedents.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.summary.toLowerCase().includes(q) ||
      p.courtName.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q)
    );
  });

  // Render a crisp shareable PNG Verdict Card directly via HTML5 Canvas
  const handleExportPng = () => {
    soundEngine.playSustained();
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background mahogany gradient
    const bg = ctx.createLinearGradient(0, 0, 0, 1080);
    bg.addColorStop(0, '#1e120b');
    bg.addColorStop(0.5, '#2c1a0f');
    bg.addColorStop(1, '#100805');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 720, 1080);

    // Gold border
    ctx.strokeStyle = '#d4a44f';
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, 664, 1024);

    // Header
    ctx.fillStyle = '#f5c25b';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`THE DOCKET · CASE #${activeCase.id}`, 64, 96);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(activeCase.courtName.toUpperCase(), 64, 134);

    // Wrap Title
    ctx.fillStyle = '#fbf6ee';
    ctx.font = 'bold 38px sans-serif';
    const words = `"${activeCase.title}"`.split(' ');
    let line = '';
    let y = 220;
    for (const w of words) {
      const test = line + w + ' ';
      if (ctx.measureText(test).width > 590) {
        ctx.fillText(line.trim(), 64, y);
        line = w + ' ';
        y += 50;
      } else {
        line = test;
      }
    }
    ctx.fillText(line.trim(), 64, y);

    // Ruling Stamp
    ctx.save();
    ctx.translate(360, y + 125);
    ctx.rotate(-0.06);
    ctx.fillStyle = isGuilty ? 'rgba(244,114,132,0.18)' : 'rgba(45,212,191,0.18)';
    ctx.strokeStyle = isGuilty ? '#f47284' : '#2dd4bf';
    ctx.lineWidth = 5;
    ctx.fillRect(-210, -48, 420, 96);
    ctx.strokeRect(-210, -48, 420, 96);
    ctx.fillStyle = isGuilty ? '#fb7185' : '#2dd4bf';
    ctx.font = '900 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${isGuilty ? 'GUILTY' : 'NOT GUILTY'} · ${winPct}%`, 0, 15);
    ctx.restore();

    // Split bar
    const barY = y + 235;
    ctx.fillStyle = '#f47284';
    ctx.fillRect(64, barY, Math.round(592 * (effectiveGuiltyPct / 100)), 20);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(
      64 + Math.round(592 * (effectiveGuiltyPct / 100)),
      barY,
      592 - Math.round(592 * (effectiveGuiltyPct / 100)),
      20
    );

    // Sentence box
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(64, barY + 60, 592, 180);
    ctx.fillStyle = '#f5c25b';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('OFFICIAL SENTENCE', 90, barY + 102);

    ctx.fillStyle = '#fbf6ee';
    ctx.font = '600 26px sans-serif';
    const sText = isGuilty
      ? activeCase.proposedSentence
      : 'Acquitted! Case dismissed under everyday reasonable custom.';
    const sWords = sText.split(' ');
    let sLine = '';
    let sy = barY + 146;
    for (const sw of sWords) {
      const test = sLine + sw + ' ';
      if (ctx.measureText(test).width > 530) {
        ctx.fillText(sLine.trim(), 90, sy);
        sLine = sw + ' ';
        sy += 36;
      } else {
        sLine = test;
      }
    }
    ctx.fillText(sLine.trim(), 90, sy);

    // Footer
    ctx.fillStyle = '#d4a44f';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('THE-DOCKET.APP · BOOK OF PRECEDENTS', 64, 1004);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `verdict-case-${activeCase.id}.png`;
    a.click();
    onToast(`Downloaded Verdict Card PNG for Case #${activeCase.id}!`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT 5 COLS: SHAREABLE 9:16 VERDICT CARD */}
      <section className="lg:col-span-5 rounded-3xl court-stage-bg border border-[#d4a44f]/40 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-mono-code font-bold uppercase text-[#f5c25b]">
              Active Case Export
            </span>
            <h2 className="font-display text-lg font-bold text-[#fbf6ee]">Official Verdict Card</h2>
          </div>
          <button
            onClick={() => {
              soundEngine.playPing(660);
              setFlipPreview((f) => !f);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-[#fbf6ee] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#2dd4bf]" />
            Flip Ruling
          </button>
        </div>

        {/* Social-Ready Holographic Verdict Card */}
        <div className="holo-glass rounded-2xl p-5 space-y-4 border border-[#d4a44f]/50">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono-code font-bold text-[#f5c25b]">THE DOCKET · CASE #{activeCase.id}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[#fbf6ee] font-semibold">
              {activeCase.courtName.split(' ')[0]} Law
            </span>
          </div>

          <h3 className="text-base font-extrabold text-[#fbf6ee] leading-snug">"{activeCase.title}"</h3>

          {/* Dramatic Verdict Stamp */}
          <div className="py-2 flex justify-center">
            <div
              className={`px-5 py-2.5 rounded-2xl border-2 font-display font-extrabold text-xl tracking-widest uppercase -rotate-3 transition-all ${
                isGuilty
                  ? 'border-[#fb7185] bg-[#f47284]/20 text-[#fb7185] shadow-[0_0_24px_rgba(244,114,132,0.35)]'
                  : 'border-[#2dd4bf] bg-[#2dd4bf]/20 text-[#2dd4bf] shadow-[0_0_24px_rgba(45,212,191,0.35)]'
              }`}
            >
              {isGuilty ? 'GUILTY' : 'NOT GUILTY'} · {winPct}%
            </div>
          </div>

          {/* Vote Split Bar */}
          <div className="space-y-1.5">
            <div className="w-full h-2.5 rounded-full bg-black/50 overflow-hidden flex border border-white/15">
              <div className="h-full bg-[#f47284] transition-all duration-300" style={{ width: `${effectiveGuiltyPct}%` }} />
              <div className="h-full bg-[#2dd4bf] transition-all duration-300" style={{ width: `${100 - effectiveGuiltyPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-xs font-mono-code text-[#f4e8d6]/70">
              <span>
                Jury: {juryGuiltySeats}–{12 - juryGuiltySeats}
              </span>
              <span>{activeCase.galleryCount.toLocaleString()} Gallery Votes</span>
            </div>
          </div>

          {/* Iconic Quote */}
          <div className="holo-sub rounded-xl p-3 space-y-1 text-xs">
            <div className="font-mono-code uppercase text-[#f4e8d6]/55">Winning Courtroom Quote</div>
            <p className="italic text-[#fbf6ee] leading-relaxed">{activeCase.winningQuote}</p>
          </div>

          {/* Official Sentence */}
          <div className="rounded-xl bg-[#f5c25b]/12 border border-[#f5c25b]/35 p-3 text-xs">
            <div className="font-mono-code uppercase text-[#f5c25b] font-bold">Official Sentence</div>
            <div className="font-bold text-[#fbf6ee] mt-0.5 leading-snug">
              {isGuilty
                ? activeCase.proposedSentence
                : 'Acquitted! Case dismissed; Plaintiff owes Defendant one sincere high-five.'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            onClick={handleExportPng}
            className="py-2.5 px-3 rounded-xl hud-teal text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition-all"
          >
            <Download className="w-4 h-4" />
            Download PNG Card
          </button>
          <button
            onClick={() => {
              soundEngine.playGavel();
              onCodifyCase(isGuilty);
            }}
            className="py-2.5 px-3 rounded-xl hud-amber text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition-all"
          >
            <Sparkles className="w-4 h-4" />
            Codify Into Law
          </button>
        </div>
      </section>

      {/* RIGHT 7 COLS: SEARCHABLE BOOK OF PRECEDENTS */}
      <section className="lg:col-span-7 rounded-3xl bg-[#1a110b] border border-[#d4a44f]/30 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#f5c25b]/15 border border-[#f5c25b]/40 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-[#f5c25b]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#fbf6ee]">The Book of Precedents</h1>
              <p className="text-xs text-[#f4e8d6]/70">
                Settled everyday case law — cite any ruling directly into your active trial.
              </p>
            </div>
          </div>
          <span className="font-mono-code text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/15 text-[#f5c25b]">
            {precedents.length} Landmark Rulings
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#f4e8d6]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search settled rulings (e.g., armrest, milk, voice note, pizza, tab)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-[#fbf6ee] placeholder:text-[#f4e8d6]/45 focus:outline-none focus:border-[#2dd4bf]"
          />
        </div>

        <div className="space-y-3">
          {filteredPrecedents.map((p) => (
            <article
              key={p.id}
              className="rounded-2xl bg-black/35 border border-white/10 hover:border-[#d4a44f]/45 p-4 space-y-2 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono-code font-extrabold text-[#2dd4bf]">{p.id}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/8 text-[#f4e8d6]/75">
                    {p.courtName}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                    p.ruling === 'GUILTY' ? 'hud-coral' : p.ruling === 'NOT GUILTY' ? 'hud-teal' : 'hud-amber'
                  }`}
                >
                  {p.ruling} · {p.pct}%
                </span>
              </div>

              <h3 className="text-sm font-extrabold text-[#fbf6ee]">{p.title}</h3>
              <p className="text-xs text-[#f4e8d6]/75 leading-relaxed">{p.summary}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                <span className="text-[#f4e8d6]/65 inline-flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-[#f5c25b]" />
                  Cited in <strong className="text-[#fbf6ee]">{p.citations}</strong> trials
                </span>
                <button
                  onClick={() => {
                    soundEngine.playPing(720);
                    onCitePrecedent(p);
                  }}
                  className="font-bold text-[#2dd4bf] hover:underline"
                >
                  Cite in Active Case ({p.id}) →
                </button>
              </div>
            </article>
          ))}

          {filteredPrecedents.length === 0 && (
            <div className="p-6 rounded-2xl bg-black/30 text-center text-xs text-[#f4e8d6]/65">
              No settled precedents match "{search}". Codify a new verdict on the left!
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
