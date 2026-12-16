'use client';

import React, { useEffect, useRef } from 'react';
import { Video } from 'lucide-react';

interface PodiumVideoFeedProps {
  stream: MediaStream | null;
  label: string;
  accent: 'teal' | 'amber' | 'coral';
  muted?: boolean;
}

export const PodiumVideoFeed: React.FC<PodiumVideoFeedProps> = ({
  stream,
  label,
  accent,
  muted = true,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) {
      el.play().catch(() => {});
    }
  }, [stream]);

  if (!stream) return null;

  const badgeClass =
    accent === 'teal'
      ? 'bg-[#2dd4bf]/90 text-[#072220]'
      : accent === 'coral'
      ? 'bg-[#f47284]/90 text-[#2b070e]'
      : 'bg-[#f5c25b]/90 text-[#291904]';

  return (
    <div className="relative h-28 sm:h-32 w-full rounded-xl overflow-hidden border border-[#d4a44f]/40 bg-black/70 shadow-inner">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className="w-full h-full object-cover scale-x-[-1]"
      />
      {/* Warm prestige courtroom lighting vignette over live video */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(16,9,6,0.22) 0%, rgba(16,9,6,0.05) 55%, rgba(16,9,6,0.75) 100%)',
        }}
      />
      <div className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider shadow-md backdrop-blur-sm bg-black/65 text-[#fbf6ee] border border-white/15">
        <span className="w-1.5 h-1.5 rounded-full bg-[#fb7185] animate-pulse" />
        <Video className="w-3 h-3 text-[#2dd4bf]" />
        LIVE PODIUM
      </div>
      <div
        className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-[11px] font-extrabold ${badgeClass}`}
      >
        {label}
      </div>
    </div>
  );
};
