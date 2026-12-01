import { useState } from 'react';
import { markMateriSelesai } from '@/lib/api';
import { $xpLokal } from '@/lib/stores';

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
  const [savedOffline, setSavedOffline] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleTandaiSelesai = async () => {
    if (loading || completed) return;

    setLoading(true);
    setErrorMsg('');
    try {
      const res = await markMateriSelesai(modulId, topicId);
      setCompleted(true);
      if (res.queuedOffline) {
        setSavedOffline(true);
        setFeedback('💾 Tersimpan di perangkat, akan terkirim saat online.');
      } else {
        $xpLokal.set(res.xpTotal);
        setFeedback(
          res.xpGained > 0
            ? `+${res.xpGained} XP ditambahkan!`
            : 'Materi ini sudah pernah ditandai selesai.'
        );
      }

      setTimeout(() => {
        const targetUrl = nextUrl || `/modul/${modulId}/kuis`;
        window.location.href = targetUrl;
      }, res.queuedOffline ? 1100 : 650);
    } catch (err: unknown) {
      console.error('[Mark Materi Selesai Error]:', err);
      setErrorMsg('Gagal menyimpan progres. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full pt-8 pb-4 border-t border-plm-accent-muted/20 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="text-center sm:text-left">
        <h4 className="text-sm font-bold font-display text-plm-text">
          {completed
            ? savedOffline
              ? 'Progres Disimpan di Perangkat 💾'
              : 'Materi Berhasil Diselesaikan! 🎉'
            : 'Sudah Paham Materi Ini?'}
        </h4>
        <p className={`text-xs mt-0.5 ${savedOffline ? 'text-plm-accent font-semibold' : 'text-plm-text-muted'}`}>
          {feedback
            ? feedback
            : isLastTopic
            ? 'Klik tombol di bawah untuk menyimpan progres (+10 XP) dan lanjut ke Kuis Evaluasi.'
            : 'Klik untuk menyimpan progres (+10 XP) dan lanjut ke materi berikutnya.'}
        </p>
        {errorMsg && <p className="text-xs text-plm-error mt-1">{errorMsg}</p>}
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
            <span>📝</span> Tandai Selesai &amp; Lanjut ke Kuis ➔
          </>
        ) : (
          <>
            <span>✅</span> Tandai Selesai &amp; Lanjut ➔
          </>
        )}
      </button>
    </div>
  );
}
