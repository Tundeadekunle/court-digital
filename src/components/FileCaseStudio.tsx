'use client';

import React, { useState } from 'react';
import { Check, Copy, Eye, EyeOff, Gavel, Lock, Sparkles } from 'lucide-react';
import type { CourtCase, CourtCategory } from '@/types';
import { soundEngine } from '@/utils/soundEngine';

interface FileCaseStudioProps {
  onCreateCase: (newCase: CourtCase) => void;
  onToast: (msg: string) => void;
}

const COURT_OPTIONS: { category: CourtCategory; name: string }[] = [
  { category: 'roommate', name: 'Roommate & Household Court' },
  { category: 'food', name: 'Food Crimes Tribunal' },
  { category: 'etiquette', name: 'Travel & Etiquette Tribunal' },
  { category: 'dating', name: 'Dating & Situationship Court' },
  { category: 'chat', name: 'Group Chat & Office Court' },
];

const SENTENCE_PRESETS = [
  'Must buy replacement Pad Thai + 2 Thai Iced Teas',
  '30-day ban from picking the Friday dinner restaurant',
  'Record a 15-second sincere apology in dramatic Victorian English',
  'Dish duty for 7 consecutive nights with zero complaining',
  'Must buy the household tacos this Friday night',
];

export const FileCaseStudio: React.FC<FileCaseStudioProps> = ({ onCreateCase, onToast }) => {
  const [category, setCategory] = useState<CourtCategory>('roommate');
  const [plaintiffHandle, setPlaintiffHandle] = useState('@LabeledLeftovers');
  const [defendantName, setDefendantName] = useState('Roommate Dave (Shelf Bandit)');
  const [charge, setCharge] = useState(
    'Ate clearly labeled Thai leftovers at 1:14 AM and placed the empty container right back in the fridge.'
  );
  const [defenseRebuttal, setDefenseRebuttal] = useState(
    'It had been in the fridge for 26 hours! Under maritime salvage law, unattended Pad Thai enters the public domain.'
  );
  const [sentence, setSentence] = useState(SENTENCE_PRESETS[0]);
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [autoBlurPii, setAutoBlurPii] = useState(true);
  const [copied, setCopied] = useState(false);

  const selectedCourtName = COURT_OPTIONS.find((o) => o.category === category)?.name ?? 'Petty Law Court';
  const draftId = String(1095 + Math.floor(charge.length % 80));
  const summonsUrl = `/court/${draftId}`;

  const handleCopySummons = () => {
    soundEngine.playPing(740);
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${summonsUrl}` : `https://the-docket.app${summonsUrl}`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopied(true);
    onToast(`Official Digital Summons link copied (${summonsUrl})!`);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleLaunchCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!charge.trim()) {
      onToast('Please enter the controversial question or charge first.');
      return;
    }

    const cleanPlaintiff = plaintiffHandle.trim().startsWith('@')
      ? plaintiffHandle.trim()
      : `@${plaintiffHandle.trim() || 'Plaintiff'}`;
    const cleanDefHandle =
      '@' +
      (defendantName
        .trim()
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 14) || 'DefenseCounsel');

    const newCase: CourtCase = {
      id: String(Math.floor(1100 + Math.random() * 899)),
      category,
      courtName: selectedCourtName,
      status: 'LIVE NOW',
      mode: isPrivateRoom ? 'Private Small Claims' : 'Live Holo-Court',
      title: charge.trim(),
      plaintiffHandle: cleanPlaintiff,
      plaintiffRole: 'Plaintiff · Case Filer',
      plaintiffInitials: cleanPlaintiff.slice(1, 3).toUpperCase(),
      plaintiffQuote: `"${charge.trim()}"`,
      defenseHandle: cleanDefHandle,
      defenseRole: `Defense · ${defendantName.trim() || 'Respondent'}`,
      defenseInitials: cleanDefHandle.slice(1, 3).toUpperCase(),
      defenseQuote: `"${defenseRebuttal.trim() || 'We deny all charges and demand strict proof!'}"`,
      judgeName: 'Hon. Justice Vance',
      judgeTitle: 'Bar-Certified Judge · Lv.14',
      judgeQuote: '"New case called to the floor! Both counsel, step to your holographic podiums."',
      guiltyPct: 62,
      galleryCount: isPrivateRoom ? 18 : 246,
      upvotes: 1,
      proposedSentence: sentence,
      winningQuote: `"${charge.trim().slice(0, 96)}${charge.trim().length > 96 ? '...' : ''}"`,
      citedPrecedent: 'Precedent #314 (Petty Law Doctrine)',
      plaintiffClaims: [
        {
          id: 'nc-p1',
          shortLabel: 'Exh A: Screenshot',
          fullText: 'Exhibit A: Timestamped text exchange (AI Bailiff PII-Redacted)',
          tone: 'teal',
          swing: 6,
        },
        {
          id: 'nc-p2',
          shortLabel: 'Clear Violation',
          fullText: `Formal Allegation: ${charge.trim()}`,
          tone: 'coral',
          swing: 5,
        },
        {
          id: 'nc-p3',
          shortLabel: 'Zero Apology',
          fullText: 'Aggravating Factor: Defendant attempted to justify the offense with jokes',
          tone: 'amber',
          swing: 4,
        },
        {
          id: 'nc-p4',
          shortLabel: 'Remedy Sought',
          fullText: `Requested Sentence: ${sentence}`,
          tone: 'slate',
          swing: 2,
        },
      ],
      defenseNodes: [
        {
          id: 'nc-d1',
          badge: 'Fair Use',
          label: 'Fair Use',
          fullText: defenseRebuttal.trim() || 'Defense claims everyday reasonable custom.',
          tone: 'teal',
          shape: 'pill',
          action: 'spotlight',
          swing: -5,
        },
        {
          id: 'nc-d2',
          badge: 'No Harm',
          label: 'No Harm',
          fullText: 'Defense Counter: Minor everyday friction does not warrant a felony label',
          tone: 'teal',
          shape: 'pill',
          action: 'spotlight',
          swing: -5,
        },
        {
          id: 'nc-d3',
          badge: 'OBJ!',
          label: 'Speculation',
          fullText: 'Defense fires Objection!',
          tone: 'coral',
          shape: 'tile',
          action: 'objection',
          grounds: 'Speculation! Plaintiff is dramatizing an innocent misunderstanding.',
          swing: -6,
        },
        {
          id: 'nc-d4',
          badge: 'EXH',
          label: 'Context',
          fullText: 'Counter-Exhibit: Full message thread paints a much friendlier picture',
          tone: 'teal',
          shape: 'tile',
          action: 'spotlight',
          swing: -6,
        },
        {
          id: 'nc-d5',
          badge: 'TWIST',
          label: 'Plot Twist',
          fullText: 'PLOT TWIST: Plaintiff committed this exact same offense two weeks ago!',
          tone: 'amber',
          shape: 'tile',
          action: 'spotlight',
          swing: -7,
        },
        {
          id: 'nc-d6',
          badge: '#314',
          label: 'Precedent',
          fullText: 'Defense distinguishes this case from prior landmark rulings',
          tone: 'amber',
          shape: 'circle',
          action: 'spotlight',
          swing: -4,
        },
        {
          id: 'nc-d7',
          badge: 'POLL',
          label: 'Gallery',
          fullText: 'Defense calls for an instant temperature check from the Gallery',
          tone: 'teal',
          shape: 'circle',
          action: 'spotlight',
          swing: -4,
        },
        {
          id: 'nc-d8',
          badge: 'HEAR',
          label: 'Hearsay',
          fullText: 'Defense fires Objection: Hearsay!',
          tone: 'coral',
          shape: 'circle',
          action: 'objection',
          grounds: 'Hearsay! Unverified third-party gossip is inadmissible.',
          swing: -5,
        },
      ],
      exhibits: [
        {
          id: 'nc-ex-a',
          code: 'EXHIBIT A',
          title: 'Submitted Text Message Exhibit (PII-Redacted)',
          submittedBy: 'Plaintiff',
          timestamp: '1:18 AM · Verified',
          caption: 'Automatically blurred by AI Bailiff prior to docket publication.',
          senderMasked: `${defendantName.trim() || 'Respondent'} (+1 555-019-2834)`,
          messageA: `"${charge.trim()}"`,
          messageB: `"${defenseRebuttal.trim()}"`,
          keyFinding: 'Parties dispute whether informal house rules apply here.',
        },
      ],
    };

    soundEngine.playGavel();
    onCreateCase(newCase);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT 7 COLS: CASE FILING FORM */}
      <form
        onSubmit={handleLaunchCase}
        className="lg:col-span-7 rounded-3xl bg-[#1a110b] border border-[#d4a44f]/30 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#fbf6ee]">
              File a Case &amp; Issue Summons
            </h1>
            <p className="text-xs text-[#f4e8d6]/70 mt-0.5">
              Your new case launches directly into the 3-zone Holographic Courtroom Arena.
            </p>
          </div>
          <span className="hud-teal px-2.5 py-1 rounded-full text-xs font-extrabold">
            Petty Law Verified
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[#f4e8d6]/80">Court Jurisdiction</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CourtCategory)}
              className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-[#fbf6ee] focus:outline-none focus:border-[#2dd4bf]"
            >
              {COURT_OPTIONS.map((opt) => (
                <option key={opt.category} value={opt.category} className="bg-[#1a110b]">
                  {opt.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="font-semibold text-[#f4e8d6]/80">Your Handle (Plaintiff)</span>
            <input
              type="text"
              value={plaintiffHandle}
              onChange={(e) => setPlaintiffHandle(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-[#fbf6ee] focus:outline-none focus:border-[#2dd4bf]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-[#f4e8d6]/80">Defendant / Respondent (Friend Alias or Community)</span>
          <input
            type="text"
            value={defendantName}
            onChange={(e) => setDefendantName(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-[#fbf6ee] focus:outline-none focus:border-[#2dd4bf]"
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-[#f4e8d6]/80">The Controversial Question / Formal Charge</span>
          <textarea
            rows={2}
            value={charge}
            onChange={(e) => setCharge(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-[#fbf6ee] focus:outline-none focus:border-[#2dd4bf]"
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-[#f4e8d6]/80">Expected Defense Excuse (Previewed on Right Podium)</span>
          <textarea
            rows={2}
            value={defenseRebuttal}
            onChange={(e) => setDefenseRebuttal(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-[#fbf6ee] focus:outline-none focus:border-[#2dd4bf]"
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-[#f4e8d6]/80">Proposed Creative Sentence</span>
          <select
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-[#fbf6ee] focus:outline-none focus:border-[#2dd4bf]"
          >
            {SENTENCE_PRESETS.map((s) => (
              <option key={s} value={s} className="bg-[#1a110b]">
                {s}
              </option>
            ))}
          </select>
        </label>

        {/* Exhibit Auto-PII Blur Demo */}
        <div className="rounded-2xl bg-black/35 border border-white/12 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#fbf6ee]">Exhibit A: Screenshot Privacy Redactor</div>
              <div className="text-xs text-[#f4e8d6]/65">
                AI Bailiff automatically blurs real names &amp; phone numbers before publishing.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAutoBlurPii((b) => !b)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-[#2dd4bf]"
            >
              {autoBlurPii ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              Auto-Blur PII: {autoBlurPii ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="rounded-xl bg-[#130c08] border border-white/10 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="text-[#f4e8d6]/70">
                Contact:{' '}
                <strong className={`text-[#f5c25b] px-1 rounded ${autoBlurPii ? 'pii-blurred' : ''}`}>
                  David Miller (+1 555-019-2834)
                </strong>
              </span>
              <span className="font-mono-code text-[#f4e8d6]/50">1:18 AM</span>
            </div>
            <div className="flex justify-start">
              <div className="px-3 py-2 rounded-xl bg-white/10 text-[#fbf6ee] max-w-sm">
                "{charge.slice(0, 120) || 'Your charge appears here...'}"
              </div>
            </div>
            <div className="flex justify-end">
              <div className="px-3 py-2 rounded-xl bg-[#2dd4bf]/20 border border-[#2dd4bf]/35 text-[#fbf6ee] max-w-sm">
                "{defenseRebuttal.slice(0, 120) || 'Defense reply...'}"
              </div>
            </div>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => setIsPrivateRoom((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
              isPrivateRoom
                ? 'hud-amber'
                : 'bg-white/5 border-white/15 text-[#f4e8d6]/80 hover:bg-white/10'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {isPrivateRoom ? 'Private Small Claims Room' : 'Public Courtroom'}
          </button>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl gavel-metal text-xs font-black tracking-wide inline-flex items-center gap-2 hover:scale-[1.02] transition-transform"
          >
            <Gavel className="w-4 h-4" />
            File &amp; Launch in Holo-Court
          </button>
        </div>
      </form>

      {/* RIGHT 5 COLS: LIVE DIGITAL SUMMONS PREVIEW */}
      <aside className="lg:col-span-5 rounded-3xl court-stage-bg border border-[#d4a44f]/40 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono-code uppercase tracking-wider text-[#f5c25b] font-bold">
            Live Shareable Card
          </span>
          <span className="inline-flex items-center gap-1 text-[#2dd4bf] font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            Ready for iMessage / Discord
          </span>
        </div>

        {/* Official Summons Holographic Document */}
        <div className="holo-glass rounded-2xl p-5 space-y-4 relative overflow-hidden">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/15">
            <div>
              <div className="text-xs font-mono-code font-extrabold uppercase tracking-widest text-[#fb7185]">
                Official Digital Summons
              </div>
              <div className="font-display text-base font-bold text-[#fbf6ee] mt-0.5">
                {selectedCourtName}
              </div>
            </div>
            <div className="w-12 h-12 rounded-full border-2 border-[#fb7185] text-[#fb7185] flex items-center justify-center font-black text-[11px] -rotate-12 shrink-0 shadow-[0_0_16px_rgba(244,114,132,0.35)]">
              SERVED
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <span className="font-mono-code uppercase text-[#f4e8d6]/60">Respondent Summoned:</span>
              <div className="text-sm font-extrabold text-[#fbf6ee] mt-0.5">
                {defendantName || 'Unnamed Respondent'}
              </div>
            </div>
            <div>
              <span className="font-mono-code uppercase text-[#f4e8d6]/60">Formal Allegation:</span>
              <p className="text-sm font-medium text-[#fbf6ee] leading-snug mt-0.5">
                "{charge || 'Enter your everyday dispute...'}"
              </p>
            </div>
            <div className="holo-sub rounded-xl p-3">
              <span className="font-mono-code uppercase text-[#f5c25b] font-bold">Requested Remedy:</span>
              <div className="text-xs font-bold text-[#2dd4bf] mt-1">{sentence}</div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-[#f4e8d6]/70">
            <span>Respond within 24h or face Default Judgment</span>
            <span className="font-mono-code font-bold text-[#fbf6ee]">{summonsUrl}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopySummons}
          className="w-full py-2.5 rounded-xl hud-teal text-xs font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 transition-all"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Summons Link Copied!' : 'Copy Digital Summons Link'}
        </button>
      </aside>
    </div>
  );
};
