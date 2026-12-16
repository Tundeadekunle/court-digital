import {
  Room,
  RoomEvent,
  Track,
  type LocalVideoTrack,
  type RemoteParticipant,
  type RemoteTrack,
} from 'livekit-client';
import type { CourtRole } from '@/types';

export type PodiumSlot = 'plaintiff' | 'judge' | 'defense';

export interface PodiumStreams {
  plaintiff: MediaStream | null;
  judge: MediaStream | null;
  defense: MediaStream | null;
  mode: 'livekit' | 'local-camera' | 'off';
  connected: boolean;
  micMuted: boolean;
}

/**
 * Connects a podium participant to LiveKit SFU (when configured) or falls back
 * cleanly to local browser camera/mic MediaStream behind their active podium.
 */
export class PodiumMediaManager {
  private room: Room | null = null;
  private localStream: MediaStream | null = null;
  private remoteStreams = new Map<PodiumSlot, MediaStream>();
  private myRole: CourtRole = 'juror';
  private onUpdate: (streams: PodiumStreams) => void;
  private micMuted = false;

  constructor(onUpdate: (streams: PodiumStreams) => void) {
    this.onUpdate = onUpdate;
  }

  private emit(mode: 'livekit' | 'local-camera' | 'off', connected: boolean) {
    const out: PodiumStreams = {
      plaintiff: this.remoteStreams.get('plaintiff') ?? null,
      judge: this.remoteStreams.get('judge') ?? null,
      defense: this.remoteStreams.get('defense') ?? null,
      mode,
      connected,
      micMuted: this.micMuted,
    };
    if (this.localStream && (this.myRole === 'plaintiff' || this.myRole === 'judge' || this.myRole === 'defense')) {
      out[this.myRole] = this.localStream;
    }
    this.onUpdate(out);
  }

  private parseRoleFromParticipant(p: RemoteParticipant): PodiumSlot | null {
    try {
      if (p.metadata) {
        const meta = JSON.parse(p.metadata);
        if (meta.role === 'plaintiff' || meta.role === 'judge' || meta.role === 'defense') {
          return meta.role;
        }
      }
    } catch {
      // ignore invalid JSON metadata
    }
    if (p.identity.startsWith('plaintiff:')) return 'plaintiff';
    if (p.identity.startsWith('judge:')) return 'judge';
    if (p.identity.startsWith('defense:')) return 'defense';
    return null;
  }

  async joinPodium(roomId: string, handle: string, role: CourtRole): Promise<'livekit' | 'local-camera'> {
    await this.leave();
    this.myRole = role;

    // 1. Ask Next.js API route for LiveKit JWT token
    const res = await fetch('/api/livekit/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, handle, role }),
    });
    const data = await res.json();

    if (data.mode === 'livekit' && data.token && data.url) {
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      });

      const handleTrack = (track: RemoteTrack, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Video) {
          const slot = this.parseRoleFromParticipant(participant);
          if (slot && track.mediaStreamTrack) {
            this.remoteStreams.set(slot, new MediaStream([track.mediaStreamTrack]));
            this.emit('livekit', true);
          }
        }
      };

      room
        .on(RoomEvent.TrackSubscribed, (track, _pub, participant) => handleTrack(track, participant))
        .on(RoomEvent.TrackUnsubscribed, (_track, _pub, participant) => {
          const slot = this.parseRoleFromParticipant(participant);
          if (slot) {
            this.remoteStreams.delete(slot);
            this.emit('livekit', true);
          }
        })
        .on(RoomEvent.Disconnected, () => {
          this.remoteStreams.clear();
          this.emit('off', false);
        });

      await room.connect(data.url, data.token);
      this.room = room;

      // Publish cam & mic for Judge / Plaintiff / Defense podium roles
      if (role === 'judge' || role === 'plaintiff' || role === 'defense') {
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);
        const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
        const videoTrack = camPub?.videoTrack as LocalVideoTrack | undefined;
        if (videoTrack?.mediaStreamTrack) {
          this.localStream = new MediaStream([videoTrack.mediaStreamTrack]);
        }
      }

      this.emit('livekit', true);
      return 'livekit';
    }

    // 2. Graceful Local Browser Camera/Mic fallback behind the podium
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true,
      });
      this.emit('local-camera', true);
      return 'local-camera';
    }

    throw new Error('Camera/microphone access is unavailable in this browser.');
  }

  async setMicMuted(muted: boolean) {
    this.micMuted = muted;
    if (this.room) {
      await this.room.localParticipant.setMicrophoneEnabled(!muted);
    }
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    this.emit(this.room ? 'livekit' : this.localStream ? 'local-camera' : 'off', Boolean(this.room || this.localStream));
  }

  async leave() {
    if (this.room) {
      await this.room.disconnect();
      this.room = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.remoteStreams.clear();
    this.micMuted = false;
    this.emit('off', false);
  }
}
