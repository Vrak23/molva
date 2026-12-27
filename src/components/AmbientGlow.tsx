'use client';

import React, { useEffect, useState } from 'react';
import {
  extractDominantColor,
  getAmbientPalette,
  isNeutralFallbackColor,
} from '@/lib/color-extract';

interface AmbientGlowProps {
  color?: string;
  imageUrl?: string;
  opacity?: number;
}

export function useResolvedAmbientColor(color?: string, imageUrl?: string): string {
  const hasRealColor = !isNeutralFallbackColor(color);
  const [extractedColor, setExtractedColor] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (hasRealColor || !imageUrl) {
      setExtractedColor(null);
      return;
    }

    extractDominantColor(imageUrl).then((extracted) => {
      if (active && !isNeutralFallbackColor(extracted)) {
        setExtractedColor(extracted);
      }
    });

    return () => {
      active = false;
    };
  }, [hasRealColor, imageUrl]);

  if (hasRealColor && color) {
    return color;
  }

  return extractedColor || color || '#262626';
}

export function AmbientGlow({ color, imageUrl, opacity = 0.9 }: AmbientGlowProps) {
  const resolvedColor = useResolvedAmbientColor(color, imageUrl);
  const palette = getAmbientPalette(resolvedColor);

  return (
    <div
      aria-hidden="true"
      className="ambient-glow"
      style={{
        background: [
          `radial-gradient(ellipse 90% 62% at 35% 18% var(--in-oklab), rgba(${palette.glowRgb}, 0.56) 0%, rgba(${palette.surfaceRgb}, 0.28) 48%, transparent 82%)`,
          `linear-gradient(180deg var(--in-oklab), rgba(${palette.surfaceRgb}, 0.88) 0%, rgba(${palette.surfaceRgb}, 0.52) 34%, rgba(${palette.surfaceRgb}, 0.22) 66%, transparent 96%)`,
        ].join(', '),
        opacity,
      }}
    />
  );
}
