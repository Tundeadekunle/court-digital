import type { RealtimeChannel } from '@supabase/supabase-js';
import type { CourtSyncEvent, RoomParticipant } from '@/types';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

export type TransportMode = 'supabase' | 'local-multitab';

interface ConnectOptions {
  roomId: string;
  participant: RoomParticipant;
  onEvent: (event: CourtSyncEvent) => void;
  onPresence: (participants: RoomParticipant[]) => void;
  onStatusChange?: (mode: TransportMode, connected: boolean) => void;
}

export interface CourtRealtimeConnection {
  mode: TransportMode;
  send: (event: CourtSyncEvent) => void;
  updatePresence: (participant: RoomParticipant) => void;
  disconnect: () => void;
}

/**
 * Dual-mode real-time courtroom sync:
 * - Uses Supabase Realtime (Broadcast + Presence) when NEXT_PUBLIC_SUPABASE_URL/KEY are set.
 * - Automatically falls back to native BroadcastChannel so opening /court/[roomId] in 2 browser tabs
 *   syncs gavel slams, Objections, Jury votes, AI turns, and Gallery chat live with zero setup!
 */
export function connectCourtRoom(opts: ConnectOptions): CourtRealtimeConnection {
  const { roomId, onEvent, onPresence, onStatusChange } = opts;
  let currentParticipant = opts.participant;

  if (isSupabaseConfigured) {
    const client = getSupabaseClient();
    if (client) {
      const channel: RealtimeChannel = client.channel(`court-room:${roomId}`, {
        config: {
          broadcast: { self: false },
          presence: { key: currentParticipant.id },
        },
      });

      channel
        .on('broadcast', { event: 'court_event' }, ({ payload }) => {
          if (payload && payload.senderId !== currentParticipant.id) {
            onEvent(payload as CourtSyncEvent);
          }
        })
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState<RoomParticipant>();
          const list: RoomParticipant[] = [];
          Object.values(state).forEach((entries) => {
            entries.forEach((entry) => list.push(entry));
          });
          onPresence(list);
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await channel.track(currentParticipant);
            onStatusChange?.('supabase', true);
          }
        });

      return {
        mode: 'supabase',
        send(event: CourtSyncEvent) {
          channel.send({
            type: 'broadcast',
            event: 'court_event',
            payload: event,
          });
        },
        updatePresence(next: RoomParticipant) {
          currentParticipant = next;
          channel.track(next);
        },
        disconnect() {
          channel.unsubscribe();
          client.removeChannel(channel);
        },
      };
    }
  }

  // Fallback: Browser BroadcastChannel for instant multi-tab live rooms
  const peers = new Map<string, RoomParticipant>();
  peers.set(currentParticipant.id, currentParticipant);
  onPresence(Array.from(peers.values()));
  onStatusChange?.('local-multitab', true);

  let bc: BroadcastChannel | null = null;
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    bc = new BroadcastChannel(`the-docket-room:${roomId}`);

    const emitPresence = () => {
      onPresence(Array.from(peers.values()));
    };

    bc.onmessage = (msg) => {
      const data = msg.data;
      if (!data) return;

      if (data.kind === 'PRESENCE_HELLO') {
        peers.set(data.participant.id, data.participant);
        emitPresence();
        // Reply with our own presence so newcomer sees us immediately
        bc?.postMessage({ kind: 'PRESENCE_ACK', participant: currentParticipant });
      } else if (data.kind === 'PRESENCE_ACK' || data.kind === 'PRESENCE_UPDATE') {
        peers.set(data.participant.id, data.participant);
        emitPresence();
      } else if (data.kind === 'PRESENCE_LEAVE') {
        peers.delete(data.id);
        emitPresence();
      } else if (data.kind === 'COURT_EVENT' && data.event.senderId !== currentParticipant.id) {
        onEvent(data.event as CourtSyncEvent);
      }
    };

    bc.postMessage({ kind: 'PRESENCE_HELLO', participant: currentParticipant });
  }

  const handleBeforeUnload = () => {
    bc?.postMessage({ kind: 'PRESENCE_LEAVE', id: currentParticipant.id });
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', handleBeforeUnload);
  }

  return {
    mode: 'local-multitab',
    send(event: CourtSyncEvent) {
      bc?.postMessage({ kind: 'COURT_EVENT', event });
    },
    updatePresence(next: RoomParticipant) {
      currentParticipant = next;
      peers.set(next.id, next);
      onPresence(Array.from(peers.values()));
      bc?.postMessage({ kind: 'PRESENCE_UPDATE', participant: next });
    },
    disconnect() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', handleBeforeUnload);
      }
      bc?.postMessage({ kind: 'PRESENCE_LEAVE', id: currentParticipant.id });
      bc?.close();
    },
  };
}
