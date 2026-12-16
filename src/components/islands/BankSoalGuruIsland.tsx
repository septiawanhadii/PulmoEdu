import { useMemo, useState } from 'react';
import { KONSEP_CATALOG, KONSEP_IDS } from '@/lib/misconception-analytics';
import type { ModulId, OptionLetter, TeacherQuestionRecord } from '@/lib/app-store';
import type { KonsepId } from '@/content/quizData';

interface KelasOption {
  id: string;
  namaKelas: string;
  sekolah: string;
  kodeKelas: string;
}

interface Props {
  initialKelasId: string;
  kelasList: KelasOption[];
  initialSoalList: TeacherQuestionRecord[];
}

const MODUL_OPTIONS: Array<{ id: ModulId; label: string }> = [
  { id: '1', label: 'Modul 1: Organ Pernapasan' },
  { id: '2', label: 'Modul 2: Inspirasi & Ekspirasi' },
  { id: '3', label: 'Modul 3: Laju Napas & Aktivitas' },
  { id: '4', label: 'Modul 4: Kesehatan Paru' },
  { id: '5', label: 'Modul 5: Proyek Model Paru-Paru' },
];

function getDefaultKonsepForModul(modulId: ModulId): KonsepId {
  const matched = KONSEP_IDS.find((id) => KONSEP_CATALOG[id].modulId === modulId);
  return matched || 'organ-jalur-udara';
}

export default function BankSoalGuruIsland({
  initialKelasId,
  kelasList,
  initialSoalList,
}: Props) {
  const [selectedKelasId, setSelectedKelasId] = useState<string>(initialKelasId);
  const [soalList, setSoalList] = useState<TeacherQuestionRecord[]>(initialSoalList);
  const [loadingList, setLoadingList] = useState<boolean>(false);

  // Filter daftar soal
  const [filterModul, setFilterModul] = useState<'semua' | ModulId>('semua');
  const [filterStatus, setFilterStatus] = useState<'semua' | 'aktif' | 'nonaktif'>('semua');

  // Form tambah soal
  const [modulId, setModulId] = useState<ModulId>('1');
  const [konsepId, setKonsepId] = useState<KonsepId>(getDefaultKonsepForModul('1'));
  const [pertanyaan, setPertanyaan] = useState<string>('');
  const [opsiA, setOpsiA] = useState<string>('');
  const [opsiB, setOpsiB] = useState<string>('');
  const [opsiC, setOpsiC] = useState<string>('');
  const [opsiD, setOpsiD] = useState<string>('');
  const [kunciJawaban, setKunciJawaban] = useState<OptionLetter>('A');
  const [penjelasan, setPenjelasan] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  const selectedKelas = useMemo(
    () => kelasList.find((k) => k.id === selectedKelasId) || kelasList[0],
    [kelasList, selectedKelasId]
  );

  const filteredSoal = useMemo(() => {
    return soalList.filter((q) => {
      if (filterModul !== 'semua' && q.modulId !== filterModul) return false;
      if (filterStatus === 'aktif' && !q.aktif) return false;
      if (filterStatus === 'nonaktif' && q.aktif) return false;
      return true;
    });
  }, [soalList, filterModul, filterStatus]);

  const activeCount = useMemo(() => soalList.filter((q) => q.aktif).length, [soalList]);

  const fetchSoalForKelas = async (kelasId: string) => {
    setLoadingList(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/guru/soal?kelasId=${encodeURIComponent(kelasId)}`, {
        credentials: 'same-origin',
      });
      const data = (await res.json()) as {
        soalList?: TeacherQuestionRecord[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memuat bank soal kelas ini.');
        return;
      }
      setSoalList(data.soalList || []);
    } catch {
      setErrorMsg('Gagal menghubungi server saat memuat bank soal.');
    } finally {
      setLoadingList(false);
    }
  };

  const handleChangeKelas = async (newKelasId: string) => {
    setSelectedKelasId(newKelasId);
    setSuccessMsg('');
    await fetchSoalForKelas(newKelasId);
  };

  const handleChangeModul = (nextModul: ModulId) => {
    setModulId(nextModul);
    setKonsepId(getDefaultKonsepForModul(nextModul));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/guru/soal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kelasId: selectedKelasId,
          modulId,
          konsepId,
          pertanyaan: pertanyaan.trim(),
          opsiA: opsiA.trim(),
          opsiB: opsiB.trim(),
          opsiC: opsiC.trim(),
          opsiD: opsiD.trim(),
          kunciJawaban,
          penjelasan: penjelasan.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        question?: TeacherQuestionRecord;
        error?: string;
      };
      if (!res.ok || !data.question) {
        throw new Error(data.error || 'Gagal menyimpan soal guru.');
      }

      setSoalList((prev) => [data.question!, ...prev]);
      setPertanyaan('');
      setOpsiA('');
      setOpsiB('');
      setOpsiC('');
      setOpsiD('');
      setKunciJawaban('A');
      setPenjelasan('');
      setSuccessMsg(
        `Soal baru berhasil ditambahkan ke Modul ${data.question.modulId} dan langsung aktif di kuis kelas ${selectedKelas?.namaKelas || ''}.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan soal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (question: TeacherQuestionRecord) => {
    setTogglingId(question.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const nextAktif = !question.aktif;
      const res = await fetch('/api/guru/soal', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kelasId: selectedKelasId,
          questionId: question.id,
          aktif: nextAktif,
        }),
      });
      const data = (await res.json()) as {
        question?: TeacherQuestionRecord;
        error?: string;
      };
      if (!res.ok || !data.question) {
        throw new Error(data.error || 'Gagal memperbarui status soal.');
      }
      setSoalList((prev) => prev.map((q) => (q.id === question.id ? data.question! : q)));
      setSuccessMsg(
        nextAktif
          ? 'Soal diaktifkan kembali dan akan tampil di kuis siswa kelas ini.'
          : 'Soal dinonaktifkan. Soal tidak lagi muncul di kuis siswa, namun riwayat jawaban tetap aman.'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status soal.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bar Pemilihan Kelas & Ringkasan */}
      <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-plm-accent-strong block">
            {selectedKelas?.sekolah || 'SD Merdeka'}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold font-display text-plm-text">
              {selectedKelas?.namaKelas || 'Kelas Aktif'}
            </h2>
            {selectedKelas && (
              <code className="text-xs font-mono font-bold text-plm-accent-strong bg-plm-accent/10 px-2 py-0.5 rounded-lg border border-plm-accent/20">
                {selectedKelas.kodeKelas}
              </code>
            )}
          </div>
          <p className="text-xs text-plm-text-muted">
            Total <strong>{soalList.length} soal guru</strong> ({activeCount} aktif ditampilkan bersama 5 soal bawaan tiap modul).
          </p>
        </div>

        {kelasList.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="select-kelas-soal" className="text-xs font-semibold text-plm-text-muted">
              Pilih Kelas:
            </label>
            <select
              id="select-kelas-soal"
              value={selectedKelasId}
              onChange={(e) => handleChangeKelas(e.target.value)}
              className="border border-plm-accent-muted/30 rounded-xl px-3 py-2 text-xs font-semibold bg-plm-bg text-plm-text focus:outline-none focus:border-plm-accent min-h-[40px]"
            >
              {kelasList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.namaKelas} ({k.kodeKelas})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="bg-plm-error/15 border border-plm-error/30 text-plm-error-strong text-xs font-semibold p-3.5 rounded-xl flex items-center gap-2"
        >
          <span>⚠️</span>
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="bg-plm-success/15 border border-plm-success/30 text-plm-success text-xs font-semibold p-3.5 rounded-xl flex items-center justify-between gap-2"
        >
          <span>✓ {successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="underline text-xs shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Form Tambah Soal Baru */}
      <form
        onSubmit={handleSubmit}
        className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="space-y-1">
          <h3 className="text-base font-bold font-display text-plm-text flex items-center gap-2">
            <span>➕</span> Tambah Soal Pilihan Ganda Baru
          </h3>
          <p className="text-xs text-plm-text-muted">
            Soal aktif akan otomatis disertakan pada kuis modul terkait khusus untuk siswa di kelas ini, dinilai di server, dan masuk ke analitik miskonsepsi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="soal-modul" className="text-xs font-bold text-plm-text block">
              Penugasan Modul
            </label>
            <select
              id="soal-modul"
              value={modulId}
              onChange={(e) => handleChangeModul(e.target.value as ModulId)}
              className="w-full border border-plm-accent-muted/30 rounded-xl px-3.5 py-2.5 text-sm bg-plm-bg text-plm-text focus:outline-none focus:border-plm-accent min-h-[44px]"
            >
              {MODUL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="soal-konsep" className="text-xs font-bold text-plm-text block">
              Label Konsep (Untuk Analitik Miskonsepsi)
            </label>
            <select
              id="soal-konsep"
              value={konsepId}
              onChange={(e) => setKonsepId(e.target.value as KonsepId)}
              className="w-full border border-plm-accent-muted/30 rounded-xl px-3.5 py-2.5 text-sm bg-plm-bg text-plm-text focus:outline-none focus:border-plm-accent min-h-[44px]"
            >
              {KONSEP_IDS.map((id) => {
                const guide = KONSEP_CATALOG[id];
                return (
                  <option key={id} value={id}>
                    [Modul {guide.modulId}] {guide.label}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="soal-pertanyaan" className="text-xs font-bold text-plm-text block">
            Teks Pertanyaan
          </label>
          <textarea
            id="soal-pertanyaan"
            rows={3}
            required
            minLength={8}
            maxLength={400}
            value={pertanyaan}
            onChange={(e) => setPertanyaan(e.target.value)}
            placeholder="Contoh: Apa fungsi rambut halus di dalam rongga hidung saat kita menghirup udara?"
            className="w-full border border-plm-accent-muted/30 rounded-xl px-4 py-3 text-sm bg-plm-bg text-plm-text focus:outline-none focus:border-plm-accent resize-y"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              { letter: 'A', value: opsiA, setter: setOpsiA },
              { letter: 'B', value: opsiB, setter: setOpsiB },
              { letter: 'C', value: opsiC, setter: setOpsiC },
              { letter: 'D', value: opsiD, setter: setOpsiD },
            ] as const
          ).map((item) => (
            <div key={item.letter} className="space-y-1">
              <label
                htmlFor={`opsi-${item.letter}`}
                className="text-xs font-bold text-plm-text flex items-center justify-between"
              >
                <span>Pilihan {item.letter}</span>
                {kunciJawaban === item.letter && (
                  <span className="text-xs font-bold text-plm-success">✓ Kunci Jawaban</span>
                )}
              </label>
              <input
                id={`opsi-${item.letter}`}
                type="text"
                required
                maxLength={200}
                value={item.value}
                onChange={(e) => item.setter(e.target.value)}
                placeholder={`Tulis teks pilihan ${item.letter}...`}
                className={`w-full border rounded-xl px-3.5 py-2.5 text-sm bg-plm-bg text-plm-text focus:outline-none min-h-[42px] ${
                  kunciJawaban === item.letter
                    ? 'border-plm-success focus:border-plm-success'
                    : 'border-plm-accent-muted/30 focus:border-plm-accent'
                }`}
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <div className="space-y-1.5">
            <label htmlFor="soal-kunci" className="text-xs font-bold text-plm-text block">
              Jawaban Benar
            </label>
            <select
              id="soal-kunci"
              value={kunciJawaban}
              onChange={(e) => setKunciJawaban(e.target.value as OptionLetter)}
              className="w-full border border-plm-accent-muted/30 rounded-xl px-3.5 py-2.5 text-sm font-bold bg-plm-bg text-plm-text focus:outline-none focus:border-plm-accent min-h-[44px]"
            >
              <option value="A">Pilihan A</option>
              <option value="B">Pilihan B</option>
              <option value="C">Pilihan C</option>
              <option value="D">Pilihan D</option>
            </select>
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="soal-penjelasan" className="text-xs font-bold text-plm-text block">
              Penjelasan Umpan Balik <span className="font-normal text-plm-text-muted">(opsional)</span>
            </label>
            <input
              id="soal-penjelasan"
              type="text"
              maxLength={500}
              value={penjelasan}
              onChange={(e) => setPenjelasan(e.target.value)}
              placeholder="Kosongkan untuk memakai penjelasan Penguat Konsep secara otomatis..."
              className="w-full border border-plm-accent-muted/30 rounded-xl px-3.5 py-2.5 text-sm bg-plm-bg text-plm-text focus:outline-none focus:border-plm-accent min-h-[44px]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="bg-plm-accent hover:bg-plm-accent-muted text-white font-bold text-sm px-6 py-3 rounded-xl transition shadow-sm disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            {submitting ? 'Menyimpan Soal...' : '+ Simpan ke Bank Soal Kelas'}
          </button>
        </div>
      </form>

      {/* Daftar Soal Buatan Guru */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-lg font-bold font-display text-plm-text flex items-center gap-2">
            <span>📚</span> Daftar Soal Buatan Guru ({filteredSoal.length})
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter berdasarkan modul"
              value={filterModul}
              onChange={(e) => setFilterModul(e.target.value as 'semua' | ModulId)}
              className="border border-plm-accent-muted/30 rounded-xl px-4 min-h-[44px] inline-flex items-center text-xs font-semibold bg-plm-surface text-plm-text min-h-[44px]"
            >
              <option value="semua">Semua Modul</option>
              {MODUL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  Modul {m.id}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter berdasarkan status soal"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'semua' | 'aktif' | 'nonaktif')}
              className="border border-plm-accent-muted/30 rounded-xl px-4 min-h-[44px] inline-flex items-center text-xs font-semibold bg-plm-surface text-plm-text min-h-[44px]"
            >
              <option value="semua">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>
        </div>

        {loadingList ? (
          <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-8 text-center text-sm text-plm-text-muted animate-pulse">
            🔄 Memuat bank soal kelas...
          </div>
        ) : filteredSoal.length === 0 ? (
          <div className="bg-plm-surface border-2 border-dashed border-plm-accent-muted/30 rounded-2xl p-8 text-center space-y-2">
            <span className="text-4xl block">📝</span>
            <p className="text-sm font-bold text-plm-text">
              Belum ada soal guru yang sesuai filter
            </p>
            <p className="text-xs text-plm-text-muted max-w-md mx-auto">
              Tambahkan soal pilihan ganda sendiri di formulir atas untuk memperkaya kuis siswa di kelas ini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSoal.map((q) => {
              const guide = KONSEP_CATALOG[q.konsepId];
              return (
                <article
                  key={q.id}
                  className={`bg-plm-surface border rounded-2xl p-5 space-y-3 transition ${
                    q.aktif
                      ? 'border-plm-accent-muted/25 shadow-sm'
                      : 'border-plm-accent-muted/15 opacity-70 bg-plm-bg/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-plm-accent/15 text-plm-accent-strong">
                          Modul {q.modulId}
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-plm-bg border border-plm-accent-muted/20 text-plm-text-muted">
                          {guide?.ikon || '🧠'} {q.konsepLabel}
                        </span>
                        {q.aktif ? (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-plm-success/15 text-plm-success">
                            Aktif di Kuis
                          </span>
                        ) : (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-plm-error/15 text-plm-error-strong">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm sm:text-base font-bold text-plm-text leading-snug">
                        {q.pertanyaan}
                      </h4>
                    </div>

                    <button
                      type="button"
                      disabled={togglingId === q.id}
                      onClick={() => handleToggleActive(q)}
                      className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition shrink-0 min-h-[38px] cursor-pointer disabled:opacity-50 ${
                        q.aktif
                          ? 'border-plm-error/35 text-plm-error-strong hover:bg-plm-error/10'
                          : 'border-plm-success/40 text-plm-success hover:bg-plm-success/10'
                      }`}
                    >
                      {togglingId === q.id
                        ? 'Memproses...'
                        : q.aktif
                          ? 'Nonaktifkan'
                          : 'Aktifkan Kembali'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.pilihan.map((opt) => {
                      const isKey = opt.id === q.kunciJawaban;
                      return (
                        <div
                          key={opt.id}
                          className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-2 ${
                            isKey
                              ? 'bg-plm-success/10 border-plm-success/40 font-bold text-plm-text'
                              : 'bg-plm-bg border-plm-accent-muted/15 text-plm-text-muted'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-md font-mono font-bold text-xs flex items-center justify-center shrink-0 ${
                              isKey
                                ? 'bg-plm-success text-white'
                                : 'bg-plm-surface border border-plm-accent-muted/25 text-plm-text'
                            }`}
                          >
                            {opt.id}
                          </span>
                          <span className="flex-1">{opt.teks}</span>
                          {isKey && <span className="text-xs text-plm-success">✓</span>}
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-plm-text-muted bg-plm-bg rounded-xl px-3.5 py-2 border border-plm-accent-muted/15">
                    <strong className="text-plm-text">Penjelasan:</strong> {q.penjelasan}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
