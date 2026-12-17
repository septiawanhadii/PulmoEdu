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
        window.dispatchEvent(new CustomEvent('pulmoedu:xp-updated', { detail: { xpTotal: res.xpTotal } }));
        setFeedback(
          res.xpGained > 0
            ? `+${res.xpGained} XP ditambahkan!`
            : 'Materi ini sudah pernah ditandai selesai.'
        );
      }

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
              : 'Materi Berhasil Diselesaikan!'
            : 'Sudah Paham Materi Ini?'}
        </h4>
        <p className={`text-xs mt-0.5 ${savedOffline ? 'text-[rgb(var(--plm-accent-strong))] font-semibold' : 'text-plm-text-muted'}`}>
          {feedback
            ? feedback
            : isLastTopic
            ? 'Tandai selesai untuk menyimpan progres (+10 XP), lalu pilih langkah berikutnya.'
            : 'Tandai selesai untuk menyimpan progres (+10 XP), lalu pilih langkah berikutnya.'}
        </p>
        {errorMsg && <p className="text-xs text-[rgb(var(--plm-error-strong))] mt-1">{errorMsg}</p>}
      </div>

      {completed ? (
        <div className="flex w-full sm:w-auto flex-col sm:flex-row gap-3 shrink-0">
          <a href={`/modul/${modulId}`} className="inline-flex min-h-[48px] items-center justify-center rounded-full border-[1.5px] border-[rgb(var(--plm-accent-strong))]/50 bg-plm-surface px-6 py-3 text-sm font-semibold text-[rgb(var(--plm-accent-strong))] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] motion-reduce:transition-none">
            Kembali ke Modul
          </a>
          <a href={nextUrl || `/modul/${modulId}/kuis`} className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[rgb(var(--plm-accent-strong))] px-6 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] motion-reduce:transition-none">
            {isLastTopic ? 'Lanjut Kuis' : 'Materi Berikutnya'}
          </a>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleTandaiSelesai}
          disabled={loading}
          className="w-full sm:w-auto shrink-0 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[rgb(var(--plm-accent-strong))] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[rgb(var(--plm-accent-strong))]/90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] motion-reduce:transition-none"
        >
          {loading ? 'Menyimpan...' : 'Tandai Selesai'}
        </button>
      )}
    </div>
  );
}
