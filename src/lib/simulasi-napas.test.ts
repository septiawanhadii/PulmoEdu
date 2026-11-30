import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEPTH_AMPLITUDE,
  EKSPIRASI_RATIO,
  GUIDED_DEFAULT_TARGET_CYCLES,
  INSPIRASI_RATIO,
  MAX_BREATH_RATE,
  MIN_BREATH_RATE,
  PRESET_KONDISI_LIST,
  advanceGuidedSession,
  calculateBreathTiming,
  clampBreathRate,
  createGuidedSessionState,
  evaluateBreathFrame,
  findMatchingPreset,
  getFaseKeterangan,
  getPresetById,
} from '@/lib/simulasi-napas';
import { evaluateRequestAccess } from '@/lib/auth-guard';
import { DEFAULT_GURU_ID, DEFAULT_KELAS_ID, getSiswaById } from '@/lib/app-store';

describe('Simulasi Pernapasan Interaktif (Roadmap Langkah 9)', () => {
  it('menghitung durasi satu siklus (60 / laju) dan pembagian inspirasi/ekspirasi dengan tepat', () => {
    // 10 napas/menit -> 6.00 dtk (2.40 dtk inspirasi, 3.60 dtk ekspirasi)
    const t10 = calculateBreathTiming(10);
    assert.equal(t10.ratePerMinute, 10);
    assert.equal(t10.cycleDurationSec, 6);
    assert.ok(Math.abs(t10.inspirasiDurationSec - 2.4) < 1e-9);
    assert.ok(Math.abs(t10.ekspirasiDurationSec - 3.6) < 1e-9);
    assert.ok(
      Math.abs(t10.inspirasiDurationSec + t10.ekspirasiDurationSec - t10.cycleDurationSec) < 1e-9
    );

    // 15 napas/menit -> 4.00 dtk (1.60 dtk inspirasi, 2.40 dtk ekspirasi)
    const t15 = calculateBreathTiming(15);
    assert.equal(t15.cycleDurationSec, 4);
    assert.equal(t15.cycleDurationMs, 4000);
    assert.equal(t15.inspirasiDurationMs, 4000 * INSPIRASI_RATIO);
    assert.equal(t15.ekspirasiDurationMs, 4000 * EKSPIRASI_RATIO);

    // Clamping rentang anak (4 - 40 napas/menit)
    assert.equal(clampBreathRate(1), MIN_BREATH_RATE);
    assert.equal(clampBreathRate(80), MAX_BREATH_RATE);
    assert.equal(calculateBreathTiming(0).cycleDurationSec, 60 / MIN_BREATH_RATE);
    assert.equal(calculateBreathTiming(100).cycleDurationSec, 60 / MAX_BREATH_RATE);
  });

  it('menyediakan preset kondisi Tidur (10), Istirahat (14), dan Setelah Aktivitas (28) dengan durasi akurat', () => {
    assert.equal(PRESET_KONDISI_LIST.length, 3);

    const tidur = getPresetById('tidur');
    const istirahat = getPresetById('istirahat');
    const aktivitas = getPresetById('aktivitas');

    assert.equal(tidur.label, 'Tidur');
    assert.equal(tidur.ratePerMinute, 10);
    assert.equal(calculateBreathTiming(tidur.ratePerMinute).cycleDurationSec, 6);

    assert.equal(istirahat.label, 'Istirahat');
    assert.equal(istirahat.ratePerMinute, 14);
    assert.ok(Math.abs(calculateBreathTiming(istirahat.ratePerMinute).cycleDurationSec - 60 / 14) < 1e-9);

    assert.equal(aktivitas.label, 'Setelah Aktivitas');
    assert.equal(aktivitas.ratePerMinute, 28);
    assert.ok(Math.abs(calculateBreathTiming(aktivitas.ratePerMinute).cycleDurationSec - 60 / 28) < 1e-9);

    assert.equal(findMatchingPreset(10)?.id, 'tidur');
    assert.equal(findMatchingPreset(14)?.id, 'istirahat');
    assert.equal(findMatchingPreset(28)?.id, 'aktivitas');
    assert.equal(findMatchingPreset(19), null);
  });

  it('menggerakkan fase inspirasi & ekspirasi secara kontinu dengan amplitudo Napas Dalam > Napas Biasa', () => {
    const rate = 15; // 4000 ms per siklus: 0..1600 ms inspirasi, 1600..4000 ms ekspirasi

    const startBiasa = evaluateBreathFrame(0, rate, 'biasa');
    assert.equal(startBiasa.fase, 'inspirasi');
    assert.equal(startBiasa.expansion, 0);

    // Tepat di puncak inspirasi (1600 ms -> awal ekspirasi)
    const peakBiasa = evaluateBreathFrame(1600, rate, 'biasa');
    const peakDalam = evaluateBreathFrame(1600, rate, 'dalam');
    assert.equal(peakBiasa.fase, 'ekspirasi');
    assert.ok(Math.abs(peakBiasa.expansion - DEPTH_AMPLITUDE.biasa) < 1e-6);
    assert.ok(Math.abs(peakDalam.expansion - DEPTH_AMPLITUDE.dalam) < 1e-6);
    assert.ok(peakDalam.expansion > peakBiasa.expansion);

    // Tengah ekspirasi (2800 ms) -> nilai turun separuh amplitudo
    const midExpDalam = evaluateBreathFrame(2800, rate, 'dalam');
    assert.equal(midExpDalam.fase, 'ekspirasi');
    assert.ok(Math.abs(midExpDalam.expansion - 0.5) < 1e-6);

    // Keterangan fase menyesuaikan inspirasi & ekspirasi
    const infoIns = getFaseKeterangan('inspirasi', 'biasa');
    const infoEks = getFaseKeterangan('ekspirasi', 'dalam');
    assert.match(infoIns.keterangan, /Diafragma bergerak ke bawah/i);
    assert.match(infoEks.keterangan, /Diafragma melengkung/i);
    assert.ok(infoIns.teksSuara.length > 20);
  });

  it('menghitung siklus Mode Terpandu Bernapas Bersama dengan akurat hingga status selesai', () => {
    // 15 napas/menit -> 1 siklus = 4000 ms, target default 6 siklus
    const rate = 15;
    let session = {
      ...createGuidedSessionState(GUIDED_DEFAULT_TARGET_CYCLES),
      active: true,
    };
    assert.equal(session.targetCycles, 6);
    assert.equal(session.completedCycles, 0);
    assert.equal(session.isFinished, false);

    // Majukan 2000 ms (setengah siklus) -> belum selesai 1 siklus
    session = advanceGuidedSession(session, 2000, rate);
    assert.equal(session.completedCycles, 0);
    assert.equal(session.cycleElapsedMs, 2000);
    assert.equal(session.isFinished, false);

    // Majukan 2000 ms lagi -> 1 siklus selesai
    session = advanceGuidedSession(session, 2000, rate);
    assert.equal(session.completedCycles, 1);
    assert.equal(session.cycleElapsedMs, 0);
    assert.equal(session.isFinished, false);

    // Majukan 4 siklus lagi dalam potongan 1000 ms (16 x 1000 ms = 16000 ms)
    for (let i = 0; i < 16; i += 1) {
      session = advanceGuidedSession(session, 1000, rate);
    }
    assert.equal(session.completedCycles, 5);
    assert.equal(session.isFinished, false);
    assert.equal(session.active, true);

    // Selesaikan siklus ke-6
    session = advanceGuidedSession(session, 4000, rate);
    assert.equal(session.completedCycles, 6);
    assert.equal(session.isFinished, true);
    assert.equal(session.active, false);

    // Tick tambahan setelah selesai tidak mengubah jumlah siklus
    const afterFinish = advanceGuidedSession(session, 4000, rate);
    assert.equal(afterFinish.completedCycles, 6);
    assert.equal(afterFinish.isFinished, true);
  });

  it('melindungi rute /simulasi-napas dengan guard sesi siswa langkah 6', async () => {
    // Tanpa sesi -> redirect ke /login-siswa
    assert.deepEqual(evaluateRequestAccess('/simulasi-napas', null, null), {
      action: 'redirect',
      location: '/login-siswa',
    });

    // Sesi guru -> 403 halaman khusus siswa
    const guruDecision = evaluateRequestAccess(
      '/simulasi-napas',
      {
        uid: DEFAULT_GURU_ID,
        guruId: DEFAULT_GURU_ID,
        nama: 'Ibu Sari',
        role: 'guru',
        kelasId: DEFAULT_KELAS_ID,
        isLoggedIn: true,
      },
      null
    );
    assert.equal(guruDecision.action, 'response');
    if (guruDecision.action === 'response') {
      assert.equal(guruDecision.response.status, 403);
    }

    // Sesi siswa aktif -> diizinkan
    const siswa = await getSiswaById('siswa-02');
    assert.ok(siswa);
    const siswaDecision = evaluateRequestAccess(
      '/simulasi-napas',
      {
        uid: siswa.id,
        siswaId: siswa.id,
        nama: siswa.nama,
        role: 'siswa',
        kelasId: siswa.kelasId,
        isLoggedIn: true,
      },
      siswa
    );
    assert.deepEqual(siswaDecision, { action: 'allow' });
  });
});
