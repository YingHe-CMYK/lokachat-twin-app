/* LokaChat Ceramic White Luxury Design System — Apple Store × Dieter Rams Braun White */

export const Colors = {
  // Primary Pure White Ceramic Palette
  bgCanvas: '#F5F6F8',
  bgChassis: '#FFFFFF',
  bgScreen: '#FAFBFD',
  surfaceGlass: '#FFFFFF',
  surfaceActive: '#F1F3F6',

  // Hairline Borders
  borderSubtle: 'rgba(15, 23, 42, 0.08)',
  borderActive: 'rgba(15, 23, 42, 0.22)',
  borderOnAir: '#111318',

  // Typography Ink Hierarchy
  inkPrimary: '#0F1115',
  inkSecondary: '#525866',
  inkTertiary: '#8A92A0',
  inkMuted: '#CBD5E1',

  // High-Contrast Monochrome Primary CTA
  ctaBg: '#111318',
  ctaInk: '#FFFFFF',

  // Strictly 2 Restrained Micro-Signal Colors
  signalLive: '#10B981',
  signalDanger: '#EF4444',
  signalLiveBg: 'rgba(16, 185, 129, 0.10)',
  signalLiveBorder: 'rgba(16, 185, 129, 0.28)',
  signalDangerBg: 'rgba(239, 68, 68, 0.10)',
  signalDangerBorder: 'rgba(239, 68, 68, 0.28)',

  // Compatibility aliases mapped strictly to Ceramic White
  bgStart: '#F5F6F8',
  bgMid: '#FAFBFD',
  bgEnd: '#F5F6F8',
  surfacePure: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSoft: '#FAFBFD',
  surfaceSubtle: '#F1F3F6',
  navy: '#111318',
  navyPressed: '#1F242D',
  editorial: '#0F1115',
  pillBlueBg: '#F1F3F6',
  verified: '#10B981',
  verifiedBg: 'rgba(16, 185, 129, 0.10)',
  verifiedBorder: 'rgba(16, 185, 129, 0.28)',
  caution: '#525866',
  cautionBg: '#F1F3F6',
  cautionBorder: 'rgba(15, 23, 42, 0.16)',
  hairline: 'rgba(15, 23, 42, 0.08)',
  hairlineStrong: 'rgba(15, 23, 42, 0.22)',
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
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.055,
    shadowRadius: 16,
    elevation: 2,
  },
  composer: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  buttonDark: {
    shadowColor: '#0B0D12',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 4,
  },
  buttonLight: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  segmentThumb: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.09,
    shadowRadius: 6,
    elevation: 2,
  },
};
