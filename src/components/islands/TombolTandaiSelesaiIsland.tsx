import { useState } from 'react';
import { markMateriSelesai } from '@/lib/api';

interface Props {
  modulId: string;
  topicId: string;
  nextUrl?: string;
  isLastTopic?: boolean;
}

export default function TombolTandaiSelesaiIsland({
  modulId,
  topicId,
  nextUrl,
  isLastTopic = false,
}: Props) {
  const [loading, setLoading] = useState<boolean>(false);
  const [completed, setCompleted] = useState<boolean>(false);

  const handleTandaiSelesai = async () => {
    if (loading || completed) return;

    setLoading(true);
    try {
      await markMateriSelesai('siswa-demo', modulId, topicId);
      setCompleted(true);

      // Berikan jeda sebentar sebelum redirect otomatis
      setTimeout(() => {
        const targetUrl = nextUrl || `/modul/${modulId}/kuis`;
        window.location.href = targetUrl;
      }, 700);
    } catch (err: unknown) {
      console.error('[Mark Materi Selesai Error]:', err);
      // Fallback redirect
      const targetUrl = nextUrl || `/modul/${modulId}/kuis`;
      window.location.href = targetUrl;
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full pt-8 pb-4 border-t border-plm-accent-muted/20 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="text-center sm:text-left">
        <h4 className="text-sm font-bold font-display text-plm-text">
          {completed ? 'Materi Berhasil Diselesaikan! 🎉' : 'Sudah Paham Materi Ini?'}
        </h4>
        <p className="text-xs text-plm-text-muted mt-0.5">
          {isLastTopic
            ? 'Klik tombol di bawah untuk melanjutkan ke Kuis Evaluasi Modul.'
            : 'Klik untuk menyimpan progres dan lanjut ke materi berikutnya.'}
        </p>
      </div>

      <button
        type="button"
        onClick={handleTandaiSelesai}
        disabled={loading}
        className={`w-full sm:w-auto font-semibold py-3.5 px-8 rounded-xl transition shadow-md active:scale-[0.98] flex items-center justify-center gap-2 text-sm min-h-[44px] shrink-0 ${
          completed
            ? 'bg-plm-success text-white'
            : 'bg-plm-accent text-white hover:bg-plm-accent-muted'
        }`}
      >
        {loading ? (
          <>
            <span className="animate-spin text-base">🔄</span> Menyimpan...
          </>
        ) : completed ? (
          <>
            <span>✓</span> Selesai! Mengalihkan...
          </>
        ) : isLastTopic ? (
          <>
            <span>📝</span> Tandai Selesai & Lanjut ke Kuis ➔
          </>
        ) : (
          <>
            <span>✅</span> Tandai Selesai & Lanjut ➔
          </>
        )}
      </button>
    </div>
  );
}
