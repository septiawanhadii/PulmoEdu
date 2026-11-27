import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KELAS_ID,
  addSiswa,
  computeModulProgress,
  countModulSelesai,
  findSiswaByKodeAkses,
  getKelasSummary,
  getLeaderboard,
  getSiswaById,
  recordMateriSelesai,
  recordPengukuranNapas,
  recordProyekAkhir,
  recordQuizAttempt,
  resetAppStoreForTests,
} from '@/lib/app-store';
import {
  decodeSessionCookieValue,
  encodeSessionCookieValue,
  parseCookieHeader,
} from '@/lib/session-cookie';
import { QUIZ_DATA } from '@/content/quizData';

describe('PulmoEdu app-store & session-cookie', () => {
  beforeEach(() => {
    resetAppStoreForTests();
  });

  it('memberikan +10 XP sekali saja saat menandai topik materi selesai (idempoten)', () => {
    const before = getSiswaById('siswa-02')!;
    assert.equal(before.xpTotal, 120);

    const first = recordMateriSelesai('siswa-02', '1', 'organ-pernapasan');
    assert.equal(first.success, true);
    assert.equal(first.xpGained, 10);
    assert.equal(first.xpTotal, 130);
    assert.equal(first.alreadyCompleted, false);

    const second = recordMateriSelesai('siswa-02', '1', 'organ-pernapasan');
    assert.equal(second.success, true);
    assert.equal(second.xpGained, 0);
    assert.equal(second.xpTotal, 130);
    assert.equal(second.alreadyCompleted, true);
  });

  it('menilai kuis di server terhadap QUIZ_DATA, menghitung selisih XP terbaik, dan membuka lencana', () => {
    const soalM1 = QUIZ_DATA['1'].soalList;

    // Percobaan 1: 3 benar dari 5 -> skor 60, +60 XP
    const partialAnswers = soalM1.map((soal, idx) => ({
      soalId: soal.id,
      jawabanDipilih: idx < 3 ? soal.kunciJawaban : soal.kunciJawaban === 'A' ? 'B' : 'A',
    }));

    const attempt1 = recordQuizAttempt('siswa-02', '1', 'kuis-1', partialAnswers, 40);
    assert.equal(attempt1.success, true);
    assert.equal(attempt1.totalBenar, 3);
    assert.equal(attempt1.skor, 60);
    assert.equal(attempt1.xpGained, 60);
    assert.equal(attempt1.xpTotal, 180);
    assert.equal(attempt1.badgeUnlocked, undefined);

    // Percobaan 2: skor sama (60) -> tidak ada XP tambahan
    const attempt2 = recordQuizAttempt('siswa-02', '1', 'kuis-1', partialAnswers, 35);
    assert.equal(attempt2.xpGained, 0);
    assert.equal(attempt2.xpTotal, 180);

    // Percobaan 3: semua benar (skor 100 -> 120 XP potensi, selisih +60 XP) & buka badge ahli-alveolus
    const perfectAnswers = soalM1.map((soal) => ({
      soalId: soal.id,
      jawabanDipilih: soal.kunciJawaban,
    }));
    const attempt3 = recordQuizAttempt('siswa-02', '1', 'kuis-1', perfectAnswers, 30);
    assert.equal(attempt3.skor, 100);
    assert.equal(attempt3.xpGained, 60);
    assert.equal(attempt3.xpTotal, 240);
    assert.equal(attempt3.badgeUnlocked, 'ahli-alveolus');

    const siswa = getSiswaById('siswa-02')!;
    assert.equal(countModulSelesai(siswa), 1);
  });

  it('menyimpan pengukuran napas manual dan memberi +30 XP sekali per kondisi', () => {
    const first = recordPengukuranNapas('siswa-02', 'istirahat', 16);
    assert.equal(first.success, true);
    assert.equal(first.xpGained, 30);
    assert.equal(first.xpTotal, 150);
    assert.equal(first.badgeUnlocked, 'master-piktogram');

    // Kondisi sama tidak menambah XP lagi, namun tetap tercatat di riwayat
    const repeatSame = recordPengukuranNapas('siswa-02', 'istirahat', 17);
    assert.equal(repeatSame.xpGained, 0);
    assert.equal(repeatSame.xpTotal, 150);

    // Kondisi berbeda menambah +30 XP lagi
    const different = recordPengukuranNapas('siswa-02', 'setelah-aktivitas', 24);
    assert.equal(different.xpGained, 30);
    assert.equal(different.xpTotal, 180);

    const siswa = getSiswaById('siswa-02')!;
    assert.equal(siswa.pengukuranNapas.length, 3);
    assert.equal(siswa.pengukuranNapas[0].jumlahNapasPerMenit, 24);
  });

  it('menyimpan proyek akhir STEM (+150 XP sekali) dan menandai Modul 5 selesai', () => {
    const res1 = recordProyekAkhir(
      'siswa-02',
      ['botol', 'balon', 'sedotan', 'karet', 'selotip'],
      'Saat karet diafragma ditarik ke bawah, tekanan udara turun sehingga balon mengembang.'
    );
    assert.equal(res1.success, true);
    assert.equal(res1.xpGained, 150);
    assert.equal(res1.xpTotal, 270);
    assert.equal(res1.badgeUnlocked, 'ilmuwan-paru-muda');

    const res2 = recordProyekAkhir(
      'siswa-02',
      ['botol', 'balon', 'sedotan', 'karet', 'selotip'],
      'Refleksi diperbarui setelah mencoba simulasi inspirasi dan ekspirasi lebih dari 3 kali.'
    );
    assert.equal(res2.xpGained, 0);
    assert.equal(res2.xpTotal, 270);

    const prog = computeModulProgress(getSiswaById('siswa-02')!);
    assert.equal(prog.find((p) => p.modulId === '5')?.status, 'selesai');
  });

  it('mensinkronkan siswa baru dari manajemen kelas ke login, leaderboard, dan ringkasan guru', () => {
    const created = addSiswa(DEFAULT_KELAS_ID, 'Farah Nabila');
    assert.ok(created);

    const found = findSiswaByKodeAkses('KLS123', created.kodeAkses);
    assert.ok(found);
    assert.equal(found.siswa.nama, 'Farah Nabila');

    recordMateriSelesai(created.id, '1', 'organ-pernapasan');
    const summary = getKelasSummary(DEFAULT_KELAS_ID);
    const row = summary.siswaRows.find((r) => r.id === created.id);
    assert.ok(row);
    assert.equal(row.xpTotal, 10);
    assert.equal(row.status, 'aktif');

    const leaderboard = getLeaderboard(DEFAULT_KELAS_ID);
    assert.ok(leaderboard.some((e) => e.siswaId === created.id && e.xpTotal === 10));
  });

  it('menandatangani dan memverifikasi cookie sesi serta menolak cookie yang dimodifikasi', () => {
    const session = {
      uid: 'siswa-02',
      nama: 'Budi Santoso',
      role: 'siswa' as const,
      kelasId: DEFAULT_KELAS_ID,
      isLoggedIn: true,
    };

    const raw = encodeSessionCookieValue(session);
    const parsed = parseCookieHeader(`foo=bar; pulmo_session=${encodeURIComponent(raw)}`, 'pulmo_session');
    assert.equal(parsed, raw);

    const decoded = decodeSessionCookieValue(parsed);
    assert.deepEqual(decoded, session);

    // Modifikasi signature harus ditolak
    const tampered = `${raw.slice(0, -2)}xx`;
    assert.equal(decodeSessionCookieValue(tampered), null);
  });
});
