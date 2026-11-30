import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatQuizQuestionForSpeech,
  sanitizeTextForSpeech,
  speechController,
  splitIntoSpeechChunks,
} from '@/lib/tts';
import {
  DEFAULT_A11Y_PREFS,
  applyA11yPrefsToElement,
  getA11yStorageKey,
  loadA11yPrefs,
  saveA11yPrefs,
  type StorageLike,
} from '@/lib/accessibility-prefs';

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

class MockUtterance {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

describe('Aksesibilitas TTS Ramah Anak (Roadmap Langkah 8)', () => {
  it('membersihkan sintaks markdown, emoji, simbol piktogram, dan menyesuaikan simbol sains Bahasa Indonesia', () => {
    const raw = `
# Organ Pernapasan Manusia 🫁

Sistem pernapasan terdiri dari **Hidung**, *Trakea*, dan [Alveolus](https://example.com).

## Organ Utama ✨
1. **Tenggorokan (Faring & Laring)**: Saluran udara menuju paru-paru ➔
2. **Alveolus**: Pertukaran gas O₂ dan CO₂ (12-20 kali/menit) ⚡
- 🔹 Jaga kesehatan paru-paru! ✅
`;

    const cleaned = sanitizeTextForSpeech(raw);

    // Tidak ada sisa markdown, emoji, atau simbol piktogram
    assert.doesNotMatch(cleaned, /[#*`[\]➔🔹⚡✅🫁✨]/);
    assert.match(cleaned, /Organ Pernapasan Manusia\./);
    assert.match(cleaned, /Hidung, Trakea, dan Alveolus\./);
    assert.match(cleaned, /Faring dan Laring/);
    assert.match(cleaned, /gas O2 dan CO2/);
    assert.match(cleaned, /12-20 kali per menit/);
    assert.match(cleaned, /Jaga kesehatan paru-paru!/);
  });

  it('memecah materi panjang menjadi potongan seukuran kalimat yang aman untuk antrean Chrome', () => {
    const longMateri = sanitizeTextForSpeech(`
# Merakit Model Paru-Paru Sederhana

Untuk melihat bagaimana paru-paru mengembang dan mengempis saat kita bernapas, kita dapat membuat model paru-paru sederhana menggunakan botol plastik, sedotan, dan balon.

1. **Botol Plastik**: Melambangkan rongga dada yang melindungi paru-paru dari benturan luar dan menjaga tekanan udara tetap stabil di dalam rongga dada setiap saat kita menghirup dan mengembuskan napas secara berulang-ulang.
2. **Karet Balon**: Melambangkan otot diafragma yang berkontraksi mendatar saat inspirasi dan melengkung ke atas saat ekspirasi.
`);

    const chunks = splitIntoSpeechChunks(longMateri, 140);
    assert.ok(chunks.length >= 4, 'Materi panjang wajib dipecah menjadi beberapa potongan kalimat');

    for (const chunk of chunks) {
      assert.ok(chunk.length > 0);
      assert.ok(
        chunk.length <= 140,
        `Potongan melebihi batas aman Chrome (${chunk.length} > 140): ${chunk}`
      );
    }

    // Pastikan seluruh kata penting tetap utuh (tidak hilang)
    const recombined = chunks.join(' ');
    assert.match(recombined, /botol plastik/);
    assert.match(recombined, /rongga dada/);
    assert.match(recombined, /otot diafragma/);

    // Teks kosong mengembalikan array kosong
    assert.deepEqual(splitIntoSpeechChunks('   '), []);
  });

  it('memformat soal kuis beserta seluruh pilihan jawabannya dengan pola Pilihan A, B, C, D', () => {
    const formatted = formatQuizQuestionForSpeech(
      'Tempat pertukaran gas oksigen (O₂) dan karbon dioksida (CO₂) terjadi di...',
      [
        { id: 'A', teks: 'Trakea' },
        { id: 'B', teks: 'Bronkiolus' },
        { id: 'C', teks: 'Alveolus' },
        { id: 'D', teks: 'Faring' },
      ],
      3
    );

    assert.match(formatted, /^Soal 3\./);
    assert.match(formatted, /\(O2\) dan karbon dioksida \(CO2\)/);
    assert.doesNotMatch(formatted, /\.\.\./);
    assert.match(formatted, /Pilihan A: Trakea\./);
    assert.match(formatted, /Pilihan B: Bronkiolus\./);
    assert.match(formatted, /Pilihan C: Alveolus\./);
    assert.match(formatted, /Pilihan D: Faring\./);
  });

  describe('Keamanan pemutaran Web Speech API (antrean, pembatalan tumpang tindih, dan reset error)', () => {
    const originalWindow = (globalThis as Record<string, unknown>).window;
    let spoken: MockUtterance[] = [];
    let cancelCount = 0;
    let isPausedMock = false;

    beforeEach(() => {
      spoken = [];
      cancelCount = 0;
      isPausedMock = false;

      const mockSynth = {
        get paused() {
          return isPausedMock;
        },
        get speaking() {
          return spoken.length > 0 && !isPausedMock;
        },
        getVoices: () => [{ lang: 'id-ID', name: 'Google Bahasa Indonesia' }],
        addEventListener: () => {},
        speak: (u: MockUtterance) => {
          spoken.push(u);
        },
        cancel: () => {
          cancelCount += 1;
          isPausedMock = false;
        },
        pause: () => {
          isPausedMock = true;
        },
        resume: () => {
          isPausedMock = false;
        },
      };

      (globalThis as Record<string, unknown>).window = {
        speechSynthesis: mockSynth,
        SpeechSynthesisUtterance: MockUtterance,
        addEventListener: () => {},
      };
      speechController.stop();
      spoken = [];
      cancelCount = 0;
    });

    afterEach(() => {
      speechController.stop();
      if (originalWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = originalWindow;
      }
    });

    it('mengantre potongan kalimat berurutan dengan lang id-ID dan kembali ke idle saat selesai', () => {
      const ok = speechController.speak(
        'materi-1',
        'Kalimat pertama tentang hidung. Kalimat kedua tentang paru-paru.'
      );
      assert.equal(ok, true);
      assert.equal(spoken.length, 1);
      assert.equal(spoken[0].lang, 'id-ID');
      assert.equal(speechController.getState().status, 'playing');
      assert.equal(speechController.getState().activeId, 'materi-1');
      assert.equal(speechController.getState().totalChunks, 2);

      // Selesaikan kalimat pertama -> otomatis lanjut kalimat kedua
      spoken[0].onend?.();
      assert.equal(spoken.length, 2);
      assert.equal(spoken[1].lang, 'id-ID');
      assert.equal(speechController.getState().currentChunkIndex, 1);

      // Selesaikan kalimat kedua -> status kembali idle (tidak pernah macet)
      spoken[1].onend?.();
      assert.equal(speechController.getState().status, 'idle');
      assert.equal(speechController.getState().activeId, null);
    });

    it('membatalkan ucapan lama saat ucapan baru dimulai agar tidak tumpang tindih', () => {
      speechController.speak('tutor-1', 'Jawaban pertama Pak Alvi.');
      const firstUtterance = spoken[0];
      assert.equal(speechController.getState().activeId, 'tutor-1');

      // Mulai ucapan baru -> wajib memanggil cancel() dan beralih ke tutor-2
      const cancelsBefore = cancelCount;
      speechController.speak('tutor-2', 'Jawaban kedua Pak Alvi.');
      assert.ok(cancelCount > cancelsBefore);
      assert.equal(speechController.getState().activeId, 'tutor-2');
      assert.equal(speechController.getState().status, 'playing');

      // Event onend/onerror terlambat dari utterance lama TIDAK boleh mengganggu tutor-2
      firstUtterance.onend?.();
      firstUtterance.onerror?.({ error: 'canceled' });
      assert.equal(speechController.getState().activeId, 'tutor-2');
      assert.equal(speechController.getState().status, 'playing');
    });

    it('mereset status ke idle saat terjadi error sintesis suara serta mendukung Jeda/Lanjut/Berhenti', () => {
      speechController.speak('materi-2', 'Kalimat uji jeda dan error.');
      assert.equal(speechController.getState().status, 'playing');

      speechController.pause();
      assert.equal(speechController.getState().status, 'paused');

      speechController.resume();
      assert.equal(speechController.getState().status, 'playing');

      // Simulasikan error browser -> status harus langsung kembali idle (tidak macet di playing)
      spoken[spoken.length - 1].onerror?.({ error: 'synthesis-failed' });
      assert.equal(speechController.getState().status, 'idle');
      assert.equal(speechController.getState().activeId, null);
      assert.ok(speechController.getState().errorMessage);
    });
  });
});

describe('Persistensi Pengaturan Tampilan Ramah Anak (Ukuran Teks & Kontras Tinggi)', () => {
  it('menyimpan dan memuat preferensi per siswa secara terisolasi di localStorage', () => {
    const storage = new MemoryStorage();

    // Default saat belum pernah menyimpan
    assert.deepEqual(loadA11yPrefs(storage, 'siswa-01'), DEFAULT_A11Y_PREFS);
    assert.equal(getA11yStorageKey('siswa-02'), 'pulmoedu_a11y_prefs_siswa-02');

    // Siswa 02 mengaktifkan Teks Besar + Kontras Tinggi
    saveA11yPrefs(storage, { fontSize: 'besar', highContrast: true }, 'siswa-02');

    // Saat pindah halaman, preferensi siswa-02 tetap bertahan
    assert.deepEqual(loadA11yPrefs(storage, 'siswa-02'), {
      fontSize: 'besar',
      highContrast: true,
    });

    // Siswa 01 tetap menggunakan pengaturan default miliknya sendiri
    assert.deepEqual(loadA11yPrefs(storage, 'siswa-01'), DEFAULT_A11Y_PREFS);
  });

  it('menangani JSON rusak di storage dengan aman dan menerapkan atribut DOM dengan benar', () => {
    const storage = new MemoryStorage();
    storage.setItem(getA11yStorageKey('siswa-03'), '{json-rusak');
    assert.deepEqual(loadA11yPrefs(storage, 'siswa-03'), DEFAULT_A11Y_PREFS);

    const attrs = new Map<string, string>();
    const fakeRoot = {
      setAttribute: (k: string, v: string) => attrs.set(k, v),
    } as unknown as HTMLElement;

    applyA11yPrefsToElement({ fontSize: 'besar', highContrast: true }, fakeRoot);
    assert.equal(attrs.get('data-font-size'), 'besar');
    assert.equal(attrs.get('data-contrast'), 'tinggi');

    applyA11yPrefsToElement({ fontSize: 'normal', highContrast: false }, fakeRoot);
    assert.equal(attrs.get('data-font-size'), 'normal');
    assert.equal(attrs.get('data-contrast'), 'normal');
  });
});
