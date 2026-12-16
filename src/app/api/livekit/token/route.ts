import { NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';
import type { CourtRole } from '@/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const roomId = String(body.roomId || '1084').replace(/[^a-zA-Z0-9_-]/g, '');
    const handle = String(body.handle || 'Guest').slice(0, 32);
    const role = (body.role || 'gallery') as CourtRole;

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      return NextResponse.json({
        mode: 'local-camera',
        message: 'LiveKit credentials not set — using local browser camera behind podium.',
      });
    }

    const canPublish = role === 'judge' || role === 'plaintiff' || role === 'defense';
    const identity = `${role}:${handle}:${Math.random().toString(36).slice(2, 6)}`;

    const token = new AccessToken(apiKey, apiSecret, {
      identity,
      name: handle,
      metadata: JSON.stringify({ role, handle }),
      ttl: '2h',
    });

    token.addGrant({
      room: `docket-court-${roomId}`,
      roomJoin: true,
      canPublish,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: role === 'judge',
    });

    const jwt = await token.toJwt();
    return NextResponse.json({
      mode: 'livekit',
      token: jwt,
      url: livekitUrl,
      identity,
      canPublish,
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to generate LiveKit podium token', details: String(err) },
      { status: 500 }
    );
  }
}
