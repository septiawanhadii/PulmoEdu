/**
 * /src/lib/cv-napas.ts
 * Logic kalkulasi siklus napas dari landmark MediaPipe Pose (murni fungsi, testable).
 * 
 * ATURAN PALING KRITIS:
 * Peta frame video/gambar TIDAK PERNAH dikirim ke server.
 * Pustaka @mediapipe/tasks-vision berjalan 100% on-device di browser (WASM).
 */

export interface LandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface ChestMovementSample {
  timestampMs: number;
  chestHeightY: number; // Rata-rata koordinat Y bahu/dada (naik = Y mengecil di koordinat canvas)
}

/**
 * Menghitung estimasi siklus napas per menit (BPM) dari sampel gerakan dada.
 */
export function calculateBreathsPerMinute(samples: ChestMovementSample[], durationSeconds: number): number {
  if (samples.length < 10 || durationSeconds <= 0) return 0;

  let peakCount = 0;
  // Deteksi puncak (peaks) menggunakan ambang pergerakan Y sederet sampel
  for (let i = 1; i < samples.length - 1; i++) {
    const prev = samples[i - 1].chestHeightY;
    const curr = samples[i].chestHeightY;
    const next = samples[i + 1].chestHeightY;

    if (curr < prev && curr < next) { // Y terkecil = posisi tertinggi pergerakan dada
      peakCount++;
    }
  }

  const breathsPerMinute = Math.round((peakCount / durationSeconds) * 60);
  // Batas fisiologis wajar anak SD (10 - 60 napas/menit)
  return Math.min(Math.max(breathsPerMinute, 10), 60);
}
