/**
 * Extrae el color dominante y genera una paleta ambiental visible y legible sobre fondo oscuro.
 */

const extractionCache = new Map<string, Promise<string>>();

const NEUTRAL_FALLBACK_HEXES = new Set([
  '#262626',
  '#1f1f1f',
  '#2b2b2b',
  '#333333',
  '#333',
  '#000000',
  '#060608',
]);

export interface AmbientPalette {
  /** Color vibrante para resplandores radiales y acentos suaves */
  glow: string;
  /** Color de fondo ambiental con luminancia controlada para mantener contraste WCAG >= 4.5:1 */
  surface: string;
  /** Color sutil para bordes */
  border: string;
  /** Componentes RGB del color glow para construir rgba() sin pérdida de compatibilidad */
  glowRgb: string;
  /** Componentes RGB del color surface */
  surfaceRgb: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function parseColorToRgb(input?: string): [number, number, number] | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();

  const hex3 = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (hex3) {
    const [r, g, b] = hex3[1].split('').map((ch) => parseInt(ch + ch, 16));
    return [r, g, b];
  }

  const hex6 = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (hex6) {
    const h = hex6[1];
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }

  const rgbMatch = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(trimmed);
  if (rgbMatch) {
    return [
      clamp(Number(rgbMatch[1]), 0, 255),
      clamp(Number(rgbMatch[2]), 0, 255),
      clamp(Number(rgbMatch[3]), 0, 255),
    ];
  }

  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }

  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (c: number) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * Indica si el color corresponde a un valor neutro por defecto (no un matiz real).
 */
export function isNeutralFallbackColor(color?: string): boolean {
  if (!color || typeof color !== 'string') return true;
  return NEUTRAL_FALLBACK_HEXES.has(color.trim().toLowerCase());
}

/**
 * Transforma cualquier color dominante (incluidos tonos muy oscuros o apagados)
 * en una paleta ambiental visible sobre fondos oscuros sin comprometer el contraste del texto.
 */
export function getAmbientPalette(color?: string): AmbientPalette {
  const parsed = parseColorToRgb(color);
  const [r, g, b] = parsed || [75, 85, 108];
  const [h, s, l] = rgbToHsl(r, g, b);

  // Si es gris/neutro puro, darle un matiz pizarra luminoso sutil para evitar fondo negro plano
  const isGrayscale = s <= 0.05;
  const targetHue = isGrayscale ? 222 / 360 : h;
  const glowSat = isGrayscale
    ? 0.16
    : s >= 0.14
      ? clamp(s * 1.35, 0.48, 0.88)
      : clamp(s * 2.4, 0.22, 0.42);
  const glowLight = isGrayscale ? 0.42 : clamp(l, 0.45, 0.58);

  const glowRgbTuple = hslToRgb(targetHue, glowSat, glowLight);

  // Ajustar luminancia relativa máxima del color de superficie para que, mezclado sobre #060608,
  // el texto blanco y gris claro mantengan >= 4.5:1 de contraste.
  const surfaceSat = isGrayscale ? 0.18 : clamp(glowSat * 0.92, 0.36, 0.84);
  const maxSurfaceLuminance = 0.105;
  let lowL = 0.24;
  let highL = glowLight;
  let surfaceRgbTuple = hslToRgb(targetHue, surfaceSat, lowL);

  if (relativeLuminance(...hslToRgb(targetHue, surfaceSat, highL)) <= maxSurfaceLuminance) {
    surfaceRgbTuple = hslToRgb(targetHue, surfaceSat, highL);
  } else {
    for (let i = 0; i < 10; i++) {
      const midL = (lowL + highL) / 2;
      const candidate = hslToRgb(targetHue, surfaceSat, midL);
      if (relativeLuminance(...candidate) <= maxSurfaceLuminance) {
        surfaceRgbTuple = candidate;
        lowL = midL;
      } else {
        highL = midL;
      }
    }
  }

  return {
    glow: rgbToHex(...glowRgbTuple),
    surface: rgbToHex(...surfaceRgbTuple),
    border: `rgba(${glowRgbTuple[0]}, ${glowRgbTuple[1]}, ${glowRgbTuple[2]}, 0.34)`,
    glowRgb: `${glowRgbTuple[0]}, ${glowRgbTuple[1]}, ${glowRgbTuple[2]}`,
    surfaceRgb: `${surfaceRgbTuple[0]}, ${surfaceRgbTuple[1]}, ${surfaceRgbTuple[2]}`,
  };
}

export async function extractDominantColor(imageUrl: string): Promise<string> {
  if (!imageUrl || typeof window === 'undefined') {
    return '#262626';
  }

  const cached = extractionCache.get(imageUrl);
  if (cached) return cached;

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imageUrl;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('#262626');
          return;
        }

        // Reducir la imagen a un tamaño pequeño para cálculo rápido
        canvas.width = 64;
        canvas.height = 64;
        ctx.drawImage(img, 0, 0, 64, 64);

        const imageData = ctx.getImageData(0, 0, 64, 64);
        const data = imageData.data;

        // Agrupar por sectores de matiz ponderando saturación para evitar promedios grisáceos
        const BUCKETS = 18;
        const bucketWeights = new Float64Array(BUCKETS);
        const bucketR = new Float64Array(BUCKETS);
        const bucketG = new Float64Array(BUCKETS);
        const bucketB = new Float64Array(BUCKETS);

        let fallbackR = 0;
        let fallbackG = 0;
        let fallbackB = 0;
        let fallbackCount = 0;

        for (let i = 0; i < data.length; i += 4) {
          const red = data[i];
          const green = data[i + 1];
          const blue = data[i + 2];
          const alpha = data[i + 3];

          if (alpha <= 128) continue;

          const [h, s, l] = rgbToHsl(red, green, blue);
          if (l <= 0.07 || l >= 0.93) continue;

          fallbackR += red;
          fallbackG += green;
          fallbackB += blue;
          fallbackCount++;

          if (s > 0.12) {
            const lightnessWeight = 1 - Math.abs(l - 0.5) * 1.1;
            const weight = Math.max(0.1, s * s * Math.max(0.25, lightnessWeight));
            const bucketIdx = Math.min(BUCKETS - 1, Math.floor(h * BUCKETS));
            bucketWeights[bucketIdx] += weight;
            bucketR[bucketIdx] += red * weight;
            bucketG[bucketIdx] += green * weight;
            bucketB[bucketIdx] += blue * weight;
          }
        }

        let bestIdx = -1;
        let bestWeight = 0;
        for (let i = 0; i < BUCKETS; i++) {
          if (bucketWeights[i] > bestWeight) {
            bestWeight = bucketWeights[i];
            bestIdx = i;
          }
        }

        if (bestIdx !== -1 && bestWeight > 0) {
          const r = bucketR[bestIdx] / bestWeight;
          const g = bucketG[bestIdx] / bestWeight;
          const b = bucketB[bestIdx] / bestWeight;
          resolve(rgbToHex(r, g, b));
          return;
        }

        if (fallbackCount > 0) {
          resolve(rgbToHex(fallbackR / fallbackCount, fallbackG / fallbackCount, fallbackB / fallbackCount));
          return;
        }

        resolve('#262626');
      } catch {
        resolve('#262626');
      }
    };

    img.onerror = () => {
      resolve('#262626');
    };
  });

  extractionCache.set(imageUrl, promise);
  return promise;
}
