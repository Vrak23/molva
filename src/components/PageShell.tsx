'use client';

import React from 'react';
import { usePlayer } from '@/components/PlayerContext';

export function PageShell({ children }: { children: React.ReactNode }) {
  const { activeTrack } = usePlayer();

  return (
    <div
      id="molva-page-shell"
      className={`flex-1 flex flex-col min-w-0 lg:pl-[268px] transition-[padding-bottom] duration-200 ${
        activeTrack ? 'pb-36 sm:pb-28' : ''
      }`}
    >
      {children}
    </div>
  );
}
