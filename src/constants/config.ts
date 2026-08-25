/**
 * /src/constants/config.ts
 * Konstanta Aplikasi & Gamifikasi — Pulmo Edu
 */

export const APP_CONFIG = {
  APP_NAME: 'Pulmo Edu',
  DEFAULT_LEADERBOARD_LIMIT: 10,
  BREATH_PICTOGRAM_RATIO: 4, // 1 ikon piktogram = 4 kali napas/menit
  RATE_LIMIT_AI_TUTOR_SECONDS: 5,
} as const;

export const GAMIFICATION = {
  XP_PER_QUIZ_CORRECT: 20,
  XP_PER_BREATH_MEASUREMENT: 50,
  XP_PER_MODULE_COMPLETE: 100,
  XP_PER_FINAL_PROJECT: 200,
  LEVEL_THRESHOLDS: [0, 100, 250, 500, 1000, 2000, 3500, 5000],
} as const;

export const FEATURE_FLAGS = {
  ENABLE_AI_TUTOR: true,
  ENABLE_MEDIA_PIPE_CAMERA: true,
  ENABLE_LEADERBOARD_SCHOOL: false, // Kelasku saja secara default
} as const;
