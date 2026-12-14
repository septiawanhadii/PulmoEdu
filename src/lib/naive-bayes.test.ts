import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bangunModelKesiapan,
  ekstrakFiturKesiapan,
  labelKesiapanDariAmbang,
  latihGaussianNaiveBayes,
  prediksiNaiveBayes,
  type SampelLatih,
} from './naive-bayes';
import type { SiswaRecord } from './app-store';

function buatSiswa(overrides: Partial<SiswaRecord>): SiswaRecord {
  return {
    id: 'siswa-uji',
    nama: 'Siswa Uji',
    kodeAkses: 'UJI1',
    kelasId: 'kls-uji',
    xpTotal: 0,
    streakCount: 0,
    lastActiveAt: null,
    status: 'belum-login',
    isActive: true,
    completedTopics: {},
    quizAttempts: [],
    quizBestXpByModul: {},
    pengukuranNapas: [],
    pengukuranRewardedKondisi: [],
    proyekAkhir: null,
    proyekAkhirRewarded: false,
    badgeIds: [],
    ...overrides,
  };
}

test('Gaussian NB memprediksi benar pada data sintetis terpisah jelas', () => {
  const sampel: SampelLatih[] = [
    { fitur: [90, 5, 8, 4, 520, 9, 29], label: 'siap-lanjut' },
    { fitur: [85, 4, 6, 3, 430, 7, 27], label: 'siap-lanjut' },
    { fitur: [95, 5, 7, 5, 560, 10, 30], label: 'siap-lanjut' },
    { fitur: [40, 1, 1, 0, 80, 0, 2], label: 'perlu-pendampingan' },
    { fitur: [55, 1, 2, 1, 140, 1, 8], label: 'perlu-pendampingan' },
    { fitur: [30, 0, 0, 0, 20, 0, 0], label: 'perlu-pendampingan' },
  ];
  const model = latihGaussianNaiveBayes(sampel);

  const siap = prediksiNaiveBayes(model, [92, 5, 8, 4, 540, 9, 29]);
  assert.equal(siap.label, 'siap-lanjut');
  assert.ok(siap.keyakinan > 0.9);

  const perlu = prediksiNaiveBayes(model, [35, 0, 1, 0, 50, 0, 1]);
  assert.equal(perlu.label, 'perlu-pendampingan');
  assert.ok(perlu.keyakinan > 0.9);
});

test('probabilitas posterior berjumlah 1', () => {
  const model = latihGaussianNaiveBayes([
    { fitur: [90, 5, 8, 4, 520, 9, 29], label: 'siap-lanjut' },
    { fitur: [85, 4, 6, 3, 430, 7, 27], label: 'siap-lanjut' },
    { fitur: [40, 1, 1, 0, 80, 0, 2], label: 'perlu-pendampingan' },
    { fitur: [55, 1, 2, 1, 140, 1, 8], label: 'perlu-pendampingan' },
  ]);
  const hasil = prediksiNaiveBayes(model, [65, 2, 4, 2, 250, 3, 15]);
  const total =
    hasil.probabilitas['siap-lanjut'] + hasil.probabilitas['perlu-pendampingan'];
  assert.ok(Math.abs(total - 1) < 1e-9);
  assert.ok(hasil.kontribusiTeratas.length > 0);
});

test('data kosong dan tunggal tidak crash (mode parameter referensi)', () => {
  const modelKosong = bangunModelKesiapan([]);
  assert.equal(modelKosong.mode, 'parameter-referensi');
  const hasilKosong = prediksiNaiveBayes(modelKosong, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(hasilKosong.label, 'perlu-pendampingan');

  const satuSiswa = buatSiswa({ xpTotal: 500, streakCount: 8 });
  const modelTunggal = bangunModelKesiapan([satuSiswa]);
  assert.equal(modelTunggal.mode, 'parameter-referensi');
  assert.equal(modelTunggal.jumlahDataLatih, 1);
  const hasil = prediksiNaiveBayes(
    modelTunggal,
    ekstrakFiturKesiapan(satuSiswa, new Date())
  );
  assert.ok(Number.isFinite(hasil.keyakinan));
});

test('label ambang dan ekstraksi fitur konsisten', () => {
  const siap = buatSiswa({
    xpTotal: 420,
    completedTopics: { '1': ['a'], '2': ['b'], '3': ['c'] },
    quizAttempts: [
      { id: 'q1', createdAt: new Date().toISOString(), siswaId: 'siswa-uji', modulId: '1', kuisId: 'kuis-1', jawaban: [], skor: 100, durasiDetik: 40 },
      { id: 'q2', createdAt: new Date().toISOString(), siswaId: 'siswa-uji', modulId: '2', kuisId: 'kuis-2', jawaban: [], skor: 80, durasiDetik: 40 },
      { id: 'q3', createdAt: new Date().toISOString(), siswaId: 'siswa-uji', modulId: '3', kuisId: 'kuis-3', jawaban: [], skor: 90, durasiDetik: 40 },
    ],
  });
  assert.equal(labelKesiapanDariAmbang(siap), 'siap-lanjut');
  const fitur = ekstrakFiturKesiapan(siap, new Date());
  assert.equal(fitur[1], 3); // modul selesai
  assert.ok(fitur[0] >= 70);

  const belum = buatSiswa({});
  assert.equal(labelKesiapanDariAmbang(belum), 'perlu-pendampingan');
  assert.deepEqual(ekstrakFiturKesiapan(belum, new Date()), [0, 0, 0, 0, 0, 0, 0]);
});
