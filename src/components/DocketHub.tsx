'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Award,
  BookOpen,
  Box,
  Cloud,
  FilePlus2,
  Flame,
  Gavel,
  Scale,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CourtCase,
  GalleryMessage,
  JurorSeat,
  PrecedentItem,
  SystemStatus,
  UserCareer,
  VerdictVote,
} from '@/types';
import { SEED_CASES, SEED_GALLERY, SEED_JURORS, SEED_PRECEDENTS } from '@/data/seedData';
import { CourtroomStage } from '@/components/CourtroomStage';
import { DocketFeed } from '@/components/DocketFeed';
import { FileCaseStudio } from '@/components/FileCaseStudio';
import { VerdictPrecedents } from '@/components/VerdictPrecedents';
import { soundEngine } from '@/utils/soundEngine';
import {
  fetchCloudCases,
  fetchCloudPrecedents,
  upsertCloudCase,
  upsertCloudPrecedent,
} from '@/lib/supabase';

type AppTab = 'courtroom' | 'docket' | 'file' | 'precedents';

const STORAGE_KEY = 'the_docket_nextjs_v2';

function getCareerRank(xp: number): { title: string; nextXp: number } {
  if (xp < 100) return { title: 'Spectator', nextXp: 100 };
  if (xp < 250) return { title: 'Sworn Juror', nextXp: 250 };
  if (xp < 450) return { title: 'Paralegal', nextXp: 450 };
  if (xp < 700) return { title: 'Trial Attorney', nextXp: 700 };
  if (xp < 1000) return { title: 'Bar-Certified Judge', nextXp: 1000 };
  return { title: 'Supreme Justice', nextXp: 1500 };
}

interface DocketHubProps {
  initialRoomId?: string;
}

export const DocketHub: React.FC<DocketHubProps> = ({ initialRoomId }) => {
  const router = useRouter();
  const [tab, setTab] = useState<AppTab>('courtroom');
  const [cases, setCases] = useState<CourtCase[]>(SEED_CASES);
  const [precedents, setPrecedents] = useState<PrecedentItem[]>(SEED_PRECEDENTS);
  const [career, setCareer] = useState<UserCareer>({
    xp: 140,
    casesJudged: 3,
    objectionsRuled: 4,
    verdictsCast: 6,
  });
  const [activeCaseId, setActiveCaseId] = useState<string>(initialRoomId ?? '1084');
  const [jurors, setJurors] = useState<JurorSeat[]>(SEED_JURORS);
  const [gallery, setGallery] = useState<GalleryMessage[]>(SEED_GALLERY);
  const [tiltEnabled, setTiltEnabled] = useState<boolean>(true);
  const [muted, setMuted] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [showInfraModal, setShowInfraModal] = useState(false);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    supabase: false,
    livekit: false,
    aiProvider: 'local-engine',
  });

  // Load persisted state + cloud Supabase data + backend infrastructure status
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.cases) && parsed.cases.length > 0) setCases(parsed.cases);
        if (Array.isArray(parsed.precedents) && parsed.precedents.length > 0) setPrecedents(parsed.precedents);
        if (parsed.career) setCareer(parsed.career);
      }
    } catch {
      // ignore storage errors
    }
    setHydrated(true);

    fetch('/api/status')
      .then((r) => r.json())
      .then((st: SystemStatus) => setSystemStatus(st))
      .catch(() => {});

    fetchCloudCases()
      .then((cloudCases) => {
        if (cloudCases && cloudCases.length > 0) {
          setCases(cloudCases);
        }
      })
      .catch(() => {});

    fetchCloudPrecedents()
      .then((cloudPrec) => {
        if (cloudPrec && cloudPrec.length > 0) {
          setPrecedents(cloudPrec);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialRoomId) {
      setActiveCaseId(initialRoomId);
    }
  }, [initialRoomId]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ cases, precedents, career }));
    } catch {
      // ignore
    }
  }, [cases, precedents, career, hydrated]);

  useEffect(() => {
    soundEngine.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const activeCase = cases.find((c) => c.id === activeCaseId) ?? cases[0];
  const rank = getCareerRank(career.xp);

  const showToast = (msg: string) => setToast(msg);

  const awardXp = (amount: number, _reason: string) => {
    setCareer((prev) => ({ ...prev, xp: prev.xp + amount }));
  };

  const handleShiftTelemetry = (delta: number) => {
    setCases((prev) =>
      prev.map((c) =>
        c.id === activeCase.id
          ? { ...c, guiltyPct: Math.max(12, Math.min(92, c.guiltyPct + delta)) }
          : c
      )
    );
  };

  const handleUpdateCaseQuotes = (
    side: 'plaintiff' | 'defense',
    quote: string,
    newPillLabel?: string
  ) => {
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== activeCase.id) return c;
        if (side === 'plaintiff') {
          const claims = newPillLabel
            ? [
                {
                  id: `live-${Date.now()}`,
                  shortLabel: newPillLabel,
                  fullText: quote.replace(/^"|"$/g, ''),
                  tone: 'teal' as const,
                  swing: 4,
                },
                ...c.plaintiffClaims.slice(0, 4),
              ]
            : c.plaintiffClaims;
          return { ...c, plaintiffQuote: quote, plaintiffClaims: claims };
        }
        return { ...c, defenseQuote: quote };
      })
    );
  };

  const handleCastVote = (vote: VerdictVote) => {
    soundEngine.playSustained();
    setJurors((prev) =>
      prev.map((j) =>
        j.isUser
          ? {
              ...j,
              vote,
              mood: vote === 'guilty' ? 'Voted Guilty' : vote === 'not_guilty' ? 'Voted Fair' : 'Blames System',
            }
          : j
      )
    );
    handleShiftTelemetry(vote === 'guilty' ? 4 : vote === 'not_guilty' ? -5 : -1);
    setCareer((prev) => ({ ...prev, xp: prev.xp + 20, verdictsCast: prev.verdictsCast + 1 }));
    showToast(`Juror #12 vote locked (${vote.replace('_', ' ').toUpperCase()})! +20 Legal XP`);
  };

  const handlePostGallery = (
    text: string,
    handleOverride?: string,
    toneOverride?: GalleryMessage['tone'],
    audioUrl?: string
  ) => {
    const newMsg: GalleryMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      handle: handleOverride ?? '@You',
      text,
      tone: toneOverride ?? 'teal',
      time: 'now',
      audioUrl,
    };
    setGallery((prev) => [newMsg, ...prev].slice(0, 14));
  };

  const handleUpvoteCase = (caseId: string) => {
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const updated = { ...c, upvotes: c.upvotes + 1 };
        upsertCloudCase(updated).catch(() => {});
        return updated;
      })
    );
    showToast(`Upvoted Case #${caseId} on the Docket!`);
  };

  const handleCreateCase = (newCase: CourtCase) => {
    setCases((prev) => [newCase, ...prev]);
    setActiveCaseId(newCase.id);
    setTab('courtroom');
    setCareer((prev) => ({ ...prev, xp: prev.xp + 50 }));
    upsertCloudCase(newCase).catch(() => {});
    router.push(`/court/${newCase.id}`);
    showToast(`Case #${newCase.id} filed and live at /court/${newCase.id}! +50 XP`);
  };

  const handleAcceptDefender = (caseId: string) => {
    setCases((prev) =>
      prev.map((c) =>
        c.id === caseId
          ? { ...c, defenseHandle: '@You (Public Defender)', defenseInitials: 'YO', needsDefender: false }
          : c
      )
    );
    setActiveCaseId(caseId);
    setTab('courtroom');
    awardXp(150, 'Accepted Defense Brief');
    router.push(`/court/${caseId}`);
    showToast(`You took the Defense Podium for Case #${caseId}! +150 Legal XP`);
  };

  const handleCitePrecedent = (p: PrecedentItem) => {
    setPrecedents((prev) =>
      prev.map((item) => {
        if (item.id !== p.id) return item;
        const updated = { ...item, citations: item.citations + 1 };
        upsertCloudPrecedent(updated).catch(() => {});
        return updated;
      })
    );
    setCases((prev) =>
      prev.map((c) =>
        c.id === activeCase.id ? { ...c, citedPrecedent: `Precedent ${p.id} (${p.title})` } : c
      )
    );
    navigator.clipboard?.writeText(`cite:${p.id}`).catch(() => {});
    showToast(`Cited ${p.id} (${p.title}) directly into Case #${activeCase.id}!`);
  };

  const handleCodifyCase = (isGuilty: boolean) => {
    const code = `#${activeCase.id}`;
    if (precedents.some((p) => p.id === code)) {
      showToast(`Precedent ${code} is already enshrined in the Book of Precedents!`);
      return;
    }
    const newPrecedent: PrecedentItem = {
      id: code,
      category: activeCase.category,
      courtName: activeCase.courtName,
      title: activeCase.title.length > 56 ? activeCase.title.slice(0, 56) + '…' : activeCase.title,
      summary: activeCase.winningQuote.replace(/^"|"$/g, ''),
      ruling: isGuilty ? 'GUILTY' : 'NOT GUILTY',
      pct: isGuilty ? activeCase.guiltyPct : 100 - activeCase.guiltyPct,
      citations: 1,
      sentence: activeCase.proposedSentence,
    };
    setPrecedents((prev) => [newPrecedent, ...prev]);
    upsertCloudPrecedent(newPrecedent).catch(() => {});
    setCareer((prev) => ({ ...prev, xp: prev.xp + 75, casesJudged: prev.casesJudged + 1 }));
    showToast(`Case ${code} codified into the Book of Precedents! +75 Legal XP`);
  };

  return (
    <div className="min-h-screen bg-[#0d0805] text-[#f8f3eb] flex flex-col">
      {/* STICKY PRESTIGE HEADER */}
      <header className="sticky top-0 z-40 bg-[#140c07]/95 backdrop-blur-md border-b border-[#d4a44f]/30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => {
              setTab('courtroom');
              router.push('/');
            }}
            className="flex items-center gap-3 text-left group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#f5c25b] to-[#b8822e] text-[#1a0f08] flex items-center justify-center shadow-[0_0_20px_rgba(245,194,91,0.35)] shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-lg tracking-wider text-[#fbf6ee] group-hover:text-[#f5c25b] transition-colors">
                  THE DOCKET
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-[#2dd4bf]/15 border border-[#2dd4bf]/40 text-[#2dd4bf] text-[11px] font-bold uppercase tracking-wider">
                  Next.js Live Court
                </span>
              </div>
              <p className="text-xs text-[#f4e8d6]/65">
                Multi-User Rooms · LiveKit Podiums · AI Judge &amp; Counsel
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Cloud & Stack Status Trigger */}
            <button
              onClick={() => setShowInfraModal(true)}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/12 border border-white/15 flex items-center gap-1.5 text-xs font-semibold text-[#fbf6ee] transition-colors"
            >
              <Cloud className="w-3.5 h-3.5 text-[#2dd4bf]" />
              <span>
                {systemStatus.supabase && systemStatus.livekit ? 'Cloud Live' : 'Stack Status'}
              </span>
            </button>

            {/* Legal Career Rank */}
            <div className="px-3 py-1.5 rounded-xl bg-white/5 border border-[#d4a44f]/30 flex items-center gap-2 text-xs">
              <Award className="w-4 h-4 text-[#f5c25b]" />
              <div>
                <div className="font-bold text-[#fbf6ee] leading-none">{rank.title}</div>
                <div className="font-mono-code text-[11px] text-[#f5c25b] mt-0.5">
                  {career.xp} / {rank.nextXp} XP
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                soundEngine.playPing(600);
                setTiltEnabled((t) => !t);
              }}
              className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                tiltEnabled
                  ? 'bg-[#2dd4bf]/15 border-[#2dd4bf]/45 text-[#2dd4bf]'
                  : 'bg-white/5 border-white/15 text-[#f4e8d6]/70'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D HUD: {tiltEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Unmute Courtroom SFX' : 'Mute Courtroom SFX'}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/12 border border-white/15 text-[#fbf6ee] transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#fb7185]" /> : <Volume2 className="w-4 h-4 text-[#2dd4bf]" />}
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 border-t border-white/8">
          <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2">
            {[
              { id: 'courtroom' as const, label: 'Live Holo-Court', icon: Gavel, badge: `Room #${activeCase.id}` },
              { id: 'docket' as const, label: 'The Docket', icon: Flame, badge: String(cases.length) },
              { id: 'file' as const, label: 'File & Summons', icon: FilePlus2 },
              { id: 'precedents' as const, label: 'Verdict & Precedents', icon: BookOpen, badge: String(precedents.length) },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    soundEngine.playPing(620);
                    setTab(item.id);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-all border ${
                    active
                      ? 'bg-[#2a190f] border-[#d4a44f]/60 text-[#fbf6ee] shadow-[0_0_16px_rgba(212,164,79,0.2)]'
                      : 'border-transparent text-[#f4e8d6]/70 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#f5c25b]' : ''}`} />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="font-mono-code text-[11px] px-1.5 py-0.5 rounded-md bg-black/45 text-[#2dd4bf]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* ACTIVE VIEW */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5">
        {tab === 'courtroom' && (
          <CourtroomStage
            activeCase={activeCase}
            jurors={jurors}
            gallery={gallery}
            guiltyPct={activeCase.guiltyPct}
            tiltEnabled={tiltEnabled}
            systemStatus={systemStatus}
            onShiftTelemetry={handleShiftTelemetry}
            onCastVote={handleCastVote}
            onPostGallery={handlePostGallery}
            onUpdateCaseQuotes={handleUpdateCaseQuotes}
            onAwardXp={awardXp}
            onToast={showToast}
            onOpenVerdict={() => setTab('precedents')}
            onSwitchCase={() => setTab('docket')}
          />
        )}

        {tab === 'docket' && (
          <DocketFeed
            cases={cases}
            activeCaseId={activeCase.id}
            onEnterCase={(id) => {
              setActiveCaseId(id);
              setTab('courtroom');
              router.push(`/court/${id}`);
              showToast(`Entered live room /court/${id}!`);
            }}
            onUpvoteCase={handleUpvoteCase}
            onFileNew={() => setTab('file')}
            onAcceptDefender={handleAcceptDefender}
          />
        )}

        {tab === 'file' && (
          <FileCaseStudio onCreateCase={handleCreateCase} onToast={showToast} />
        )}

        {tab === 'precedents' && (
          <VerdictPrecedents
            activeCase={activeCase}
            guiltyPct={activeCase.guiltyPct}
            precedents={precedents}
            onCitePrecedent={handleCitePrecedent}
            onCodifyCase={handleCodifyCase}
            onToast={showToast}
          />
        )}
      </main>

      <footer className="border-t border-white/10 bg-[#120a06] py-4 px-4 text-center text-xs text-[#f4e8d6]/50">
        THE DOCKET · Next.js 15 Full-Stack Digital Court · Supabase Realtime + LiveKit Podium Video + AI Judge &amp; Opposing Counsel
      </footer>

      {/* INFRASTRUCTURE STATUS MODAL */}
      {showInfraModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="holo-glass max-w-lg w-full rounded-3xl p-5 sm:p-6 space-y-4 border border-[#d4a44f]/50">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#fbf6ee]">Live Stack &amp; Cloud Setup</h3>
                <p className="text-xs text-[#f4e8d6]/70">
                  Every subsystem works locally today and upgrades automatically when keys are placed in <code className="font-mono-code text-[#2dd4bf]">.env.local</code>.
                </p>
              </div>
              <button
                onClick={() => setShowInfraModal(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#fbf6ee]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="holo-sub rounded-xl p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#fbf6ee]">Multi-User Rooms (Supabase Realtime)</div>
                  <div className="text-[#f4e8d6]/65">
                    {systemStatus.supabase
                      ? 'Connected to Supabase Realtime Broadcast & Presence + Postgres.'
                      : 'Running on local Multi-Tab BroadcastChannel. Add NEXT_PUBLIC_SUPABASE_URL & ANON_KEY + run supabase/schema.sql.'}
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full font-extrabold shrink-0 ${systemStatus.supabase ? 'hud-teal' : 'hud-amber'}`}>
                  {systemStatus.supabase ? 'CLOUD' : 'LOCAL SYNC'}
                </span>
              </div>

              <div className="holo-sub rounded-xl p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#fbf6ee]">Podium Video/Audio (LiveKit SFU)</div>
                  <div className="text-[#f4e8d6]/65">
                    {systemStatus.livekit
                      ? 'LiveKit server token API active at /api/livekit/token with role-based publish & Judge mute.'
                      : 'Using browser getUserMedia behind podiums. Add NEXT_PUBLIC_LIVEKIT_URL, LIVEKIT_API_KEY & SECRET.'}
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full font-extrabold shrink-0 ${systemStatus.livekit ? 'hud-teal' : 'hud-amber'}`}>
                  {systemStatus.livekit ? 'LIVEKIT' : 'LOCAL CAM'}
                </span>
              </div>

              <div className="holo-sub rounded-xl p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#fbf6ee]">AI Judge &amp; Opposing Counsel (/api/ai-court)</div>
                  <div className="text-[#f4e8d6]/65">
                    {systemStatus.aiProvider === 'gemini'
                      ? 'Powered by live Google Gemini (gemini-2.5-flash).'
                      : systemStatus.aiProvider === 'openai'
                      ? 'Powered by live OpenAI (gpt-4o-mini).'
                      : 'Running Built-In Comedic Courtroom Engine. Add GEMINI_API_KEY or OPENAI_API_KEY in .env.local for LLM improv.'}
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full font-extrabold shrink-0 ${systemStatus.aiProvider !== 'local-engine' ? 'hud-teal' : 'hud-amber'}`}>
                  {systemStatus.aiProvider === 'gemini' ? 'GEMINI' : systemStatus.aiProvider === 'openai' ? 'OPENAI' : 'LOCAL AI'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl holo-glass border border-[#2dd4bf]/60 px-4 py-3 text-xs font-bold text-[#fbf6ee] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
};
