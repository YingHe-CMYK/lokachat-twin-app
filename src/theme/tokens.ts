/* LokaChat Editorial Minimalist Design System — Boardy × Happenstance × Linear */

export const Colors = {
  // Warm Architectural Ivory Palette
  bgCanvas: '#F7F6F2',
  bgChassis: '#FFFFFF',
  bgScreen: '#FAF9F6',
  surfaceGlass: '#FFFFFF',
  surfaceActive: '#F0EFEA',

  // Whisper-Thin Hairline Borders
  borderSubtle: 'rgba(15, 23, 42, 0.08)',
  borderActive: 'rgba(15, 23, 42, 0.16)',
  borderOnAir: '#111318',

  // Obsidian Typography Ink Hierarchy
  inkPrimary: '#111318',
  inkSecondary: '#545864',
  inkTertiary: '#8C919C',
  inkMuted: '#D6D4CD',

  // Obsidian Primary CTA
  ctaBg: '#111318',
  ctaInk: '#FFFFFF',

  // Calm Forest Emerald & Restrained Danger Micro-Signals
  signalLive: '#059669',
  signalDanger: '#DC2626',
  signalLiveBg: '#ECFDF5',
  signalLiveBorder: 'rgba(5, 150, 105, 0.22)',
  signalDangerBg: '#FEF2F2',
  signalDangerBorder: 'rgba(220, 38, 38, 0.22)',

  // Compatibility aliases mapped to Warm Architectural Ivory
  bgStart: '#F7F6F2',
  bgMid: '#FAF9F6',
  bgEnd: '#F7F6F2',
  surfacePure: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSoft: '#FAF9F6',
  surfaceSubtle: '#F0EFEA',
  navy: '#111318',
  navyPressed: '#1F232B',
  editorial: '#111318',
  pillBlueBg: '#F0EFEA',
  verified: '#059669',
  verifiedBg: '#ECFDF5',
  verifiedBorder: 'rgba(5, 150, 105, 0.22)',
  caution: '#545864',
  cautionBg: '#F0EFEA',
  cautionBorder: 'rgba(15, 23, 42, 0.14)',
  hairline: 'rgba(15, 23, 42, 0.08)',
  hairlineStrong: 'rgba(15, 23, 42, 0.16)',
};

export const Radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const Shadows = {
  card: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 10,
    elevation: 1,
  },
  composer: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  buttonDark: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 2,
  },
  buttonLight: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  segmentThumb: {
    shadowColor: '#111318',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
};
