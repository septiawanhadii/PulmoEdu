/**
 * /src/lib/simulasi-napas.ts
 * Logika matematika siklus pernapasan, preset kondisi anak, kedalaman napas,
 * dan state machine Mode Terpandu "Bernapas Bersama" (client-side, pure & testable).
 */

export type FaseNapas = 'inspirasi' | 'ekspirasi';
export type KedalamanNapas = 'biasa' | 'dalam';
export type PresetKondisiId = 'tidur' | 'istirahat' | 'aktivitas';

export const MIN_BREATH_RATE = 4;
export const MAX_BREATH_RATE = 40;
export const DEFAULT_BREATH_RATE = 14;

/** Proporsi fisiologis siklus napas alami: 40% inspirasi, 60% ekspirasi */
export const INSPIRASI_RATIO = 0.4;
export const EKSPIRASI_RATIO = 0.6;

/** Target siklus default untuk Mode Terpandu "Bernapas Bersama" */
export const GUIDED_DEFAULT_TARGET_CYCLES = 6;

export interface BreathTiming {
  ratePerMinute: number;
  cycleDurationSec: number;
  inspirasiDurationSec: number;
  ekspirasiDurationSec: number;
  cycleDurationMs: number;
  inspirasiDurationMs: number;
  ekspirasiDurationMs: number;
}

export interface PresetKondisi {
  id: PresetKondisiId;
  label: string;
  icon: string;
  ratePerMinute: number;
  kedalamanDefault: KedalamanNapas;
  deskripsiSingkat: string;
}

export const PRESET_KONDISI_LIST: readonly PresetKondisi[] = [
  {
    id: 'tidur',
    label: 'Tidur',
    icon: '😴',
    ratePerMinute: 10,
    kedalamanDefault: 'biasa',
    deskripsiSingkat: 'Tubuh sangat rileks sehingga napas lebih pelan dan tenang.',
  },
  {
    id: 'istirahat',
    label: 'Istirahat',
    icon: '🪑',
    ratePerMinute: 14,
    kedalamanDefault: 'biasa',
    deskripsiSingkat: 'Laju napas normal saat duduk santai atau belajar.',
  },
  {
    id: 'aktivitas',
    label: 'Setelah Aktivitas',
    icon: '🏃',
    ratePerMinute: 28,
    kedalamanDefault: 'dalam',
    deskripsiSingkat: 'Otot butuh lebih banyak oksigen sehingga napas jadi lebih cepat.',
  },
] as const;

export const DEPTH_AMPLITUDE: Record<KedalamanNapas, number> = {
  biasa: 0.62,
  dalam: 1.0,
};

export interface BreathFrame {
  fase: FaseNapas;
  /** Kemajuan dalam fase aktif (0..1) */
  phaseProgress: number;
  /** Kemajuan dalam satu siklus penuh (0..1) */
  cycleProgress: number;
  /** Sisa detik pada fase aktif */
  phaseRemainingSec: number;
  /** Nilai pengembangan paru-paru & penurunan diafragma yang mulus (0..amplitude) */
  expansion: number;
  /** Amplitudo maksimum sesuai kedalaman napas */
  amplitude: number;
}

export interface GuidedSessionState {
  active: boolean;
  completedCycles: number;
  targetCycles: number;
  cycleElapsedMs: number;
  totalElapsedMs: number;
  isFinished: boolean;
}

export interface FaseKeterangan {
  fase: FaseNapas;
  judul: string;
  perintahTerpandu: string;
  keterangan: string;
  teksSuara: string;
}

/**
 * Membatasi laju napas pada rentang aman anak (4–40 napas/menit).
 */
export function clampBreathRate(ratePerMinute: number): number {
  if (!Number.isFinite(ratePerMinute)) return DEFAULT_BREATH_RATE;
  return Math.min(MAX_BREATH_RATE, Math.max(MIN_BREATH_RATE, Math.round(ratePerMinute)));
}

/**
 * Menghitung durasi 1 siklus penuh (60 / laju) beserta pembagian inspirasi & ekspirasi.
 */
export function calculateBreathTiming(ratePerMinute: number): BreathTiming {
  const clamped = clampBreathRate(ratePerMinute);
  const cycleDurationSec = 60 / clamped;
  const inspirasiDurationSec = cycleDurationSec * INSPIRASI_RATIO;
  const ekspirasiDurationSec = cycleDurationSec * EKSPIRASI_RATIO;

  return {
    ratePerMinute: clamped,
    cycleDurationSec,
    inspirasiDurationSec,
    ekspirasiDurationSec,
    cycleDurationMs: cycleDurationSec * 1000,
    inspirasiDurationMs: inspirasiDurationSec * 1000,
    ekspirasiDurationMs: ekspirasiDurationSec * 1000,
  };
}

/**
 * Mengambil preset kondisi berdasarkan ID.
 */
export function getPresetById(id: PresetKondisiId): PresetKondisi {
  return PRESET_KONDISI_LIST.find((p) => p.id === id) ?? PRESET_KONDISI_LIST[1];
}

/**
 * Menentukan preset aktif (jika laju saat ini persis cocok dengan salah satu preset).
 */
export function findMatchingPreset(ratePerMinute: number): PresetKondisi | null {
  const clamped = clampBreathRate(ratePerMinute);
  return PRESET_KONDISI_LIST.find((p) => p.ratePerMinute === clamped) ?? null;
}

/**
 * Menghitung posisi animasi kontinu paru-paru, diafragma, dan tulang rusuk
 * pada waktu elapsedMs di dalam siklus napas.
 */
export function evaluateBreathFrame(
  elapsedMs: number,
  ratePerMinute: number,
  kedalaman: KedalamanNapas
): BreathFrame {
  const timing = calculateBreathTiming(ratePerMinute);
  const amplitude = DEPTH_AMPLITUDE[kedalaman];
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : 0;
  const inCycleMs = safeElapsed % timing.cycleDurationMs;
  const cycleProgress = inCycleMs / timing.cycleDurationMs;

  if (inCycleMs < timing.inspirasiDurationMs) {
    const phaseProgress = inCycleMs / timing.inspirasiDurationMs;
    // Kurva kosinus mulus 0 -> amplitude
    const eased = 0.5 * (1 - Math.cos(Math.PI * phaseProgress));
    return {
      fase: 'inspirasi',
      phaseProgress,
      cycleProgress,
      phaseRemainingSec: Math.max(0, (timing.inspirasiDurationMs - inCycleMs) / 1000),
      expansion: eased * amplitude,
      amplitude,
    };
  }

  const expElapsedMs = inCycleMs - timing.inspirasiDurationMs;
  const phaseProgress = Math.min(1, expElapsedMs / timing.ekspirasiDurationMs);
  // Kurva kosinus mulus amplitude -> 0
  const eased = 0.5 * (1 + Math.cos(Math.PI * phaseProgress));
  return {
    fase: 'ekspirasi',
    phaseProgress,
    cycleProgress,
    phaseRemainingSec: Math.max(0, (timing.ekspirasiDurationMs - expElapsedMs) / 1000),
    expansion: eased * amplitude,
    amplitude,
  };
}

/**
 * Membuat state awal untuk Mode Terpandu "Bernapas Bersama".
 */
export function createGuidedSessionState(
  targetCycles: number = GUIDED_DEFAULT_TARGET_CYCLES
): GuidedSessionState {
  const safeTarget = Math.max(1, Math.round(targetCycles));
  return {
    active: false,
    completedCycles: 0,
    targetCycles: safeTarget,
    cycleElapsedMs: 0,
    totalElapsedMs: 0,
    isFinished: false,
  };
}

/**
 * Memajukan waktu Mode Terpandu sebesar deltaMs dan menghitung siklus yang selesai.
 * Otomatis berhenti dan menandai selesai saat completedCycles mencapai targetCycles.
 */
export function advanceGuidedSession(
  state: GuidedSessionState,
  deltaMs: number,
  ratePerMinute: number
): GuidedSessionState {
  if (!state.active || state.isFinished) return state;
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return state;

  const timing = calculateBreathTiming(ratePerMinute);
  const nextCycleElapsed = state.cycleElapsedMs + deltaMs;
  const newlyCompleted = Math.floor(nextCycleElapsed / timing.cycleDurationMs);
  const nextCompleted = state.completedCycles + newlyCompleted;

  if (nextCompleted >= state.targetCycles) {
    return {
      ...state,
      active: false,
      completedCycles: state.targetCycles,
      cycleElapsedMs: 0,
      totalElapsedMs: state.totalElapsedMs + deltaMs,
      isFinished: true,
    };
  }

  return {
    ...state,
    completedCycles: nextCompleted,
    cycleElapsedMs: nextCycleElapsed % timing.cycleDurationMs,
    totalElapsedMs: state.totalElapsedMs + deltaMs,
    isFinished: false,
  };
}

/**
 * Menyusun keterangan fase yang ramah anak beserta teks siap dibacakan TTS.
 */
export function getFaseKeterangan(fase: FaseNapas, kedalaman: KedalamanNapas): FaseKeterangan {
  if (fase === 'inspirasi') {
    const keterangan =
      kedalaman === 'dalam'
        ? 'Diafragma bergerak jauh ke bawah dan mendatar, tulang rusuk terangkat lebar, rongga dada membesar maksimal, paru-paru mengembang penuh, dan lebih banyak udara oksigen masuk melalui hidung dan trakea.'
        : 'Diafragma bergerak ke bawah dan mendatar, tulang rusuk terangkat, rongga dada membesar, paru-paru mengembang, dan udara oksigen masuk melalui hidung dan trakea.';
    return {
      fase: 'inspirasi',
      judul: 'Inspirasi (Menghirup Udara)',
      perintahTerpandu: 'Tarik napas pelan-pelan...',
      keterangan,
      teksSuara: `Fase inspirasi, menghirup udara. ${keterangan}`,
    };
  }

  const keterangan =
    kedalaman === 'dalam'
      ? 'Diafragma melengkung penuh kembali ke atas, tulang rusuk turun, rongga dada mengecil, paru-paru mengempis penuh, dan udara karbon dioksida didorong keluar melalui trakea dan hidung.'
      : 'Diafragma kembali melengkung ke atas, tulang rusuk turun, rongga dada mengecil, paru-paru mengempis, dan udara karbon dioksida didorong keluar melalui trakea dan hidung.';
  return {
    fase: 'ekspirasi',
    judul: 'Ekspirasi (Mengembuskan Udara)',
    perintahTerpandu: 'Hembuskan napas perlahan...',
    keterangan,
    teksSuara: `Fase ekspirasi, mengembuskan udara. ${keterangan}`,
  };
}
