import { Room, RoomEvent, Track, type RemoteTrack } from 'livekit-client';
import type { CourtRole } from '@/types';

export interface MicState {
  active: boolean;
  muted: boolean;
  level: number; // 0..1 overall volume
  bands: number[]; // 5 normalized equalizer bars (0.15..1)
  deviceId: string;
  deviceLabel: string;
  devices: { deviceId: string; label: string }[];
  mode: 'livekit-audio' | 'device-mic' | 'off';
  recording: boolean;
  recordingSeconds: number;
  error: string | null;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/**
 * Studio-grade device microphone controller:
 * - Captures real device microphone via getUserMedia({ audio: ... })
 * - Enumerates and switches audio input devices (headset, USB mic, built-in)
 * - Runs a live 5-band Web Audio AnalyserNode meter for voice-reactive HUD bars
 * - Records playable voice statements via MediaRecorder
 * - Publishes audio-only track to LiveKit SFU automatically when LiveKit keys are configured
 */
export class PodiumMicController {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private livekitRoom: Room | null = null;
  private remoteAudioEls: HTMLAudioElement[] = [];

  private recorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordTimer: number | null = null;

  private state: MicState = {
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
  };

  private onChange: (state: MicState) => void;

  constructor(onChange: (state: MicState) => void) {
    this.onChange = onChange;
  }

  private emit(patch: Partial<MicState>) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  async refreshDevices(): Promise<{ deviceId: string; label: string }[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      this.emit({ devices: inputs });
      return inputs;
    } catch {
      return [];
    }
  }

  async startMic(options?: {
    deviceId?: string;
    roomId?: string;
    handle?: string;
    role?: CourtRole;
  }): Promise<boolean> {
    this.stopMic();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.emit({ error: 'Microphone API is unavailable in this browser context.' });
      return false;
    }

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      if (options?.deviceId) {
        audioConstraints.deviceId = { exact: options.deviceId };
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });

      this.stream = stream;
      const track = stream.getAudioTracks()[0];
      const settings = track?.getSettings?.();
      const activeDeviceId = settings?.deviceId || options?.deviceId || '';
      const activeLabel = track?.label || 'Active Microphone';

      // Setup live Web Audio API 5-band equalizer meter
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        this.audioCtx = ctx;
        this.analyser = analyser;
        this.startMeterLoop();
      }

      // Refresh labeled device list now that mic permission is granted
      const devices = await this.refreshDevices();

      // Optionally connect audio-only to LiveKit SFU if configured on backend
      let mode: MicState['mode'] = 'device-mic';
      if (options?.roomId && options?.handle && options?.role) {
        try {
          const res = await fetch('/api/livekit/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roomId: options.roomId,
              handle: options.handle,
              role: options.role,
            }),
          });
          const data = await res.json();
          if (data.mode === 'livekit' && data.token && data.url) {
            const room = new Room({ adaptiveStream: true, dynacast: true });
            room.on(RoomEvent.TrackSubscribed, (remoteTrack: RemoteTrack) => {
              if (remoteTrack.kind === Track.Kind.Audio) {
                const audioEl = remoteTrack.attach() as HTMLAudioElement;
                audioEl.autoplay = true;
                this.remoteAudioEls.push(audioEl);
              }
            });
            await room.connect(data.url, data.token);
            if (options.role === 'judge' || options.role === 'plaintiff' || options.role === 'defense') {
              await room.localParticipant.setMicrophoneEnabled(true);
            }
            this.livekitRoom = room;
            mode = 'livekit-audio';
          }
        } catch {
          // Keep device-mic active if LiveKit is unreachable
        }
      }

      this.emit({
        active: true,
        muted: false,
        deviceId: activeDeviceId,
        deviceLabel: activeLabel,
        devices,
        mode,
        error: null,
      });

      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access in your browser bar.'
          : err instanceof Error && err.name === 'NotFoundError'
          ? 'No microphone detected on this device.'
          : 'Could not access device microphone.';
      this.emit({ active: false, mode: 'off', error: msg });
      return false;
    }
  }

  private startMeterLoop() {
    if (!this.analyser) return;
    const data = new Uint8Array(this.analyser.frequencyBinCount);

    const tick = () => {
      if (!this.analyser || !this.stream) return;
      if (this.state.muted) {
        this.emit({ level: 0, bands: [0.16, 0.16, 0.16, 0.16, 0.16] });
      } else {
        this.analyser.getByteFrequencyData(data);
        // Compute 5 speech-range bands
        const sliceSize = Math.max(1, Math.floor(data.length / 5));
        const bands: number[] = [];
        let sum = 0;
        for (let b = 0; b < 5; b++) {
          let bandSum = 0;
          for (let i = 0; i < sliceSize; i++) {
            const val = data[b * sliceSize + i] || 0;
            bandSum += val;
            sum += val;
          }
          const avg = bandSum / sliceSize / 255;
          bands.push(Math.max(0.18, Math.min(1, avg * 1.95)));
        }
        const level = Math.min(1, (sum / data.length / 255) * 2.1);
        this.emit({ level, bands });
      }
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  setMuted(muted: boolean) {
    if (this.stream) {
      this.stream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    if (this.livekitRoom) {
      this.livekitRoom.localParticipant.setMicrophoneEnabled(!muted).catch(() => {});
    }
    this.emit({
      muted,
      level: muted ? 0 : this.state.level,
      bands: muted ? [0.16, 0.16, 0.16, 0.16, 0.16] : this.state.bands,
    });
  }

  startRecording(): boolean {
    if (!this.stream || typeof MediaRecorder === 'undefined') return false;
    if (this.recorder && this.recorder.state === 'recording') return false;

    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const rec = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);
      this.recordedChunks = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recordedChunks.push(ev.data);
      };
      rec.start(200);
      this.recorder = rec;
      this.emit({ recording: true, recordingSeconds: 0 });

      this.recordTimer = window.setInterval(() => {
        this.emit({ recordingSeconds: this.state.recordingSeconds + 1 });
      }, 1000);
      return true;
    } catch {
      return false;
    }
  }

  stopRecording(): Promise<{ audioUrl: string; durationSec: number } | null> {
    return new Promise((resolve) => {
      if (this.recordTimer) {
        window.clearInterval(this.recordTimer);
        this.recordTimer = null;
      }
      const durationSec = Math.max(1, this.state.recordingSeconds);
      const rec = this.recorder;
      this.recorder = null;
      this.emit({ recording: false, recordingSeconds: 0 });

      if (!rec || rec.state === 'inactive') {
        resolve(null);
        return;
      }

      rec.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: rec.mimeType || 'audio/webm' });
        this.recordedChunks = [];
        if (blob.size === 0) {
          resolve(null);
          return;
        }
        const audioUrl = URL.createObjectURL(blob);
        resolve({ audioUrl, durationSec });
      };
      rec.stop();
    });
  }

  stopMic() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.recordTimer) {
      window.clearInterval(this.recordTimer);
      this.recordTimer = null;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // ignore
      }
      this.recorder = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.livekitRoom) {
      this.livekitRoom.disconnect().catch(() => {});
      this.livekitRoom = null;
    }
    this.remoteAudioEls.forEach((el) => {
      el.pause();
      el.remove();
    });
    this.remoteAudioEls = [];

    this.emit({
      active: false,
      muted: false,
      level: 0,
      bands: [0.2, 0.2, 0.2, 0.2, 0.2],
      mode: 'off',
      recording: false,
      recordingSeconds: 0,
    });
  }
}

/** Check if Web Speech API live voice dictation is supported in this browser */
export function isSpeechDictationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Create a SpeechRecognition instance for live spoken courtroom arguments */
export function createSpeechDictation(handlers: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd: () => void;
  onError: (err: string) => void;
}): { start: () => void; stop: () => void } | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;

  const recog = new Ctor();
  recog.continuous = true;
  recog.interimResults = true;
  recog.lang = 'en-US';

  recog.onresult = (ev) => {
    let interim = '';
    let finalChunk = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const piece = ev.results[i][0]?.transcript ?? '';
      if (ev.results[i].isFinal) {
        finalChunk += piece;
      } else {
        interim += piece;
      }
    }
    if (interim) handlers.onInterim(interim.trim());
    if (finalChunk.trim()) handlers.onFinal(finalChunk.trim());
  };

  recog.onerror = (ev) => {
    handlers.onError(ev.error || 'dictation-error');
  };

  recog.onend = () => {
    handlers.onEnd();
  };

  return {
    start: () => {
      try {
        recog.start();
      } catch {
        // already started
      }
    },
    stop: () => {
      try {
        recog.stop();
      } catch {
        // ignore
      }
    },
  };
}

/** Optional spoken courtroom voice readback for AI Judge & Opposing Counsel */
export function speakCourtLine(text: string, role: 'judge' | 'opposing') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/^"|"$/g, ''));
    utter.rate = role === 'judge' ? 0.96 : 1.06;
    utter.pitch = role === 'judge' ? 0.88 : 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech synthesis errors
  }
}
