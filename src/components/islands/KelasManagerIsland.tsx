import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { fadeUp } from '@/lib/animations';

interface SiswaItem {
  id: string;
  nama: string;
  kodeAkses: string;
  status?: 'aktif' | 'belum-login' | 'nonaktif';
  isActive?: boolean;
  xpTotal?: number;
  modulSelesai?: number;
  jumlahPengukuran?: number;
}

interface KelasItem {
  id: string;
  namaKelas: string;
  sekolah?: string;
  kodeKelas: string;
  siswaList: SiswaItem[];
}

interface CreatedStudentNotice {
  nama: string;
  kodeKelas: string;
  kodeAkses: string;
}

interface PendingConfirm {
  type: 'deactivate' | 'reset';
  siswa: SiswaItem;
}

type View = 'list' | 'detail';

export default function KelasManagerIsland() {
  const [kelasList, setKelasList] = useState<KelasItem[]>([]);
  const [view, setView] = useState<View>('list');
  const [selectedKelas, setSelectedKelas] = useState<KelasItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [namaKelasInput, setNamaKelasInput] = useState('');
  const [sekolahInput, setSekolahInput] = useState('');
  const [namaSiswaInput, setNamaSiswaInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [createdNotice, setCreatedNotice] = useState<CreatedStudentNotice | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ── Fetch semua kelas ──
  const fetchKelas = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/kelas', { credentials: 'same-origin' });
      const data = (await res.json()) as { kelas?: KelasItem[]; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Akses ditolak. Silakan masuk sebagai guru terlebih dahulu.');
        setKelasList([]);
        return;
      }
      const list = data.kelas || [];
      setKelasList(list);
      if (list[0]?.sekolah && !sekolahInput) {
        setSekolahInput(list[0].sekolah);
      }
      // Jika guru hanya memiliki satu kelas saat pertama kali membuka, langsung tampilkan detailnya
      if (list.length === 1 && !selectedKelas) {
        setSelectedKelas(list[0]);
        setView('detail');
      }
    } catch {
      setErrorMsg('Gagal memuat data kelas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKelas();
  }, []);

  // ── Sync selected kelas setelah refetch ──
  useEffect(() => {
    if (selectedKelas) {
      const updated = kelasList.find((k) => k.id === selectedKelas.id);
      if (updated) setSelectedKelas(updated);
    }
  }, [kelasList]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  // ── Buat Kelas Baru ──
  const handleBuatKelas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaKelasInput.trim()) return;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/kelas', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          namaKelas: namaKelasInput.trim(),
          sekolah: sekolahInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { kelas?: KelasItem; error?: string };
      if (!res.ok) throw new Error(data.error);
      setNamaKelasInput('');
      setSuccessMsg(
        `Kelas "${data.kelas?.namaKelas}" (${data.kelas?.sekolah || 'SD Merdeka'}) berhasil dibuat dengan kode ${data.kelas?.kodeKelas}.`
      );
      await fetchKelas();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat kelas.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Tambah Siswa Baru (+ tampilkan kode login 4 karakter sekali) ──
  const handleTambahSiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaSiswaInput.trim() || !selectedKelas) return;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    setCreatedNotice(null);
    try {
      const res = await fetch('/api/kelas?action=add-siswa', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add-siswa',
          kelasId: selectedKelas.id,
          nama: namaSiswaInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        siswa?: SiswaItem;
        kodeKelas?: string;
        error?: string;
      };
      if (!res.ok || !data.siswa) throw new Error(data.error || 'Gagal menambah siswa.');
      setNamaSiswaInput('');
      setCreatedNotice({
        nama: data.siswa.nama,
        kodeKelas: data.kodeKelas || selectedKelas.kodeKelas,
        kodeAkses: data.siswa.kodeAkses,
      });
      await fetchKelas();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah siswa.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Eksekusi Nonaktifkan Siswa ATAU Reset Progres Siswa ──
  const handleConfirmAction = async () => {
    if (!pendingConfirm || !selectedKelas) return;
    const { type, siswa } = pendingConfirm;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const action = type === 'deactivate' ? 'deactivate-siswa' : 'reset-siswa';
      const res = await fetch(`/api/kelas?action=${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          kelasId: selectedKelas.id,
          siswaId: siswa.id,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        throw new Error(
          data.error ||
            (type === 'deactivate'
              ? 'Gagal menonaktifkan siswa.'
              : 'Gagal mereset progres siswa.')
        );
      }

      setSuccessMsg(
        type === 'deactivate'
          ? `Akun siswa "${siswa.nama}" telah dinonaktifkan. Siswa tidak dapat login lagi, tetapi data historisnya tetap tersimpan.`
          : `Progres belajar "${siswa.nama}" (XP, modul, kuis, pengukuran napas, dan lencana) berhasil direset.`
      );
      setPendingConfirm(null);
      await fetchKelas();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses aksi.');
    } finally {
      setSubmitting(false);
    }
  };

  // ────────────────── RENDER ──────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <span className="text-plm-text-muted text-sm animate-pulse">🔄 Memuat data kelas...</span>
      </div>
    );
  }

  // ── VIEW: Detail Kelas ──
  if (view === 'detail' && selectedKelas) {
    const aktifCount = selectedKelas.siswaList.filter(
      (s) => s.isActive !== false && s.status !== 'nonaktif'
    ).length;
    const nonaktifCount = selectedKelas.siswaList.length - aktifCount;

    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="space-y-5">
        {/* Breadcrumb */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-semibold text-plm-text-muted">
            <button
              type="button"
              onClick={() => {
                setView('list');
                setSelectedKelas(null);
                setErrorMsg('');
                setSuccessMsg('');
                setCreatedNotice(null);
                setPendingConfirm(null);
              }}
              className="hover:text-plm-accent-strong transition cursor-pointer"
            >
              ← Semua Kelas
            </button>
            <span>/</span>
            <span className="text-plm-text">{selectedKelas.namaKelas}</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setView('list');
                setSelectedKelas(null);
                setErrorMsg('');
                setSuccessMsg('');
                setCreatedNotice(null);
                setPendingConfirm(null);
              }}
              className="text-xs font-bold text-plm-accent-strong bg-plm-accent/10 hover:bg-plm-accent/20 px-4 min-h-[44px] rounded-full transition cursor-pointer"
            >
              + Buat / Pilih Kelas Lain
            </button>
            <a
              href={`/api/guru/laporan?kelasId=${encodeURIComponent(selectedKelas.id)}`}
              className="text-xs font-bold text-plm-accent-strong hover:underline"
            >
              ⬇️ Unduh Rekap CSV Kelas Ini
            </a>
          </div>
        </div>

        {/* Header Kelas */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              {selectedKelas.sekolah && (
                <span className="text-xs font-bold uppercase tracking-wider text-plm-accent-strong block mb-0.5">
                  🏫 {selectedKelas.sekolah}
                </span>
              )}
              <h2 className="text-xl font-bold font-display text-plm-text">
                {selectedKelas.namaKelas}
              </h2>
              <p className="text-xs text-plm-text-muted mt-0.5">
                {selectedKelas.siswaList.length} siswa terdaftar · {aktifCount} aktif
                {nonaktifCount > 0 ? ` · ${nonaktifCount} nonaktif` : ''}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold uppercase text-plm-text-muted block">
                Kode Kelas
              </span>
              <div className="flex items-center gap-2 mt-1">
                <code className="text-2xl font-mono font-bold text-plm-accent-strong tracking-widest bg-plm-accent/10 px-3 py-1 rounded-xl border border-plm-accent/20">
                  {selectedKelas.kodeKelas}
                </code>
                <button
                  type="button"
                  onClick={() => copyToClipboard(selectedKelas.kodeKelas, 'kelas')}
                  className="text-xs font-semibold text-plm-text-muted hover:text-plm-accent-strong transition px-3 min-h-[44px] inline-flex items-center rounded-full border border-plm-accent-muted/20 hover:border-plm-accent/30 min-h-[44px] cursor-pointer"
                >
                  {copiedId === 'kelas' ? '✓ Tersalin' : '📋 Salin'}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-plm-accent/5 border border-plm-accent/15 rounded-xl p-3 text-xs text-plm-text-muted">
            💡 Bagikan <strong className="text-plm-accent-strong">Kode Kelas</strong> dan{' '}
            <strong className="text-plm-accent-strong">Kode Siswa</strong> masing-masing kepada murid.
            Siswa yang dinonaktifkan tidak bisa login lagi, namun riwayat belajarnya tetap aman tersimpan.
          </div>
        </div>

        {/* Kartu Kode Login Sekali Tampil Setelah Menambah Siswa */}
        {createdNotice && (
          <div
            role="status"
            className="bg-plm-success/10 border-2 border-plm-success/40 rounded-2xl p-5 space-y-3 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-plm-success block">
                  ✓ Siswa Baru Berhasil Ditambahkan
                </span>
                <h3 className="text-base font-bold font-display text-plm-text mt-0.5">
                  Catat &amp; Bagikan Kode Login untuk {createdNotice.nama}
                </h3>
                <p className="text-xs text-plm-text-muted mt-0.5">
                  Siswa dapat langsung masuk di halaman <strong>/login-siswa</strong> memakai kode kelas dan kode siswa berikut:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreatedNotice(null)}
                className="text-xs font-semibold text-plm-text-muted hover:text-plm-text px-3 min-h-[44px] inline-flex items-center rounded-full cursor-pointer"
              >
                Tutup ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-xl px-4 py-2">
                <span className="text-xs font-bold uppercase text-plm-text-muted block">
                  Kode Kelas
                </span>
                <code className="text-lg font-mono font-bold text-plm-accent-strong tracking-widest">
                  {createdNotice.kodeKelas}
                </code>
              </div>
              <div className="bg-plm-surface border border-plm-warning/40 rounded-xl px-4 py-2">
                <span className="text-xs font-bold uppercase text-plm-text-muted block">
                  Kode Login Siswa
                </span>
                <code className="text-lg font-mono font-bold text-plm-warning tracking-widest">
                  {createdNotice.kodeAkses}
                </code>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(
                    `Nama: ${createdNotice.nama} | Kode Kelas: ${createdNotice.kodeKelas} | Kode Siswa: ${createdNotice.kodeAkses}`,
                    'created-student'
                  )
                }
                className="bg-plm-accent hover:bg-plm-accent-muted text-white text-xs font-bold px-4 py-2.5 rounded-xl transition min-h-[42px] cursor-pointer"
              >
                {copiedId === 'created-student' ? '✓ Info Login Tersalin' : '📋 Salin Info Login'}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="bg-plm-error/15 text-plm-error-strong text-xs font-semibold p-3 rounded-xl flex gap-2"
          >
            <span>⚠️</span> {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="bg-plm-success/15 text-plm-success text-xs font-semibold p-3 rounded-xl flex items-center justify-between gap-2"
          >
            <span>✓ {successMsg}</span>
            <button
              type="button"
              onClick={() => setSuccessMsg('')}
              className="text-xs underline shrink-0 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Konfirmasi Inline (Nonaktifkan / Reset Progres) */}
        {pendingConfirm && (
          <div
            role="dialog"
            aria-label="Konfirmasi Aksi Siswa"
            className="bg-plm-surface border-2 border-plm-warning rounded-2xl p-5 shadow-md space-y-3"
          >
            <h3 className="text-base font-bold font-display text-plm-text">
              {pendingConfirm.type === 'deactivate'
                ? `Nonaktifkan akun "${pendingConfirm.siswa.nama}"?`
                : `Reset progres belajar "${pendingConfirm.siswa.nama}"?`}
            </h3>
            <p className="text-xs text-plm-text-muted leading-relaxed">
              {pendingConfirm.type === 'deactivate'
                ? 'Siswa ini tidak akan bisa login lagi menggunakan kode aksesnya, namun seluruh riwayat nilai, XP, dan pengukuran napas tetap tersimpan untuk laporan guru.'
                : 'Seluruh XP, progres modul, nilai kuis, riwayat pengukuran napas, dan lencana milik siswa ini akan dibersihkan kembali ke nol. Data siswa lain tidak akan terpengaruh.'}
            </p>
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmAction}
                className={
                  pendingConfirm.type === 'deactivate'
                    ? 'bg-plm-error hover:opacity-90 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition disabled:opacity-50 min-h-[40px] cursor-pointer'
                    : 'bg-plm-warning hover:opacity-90 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition disabled:opacity-50 min-h-[40px] cursor-pointer'
                }
              >
                {submitting
                  ? 'Memproses...'
                  : pendingConfirm.type === 'deactivate'
                    ? 'Ya, Nonaktifkan Siswa'
                    : 'Ya, Reset Progres Siswa'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingConfirm(null)}
                className="bg-plm-bg border border-plm-accent-muted/30 text-plm-text text-xs font-semibold px-4 py-2.5 rounded-xl hover:bg-plm-surface transition min-h-[40px] cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Form Tambah Siswa */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-bold font-display text-plm-text mb-3 flex items-center gap-2">
            <span>➕</span> Tambah Siswa Baru
          </h3>
          <form onSubmit={handleTambahSiswa} className="flex gap-2">
            <input
              type="text"
              value={namaSiswaInput}
              onChange={(e) => {
                setNamaSiswaInput(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Nama lengkap siswa..."
              className="flex-1 border border-plm-accent-muted/30 rounded-xl px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent min-h-[44px]"
              required
            />
            <button
              type="submit"
              disabled={submitting || !namaSiswaInput.trim()}
              className="bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold px-5 py-2.5 rounded-xl transition shrink-0 disabled:opacity-50 min-h-[44px] cursor-pointer"
            >
              {submitting ? 'Memproses...' : '+ Daftarkan'}
            </button>
          </form>
          <p className="text-xs text-plm-text-muted mt-2">
            Sistem otomatis membuat kode login unik 4 karakter dan menampilkannya langsung setelah siswa ditambahkan.
          </p>
        </div>

        {/* Daftar Siswa */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-plm-accent-muted/15 bg-plm-bg flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase text-plm-text-muted tracking-wider">
              Daftar Siswa
            </h3>
            <span className="text-xs font-mono font-bold text-plm-accent-strong">
              {selectedKelas.siswaList.length} siswa
            </span>
          </div>

          {selectedKelas.siswaList.length === 0 ? (
            <div className="text-center py-10 text-sm text-plm-text-muted">
              Belum ada siswa. Daftarkan siswa pertama di atas!
            </div>
          ) : (
            <div className="divide-y divide-plm-accent-muted/10">
              <AnimatePresence>
                {selectedKelas.siswaList.map((siswa, idx) => {
                  const isDeactivated = siswa.isActive === false || siswa.status === 'nonaktif';
                  return (
                    <motion.div
                      key={siswa.id}
                      variants={fadeUp}
                      initial="hidden"
                      animate="visible"
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ delay: idx * 0.03 }}
                      className={`flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 hover:bg-plm-bg transition ${
                        isDeactivated ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <span className="text-xs font-mono text-plm-text-muted w-5 shrink-0">
                          {idx + 1}
                        </span>
                        <div className="w-8 h-8 rounded-full bg-plm-accent/20 text-plm-accent-strong font-bold text-xs flex items-center justify-center shrink-0">
                          {siswa.nama.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <a
                              href={`/guru/siswa/${siswa.id}`}
                              className="text-sm font-semibold text-plm-text hover:text-plm-accent-strong truncate"
                            >
                              {siswa.nama}
                            </a>
                            {isDeactivated ? (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-plm-error/15 text-plm-error-strong">
                                Nonaktif
                              </span>
                            ) : siswa.status === 'aktif' ? (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-plm-success/15 text-plm-success">
                                Aktif
                              </span>
                            ) : (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-plm-accent/15 text-plm-accent-strong">
                                Belum Login
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-plm-text-muted font-mono mt-0.5">
                            ⚡ {siswa.xpTotal ?? 0} XP · 📚 {siswa.modulSelesai ?? 0}/5 modul · 🫁{' '}
                            {siswa.jumlahPengukuran ?? 0}x ukur
                          </div>
                        </div>
                      </div>

                      {/* Kode Akses & Aksi Manajemen */}
                      <div className="flex items-center gap-2 flex-wrap sm:justify-end">
                        <div className="flex items-center gap-1.5">
                          <code className="text-xs font-mono font-bold text-plm-warning bg-plm-warning/10 px-3 min-h-[44px] inline-flex items-center rounded-full border border-plm-warning/20 tracking-widest">
                            {siswa.kodeAkses}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(siswa.kodeAkses, siswa.id)}
                            className="text-xs text-plm-text-muted hover:text-plm-accent-strong transition px-3 min-h-[44px] inline-flex items-center rounded-full border border-plm-accent-muted/20 hover:border-plm-accent/30 cursor-pointer"
                            title="Salin kode siswa"
                          >
                            {copiedId === siswa.id ? '✓' : '📋'}
                          </button>
                        </div>

                        <a
                          href={`/guru/siswa/${siswa.id}`}
                          className="text-xs font-semibold text-plm-accent-strong hover:underline px-2 py-1"
                        >
                          Detail
                        </a>

                        <button
                          type="button"
                          onClick={() => {
                            setPendingConfirm({ type: 'reset', siswa });
                            setErrorMsg('');
                            setSuccessMsg('');
                          }}
                          className="text-xs font-semibold text-plm-warning hover:bg-plm-warning/10 px-2.5 py-1.5 rounded-lg border border-plm-warning/30 transition cursor-pointer"
                        >
                          ↺ Reset Progres
                        </button>

                        <button
                          type="button"
                          disabled={isDeactivated}
                          onClick={() => {
                            setPendingConfirm({ type: 'deactivate', siswa });
                            setErrorMsg('');
                            setSuccessMsg('');
                          }}
                          className="text-xs font-semibold text-plm-error-strong hover:bg-plm-error/10 px-2.5 py-1.5 rounded-lg border border-plm-error/30 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isDeactivated ? 'Sudah Nonaktif' : 'Nonaktifkan'}
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  // ── VIEW: List Kelas ──
  return (
    <motion.div variants={fadeUp} initial="hidden" animate="visible" className="space-y-5">
      {errorMsg && (
        <div
          role="alert"
          className="bg-plm-error/15 text-plm-error-strong text-xs font-semibold p-3 rounded-xl flex gap-2"
        >
          <span>⚠️</span> {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="bg-plm-success/15 text-plm-success text-xs font-semibold p-3 rounded-xl"
        >
          ✓ {successMsg}
        </div>
      )}

      {/* Form Buat Kelas */}
      <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm">
        <h3 className="text-sm font-bold font-display text-plm-text mb-3 flex items-center gap-2">
          <span>🏫</span> Buat Kelas Tambahan di Sekolah Anda
        </h3>
        <form onSubmit={handleBuatKelas} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={sekolahInput}
            onChange={(e) => {
              setSekolahInput(e.target.value);
              setErrorMsg('');
            }}
            placeholder="Nama sekolah (mis. SD Merdeka)"
            className="sm:col-span-4 border border-plm-accent-muted/30 rounded-xl px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent min-h-[44px]"
          />
          <input
            type="text"
            value={namaKelasInput}
            onChange={(e) => {
              setNamaKelasInput(e.target.value);
              setErrorMsg('');
            }}
            placeholder="Nama kelas (mis. Kelas 5B — SD Merdeka)"
            className="sm:col-span-6 border border-plm-accent-muted/30 rounded-xl px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent min-h-[44px]"
            required
          />
          <button
            type="submit"
            disabled={submitting || !namaKelasInput.trim()}
            className="sm:col-span-2 bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold px-4 py-2.5 rounded-xl transition shrink-0 disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            {submitting ? 'Memproses...' : '+ Buat'}
          </button>
        </form>
        <p className="text-xs text-plm-text-muted mt-2">
          Sistem otomatis membuat <strong>Kode Kelas 6 karakter unik</strong> dan menautkannya ke akun guru Anda sehingga dapat langsung dipilih di Dashboard, Bank Soal, dan Analitik.
        </p>
      </div>

      {/* Grid Kelas */}
      {kelasList.length === 0 ? (
        <div className="text-center py-12 space-y-2">
          <span className="text-5xl block">🏫</span>
          <h3 className="text-lg font-bold font-display text-plm-text">Belum Ada Kelas</h3>
          <p className="text-sm text-plm-text-muted">Buat kelas pertamamu di atas!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {kelasList.map((kelas) => (
            <motion.div
              key={kelas.id}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm space-y-4 hover:shadow-md transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  {kelas.sekolah && (
                    <span className="text-xs font-bold uppercase tracking-wider text-plm-accent-strong block">
                      {kelas.sekolah}
                    </span>
                  )}
                  <h3 className="text-base font-bold font-display text-plm-text leading-snug">
                    {kelas.namaKelas}
                  </h3>
                  <p className="text-xs text-plm-text-muted mt-0.5">
                    {kelas.siswaList.length} siswa
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-plm-text-muted uppercase block mb-1">
                    Kode Kelas
                  </span>
                  <code className="text-sm font-mono font-bold text-plm-accent-strong bg-plm-accent/10 px-3.5 min-h-[44px] inline-flex items-center rounded-lg border border-plm-accent/20 tracking-widest">
                    {kelas.kodeKelas}
                  </code>
                </div>
              </div>

              {kelas.siswaList.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {kelas.siswaList.slice(0, 5).map((s) => (
                    <span
                      key={s.id}
                      className="text-xs bg-plm-bg border border-plm-accent-muted/20 px-2 py-0.5 rounded-full text-plm-text-muted"
                    >
                      {s.nama.split(' ')[0]}
                    </span>
                  ))}
                  {kelas.siswaList.length > 5 && (
                    <span className="text-xs text-plm-text-muted px-1">
                      +{kelas.siswaList.length - 5} lainnya
                    </span>
                  )}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKelas(kelas);
                    setView('detail');
                    setErrorMsg('');
                    setSuccessMsg('');
                    setCreatedNotice(null);
                  }}
                  className="flex-1 bg-plm-accent hover:bg-plm-accent-muted text-white text-xs font-bold py-2.5 rounded-xl transition min-h-[40px] cursor-pointer"
                >
                  Kelola Siswa ➔
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
