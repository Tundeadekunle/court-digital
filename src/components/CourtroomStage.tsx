'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bot,
  Camera,
  CameraOff,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileSearch,
  Flame,
  Gavel,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AiCourtResponse,
  AiJudgePersonaId,
  ClaimNode,
  CourtCase,
  CourtRole,
  CourtSyncEvent,
  DefenseNode,
  GalleryMessage,
  JurorSeat,
  PillTone,
  RoomParticipant,
  SystemStatus,
  TrialPhaseId,
  VerdictVote,
} from '@/types';
import { TRIAL_PHASES } from '@/data/seedData';
import { soundEngine } from '@/utils/soundEngine';
import { connectCourtRoom, type CourtRealtimeConnection, type TransportMode } from '@/lib/realtimeCourt';
import { PodiumMediaManager, type PodiumStreams } from '@/lib/livekitPodium';
import {
  PodiumMicController,
  createSpeechDictation,
  isSpeechDictationSupported,
  speakCourtLine,
  type MicState,
} from '@/lib/podiumMic';
import { PodiumVideoFeed } from './PodiumVideoFeed';

interface CourtroomStageProps {
  activeCase: CourtCase;
  jurors: JurorSeat[];
  gallery: GalleryMessage[];
  guiltyPct: number;
  tiltEnabled: boolean;
  systemStatus: SystemStatus;
  onShiftTelemetry: (delta: number) => void;
  onCastVote: (vote: VerdictVote, silent?: boolean) => void;
  onPostGallery: (
    text: string,
    handleOverride?: string,
    toneOverride?: GalleryMessage['tone'],
    audioUrl?: string
  ) => void;
  onUpdateCaseQuotes: (side: 'plaintiff' | 'defense', quote: string, newPillLabel?: string) => void;
  onAwardXp: (amount: number, reason: string) => void;
  onToast: (msg: string) => void;
  onOpenVerdict: () => void;
  onSwitchCase: () => void;
}

const PILL_CLASS: Record<PillTone, string> = {
  teal: 'hud-teal',
  coral: 'hud-coral',
  amber: 'hud-amber',
  slate: 'hud-slate',
};

const ROLE_OPTIONS: { id: CourtRole; label: string }[] = [
  { id: 'judge', label: 'Judge' },
  { id: 'plaintiff', label: 'Plaintiff' },
  { id: 'defense', label: 'Defense' },
  { id: 'juror', label: 'Juror #12' },
  { id: 'gallery', label: 'Gallery' },
];

const AI_PERSONAS: { id: AiJudgePersonaId; label: string }[] = [
  { id: 'vance', label: 'Hon. Justice Vance' },
  { id: 'sassy', label: 'Judge Sassy' },
  { id: 'textualist', label: 'Justice Textualist' },
];

export const CourtroomStage: React.FC<CourtroomStageProps> = ({
  activeCase,
  jurors,
  gallery,
  guiltyPct,
  tiltEnabled,
  systemStatus,
  onShiftTelemetry,
  onCastVote,
  onPostGallery,
  onUpdateCaseQuotes,
  onAwardXp,
  onToast,
  onOpenVerdict,
  onSwitchCase,
}) => {
  // Stable per-tab participant ID
  const [myId] = useState(() => `user-${Math.random().toString(36).slice(2, 8)}`);
  const [myRole, setMyRole] = useState<CourtRole>('plaintiff');
  const [myHandle] = useState(() => `Counsel_${Math.floor(10 + Math.random() * 89)}`);

  // Realtime multiplayer state
  const connRef = useRef<CourtRealtimeConnection | null>(null);
  const [transportMode, setTransportMode] = useState<TransportMode>('local-multitab');
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [linkCopied, setLinkCopied] = useState(false);

  // LiveKit / Browser Podium Camera state
  const mediaRef = useRef<PodiumMediaManager | null>(null);
  const [podiumStreams, setPodiumStreams] = useState<PodiumStreams>({
    plaintiff: null,
    judge: null,
    defense: null,
    mode: 'off',
    connected: false,
    micMuted: false,
  });
  const [connectingCam, setConnectingCam] = useState(false);

  // Dedicated Device Microphone, Live Equalizer, Voice Dictation & Recording
  const micRef = useRef<PodiumMicController | null>(null);
  const dictationRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const [micState, setMicState] = useState<MicState>({
    active: false,
    muted: false,
    level: 0,
    bands: [0.2, 0.2, 0.2, 0.2, 0.2],
    deviceId: '',
    deviceLabel: 'Default Microphone',
    devices: [],
    mode: 'off',
    recording: false,
    recordingSeconds: 0,
    error: null,
  });
  const [connectingMic, setConnectingMic] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [interimCaption, setInterimCaption] = useState('');
  const [spokenAiVoices, setSpokenAiVoices] = useState(false);

  // AI Judge & AI Opposing Counsel state
  const [aiPersona, setAiPersona] = useState<AiJudgePersonaId>('vance');
  const [aiOpposingEnabled, setAiOpposingEnabled] = useState<boolean>(true);
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [argumentInput, setArgumentInput] = useState<string>('');
  const [aiProviderUsed, setAiProviderUsed] = useState<string>(systemStatus.aiProvider);

  // Trial state machine
  const [phaseIdx, setPhaseIdx] = useState<number>(2);
  const [secondsLeft, setSecondsLeft] = useState<number>(102);
  const [timerRunning, setTimerRunning] = useState<boolean>(true);
  const [judgeLine, setJudgeLine] = useState<string>(activeCase.judgeQuote);
  const [activeSpeaker, setActiveSpeaker] = useState<'plaintiff' | 'defense'>('plaintiff');
  const [spotlight, setSpotlight] = useState<{
    side: 'PLAINTIFF' | 'DEFENSE' | 'BENCH';
    text: string;
    tone: PillTone;
  }>({
    side: 'PLAINTIFF',
    text: activeCase.plaintiffClaims[0]?.fullText ?? activeCase.title,
    tone: 'teal',
  });
  const [objection, setObjection] = useState<{ grounds: string; by: 'Defense' | 'Plaintiff' } | null>(null);
  const [gavelShock, setGavelShock] = useState<boolean>(false);
  const [contemptSide, setContemptSide] = useState<'plaintiff' | 'defense' | null>(null);
  const [contemptSecs, setContemptSecs] = useState<number>(0);
  const [showExhibitModal, setShowExhibitModal] = useState<boolean>(false);
  const [blurPii, setBlurPii] = useState<boolean>(true);
  const [chatInput, setChatInput] = useState<string>('');
  const [reactions, setReactions] = useState({ order: 412, gasp: 289, cap: 176, drama: 634 });
  const [barHistory, setBarHistory] = useState<number[]>([52, 74, 48, 66, guiltyPct]);

  // Reset stage on case switch
  useEffect(() => {
    setJudgeLine(activeCase.judgeQuote);
    setSpotlight({
      side: 'PLAINTIFF',
      text: activeCase.plaintiffClaims[0]?.fullText ?? activeCase.title,
      tone: 'teal',
    });
    setPhaseIdx(2);
    setSecondsLeft(102);
    setObjection(null);
    setContemptSide(null);
    setBarHistory([54, 72, 46, 64, activeCase.guiltyPct]);
  }, [activeCase.id]);

  useEffect(() => {
    setBarHistory((prev) => [...prev.slice(0, 4), guiltyPct]);
  }, [guiltyPct]);

  // Connect LiveKit / Browser Podium Media Manager & Dedicated Device Mic Controller
  useEffect(() => {
    const mgr = new PodiumMediaManager((streams) => {
      setPodiumStreams(streams);
    });
    mediaRef.current = mgr;

    const mic = new PodiumMicController((nextState) => {
      setMicState(nextState);
    });
    micRef.current = mic;
    mic.refreshDevices();

    const handleDeviceChange = () => {
      mic.refreshDevices();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      dictationRef.current?.stop();
      mic.stopMic();
      mgr.leave();
    };
  }, []);

  // Connect Supabase Realtime (or Local Multi-Tab BroadcastChannel) for activeCase.id
  useEffect(() => {
    const conn = connectCourtRoom({
      roomId: activeCase.id,
      participant: {
        id: myId,
        handle: myHandle,
        role: myRole,
        cameraOn: podiumStreams.connected,
        joinedAt: Date.now(),
      },
      onStatusChange: (mode) => {
        setTransportMode(mode);
      },
      onPresence: (list) => {
        setParticipants(list);
      },
      onEvent: (ev: CourtSyncEvent) => {
        switch (ev.type) {
          case 'PHASE_CHANGE':
            setPhaseIdx(ev.phaseIdx);
            setSecondsLeft(TRIAL_PHASES[ev.phaseIdx]?.durationSec ?? 60);
            setJudgeLine(TRIAL_PHASES[ev.phaseIdx]?.judgeScript ?? '');
            soundEngine.playPing(600);
            break;
          case 'GAVEL_SLAM':
            soundEngine.playGavel();
            setJudgeLine(ev.line);
            setGavelShock(true);
            window.setTimeout(() => setGavelShock(false), 600);
            setSpotlight({ side: 'BENCH', text: `${ev.by} slammed the gavel!`, tone: 'amber' });
            break;
          case 'CONTEMPT':
            soundEngine.playOverruled();
            setContemptSide(ev.target);
            setContemptSecs(ev.seconds);
            if (myRole === ev.target) {
              mediaRef.current?.setMicMuted(true);
              micRef.current?.setMuted(true);
              dictationRef.current?.stop();
              setDictating(false);
            }
            break;
          case 'SPOTLIGHT':
            soundEngine.playPing(660);
            setSpotlight({ side: ev.side, text: ev.text, tone: ev.tone });
            setJudgeLine(ev.judgeLine);
            if (ev.swing !== 0) onShiftTelemetry(ev.swing);
            break;
          case 'OBJECTION_RAISED':
            soundEngine.playObjection();
            setObjection({ grounds: ev.grounds, by: ev.by });
            break;
          case 'OBJECTION_RULED':
            setObjection(null);
            setJudgeLine(ev.judgeLine);
            if (ev.ruling === 'sustained') soundEngine.playSustained();
            else soundEngine.playOverruled();
            if (ev.swing !== 0) onShiftTelemetry(ev.swing);
            break;
          case 'ARGUMENT_SUBMITTED':
            onUpdateCaseQuotes(ev.side, `"${ev.argument}"`);
            setActiveSpeaker(ev.side);
            break;
          case 'JURY_VOTE':
            if (ev.delta !== 0) onShiftTelemetry(ev.delta);
            onToast(`${ev.voterName} cast a live Jury vote (${ev.vote.replace('_', ' ')})!`);
            break;
          case 'GALLERY_CHAT':
            onPostGallery(ev.message.text, ev.message.handle, ev.message.tone);
            break;
          case 'GALLERY_REACTION':
            setReactions((prev) => ({ ...prev, [ev.key]: prev[ev.key] + 1 }));
            if (ev.delta !== 0) onShiftTelemetry(ev.delta);
            break;
          case 'AI_TURN':
            setJudgeLine(ev.judgeComment);
            if (ev.opposingReply && ev.opposingSide) {
              onUpdateCaseQuotes(ev.opposingSide, ev.opposingReply);
            }
            if (ev.objectionGrounds) {
              soundEngine.playObjection();
              setObjection({ grounds: ev.objectionGrounds, by: ev.opposingSide === 'plaintiff' ? 'Plaintiff' : 'Defense' });
            }
            if (ev.swing !== 0) onShiftTelemetry(ev.swing);
            break;
        }
      },
    });

    connRef.current = conn;
    return () => {
      conn.disconnect();
      connRef.current = null;
    };
  }, [activeCase.id]);

  // Update presence whenever user switches seat role or toggles camera
  useEffect(() => {
    connRef.current?.updatePresence({
      id: myId,
      handle: myHandle,
      role: myRole,
      cameraOn: podiumStreams.connected,
      joinedAt: Date.now(),
    });
  }, [myRole, podiumStreams.connected, myId, myHandle]);

  // Phase countdown timer
  useEffect(() => {
    if (!timerRunning || objection || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, objection, secondsLeft]);

  // Contempt countdown
  useEffect(() => {
    if (!contemptSide || contemptSecs <= 0) {
      if (contemptSide && contemptSecs <= 0) {
        setContemptSide(null);
        if (mediaRef.current && podiumStreams.micMuted) {
          mediaRef.current.setMicMuted(false);
        }
        if (micRef.current && micState.active && micState.muted) {
          micRef.current.setMuted(false);
        }
      }
      return;
    }
    const id = window.setInterval(() => {
      setContemptSecs((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [contemptSide, contemptSecs, podiumStreams.micMuted, micState.active, micState.muted]);

  const notGuiltyPct = Math.max(8, Math.min(84, 92 - guiltyPct));
  const splitPct = Math.max(4, 100 - guiltyPct - notGuiltyPct);

  const C = 264;
  const gLen = Math.round((guiltyPct / 100) * C);
  const ngLen = Math.round((notGuiltyPct / 100) * C);
  const sLen = Math.max(0, C - gLen - ngLen);
  const momentumY = Math.round(82 - (guiltyPct / 100) * 60);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const broadcast = (event: CourtSyncEvent) => {
    connRef.current?.send(event);
  };

  const handleTogglePodiumCam = async () => {
    if (!mediaRef.current) return;
    if (podiumStreams.connected) {
      await mediaRef.current.leave();
      onToast('Podium camera & mic disconnected.');
      return;
    }
    const targetRole: CourtRole =
      myRole === 'judge' || myRole === 'plaintiff' || myRole === 'defense' ? myRole : 'plaintiff';
    if (myRole !== targetRole) setMyRole(targetRole);

    setConnectingCam(true);
    try {
      const mode = await mediaRef.current.joinPodium(activeCase.id, myHandle, targetRole);
      soundEngine.playSustained();
      onToast(
        mode === 'livekit'
          ? `Connected to LiveKit SFU on ${targetRole.toUpperCase()} podium!`
          : `Live camera active behind ${targetRole.toUpperCase()} podium! (Set LIVEKIT keys in .env.local for multi-user video)`
      );
    } catch {
      onToast('Camera permission denied or unavailable. Running in Holographic Avatar mode.');
    } finally {
      setConnectingCam(false);
    }
  };

  const handleToggleMic = async () => {
    if (micState.active && micRef.current) {
      const nextMuted = !micState.muted;
      micRef.current.setMuted(nextMuted);
      if (nextMuted && dictating) {
        dictationRef.current?.stop();
        setDictating(false);
      }
      onToast(nextMuted ? 'Device microphone muted.' : 'Device microphone live!');
      return;
    }
    if (mediaRef.current) {
      await mediaRef.current.setMicMuted(!podiumStreams.micMuted);
    }
  };

  const handleToggleDeviceMic = async () => {
    if (!micRef.current) return;
    if (micState.active) {
      dictationRef.current?.stop();
      setDictating(false);
      setInterimCaption('');
      micRef.current.stopMic();
      onToast('Device microphone disconnected.');
      return;
    }

    setConnectingMic(true);
    const ok = await micRef.current.startMic({
      deviceId: micState.deviceId || undefined,
      roomId: activeCase.id,
      handle: myHandle,
      role: myRole,
    });
    setConnectingMic(false);

    if (ok) {
      soundEngine.playSustained();
      if (myRole === 'plaintiff' || myRole === 'defense') {
        setActiveSpeaker(myRole);
      }
      onToast('Device microphone live! Speak to drive the holographic equalizer or dictate arguments.');
    } else {
      onToast('Could not enable microphone — check browser mic permissions.');
    }
  };

  const handleSwitchMicDevice = async (deviceId: string) => {
    if (!micRef.current) return;
    if (!micState.active) {
      setMicState((prev) => ({ ...prev, deviceId }));
      return;
    }
    setConnectingMic(true);
    const ok = await micRef.current.startMic({
      deviceId,
      roomId: activeCase.id,
      handle: myHandle,
      role: myRole,
    });
    setConnectingMic(false);
    if (ok) {
      onToast('Switched active microphone input!');
    }
  };

  const handleToggleVoiceDictation = async () => {
    if (dictating) {
      dictationRef.current?.stop();
      setDictating(false);
      setInterimCaption('');
      return;
    }

    if (!isSpeechDictationSupported()) {
      onToast('Live voice-to-text is not supported in this browser — use Rec Voice to record audio instead!');
      return;
    }

    // Ensure device mic is active so user gets live EQ + mic permission
    if (!micState.active && micRef.current) {
      setConnectingMic(true);
      const ok = await micRef.current.startMic({
        deviceId: micState.deviceId || undefined,
        roomId: activeCase.id,
        handle: myHandle,
        role: myRole,
      });
      setConnectingMic(false);
      if (!ok) {
        onToast('Allow microphone access to dictate your courtroom argument.');
        return;
      }
    }

    if (micState.muted && micRef.current) {
      micRef.current.setMuted(false);
    }

    const ctrl = createSpeechDictation({
      onInterim: (text) => {
        setInterimCaption(text);
      },
      onFinal: (text) => {
        setInterimCaption('');
        setArgumentInput((prev) => (prev ? `${prev} ${text}` : text));
      },
      onEnd: () => {
        setDictating(false);
        setInterimCaption('');
      },
      onError: (err) => {
        setDictating(false);
        setInterimCaption('');
        if (err === 'not-allowed') {
          onToast('Microphone permission denied for live dictation.');
        }
      },
    });

    if (ctrl) {
      dictationRef.current = ctrl;
      ctrl.start();
      setDictating(true);
      soundEngine.playPing(760);
      onToast('Listening on your mic... Speak your argument now!');
    }
  };

  const handleToggleVoiceRecording = async () => {
    if (!micRef.current) return;
    if (micState.recording) {
      const clip = await micRef.current.stopRecording();
      if (clip) {
        soundEngine.playSustained();
        const roleLabel =
          myRole === 'judge'
            ? 'Bench'
            : myRole === 'defense'
            ? 'Defense'
            : myRole === 'plaintiff'
            ? 'Plaintiff'
            : 'Gallery';
        onPostGallery(
          `Voice Statement (${clip.durationSec}s) recorded via device mic.`,
          `@${myHandle} (${roleLabel})`,
          myRole === 'defense' ? 'coral' : myRole === 'judge' ? 'amber' : 'teal',
          clip.audioUrl
        );
        onAwardXp(15, 'Recorded Voice Statement');
        onToast(`Posted ${clip.durationSec}s Voice Statement to the Courtroom Record!`);
      }
      return;
    }

    if (!micState.active) {
      setConnectingMic(true);
      const ok = await micRef.current.startMic({
        deviceId: micState.deviceId || undefined,
        roomId: activeCase.id,
        handle: myHandle,
        role: myRole,
      });
      setConnectingMic(false);
      if (!ok) {
        onToast('Allow microphone access to record a voice statement.');
        return;
      }
    }

    if (micState.muted) {
      micRef.current.setMuted(false);
    }

    const started = micRef.current.startRecording();
    if (started) {
      soundEngine.playPing(680);
      onToast('Recording Voice Statement from your device mic... Tap Stop when done.');
    } else {
      onToast('Audio recording is unavailable in this browser.');
    }
  };

  const handleCopyRoomLink = () => {
    const url = `${window.location.origin}/court/${activeCase.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setLinkCopied(true);
    soundEngine.playPing(740);
    onToast(`Shareable courtroom room link copied: /court/${activeCase.id}`);
    window.setTimeout(() => setLinkCopied(false), 2000);
  };

  const handlePhaseSelect = (idx: number) => {
    const p = TRIAL_PHASES[idx];
    setPhaseIdx(idx);
    setSecondsLeft(p.durationSec);
    setJudgeLine(p.judgeScript);
    soundEngine.playPing(idx === 5 ? 820 : 580);
    broadcast({ type: 'PHASE_CHANGE', phaseIdx: idx, senderId: myId });
    if (p.id === 'verdict') {
      soundEngine.playGavel();
      onToast('Trial reached Verdict! Open the Verdict Card or ask the AI Judge to rule.');
    }
  };

  const handleSlamGavel = () => {
    soundEngine.playGavel();
    const line = '"ORDER IN THE COURT! Gallery, settle down—let counsel finish their point!"';
    setGavelShock(false);
    window.requestAnimationFrame(() => setGavelShock(true));
    setJudgeLine(line);
    setSpotlight({
      side: 'BENCH',
      text: `${activeCase.judgeName} slammed the gavel — Order restored on the floor.`,
      tone: 'amber',
    });
    broadcast({ type: 'GAVEL_SLAM', by: activeCase.judgeName, line, senderId: myId });
    onAwardXp(15, 'Called Order in the Court');
    onToast('BANG! Gavel slam synced to courtroom.');
    window.setTimeout(() => setGavelShock(false), 600);
  };

  const handleContempt = () => {
    soundEngine.playOverruled();
    const target = activeSpeaker === 'plaintiff' ? 'defense' : 'plaintiff';
    setContemptSide(target);
    setContemptSecs(15);
    setJudgeLine(
      `"CONTEMPT OF COURT! ${target === 'defense' ? activeCase.defenseHandle : activeCase.plaintiffHandle} is muted in the penalty box for 15 seconds!"`
    );
    setSpotlight({
      side: 'BENCH',
      text: `CONTEMPT: ${target === 'defense' ? 'Defense' : 'Plaintiff'} muted for 15s for interrupting the bench.`,
      tone: 'coral',
    });
    broadcast({ type: 'CONTEMPT', target, seconds: 15, senderId: myId });
    onToast(`Contempt of Court! ${target === 'defense' ? 'Defense' : 'Plaintiff'} placed in 15s timeout.`);
  };

  const handlePlaintiffClaim = (claim: ClaimNode) => {
    soundEngine.playPing(700);
    const nextJudge = '"Entered into the holographic record. Defense, how do you answer that?"';
    setActiveSpeaker('plaintiff');
    setSpotlight({ side: 'PLAINTIFF', text: claim.fullText, tone: claim.tone });
    setJudgeLine(nextJudge);
    onShiftTelemetry(claim.swing);
    onAwardXp(10, 'Presented Evidence');
    broadcast({
      type: 'SPOTLIGHT',
      side: 'PLAINTIFF',
      text: claim.fullText,
      tone: claim.tone,
      swing: claim.swing,
      judgeLine: nextJudge,
      senderId: myId,
    });
  };

  const handleDefenseNode = (node: DefenseNode) => {
    if (node.action === 'objection') {
      soundEngine.playObjection();
      const grounds = node.grounds ?? 'Speculation! Counsel is reaching beyond the evidence.';
      setObjection({ grounds, by: 'Defense' });
      broadcast({ type: 'OBJECTION_RAISED', grounds, by: 'Defense', senderId: myId });
      return;
    }
    soundEngine.playPing(620);
    const nextJudge = '"Strong rebuttal from Defense! Watch the Jury telemetry swing."';
    setActiveSpeaker('defense');
    setSpotlight({ side: 'DEFENSE', text: node.fullText, tone: node.tone });
    setJudgeLine(nextJudge);
    onShiftTelemetry(node.swing);
    onAwardXp(10, 'Counter-Argument');
    broadcast({
      type: 'SPOTLIGHT',
      side: 'DEFENSE',
      text: node.fullText,
      tone: node.tone,
      swing: node.swing,
      judgeLine: nextJudge,
      senderId: myId,
    });
  };

  const handleRuleObjection = (ruling: 'sustained' | 'overruled', customLine?: string) => {
    setObjection(null);
    if (ruling === 'sustained') {
      soundEngine.playSustained();
      const line = customLine ?? '"OBJECTION SUSTAINED! Plaintiff loses 10 seconds—stick to verifiable Exhibits!"';
      onShiftTelemetry(-7);
      setActiveSpeaker('defense');
      setJudgeLine(line);
      setSecondsLeft((s) => Math.max(0, s - 10));
      setSpotlight({
        side: 'BENCH',
        text: 'OBJECTION SUSTAINED — Plaintiff penalized 10s; momentum swings +7% to Defense!',
        tone: 'teal',
      });
      broadcast({ type: 'OBJECTION_RULED', ruling: 'sustained', judgeLine: line, swing: -7, senderId: myId });
      onAwardXp(25, 'Ruled Objection Sustained');
      onToast('SUSTAINED! Momentum shifted +7% toward Defense.');
    } else {
      soundEngine.playOverruled();
      const line = customLine ?? '"OBJECTION OVERRULED! The Exhibit stands—Plaintiff, continue your argument."';
      onShiftTelemetry(5);
      setActiveSpeaker('plaintiff');
      setJudgeLine(line);
      setSpotlight({
        side: 'BENCH',
        text: 'OBJECTION OVERRULED — Claim stays on the record; Plaintiff gains +5%!',
        tone: 'coral',
      });
      broadcast({ type: 'OBJECTION_RULED', ruling: 'overruled', judgeLine: line, swing: 5, senderId: myId });
      onAwardXp(25, 'Ruled Objection Overruled');
      onToast('OVERRULED! Plaintiff retains the floor (+5%).');
    }
  };

  // =========================================================================
  // AI JUDGE & AI OPPOSING COUNSEL ACTIONS
  // =========================================================================
  const callAiCourt = async (
    action: 'respond_argument' | 'rule_objection' | 'deliver_verdict',
    extra: { userSide?: 'plaintiff' | 'defense'; userArgument?: string; objectionGrounds?: string } = {}
  ): Promise<AiCourtResponse | null> => {
    setAiBusy(true);
    try {
      const res = await fetch('/api/ai-court', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          persona: aiPersona,
          caseTitle: activeCase.title,
          courtName: activeCase.courtName,
          plaintiffQuote: activeCase.plaintiffQuote,
          defenseQuote: activeCase.defenseQuote,
          guiltyPct,
          aiOpposingEnabled,
          ...extra,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as AiCourtResponse;
      setAiProviderUsed(data.provider);
      return data;
    } catch {
      onToast('AI Courtroom Director could not be reached.');
      return null;
    } finally {
      setAiBusy(false);
    }
  };

  const handleSubmitArgument = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = argumentInput.trim();
    if (!text) return;

    const side: 'plaintiff' | 'defense' = myRole === 'defense' ? 'defense' : 'plaintiff';
    setArgumentInput('');
    setActiveSpeaker(side);
    onUpdateCaseQuotes(side, `"${text}"`, text.slice(0, 18));
    setSpotlight({ side: side === 'plaintiff' ? 'PLAINTIFF' : 'DEFENSE', text: `"${text}"`, tone: side === 'plaintiff' ? 'teal' : 'coral' });
    soundEngine.playPing(720);
    broadcast({ type: 'ARGUMENT_SUBMITTED', side, handle: myHandle, argument: text, senderId: myId });
    onAwardXp(20, 'Presented Live Argument');

    // Trigger AI Judge + AI Opposing Counsel response
    const ai = await callAiCourt('respond_argument', { userSide: side, userArgument: text });
    if (!ai) return;

    setJudgeLine(ai.judgeComment);
    if (ai.telemetrySwing !== 0) onShiftTelemetry(ai.telemetrySwing);

    if (ai.opposingReply && ai.opposingSide) {
      onUpdateCaseQuotes(ai.opposingSide, ai.opposingReply);
      setActiveSpeaker(ai.opposingSide);
      onPostGallery(
        ai.opposingReply.replace(/^"|"$/g, ''),
        `AI ${ai.opposingSide === 'defense' ? 'Defense' : 'Plaintiff'}`,
        ai.opposingSide === 'defense' ? 'coral' : 'teal'
      );
    }

    if (ai.shouldObject && ai.objectionGrounds) {
      soundEngine.playObjection();
      setObjection({
        grounds: ai.objectionGrounds,
        by: ai.opposingSide === 'plaintiff' ? 'Plaintiff' : 'Defense',
      });
    } else {
      soundEngine.playSustained();
    }

    if (spokenAiVoices) {
      speakCourtLine(ai.opposingReply || ai.judgeComment, ai.opposingReply ? 'opposing' : 'judge');
    }

    broadcast({
      type: 'AI_TURN',
      judgeComment: ai.judgeComment,
      opposingReply: ai.opposingReply,
      opposingSide: ai.opposingSide,
      objectionGrounds: ai.shouldObject ? ai.objectionGrounds : undefined,
      swing: ai.telemetrySwing,
      senderId: myId,
    });
  };

  const handleAiRuleObjection = async () => {
    if (!objection) return;
    const ai = await callAiCourt('rule_objection', { objectionGrounds: objection.grounds });
    if (!ai) return;
    handleRuleObjection(ai.ruling === 'sustained' ? 'sustained' : 'overruled', ai.judgeComment);
  };

  const handleAiDeliverVerdict = async () => {
    const ai = await callAiCourt('deliver_verdict');
    if (!ai) return;
    soundEngine.playGavel();
    setPhaseIdx(5);
    setSecondsLeft(0);
    setJudgeLine(ai.judgeComment);
    setSpotlight({
      side: 'BENCH',
      text: `AI VERDICT (${ai.judgeName}): ${ai.suggestedSentence ?? ai.judgeComment}`,
      tone: ai.ruling === 'guilty' ? 'coral' : 'teal',
    });
    if (ai.telemetrySwing !== 0) onShiftTelemetry(ai.telemetrySwing);
    onPostGallery(`${ai.judgeName}: ${ai.judgeComment.replace(/^"|"$/g, '')}`, 'AI BENCH', 'bailiff');
    broadcast({
      type: 'AI_TURN',
      judgeComment: ai.judgeComment,
      swing: ai.telemetrySwing,
      sentence: ai.suggestedSentence,
      senderId: myId,
    });
    onAwardXp(40, 'AI Verdict Delivered');
    if (spokenAiVoices) {
      speakCourtLine(ai.judgeComment, 'judge');
    }
    onToast(`${ai.judgeName} delivered the Official Verdict!`);
  };

  const handleReaction = (key: keyof typeof reactions, delta: number, label: string) => {
    soundEngine.playPing(key === 'order' ? 540 : key === 'gasp' ? 760 : 480);
    setReactions((prev) => ({ ...prev, [key]: prev[key] + 1 }));
    if (delta !== 0) onShiftTelemetry(delta);
    broadcast({ type: 'GALLERY_REACTION', key, delta, senderId: myId });
    onToast(`Gallery pulse sent: ${label}`);
  };

  const handleVote = (vote: VerdictVote) => {
    const delta = vote === 'guilty' ? 4 : vote === 'not_guilty' ? -5 : -1;
    onCastVote(vote);
    broadcast({ type: 'JURY_VOTE', seatId: 12, vote, voterName: myHandle, delta, senderId: myId });
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    soundEngine.playPing(640);
    const msg: GalleryMessage = {
      id: `msg-${Date.now()}`,
      handle: `@${myHandle}`,
      text: trimmed,
      tone: 'teal',
      time: 'now',
    };
    onPostGallery(trimmed, msg.handle, 'teal');
    broadcast({ type: 'GALLERY_CHAT', message: msg, senderId: myId });
    setChatInput('');
  };

  const activePhase: TrialPhaseId = TRIAL_PHASES[phaseIdx].id;
  const userVote = jurors.find((j) => j.isUser)?.vote ?? 'guilty';
  const exhibit = activeCase.exhibits[0];
  const activePersonaName = AI_PERSONAS.find((p) => p.id === aiPersona)?.label ?? activeCase.judgeName;

  return (
    <div className={`space-y-4 ${tiltEnabled ? 'tilt-on' : ''}`}>
      {/* ================================================================= */}
      {/* MULTI-USER ROOM, PODIUM VIDEO & AI DIRECTOR CONTROL STRIP         */}
      {/* ================================================================= */}
      <section className="rounded-2xl bg-[#18100a] border border-[#d4a44f]/30 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Room Live Sync Status & Seat Presence */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#2dd4bf]/15 border border-[#2dd4bf]/45 text-[#2dd4bf] font-bold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              {transportMode === 'supabase' ? 'Supabase Realtime' : 'Live Multi-Tab Sync'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/8 border border-white/15 text-[#fbf6ee] font-semibold">
              <Users className="w-3.5 h-3.5 text-[#f5c25b]" />
              {Math.max(1, participants.length)} in Room #{activeCase.id}
            </span>
            <button
              onClick={handleCopyRoomLink}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/15 border border-white/15 text-[#fbf6ee] font-semibold transition-colors"
            >
              {linkCopied ? <Check className="w-3.5 h-3.5 text-[#2dd4bf]" /> : <Copy className="w-3.5 h-3.5 text-[#f5c25b]" />}
              {linkCopied ? 'Copied!' : 'Copy Room URL'}
            </button>
            <a
              href={`/court/${activeCase.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/15 border border-white/15 text-[#2dd4bf] font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open 2nd Window
            </a>
          </div>

          {/* Seat Role Selector + LiveKit Podium Camera */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center rounded-xl bg-black/45 border border-white/15 p-0.5 overflow-x-auto max-w-full">
              {ROLE_OPTIONS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    soundEngine.playPing(620);
                    setMyRole(r.id);
                    onToast(`Switched seat to ${r.label.toUpperCase()}.`);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap transition-colors ${
                    myRole === r.id ? 'hud-amber' : 'text-[#f4e8d6]/70 hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {/* Dedicated Device Mic Controls (Audio-Only + Live Level Meter + Mute) */}
            <button
              onClick={handleToggleDeviceMic}
              disabled={connectingMic}
              className={`px-3 py-1.5 rounded-xl font-extrabold inline-flex items-center gap-1.5 transition-all ${
                micState.active
                  ? micState.muted
                    ? 'hud-coral'
                    : 'hud-teal'
                  : 'bg-[#2dd4bf]/15 border border-[#2dd4bf]/45 text-[#2dd4bf] hover:bg-[#2dd4bf]/25'
              }`}
            >
              {connectingMic ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : micState.active && micState.muted ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>
                {micState.active
                  ? micState.muted
                    ? 'Mic Muted'
                    : micState.mode === 'livekit-audio'
                    ? 'LiveKit Mic ON'
                    : 'Mic Live'
                  : 'Use Device Mic'}
              </span>
              {micState.active && !micState.muted && (
                <span className="inline-flex items-end gap-0.5 h-3 ml-0.5" aria-label="Live mic level">
                  {micState.bands.slice(0, 3).map((b, i) => (
                    <span
                      key={i}
                      className="w-0.5 rounded-full bg-[#072220] transition-all duration-75"
                      style={{ height: `${Math.round(b * 100)}%` }}
                    />
                  ))}
                </span>
              )}
            </button>

            {(micState.active || podiumStreams.connected) && (
              <button
                onClick={handleToggleMic}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[#fbf6ee] inline-flex items-center gap-1 font-bold"
                title={micState.muted || podiumStreams.micMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {micState.muted || podiumStreams.micMuted ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 text-[#fb7185]" />
                    <span>Unmute</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-[#2dd4bf]" />
                    <span>Mute</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={handleTogglePodiumCam}
              disabled={connectingCam}
              className={`px-3 py-1.5 rounded-xl font-extrabold inline-flex items-center gap-1.5 transition-all ${
                podiumStreams.connected
                  ? 'hud-coral'
                  : 'bg-white/8 border border-white/15 text-[#fbf6ee] hover:bg-white/15'
              }`}
            >
              {connectingCam ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : podiumStreams.connected ? (
                <CameraOff className="w-3.5 h-3.5" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-[#f5c25b]" />
              )}
              {podiumStreams.connected
                ? `Leave ${podiumStreams.mode === 'livekit' ? 'LiveKit' : 'Cam'}`
                : systemStatus.livekit
                ? 'LiveKit Cam'
                : 'Podium Cam'}
            </button>
          </div>
        </div>

        {/* Active Microphone Device Picker + Live Input Meter Bar (when mic active or error shown) */}
        {(micState.active || micState.error || micState.devices.length > 0) && (
          <div className="pt-2 border-t border-white/8 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[#f4e8d6]/75 font-semibold">
                <AudioLines className={`w-3.5 h-3.5 ${micState.active && !micState.muted ? 'text-[#2dd4bf]' : 'text-[#f4e8d6]/50'}`} />
                Mic Input:
              </span>
              {micState.devices.length > 0 ? (
                <select
                  value={micState.deviceId}
                  onChange={(e) => handleSwitchMicDevice(e.target.value)}
                  className="max-w-[240px] px-2.5 py-1 rounded-lg bg-black/50 border border-white/15 text-[#fbf6ee] text-xs font-medium truncate focus:outline-none focus:border-[#2dd4bf]"
                >
                  {micState.devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId} className="bg-[#18100a]">
                      {d.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-[#f4e8d6]/60">{micState.deviceLabel}</span>
              )}

              {micState.active && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/45 border border-white/10">
                  <span className="text-[11px] font-mono-code text-[#f4e8d6]/65">LEVEL</span>
                  <div className="w-20 h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-75"
                      style={{
                        width: `${Math.round(micState.level * 100)}%`,
                        background: micState.level > 0.72 ? '#f47284' : '#2dd4bf',
                      }}
                    />
                  </div>
                </div>
              )}

              {micState.error && (
                <span className="text-[#fb7185] font-semibold">{micState.error}</span>
              )}
            </div>

            <button
              onClick={() => {
                setSpokenAiVoices((v) => !v);
                onToast(!spokenAiVoices ? 'AI Judge & Counsel will now speak aloud!' : 'Spoken AI voices turned off.');
              }}
              className={`px-2.5 py-1 rounded-lg font-bold border inline-flex items-center gap-1.5 transition-colors ${
                spokenAiVoices
                  ? 'bg-[#f5c25b]/20 border-[#f5c25b]/50 text-[#f5c25b]'
                  : 'bg-white/5 border-white/15 text-[#f4e8d6]/70 hover:text-white'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              AI Voice Readback: {spokenAiVoices ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

        {/* AI Judge Persona & AI Opposing Counsel Bar */}
        <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#f5c25b]">
              <Bot className="w-4 h-4" />
              AI Court Director ({aiProviderUsed === 'gemini' ? 'Gemini' : aiProviderUsed === 'openai' ? 'OpenAI' : 'Built-In Engine'})
            </span>

            <select
              value={aiPersona}
              onChange={(e) => {
                const next = e.target.value as AiJudgePersonaId;
                setAiPersona(next);
                onToast(`AI Judge switched to ${AI_PERSONAS.find((p) => p.id === next)?.label}!`);
              }}
              className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/15 text-[#fbf6ee] font-semibold focus:outline-none focus:border-[#f5c25b]"
            >
              {AI_PERSONAS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#18100a]">
                  AI Judge: {p.label}
                </option>
              ))}
            </select>

            <button
              onClick={() => setAiOpposingEnabled((v) => !v)}
              className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                aiOpposingEnabled
                  ? 'bg-[#2dd4bf]/15 border-[#2dd4bf]/45 text-[#2dd4bf]'
                  : 'bg-white/5 border-white/15 text-[#f4e8d6]/65'
              }`}
            >
              AI Opposing Counsel: {aiOpposingEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleAiDeliverVerdict}
              disabled={aiBusy}
              className="px-3 py-1.5 rounded-xl bg-[#f5c25b]/15 hover:bg-[#f5c25b]/25 border border-[#f5c25b]/45 text-[#f5c25b] font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Ask AI Judge for Verdict
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* MAIN PRESTIGE HOLOGRAPHIC COURTROOM BROADCAST ARENA               */}
      {/* ================================================================= */}
      <section className="court-stage-bg relative rounded-3xl border border-[#d4a44f]/35 overflow-hidden p-4 sm:p-6 shadow-2xl space-y-5">
        <div className="judge-halo pointer-events-none absolute inset-x-0 top-0 h-80" />

        {/* TOP MARQUEE & PHASE STEPPER */}
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 pb-3.5 border-b border-[#f5d89a]/15">
          <div className="space-y-1.5 min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full hud-coral font-bold tracking-wider uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2b070e] animate-pulse" />
                {activeCase.status}
              </span>
              <span className="font-mono-code font-bold text-[#f5c25b]">CASE #{activeCase.id}</span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[#f4e8d6]/90 font-medium">
                {activeCase.courtName}
              </span>
              <button onClick={onSwitchCase} className="text-xs font-semibold text-[#2dd4bf] hover:underline ml-1">
                Switch Case →
              </button>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#fbf6ee] leading-snug">
              "{activeCase.title}"
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setTimerRunning((r) => !r)}
              className="holo-sub rounded-xl px-3 py-1.5 flex items-center gap-2 hover:bg-white/10 transition-colors"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5 text-[#2dd4bf]" /> : <Play className="w-3.5 h-3.5 text-[#f5c25b]" />}
              <div className="text-left">
                <div className="text-[11px] uppercase tracking-wider text-[#f4e8d6]/65">Phase Clock</div>
                <div className="font-mono-code font-bold text-sm tabular-nums text-[#fbf6ee]">
                  {formatTime(secondsLeft)}
                </div>
              </div>
            </button>
            <div className="holo-sub rounded-xl px-3 py-1.5 text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#f4e8d6]/65">Gallery</div>
              <div className="font-mono-code font-bold text-sm tabular-nums text-[#fbf6ee]">
                {(activeCase.galleryCount + reactions.order - 412).toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* TRIAL PHASE STEPPER */}
        <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {TRIAL_PHASES.map((p, idx) => {
            const isActive = idx === phaseIdx;
            const isPast = idx < phaseIdx;
            return (
              <button
                key={p.id}
                onClick={() => handlePhaseSelect(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap border ${
                  isActive
                    ? 'hud-amber font-bold'
                    : isPast
                    ? 'bg-[#2dd4bf]/15 border-[#2dd4bf]/35 text-[#99f6e4]'
                    : 'bg-black/30 border-white/15 text-[#f4e8d6]/70 hover:text-white hover:bg-white/10'
                }`}
              >
                {p.label}
                {isActive ? ' ●' : ''}
              </button>
            );
          })}
          {activePhase === 'verdict' && (
            <button
              onClick={onOpenVerdict}
              className="ml-auto px-3.5 py-1.5 rounded-lg text-xs font-bold hud-teal whitespace-nowrap hover:opacity-95"
            >
              Open Official Verdict Card →
            </button>
          )}
        </div>

        {/* DRAMATIC OBJECTION! HOLOGRAPHIC OVERLAY */}
        {objection && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#0d0705]/80 backdrop-blur-md">
            <div className="animate-slam holo-glass max-w-md w-full rounded-3xl p-6 text-center space-y-4 border-2 border-[#f47284]">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full hud-coral text-xs font-extrabold tracking-widest uppercase">
                <ShieldAlert className="w-3.5 h-3.5" />
                {objection.by} Interrupt · Clock Frozen
              </div>
              <div className="font-display text-4xl sm:text-5xl font-extrabold tracking-wider text-[#fb7185] drop-shadow-[0_0_24px_rgba(244,114,132,0.7)]">
                OBJECTION!
              </div>
              <p className="text-sm text-[#fbf6ee] leading-relaxed">{objection.grounds}</p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  onClick={() => handleRuleObjection('sustained')}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold hud-teal hover:scale-[1.03] transition-transform"
                >
                  SUSTAINED (-10s)
                </button>
                <button
                  onClick={() => handleRuleObjection('overruled')}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold hud-coral hover:scale-[1.03] transition-transform"
                >
                  OVERRULED
                </button>
                <button
                  onClick={handleAiRuleObjection}
                  disabled={aiBusy}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold hud-amber inline-flex items-center gap-1.5 hover:scale-[1.03] transition-transform"
                >
                  {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                  Let AI Judge Rule
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* SYMMETRICAL 3-ZONE HOLOGRAPHIC ARENA (PLAINTIFF | JUDGE | DEF)  */}
        {/* =============================================================== */}
        <div className="stage-3d relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-end pt-1">
          {/* LEFT ZONE: PLAINTIFF ANGLED HOLOGRAPHIC HUD + LIVE CAM + PODIUM */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
            <PodiumVideoFeed
              stream={podiumStreams.plaintiff}
              label={activeCase.plaintiffHandle}
              accent="teal"
            />

            <div className="hud-angled-left holo-glass rounded-2xl p-3.5 space-y-3 relative overflow-hidden">
              {contemptSide === 'plaintiff' && (
                <div
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, rgba(16,8,6,0.88) 0px, rgba(16,8,6,0.88) 18px, rgba(244,114,132,0.45) 18px, rgba(244,114,132,0.45) 22px)',
                  }}
                >
                  <span className="px-3.5 py-1.5 rounded-xl hud-coral font-extrabold text-xs tracking-wider uppercase">
                    Contempt of Court · Muted ({contemptSecs}s)
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-mono-code font-bold uppercase tracking-wider text-[#fbf6ee] truncate">
                    Plaintiff HUD
                  </span>
                  {(activeSpeaker === 'plaintiff' || (micState.active && myRole === 'plaintiff' && !micState.muted)) && (
                    <div className="flex items-end gap-0.5 h-4" aria-label="Plaintiff live voice equalizer">
                      {micState.active && myRole === 'plaintiff' && !micState.muted ? (
                        micState.bands.map((b, i) => (
                          <span
                            key={i}
                            className="w-1 bg-[#2dd4bf] rounded-full transition-all duration-75"
                            style={{ height: `${Math.round(b * 100)}%` }}
                          />
                        ))
                      ) : (
                        <>
                          <span className="eq-bar w-0.5 h-full bg-[#2dd4bf] rounded-full" style={{ animationDelay: '0ms' }} />
                          <span className="eq-bar w-0.5 h-full bg-[#2dd4bf] rounded-full" style={{ animationDelay: '180ms' }} />
                          <span className="eq-bar w-0.5 h-full bg-[#2dd4bf] rounded-full" style={{ animationDelay: '320ms' }} />
                        </>
                      )}
                    </div>
                  )}
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeSpeaker === 'plaintiff' ? 'hud-teal' : 'hud-slate'}`}>
                  {activeSpeaker === 'plaintiff' ? 'MIC LIVE' : 'STANDBY'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-7 space-y-2 min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-full hud-teal flex items-center justify-center font-extrabold text-xs shrink-0">
                      {activeCase.plaintiffInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#fbf6ee] truncate">{activeCase.plaintiffHandle}</div>
                      <div className="text-xs text-[#f4e8d6]/70 truncate">{activeCase.plaintiffRole}</div>
                    </div>
                  </div>
                  <div className="holo-sub rounded-xl p-2.5 text-xs leading-relaxed text-[#fbf6ee]">
                    {activeCase.plaintiffQuote}
                  </div>
                  <div className="holo-sub rounded-xl px-2.5 py-2 text-xs text-[#f4e8d6]/75 truncate">
                    <strong className="text-[#f5c25b]">Cite:</strong> {activeCase.citedPrecedent}
                  </div>
                </div>

                <div className="sm:col-span-5 flex flex-col gap-1.5">
                  <div className="text-xs font-mono-code uppercase text-[#f4e8d6]/65">Evidence Stack</div>
                  {activeCase.plaintiffClaims.slice(0, 5).map((claim) => (
                    <button
                      key={claim.id}
                      onClick={() => handlePlaintiffClaim(claim)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold ${PILL_CLASS[claim.tone]} hover:brightness-110 active:scale-[0.98] transition-all truncate`}
                      title={claim.fullText}
                    >
                      {claim.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="wood-podium rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-black/35 border border-[#d4a44f]/40 flex items-center justify-center shrink-0">
                  {activeSpeaker === 'plaintiff' ? (
                    <Mic className="w-4 h-4 text-[#2dd4bf]" />
                  ) : (
                    <MicOff className="w-4 h-4 text-[#f4e8d6]/55" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-wider text-[#fbf6ee] uppercase">Plaintiff Podium</div>
                  <button
                    onClick={() => setShowExhibitModal(true)}
                    className="text-xs text-[#2dd4bf] hover:underline inline-flex items-center gap-1"
                  >
                    <FileSearch className="w-3.5 h-3.5" />
                    Inspect Exhibit A
                  </button>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] uppercase text-[#f4e8d6]/65">Guilty</div>
                <div className="font-mono-code font-extrabold text-sm text-[#fb7185]">{guiltyPct}%</div>
              </div>
            </div>
          </div>

          {/* CENTER ZONE: CURVED JUDGE TELEMETRY HUD + LIVE JUDGE CAM + BENCH */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
            <div className="hud-elevated-center holo-glass-center rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono-code font-bold uppercase tracking-wider text-[#fbf6ee]">
                  Court Telemetry HUD
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                    guiltyPct >= 62 ? 'hud-coral' : guiltyPct <= 45 ? 'hud-teal' : 'hud-amber'
                  }`}
                >
                  {guiltyPct >= 62 ? 'GUILTY LEAD' : guiltyPct <= 45 ? 'DEFENSE SURGE' : 'DEAD HEAT'}
                </span>
              </div>

              <div className="grid grid-cols-12 gap-2.5 items-center">
                <div className="col-span-5 flex flex-col items-center">
                  <svg className="w-28 h-28" viewBox="0 0 120 120" aria-label="Live verdict split donut">
                    <circle cx="60" cy="60" r="42" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="14" />
                    <circle
                      cx="60"
                      cy="60"
                      r="42"
                      fill="none"
                      stroke="#f47284"
                      strokeWidth="14"
                      strokeDasharray={`${gLen} ${C}`}
                      strokeDashoffset="0"
                      transform="rotate(-90 60 60)"
                      style={{ transition: 'stroke-dasharray 0.35s ease' }}
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="42"
                      fill="none"
                      stroke="#2dd4bf"
                      strokeWidth="14"
                      strokeDasharray={`${ngLen} ${C}`}
                      strokeDashoffset={-gLen}
                      transform="rotate(-90 60 60)"
                      style={{ transition: 'stroke-dasharray 0.35s ease, stroke-dashoffset 0.35s ease' }}
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="42"
                      fill="none"
                      stroke="#f5c25b"
                      strokeWidth="14"
                      strokeDasharray={`${sLen} ${C}`}
                      strokeDashoffset={-(gLen + ngLen)}
                      transform="rotate(-90 60 60)"
                      style={{ transition: 'stroke-dasharray 0.35s ease, stroke-dashoffset 0.35s ease' }}
                    />
                    <text x="60" y="57" textAnchor="middle" fill="#fbf6ee" fontSize="17" fontWeight="800">
                      {guiltyPct}%
                    </text>
                    <text x="60" y="73" textAnchor="middle" fill="#f4e8d6" fillOpacity="0.72" fontSize="12" fontWeight="600">
                      GUILTY
                    </text>
                  </svg>
                </div>

                <div className="col-span-7">
                  <svg className="w-full h-28" viewBox="0 0 210 112" aria-label="Trial persuasion bars">
                    <line x1="8" y1="22" x2="202" y2="22" stroke="#fbf6ee" strokeOpacity="0.14" strokeDasharray="3 3" />
                    <line x1="8" y1="54" x2="202" y2="54" stroke="#fbf6ee" strokeOpacity="0.18" strokeDasharray="3 3" />
                    <line x1="8" y1="86" x2="202" y2="86" stroke="#fbf6ee" strokeOpacity="0.2" />

                    {barHistory.map((val, i) => {
                      const h = Math.max(16, Math.min(72, Math.round((val / 100) * 74)));
                      const fill = val >= 62 ? '#f47284' : val <= 48 ? '#2dd4bf' : '#f5c25b';
                      return (
                        <rect
                          key={i}
                          x={18 + i * 34}
                          y={86 - h}
                          width="16"
                          height={h}
                          rx="4"
                          fill={fill}
                          opacity="0.92"
                          style={{ transition: 'all 0.35s ease' }}
                        />
                      );
                    })}

                    <line
                      x1="8"
                      y1={momentumY}
                      x2="202"
                      y2={momentumY}
                      stroke="#2dd4bf"
                      strokeWidth="2.5"
                      style={{ transition: 'all 0.35s ease' }}
                    />
                    <circle cx="188" cy={momentumY} r="5" fill="#2dd4bf" style={{ transition: 'all 0.35s ease' }} />

                    {['R1', 'ExA', 'Def', 'Obj', 'Now'].map((lbl, i) => (
                      <text key={lbl} x={26 + i * 34} y="104" textAnchor="middle" fill="#f4e8d6" fillOpacity="0.72" fontSize="12">
                        {lbl}
                      </text>
                    ))}
                  </svg>
                </div>
              </div>

              <div className="holo-sub rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2">
                <div className="truncate text-[#fbf6ee]">
                  <span className={`${PILL_CLASS[spotlight.tone]} px-1.5 py-0.5 rounded font-extrabold mr-1.5`}>
                    {spotlight.side}
                  </span>
                  {spotlight.text}
                </div>
              </div>
            </div>

            <PodiumVideoFeed stream={podiumStreams.judge} label={activePersonaName} accent="amber" />

            <div className="wood-bench rounded-2xl p-4 space-y-3 relative">
              {gavelShock && (
                <div className="animate-shock pointer-events-none absolute inset-3 rounded-2xl border-2 border-[#67e8f9]" />
              )}

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-black/50 border-2 border-[#deb05a]/70 flex items-center justify-center shrink-0">
                  <Scale className="w-6 h-6 text-[#f5c25b]" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-sm font-bold text-[#fbf6ee]">{activePersonaName}</span>
                    <span className="hud-amber px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase">Bench</span>
                  </div>
                  <p className="text-xs text-[#f4e8d6]/85 leading-snug mt-0.5">{judgeLine}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                <button
                  onClick={handleSlamGavel}
                  className="gavel-metal px-4 py-2 rounded-xl text-xs font-black tracking-wide inline-flex items-center gap-1.5 hover:scale-105 active:scale-95 transition-transform"
                >
                  <Gavel className="w-4 h-4" />
                  SLAM GAVEL
                </button>
                <button
                  onClick={() => {
                    soundEngine.playObjection();
                    const grounds = 'Moving the Goalposts! Counsel is dodging the central question.';
                    setObjection({ grounds, by: 'Defense' });
                    broadcast({ type: 'OBJECTION_RAISED', grounds, by: 'Defense', senderId: myId });
                  }}
                  className="hud-coral px-3 py-2 rounded-xl text-xs font-extrabold hover:brightness-110 transition-all"
                >
                  OBJECTION!
                </button>
                <button
                  onClick={handleContempt}
                  className="hud-slate px-3 py-2 rounded-xl text-xs font-bold hover:bg-white/25 transition-colors"
                >
                  Contempt (15s)
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT ZONE: DEFENSE MIRRORED ANGLED HOLOGRAPHIC HUD + LIVE CAM + PODIUM */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
            <PodiumVideoFeed
              stream={podiumStreams.defense}
              label={activeCase.defenseHandle}
              accent="coral"
            />

            <div className="hud-angled-right holo-glass rounded-2xl p-3.5 space-y-3 relative overflow-hidden">
              {contemptSide === 'defense' && (
                <div
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center"
                  style={{
                    background:
                      'repeating-linear-gradient(90deg, rgba(16,8,6,0.88) 0px, rgba(16,8,6,0.88) 18px, rgba(244,114,132,0.45) 18px, rgba(244,114,132,0.45) 22px)',
                  }}
                >
                  <span className="px-3.5 py-1.5 rounded-xl hud-coral font-extrabold text-xs tracking-wider uppercase">
                    Contempt of Court · Muted ({contemptSecs}s)
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeSpeaker === 'defense' ? 'hud-teal' : 'hud-amber'}`}>
                  {activeSpeaker === 'defense' ? 'MIC LIVE' : 'REBUTTAL'}
                </span>
                <div className="flex items-center gap-2 min-w-0">
                  {(activeSpeaker === 'defense' || (micState.active && myRole === 'defense' && !micState.muted)) && (
                    <div className="flex items-end gap-0.5 h-4" aria-label="Defense live voice equalizer">
                      {micState.active && myRole === 'defense' && !micState.muted ? (
                        micState.bands.map((b, i) => (
                          <span
                            key={i}
                            className="w-1 bg-[#2dd4bf] rounded-full transition-all duration-75"
                            style={{ height: `${Math.round(b * 100)}%` }}
                          />
                        ))
                      ) : (
                        <>
                          <span className="eq-bar w-0.5 h-full bg-[#2dd4bf] rounded-full" style={{ animationDelay: '0ms' }} />
                          <span className="eq-bar w-0.5 h-full bg-[#2dd4bf] rounded-full" style={{ animationDelay: '160ms' }} />
                          <span className="eq-bar w-0.5 h-full bg-[#2dd4bf] rounded-full" style={{ animationDelay: '300ms' }} />
                        </>
                      )}
                    </div>
                  )}
                  <span className="text-xs font-mono-code font-bold uppercase tracking-wider text-[#fbf6ee] truncate">
                    Defense HUD
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6 space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {activeCase.defenseNodes
                      .filter((n) => n.shape === 'pill')
                      .map((node) => (
                        <button
                          key={node.id}
                          onClick={() => handleDefenseNode(node)}
                          title={node.fullText}
                          className={`px-2 py-1.5 rounded-lg text-xs font-extrabold ${PILL_CLASS[node.tone]} hover:brightness-110 active:scale-95 transition-all truncate`}
                        >
                          {node.badge}
                        </button>
                      ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {activeCase.defenseNodes
                      .filter((n) => n.shape !== 'pill')
                      .map((node) => (
                        <button
                          key={node.id}
                          onClick={() => handleDefenseNode(node)}
                          title={node.fullText}
                          className={`aspect-square ${
                            node.shape === 'circle' ? 'rounded-full' : 'rounded-2xl'
                          } ${PILL_CLASS[node.tone]} flex flex-col items-center justify-center p-1 text-xs font-black hover:scale-105 active:scale-95 transition-transform`}
                        >
                          <span>{node.badge}</span>
                        </button>
                      ))}
                  </div>
                </div>

                <div className="sm:col-span-6 space-y-2 min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-full hud-coral flex items-center justify-center font-extrabold text-xs shrink-0">
                      {activeCase.defenseInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#fbf6ee] truncate">{activeCase.defenseHandle}</div>
                      <div className="text-xs text-[#f4e8d6]/70 truncate">{activeCase.defenseRole}</div>
                    </div>
                  </div>
                  <div className="holo-sub rounded-xl p-2.5 text-xs leading-relaxed text-[#fbf6ee]">
                    {activeCase.defenseQuote}
                  </div>
                  <div className="holo-sub rounded-xl px-2.5 py-2 text-xs text-[#f4e8d6]/75">
                    <strong className="text-[#2dd4bf]">AI Counsel:</strong> {aiOpposingEnabled ? 'Active' : 'Human Only'}
                  </div>
                </div>
              </div>
            </div>

            <div className="wood-podium rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
              <div className="text-left">
                <div className="text-[11px] uppercase text-[#f4e8d6]/65">Not Guilty</div>
                <div className="font-mono-code font-extrabold text-sm text-[#2dd4bf]">{notGuiltyPct}%</div>
              </div>
              <div className="flex items-center gap-2.5 min-w-0 text-right">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-wider text-[#fbf6ee] uppercase">Defense Podium</div>
                  <div className="text-xs text-[#f4e8d6]/70">Tap glowing nodes to counter</div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-black/35 border border-[#d4a44f]/40 flex items-center justify-center shrink-0">
                  {activeSpeaker === 'defense' ? (
                    <Mic className="w-4 h-4 text-[#2dd4bf]" />
                  ) : (
                    <MicOff className="w-4 h-4 text-[#f4e8d6]/55" />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* LIVE INTERACTIVE ARGUMENT BAR (Type OR Speak via Device Mic + Voice Statement Recorder) */}
        <div className="relative z-10 space-y-1.5">
          <form
            onSubmit={handleSubmitArgument}
            className="holo-sub rounded-2xl p-2.5 sm:p-3 flex flex-wrap sm:flex-nowrap items-center gap-2 border border-[#d4a44f]/30"
          >
            <span
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap ${
                myRole === 'defense' ? 'hud-coral' : 'hud-teal'
              }`}
            >
              Argue as {myRole === 'defense' ? 'Defense' : 'Plaintiff'}
            </span>

            {/* Speak Argument (Live Speech-to-Text on Device Mic) */}
            <button
              type="button"
              onClick={handleToggleVoiceDictation}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-all shrink-0 ${
                dictating
                  ? 'hud-coral animate-pulse'
                  : 'bg-[#2dd4bf]/15 border border-[#2dd4bf]/45 text-[#2dd4bf] hover:bg-[#2dd4bf]/25'
              }`}
              title="Speak your courtroom argument using your device microphone"
            >
              {dictating ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {dictating ? 'Stop Speaking' : 'Speak'}
            </button>

            {/* Record Playable Voice Statement */}
            <button
              type="button"
              onClick={handleToggleVoiceRecording}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-all shrink-0 ${
                micState.recording
                  ? 'hud-coral animate-pulse'
                  : 'bg-white/8 border border-white/15 text-[#fbf6ee] hover:bg-white/15'
              }`}
              title="Record a playable voice statement and post it to the Courtroom Record"
            >
              {micState.recording ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  Stop ({formatTime(micState.recordingSeconds)})
                </>
              ) : (
                <>
                  <AudioLines className="w-3.5 h-3.5 text-[#f5c25b]" />
                  Rec Voice
                </>
              )}
            </button>

            <input
              type="text"
              value={argumentInput}
              onChange={(e) => setArgumentInput(e.target.value)}
              placeholder={
                dictating
                  ? 'Listening on your device mic... speak now!'
                  : aiOpposingEnabled
                  ? 'Type or tap Speak to argue live against AI Counsel & AI Judge...'
                  : 'Type or tap Speak to argue to the courtroom...'
              }
              className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-[#fbf6ee] placeholder:text-[#f4e8d6]/45 focus:outline-none focus:border-[#2dd4bf]"
            />
            <button
              type="submit"
              disabled={aiBusy || !argumentInput.trim()}
              className="px-4 py-2 rounded-xl hud-amber text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-110 transition-all disabled:opacity-50 shrink-0"
            >
              {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Present
            </button>
          </form>

          {interimCaption && (
            <div className="px-3.5 py-1.5 rounded-xl bg-[#2dd4bf]/12 border border-[#2dd4bf]/35 text-xs text-[#99f6e4] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#2dd4bf] animate-pulse shrink-0" />
              <span className="font-mono-code uppercase text-[11px] font-bold">Live Mic Caption:</span>
              <span className="italic truncate">"{interimCaption}"</span>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* BOTTOM INTERACTIVE DOCK: 12-SEAT JURY BOX + LIVE GALLERY FEED     */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-[#1a110b] border border-[#d4a44f]/25 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold tracking-wide uppercase text-[#fbf6ee]">
                  12-Seat Sworn Jury Box
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#2dd4bf]/15 border border-[#2dd4bf]/40 text-[#2dd4bf] text-xs font-bold">
                  You are Juror #12
                </span>
              </div>
              <p className="text-xs text-[#f4e8d6]/65 mt-0.5">
                Votes sync live across all connected courtroom tabs &amp; Supabase clients.
              </p>
            </div>
            <button
              onClick={onOpenVerdict}
              className="px-3 py-1.5 rounded-xl bg-[#f5c25b]/15 border border-[#f5c25b]/40 text-[#f5c25b] text-xs font-bold hover:bg-[#f5c25b]/25 transition-colors inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              View Verdict Card
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {jurors.map((j) => {
              const dot =
                j.vote === 'guilty'
                  ? 'bg-[#f47284] shadow-[0_0_8px_#f47284]'
                  : j.vote === 'not_guilty'
                  ? 'bg-[#2dd4bf] shadow-[0_0_8px_#2dd4bf]'
                  : 'bg-[#f5c25b] shadow-[0_0_8px_#f5c25b]';
              return (
                <div
                  key={j.id}
                  className={`rounded-xl p-2.5 border text-center space-y-1 transition-all ${
                    j.isUser ? 'bg-[#2dd4bf]/12 border-[#2dd4bf]/60' : 'bg-black/30 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-code text-[#f4e8d6]/60">#{j.id}</span>
                    <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
                  </div>
                  <div className="text-xs font-bold text-[#fbf6ee] truncate">{j.name}</div>
                  <div className="text-[11px] text-[#f4e8d6]/65 truncate">{j.mood}</div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#f4e8d6]/80">Cast Juror #12 Verdict:</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleVote('guilty')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  userVote === 'guilty' ? 'hud-coral scale-[1.03]' : 'bg-white/5 border border-white/15 text-[#fbf6ee] hover:bg-white/10'
                }`}
              >
                Guilty ({guiltyPct}%)
              </button>
              <button
                onClick={() => handleVote('not_guilty')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  userVote === 'not_guilty' ? 'hud-teal scale-[1.03]' : 'bg-white/5 border border-white/15 text-[#fbf6ee] hover:bg-white/10'
                }`}
              >
                Not Guilty ({notGuiltyPct}%)
              </button>
              <button
                onClick={() => handleVote('split')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  userVote === 'split' ? 'hud-amber scale-[1.03]' : 'bg-white/5 border border-white/15 text-[#fbf6ee] hover:bg-white/10'
                }`}
              >
                Both Wrong ({splitPct}%)
              </button>
            </div>
          </div>
        </section>

        <aside className="lg:col-span-5 rounded-2xl bg-[#1a110b] border border-[#d4a44f]/25 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#f5c25b]" />
              <h2 className="text-sm font-extrabold tracking-wide uppercase text-[#fbf6ee]">The Gallery</h2>
            </div>
            <button
              onClick={() => {
                soundEngine.playPing(780);
                onToast('Saved 15-second Highlight Clip to your Verdict Reel!');
              }}
              className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/15 text-xs font-semibold text-[#fbf6ee] hover:bg-white/15 inline-flex items-center gap-1.5"
            >
              <Video className="w-3.5 h-3.5 text-[#f47284]" />
              Clip 15s
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => handleReaction('order', 1, 'Order!')}
              className="px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 hover:border-[#f5c25b]/50 text-xs font-bold flex flex-col items-center gap-0.5 transition-colors"
            >
              <span className="text-[#fbf6ee]">Order!</span>
              <span className="font-mono-code text-[#f5c25b]">{reactions.order}</span>
            </button>
            <button
              onClick={() => handleReaction('gasp', 1, 'Audible Gasp')}
              className="px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 hover:border-[#2dd4bf]/50 text-xs font-bold flex flex-col items-center gap-0.5 transition-colors"
            >
              <span className="text-[#fbf6ee]">Gasp</span>
              <span className="font-mono-code text-[#2dd4bf]">{reactions.gasp}</span>
            </button>
            <button
              onClick={() => handleReaction('cap', -1, "That's Cap!")}
              className="px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 hover:border-[#f47284]/50 text-xs font-bold flex flex-col items-center gap-0.5 transition-colors"
            >
              <span className="text-[#fbf6ee]">That's Cap</span>
              <span className="font-mono-code text-[#f47284]">{reactions.cap}</span>
            </button>
            <button
              onClick={() => handleReaction('drama', 0, 'Popcorn Drama')}
              className="px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 hover:border-[#f5c25b]/50 text-xs font-bold flex flex-col items-center gap-0.5 transition-colors"
            >
              <span className="text-[#fbf6ee]">Drama</span>
              <span className="font-mono-code text-[#99f6e4]">{reactions.drama}</span>
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {gallery.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl px-3 py-2 text-xs leading-relaxed border ${
                  msg.tone === 'bailiff'
                    ? 'bg-[#f5c25b]/12 border-[#f5c25b]/35 text-[#fbf6ee]'
                    : 'bg-black/30 border-white/10 text-[#f4e8d6]/85'
                }`}
              >
                <span
                  className={`font-bold mr-1.5 ${
                    msg.tone === 'teal'
                      ? 'text-[#2dd4bf]'
                      : msg.tone === 'coral'
                      ? 'text-[#f47284]'
                      : 'text-[#f5c25b]'
                  }`}
                >
                  {msg.handle}
                </span>
                <span>{msg.text}</span>
                {msg.audioUrl && (
                  <audio
                    controls
                    src={msg.audioUrl}
                    className="w-full h-8 mt-2 rounded-lg opacity-90"
                  />
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Whisper from the gallery..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-[#fbf6ee] placeholder:text-[#f4e8d6]/45 focus:outline-none focus:border-[#2dd4bf]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl hud-teal text-xs font-extrabold inline-flex items-center gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </aside>
      </div>

      {/* EXHIBIT MODAL */}
      {showExhibitModal && exhibit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="holo-glass max-w-lg w-full rounded-3xl p-5 sm:p-6 space-y-4 border border-[#d4a44f]/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="hud-teal px-2 py-0.5 rounded-full font-extrabold">{exhibit.code}</span>
                  <span className="font-mono-code text-[#f5c25b]">SUBMITTED BY {exhibit.submittedBy.toUpperCase()}</span>
                </div>
                <h3 className="text-base font-extrabold text-[#fbf6ee] mt-1">{exhibit.title}</h3>
              </div>
              <button
                onClick={() => setShowExhibitModal(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#fbf6ee]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-black/40 border border-white/15 px-3 py-2 text-xs">
              <span className="text-[#f4e8d6]/80">AI Bailiff Privacy Shield (Auto-Blur Real Names &amp; Numbers)</span>
              <button
                onClick={() => setBlurPii((b) => !b)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 font-bold text-[#2dd4bf] shrink-0"
              >
                {blurPii ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {blurPii ? 'Blurred' : 'Revealed'}
              </button>
            </div>

            <div className="rounded-2xl bg-[#130c08] border border-white/15 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="text-[#f4e8d6]/70">
                  Party:{' '}
                  <strong className={`text-[#f5c25b] px-1 rounded ${blurPii ? 'pii-blurred' : ''}`}>
                    {exhibit.senderMasked}
                  </strong>
                </span>
                <span className="font-mono-code text-[#f4e8d6]/55">{exhibit.timestamp}</span>
              </div>
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-tl-sm bg-white/10 px-3.5 py-2.5 text-[#fbf6ee] max-w-sm leading-relaxed">
                  {exhibit.messageA}
                </div>
              </div>
              <div className="flex justify-end">
                <div className="rounded-2xl rounded-tr-sm bg-[#2dd4bf]/20 border border-[#2dd4bf]/35 px-3.5 py-2.5 text-[#fbf6ee] max-w-sm leading-relaxed">
                  {exhibit.messageB}
                </div>
              </div>
              <div className="pt-2 border-t border-white/10 text-[#f5c25b] font-semibold">
                Key Finding: {exhibit.keyFinding}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  const text = `${exhibit.code}: ${exhibit.keyFinding}`;
                  setSpotlight({ side: 'PLAINTIFF', text, tone: 'teal' });
                  onShiftTelemetry(4);
                  soundEngine.playSustained();
                  broadcast({
                    type: 'SPOTLIGHT',
                    side: 'PLAINTIFF',
                    text,
                    tone: 'teal',
                    swing: 4,
                    judgeLine: '"Exhibit A entered onto the Center Telemetry HUD!"',
                    senderId: myId,
                  });
                  setShowExhibitModal(false);
                  onToast('Exhibit A spotlighted on Center Holographic Telemetry!');
                }}
                className="px-4 py-2 rounded-xl hud-teal text-xs font-extrabold"
              >
                Pin Exhibit to Center HUD (+4%)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
