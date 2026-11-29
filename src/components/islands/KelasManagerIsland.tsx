import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { fadeUp } from '@/lib/animations';

interface SiswaItem {
  id: string;
  nama: string;
  kodeAkses: string;
}

interface KelasItem {
  id: string;
  namaKelas: string;
  kodeKelas: string;
  siswaList: SiswaItem[];
}

type View = 'list' | 'detail';

export default function KelasManagerIsland() {
  const [kelasList, setKelasList] = useState<KelasItem[]>([]);
  const [view, setView] = useState<View>('list');
  const [selectedKelas, setSelectedKelas] = useState<KelasItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [namaKelasInput, setNamaKelasInput] = useState('');
  const [namaSiswaInput, setNamaSiswaInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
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
      setKelasList(data.kelas || []);
    } catch {
      setErrorMsg('Gagal memuat data kelas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchKelas(); }, []);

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
    try {
      const params = new URLSearchParams({ namaKelas: namaKelasInput });
      const res = await fetch(`/api/kelas?${params.toString()}`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      const data = await res.json() as { kelas?: KelasItem; error?: string };
      if (!res.ok) throw new Error(data.error);
      setNamaKelasInput('');
      await fetchKelas();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat kelas.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Hapus Kelas ──
  const handleHapusKelas = async (kelasId: string) => {
    if (!confirm('Yakin ingin menghapus kelas ini beserta semua siswanya?')) return;
    try {
      const res = await fetch(`/api/kelas?id=${encodeURIComponent(kelasId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'Gagal menghapus kelas.');
        return;
      }
      await fetchKelas();
      if (selectedKelas?.id === kelasId) { setView('list'); setSelectedKelas(null); }
    } catch {
      setErrorMsg('Gagal menghapus kelas.');
    }
  };

  // ── Tambah Siswa ──
  const handleTambahSiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaSiswaInput.trim() || !selectedKelas) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams({ action: 'add-siswa', kelasId: selectedKelas.id, nama: namaSiswaInput });
      const res = await fetch(`/api/kelas?${params.toString()}`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      const data = await res.json() as { siswa?: SiswaItem; error?: string };
      if (!res.ok) throw new Error(data.error);
      setNamaSiswaInput('');
      await fetchKelas();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah siswa.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Hapus Siswa ──
  const handleHapusSiswa = async (siswaId: string) => {
    if (!selectedKelas) return;
    try {
      const res = await fetch(
        `/api/kelas?action=del-siswa&id=${encodeURIComponent(siswaId)}&kelasId=${encodeURIComponent(selectedKelas.id)}`,
        {
          method: 'DELETE',
          credentials: 'same-origin',
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'Gagal menghapus siswa.');
        return;
      }
      await fetchKelas();
    } catch {
      setErrorMsg('Gagal menghapus siswa.');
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
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="space-y-5">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-semibold text-plm-text-muted">
          <button onClick={() => { setView('list'); setSelectedKelas(null); setErrorMsg(''); }}
            className="hover:text-plm-accent transition">← Semua Kelas</button>
          <span>/</span>
          <span className="text-plm-text">{selectedKelas.namaKelas}</span>
        </div>

        {/* Header Kelas */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-xl font-bold font-display text-plm-text">{selectedKelas.namaKelas}</h2>
              <p className="text-xs text-plm-text-muted mt-0.5">{selectedKelas.siswaList.length} siswa terdaftar</p>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold uppercase text-plm-text-muted block">Kode Kelas</span>
              <div className="flex items-center gap-2 mt-1">
                <code className="text-2xl font-mono font-bold text-plm-accent tracking-widest bg-plm-accent/10 px-3 py-1 rounded-xl border border-plm-accent/20">
                  {selectedKelas.kodeKelas}
                </code>
                <button onClick={() => copyToClipboard(selectedKelas.kodeKelas, 'kelas')}
                  className="text-xs font-semibold text-plm-text-muted hover:text-plm-accent transition px-2 py-1 rounded-lg border border-plm-accent-muted/20 hover:border-plm-accent/30 min-h-[36px]">
                  {copiedId === 'kelas' ? '✓ Tersalin' : '📋 Salin'}
                </button>
              </div>
            </div>
          </div>

          {/* Info untuk siswa */}
          <div className="bg-plm-accent/5 border border-plm-accent/15 rounded-xl p-3 text-xs text-plm-text-muted">
            💡 Bagikan <strong className="text-plm-accent">Kode Kelas</strong> dan <strong className="text-plm-accent">Kode Siswa</strong> masing-masing kepada siswa. Mereka tidak perlu email atau password!
          </div>
        </div>

        {errorMsg && (
          <div className="bg-plm-error/15 text-plm-error text-xs font-semibold p-3 rounded-xl flex gap-2">
            <span>⚠️</span> {errorMsg}
          </div>
        )}

        {/* Form Tambah Siswa */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-bold font-display text-plm-text mb-3 flex items-center gap-2">
            <span>➕</span> Daftarkan Siswa Baru
          </h3>
          <form onSubmit={handleTambahSiswa} className="flex gap-2">
            <input
              type="text"
              value={namaSiswaInput}
              onChange={(e) => { setNamaSiswaInput(e.target.value); setErrorMsg(''); }}
              placeholder="Nama lengkap siswa..."
              className="flex-1 border border-plm-accent-muted/30 rounded-xl px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent min-h-[44px]"
              required
            />
            <button type="submit" disabled={submitting || !namaSiswaInput.trim()}
              className="bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold px-5 py-2.5 rounded-xl transition shrink-0 disabled:opacity-50 min-h-[44px]">
              {submitting ? '🔄' : '+ Daftarkan'}
            </button>
          </form>
        </div>

        {/* Tabel Siswa */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-plm-accent-muted/15 bg-plm-bg flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase text-plm-text-muted tracking-wider">Daftar Siswa</h3>
            <span className="text-xs font-mono font-bold text-plm-accent">{selectedKelas.siswaList.length} siswa</span>
          </div>

          {selectedKelas.siswaList.length === 0 ? (
            <div className="text-center py-10 text-sm text-plm-text-muted">
              Belum ada siswa. Daftarkan siswa pertama di atas!
            </div>
          ) : (
            <div className="divide-y divide-plm-accent-muted/10">
              <AnimatePresence>
                {selectedKelas.siswaList.map((siswa, idx) => (
                  <motion.div key={siswa.id} variants={fadeUp} initial="hidden" animate="visible"
                    exit={{ opacity: 0, height: 0 }} transition={{ delay: idx * 0.04 }}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-plm-bg transition">
                    {/* No */}
                    <span className="text-xs font-mono text-plm-text-muted w-5 shrink-0">{idx + 1}</span>

                    {/* Avatar */}
                    <div className="w-8 h-8 rounded-full bg-plm-accent/20 text-plm-accent font-bold text-xs flex items-center justify-center shrink-0">
                      {siswa.nama.charAt(0)}
                    </div>

                    {/* Nama */}
                    <span className="flex-1 text-sm font-semibold text-plm-text truncate">{siswa.nama}</span>

                    {/* Kode Akses */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-plm-text-muted font-semibold">Kode Siswa:</span>
                      <code className="text-sm font-mono font-bold text-plm-warning bg-plm-warning/10 px-2 py-0.5 rounded-lg border border-plm-warning/20 tracking-widest">
                        {siswa.kodeAkses}
                      </code>
                      <button onClick={() => copyToClipboard(siswa.kodeAkses, siswa.id)}
                        className="text-[11px] text-plm-text-muted hover:text-plm-accent transition min-w-[56px] text-center px-1.5 py-1 rounded border border-plm-accent-muted/20 hover:border-plm-accent/30">
                        {copiedId === siswa.id ? '✓' : '📋'}
                      </button>
                    </div>

                    {/* Hapus */}
                    <button onClick={() => handleHapusSiswa(siswa.id)}
                      className="text-plm-error hover:bg-plm-error/10 p-1.5 rounded-lg transition text-sm shrink-0 min-h-[32px]"
                      title="Hapus siswa">
                      🗑️
                    </button>
                  </motion.div>
                ))}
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
        <div className="bg-plm-error/15 text-plm-error text-xs font-semibold p-3 rounded-xl flex gap-2">
          <span>⚠️</span> {errorMsg}
        </div>
      )}

      {/* Form Buat Kelas */}
      <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm">
        <h3 className="text-sm font-bold font-display text-plm-text mb-3 flex items-center gap-2">
          <span>🏫</span> Buat Kelas Baru
        </h3>
        <form onSubmit={handleBuatKelas} className="flex gap-2">
          <input
            type="text"
            value={namaKelasInput}
            onChange={(e) => { setNamaKelasInput(e.target.value); setErrorMsg(''); }}
            placeholder="Contoh: Kelas 5A — SD Harapan Bangsa"
            className="flex-1 border border-plm-accent-muted/30 rounded-xl px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent min-h-[44px]"
            required
          />
          <button type="submit" disabled={submitting || !namaKelasInput.trim()}
            className="bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold px-5 py-2.5 rounded-xl transition shrink-0 disabled:opacity-50 min-h-[44px]">
            {submitting ? '🔄' : '+ Buat'}
          </button>
        </form>
        <p className="text-[11px] text-plm-text-muted mt-2">
          Sistem akan otomatis membuat <strong>Kode Kelas</strong> yang unik.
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
            <motion.div key={kelas.id} variants={fadeUp} initial="hidden" animate="visible"
              className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-5 shadow-sm space-y-4 hover:shadow-md transition">
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold font-display text-plm-text leading-snug">{kelas.namaKelas}</h3>
                  <p className="text-xs text-plm-text-muted mt-0.5">{kelas.siswaList.length} siswa</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-plm-text-muted uppercase block mb-1">Kode Kelas</span>
                  <code className="text-sm font-mono font-bold text-plm-accent bg-plm-accent/10 px-2.5 py-1 rounded-lg border border-plm-accent/20 tracking-widest">
                    {kelas.kodeKelas}
                  </code>
                </div>
              </div>

              {/* Preview Siswa */}
              {kelas.siswaList.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {kelas.siswaList.slice(0, 5).map((s) => (
                    <span key={s.id} className="text-[11px] bg-plm-bg border border-plm-accent-muted/20 px-2 py-0.5 rounded-full text-plm-text-muted">
                      {s.nama.split(' ')[0]}
                    </span>
                  ))}
                  {kelas.siswaList.length > 5 && (
                    <span className="text-[11px] text-plm-text-muted px-1">+{kelas.siswaList.length - 5} lainnya</span>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2 pt-1">
                <button onClick={() => { setSelectedKelas(kelas); setView('detail'); setErrorMsg(''); }}
                  className="flex-1 bg-plm-accent hover:bg-plm-accent-muted text-white text-xs font-bold py-2.5 rounded-xl transition min-h-[40px]">
                  Kelola Siswa ➔
                </button>
                <button onClick={() => handleHapusKelas(kelas.id)}
                  className="px-3 py-2.5 text-plm-error hover:bg-plm-error/10 rounded-xl transition text-sm min-h-[40px]">
                  🗑️
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
