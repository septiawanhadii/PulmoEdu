import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { scaleIn, fadeUp } from '@/lib/animations';
import { submitQuizAttempt } from '@/lib/api';
import { $xpLokal } from '@/lib/stores';
import {
  formatQuizQuestionForSpeech,
  speechController,
  type TtsState,
} from '@/lib/tts';
import { buildAttemptRemedialItems } from '@/lib/misconception-analytics';
import type { QuizQuestion } from '@/content/quizData';

interface Props {
  modulId: string;
  judulKuis: string;
  soalList: QuizQuestion[];
}

export default function QuizIsland({ modulId, judulKuis, soalList }: Props) {
  const startTimeRef = useRef<number>(Date.now());
  const feedbackRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isAnswerSubmitted, setIsAnswerSubmitted] = useState<boolean>(false);
  const [answersHistory, setAnswersHistory] = useState<
    Array<{ soalId: string; jawabanDipilih: string; benar: boolean }>
  >([]);

  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [finalResult, setFinalResult] = useState<{
    skor: number;
    totalBenar: number;
    xpGained: number;
    xpTotal?: number;
    badgeUnlocked?: string;
    queuedOffline?: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [ttsState, setTtsState] = useState<TtsState>(() => speechController.getState());

  const hasilRef = useRef<HTMLDivElement>(null);

  // Hasil kuis selalu mulai dari atas layar, bukan posisi scroll soal terakhir.
  useEffect(() => {
    if (!isFinished) return;
    window.scrollTo({ top: 0, behavior: shouldReduceMotion ? 'auto' : 'smooth' });
    hasilRef.current?.focus({ preventScroll: true });
  }, [isFinished, shouldReduceMotion]);

  useEffect(() => {
    const unsubscribe = speechController.subscribe(setTtsState);
    return () => {
      unsubscribe();
      const current = speechController.getState();
      if (current.activeId?.startsWith(`quiz-${modulId}-`)) {
        speechController.stop();
      }
    };
  }, [modulId]);

  const currentQuestion = soalList[currentIndex];
  const totalQuestions = soalList.length;
  const isLastQuestion = currentIndex === totalQuestions - 1;

  const questionSpeechId = `quiz-${modulId}-soal-${currentQuestion?.id ?? currentIndex}`;
  const explanationSpeechId = `quiz-${modulId}-exp-${currentQuestion?.id ?? currentIndex}`;
  const isTtsUnsupported = ttsState.status === 'unsupported';
  const isReadingQuestion =
    ttsState.activeId === questionSpeechId &&
    (ttsState.status === 'playing' || ttsState.status === 'paused');
  const isReadingExplanation =
    ttsState.activeId === explanationSpeechId &&
    (ttsState.status === 'playing' || ttsState.status === 'paused');

  const handleToggleReadQuestion = () => {
    if (isReadingQuestion) {
      speechController.stop();
      return;
    }
    const speechText = formatQuizQuestionForSpeech(
      currentQuestion.pertanyaan,
      currentQuestion.pilihan,
      currentIndex + 1
    );
    speechController.speak(questionSpeechId, speechText, { alreadySanitized: true });
  };

  const handleToggleReadExplanation = (correct: boolean) => {
    if (isReadingExplanation) {
      speechController.stop();
      return;
    }
    const prefix = correct ? 'Jawaban benar.' : 'Jawaban kurang tepat.';
    speechController.speak(explanationSpeechId, `${prefix} ${currentQuestion.penjelasan}`);
  };

  const handleSelectOption = (optionId: string) => {
    if (isAnswerSubmitted) return;
    setSelectedOption(optionId);
  };

  const handleSubmitAnswer = () => {
    if (!selectedOption || isAnswerSubmitted) return;
    setIsAnswerSubmitted(true);

    const isCorrect = selectedOption === currentQuestion.kunciJawaban;
    // Pindahkan fokus ke panel feedback agar pengguna keyboard/screen reader langsung tahu hasilnya.
    requestAnimationFrame(() => feedbackRef.current?.focus());
    setAnswersHistory((prev) => [
      ...prev,
      { soalId: currentQuestion.id, jawabanDipilih: selectedOption, benar: isCorrect },
    ]);
  };

  const handleNextQuestion = async () => {
    // Hentikan pembacaan soal saat berpindah ke soal berikutnya atau menyelesaikan kuis
    speechController.stop();

    if (isLastQuestion) {
      setSubmitting(true);
      setSubmitError('');

      const durasiDetik = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      const fallbackBenar = answersHistory.filter((a) => a.benar).length;
      const fallbackSkor = Math.round((fallbackBenar / totalQuestions) * 100);

      try {
        const res = await submitQuizAttempt({
          modulId,
          kuisId: `kuis-${modulId}`,
          jawaban: answersHistory,
          durasiDetik,
        });
        if (!res.queuedOffline) {
          $xpLokal.set(res.xpTotal);
          window.dispatchEvent(new CustomEvent('pulmoedu:xp-updated', { detail: { xpTotal: res.xpTotal } }));
        }
        setFinalResult({
          skor: res.skor,
          totalBenar: res.totalBenar,
          xpGained: res.xpGained,
          xpTotal: res.queuedOffline ? undefined : res.xpTotal,
          badgeUnlocked: res.badgeUnlocked,
          queuedOffline: Boolean(res.queuedOffline),
        });
        setIsFinished(true);
      } catch (err) {
        console.warn('[Submit Quiz API Warning]:', err);
        setSubmitError('Gagal menyinkronkan ke server, menampilkan hasil lokal.');
        setFinalResult({
          skor: fallbackSkor,
          totalBenar: fallbackBenar,
          xpGained: 0,
        });
        setIsFinished(true);
      } finally {
        setSubmitting(false);
      }
    } else {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setIsAnswerSubmitted(false);
    }
  };

  // 1. TAMPILAN SKOR AKHIR KUIS
  if (isFinished && finalResult) {
    const attemptRemedials = buildAttemptRemedialItems(modulId, answersHistory, soalList);

    return (
      <motion.div
        ref={hasilRef}
        tabIndex={-1}
        variants={shouldReduceMotion ? undefined : fadeUp}
        initial={shouldReduceMotion ? false : 'hidden'}
        animate="visible"
        className="max-w-xl mx-auto bg-plm-surface p-8 sm:p-10 rounded-[28px] shadow-xl border border-plm-accent-muted/20 text-center space-y-6 focus:outline-none"
      >
        <picture className="contents">
          <source media="(prefers-reduced-motion: reduce)" srcSet="/mascot/pak-alvi-treasure.png" />
          <img
            src="/mascot/pak-alvi-treasure.webp"
            alt="Pak Alvi merayakan hasil kuismu di samping peti harta karun XP"
            width={412}
            height={388}
            loading="lazy"
            decoding="async"
            className="w-32 sm:w-40 h-auto mx-auto"
          />
        </picture>

        <div>
          <span className="text-xs font-bold text-[rgb(var(--plm-accent-strong))] uppercase tracking-wider block mb-1">
            Hasil Kuis
          </span>
          <p className="text-sm font-bold font-display text-plm-text leading-snug break-words mb-1">
            {judulKuis}
          </p>
          <h2 className="text-3xl font-bold font-display text-plm-text">
            {finalResult.skor >= 80
              ? 'Bagus sekali!'
              : finalResult.skor >= 50
              ? 'Kerja bagus!'
              : 'Ayo coba lagi!'}
          </h2>
          <p className="text-xs text-plm-text-muted mt-1 font-sans">
            Kamu menjawab benar {finalResult.totalBenar} dari {totalQuestions} soal.
          </p>
        </div>

        {/* Breakdown Skor */}
        <div className="grid grid-cols-2 gap-4 py-2">
          <div className="bg-plm-bg p-4 rounded-xl border border-plm-accent-muted/20">
            <span className="text-xs text-plm-text-muted block">Skor Kamu</span>
            <span className="text-3xl font-bold font-mono text-[rgb(var(--plm-accent-strong))]">{finalResult.skor}</span>
            <span className="text-xs text-plm-text-muted block">/ 100 Poin</span>
          </div>
          <div className="bg-plm-warning/25 p-4 rounded-xl border border-plm-warning/60">
            <span className="text-xs text-plm-text-muted block">Bonus XP</span>
            <span className="text-3xl font-bold font-mono text-plm-text">
              {finalResult.queuedOffline ? '⏳' : `+${finalResult.xpGained}`}
            </span>
            <span className="text-xs text-plm-text-muted block">
              {finalResult.queuedOffline
                ? 'Akan dihitung saat online'
                : finalResult.xpGained > 0
                ? 'XP Bertambah'
                : 'XP terbaik modul sudah diraih'}
            </span>
          </div>
        </div>

        {finalResult.queuedOffline && (
          <div className="bg-plm-warning/20 border border-plm-warning rounded-xl px-4 py-3 text-xs font-bold text-plm-text">
            💾 Tersimpan di perangkat, akan terkirim saat online. XP dan lencanamu akan otomatis diperbarui begitu koneksi kembali!
          </div>
        )}

        {finalResult.badgeUnlocked && (
          <div className="bg-plm-warning/20 border border-plm-warning rounded-xl px-4 py-3 text-xs font-bold text-plm-text">
            🏅 Lencana baru terbuka: {finalResult.badgeUnlocked.replace(/-/g, ' ')}!
          </div>
        )}

        {/* Saran Remedial Ramah Anak: Ayo Perkuat Lagi (Penguat Konsep Kurasi Statis) */}
        {attemptRemedials.length > 0 && (
          <div className="text-left bg-plm-bg border border-plm-accent/25 rounded-[28px] p-5 space-y-3.5">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold font-display text-plm-text flex items-center gap-2">
                <span>🌱</span> Ayo Perkuat Lagi!
              </h3>
              <p className="text-xs text-plm-text-muted leading-relaxed">
                Tidak apa-apa kalau masih ada yang terlewat—yuk baca ringkasan Penguat Konsep ini sebentar supaya makin paham:
              </p>
            </div>

            <div className="space-y-3">
              {attemptRemedials.map((item) => (
                <div
                  key={item.konsepId}
                  className="bg-plm-surface border border-plm-accent-muted/25 rounded-xl p-4 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base" aria-hidden="true">{item.guide.ikon}</span>
                    <h4 className="text-xs sm:text-sm font-bold text-plm-text">{item.label}</h4>
                  </div>
                  <p className="text-xs text-plm-text-muted leading-relaxed">
                    {item.guide.penjelasanSingkat}
                  </p>
                  <p className="text-xs font-semibold text-[rgb(var(--plm-accent-strong))] bg-plm-accent/10 px-2.5 py-1.5 rounded-lg">
                    💡 {item.guide.tipsIngat}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={item.guide.materiUrl}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[rgb(var(--plm-accent-strong))] bg-plm-accent/10 hover:bg-plm-accent/20 px-3 py-1.5 rounded-lg transition motion-reduce:transition-none min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
                    >
                      <span>📖</span> {item.guide.materiLabel}
                    </a>
                    {item.guide.simulasiUrl && (
                      <a
                        href={item.guide.simulasiUrl}
                        className="inline-flex items-center gap-1 text-xs font-bold text-plm-text bg-plm-warning/20 hover:bg-plm-warning/30 px-3 py-1.5 rounded-lg transition motion-reduce:transition-none min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
                      >
                        <span>🫁</span> {item.guide.simulasiLabel || 'Coba Simulasi Napas'}
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {submitError && <p className="text-xs text-[rgb(var(--plm-error-strong))]">{submitError}</p>}

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          <a href={`/modul/${modulId}`} className="flex-1">
            <button
              type="button"
              className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 px-6 rounded-xl transition motion-reduce:transition-none shadow-md active:scale-[0.98] min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
            >
              Kembali ke Modul
            </button>
          </a>
          <a href="/dashboard" className="flex-1">
            <button
              type="button"
              className="w-full bg-plm-accent/10 hover:bg-plm-accent/20 text-[rgb(var(--plm-accent-strong))] font-semibold py-3.5 px-6 rounded-xl transition motion-reduce:transition-none min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
            >
              Ke Dashboard
            </button>
          </a>
        </div>
      </motion.div>
    );
  }

  // 2. TAMPILAN SOAL KUIS (1 Soal Per Layar)
  const isCorrect = selectedOption === currentQuestion.kunciJawaban;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Judul kuis (utuh, tidak terpotong) + progres soal */}
      <div className="bg-plm-surface p-4 rounded-xl border border-plm-accent-muted/20 shadow-sm space-y-3">
        <h2 className="text-base sm:text-lg font-bold font-display text-plm-text leading-snug break-words">
          {judulKuis}
        </h2>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs font-bold text-plm-text-muted">
            {`Soal ${currentIndex + 1} dari ${totalQuestions}`}
            <span className="font-normal">{` · sudah dijawab ${answersHistory.length} soal`}</span>
          </span>
          {/* Titik penanda tiap soal: terisi = sudah dijawab, cincin = soal ini */}
          <span className="flex items-center gap-1.5" aria-hidden="true">
            {soalList.map((soal, i) => (
              <span
                key={soal.id}
                className={`w-2.5 h-2.5 rounded-full ${
                  i < answersHistory.length
                    ? 'bg-[rgb(var(--plm-accent-strong))]'
                    : i === currentIndex
                    ? 'bg-plm-surface border-2 border-[rgb(var(--plm-accent-strong))]'
                    : 'bg-plm-accent/25'
                }`}
              />
            ))}
          </span>
        </div>
        <div
          className="w-full bg-plm-accent/15 h-2.5 rounded-full overflow-hidden"
          role="progressbar"
          aria-label={`Kemajuan kuis: sudah dijawab ${answersHistory.length} dari ${totalQuestions} soal, sekarang soal ${currentIndex + 1}`}
          aria-valuenow={answersHistory.length}
          aria-valuemin={0}
          aria-valuemax={totalQuestions}
        >
          <div
            className="bg-[rgb(var(--plm-accent-strong))] h-full transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${totalQuestions > 0 ? (answersHistory.length / totalQuestions) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* Tampilan Pertanyaan */}
      <motion.div
        key={currentQuestion.id}
        variants={shouldReduceMotion ? undefined : fadeUp}
        initial={shouldReduceMotion ? false : 'hidden'}
        animate="visible"
        className="bg-plm-surface p-6 sm:p-8 rounded-[28px] shadow-md border border-plm-accent-muted/20 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex-1 space-y-1.5">
            {currentQuestion.sumber === 'guru' && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[rgb(var(--plm-accent-strong))] bg-plm-accent/10 border border-plm-accent/25 px-2.5 py-0.5 rounded-full">
                <span>👩‍🏫</span>
                <span>Soal Tambahan Guru</span>
              </span>
            )}
            <h3 className="text-lg sm:text-xl font-bold font-display text-plm-text leading-snug break-words">
              {currentQuestion.pertanyaan}
            </h3>
          </div>

          <button
            type="button"
            disabled={isTtsUnsupported}
            onClick={handleToggleReadQuestion}
            aria-label={
              isReadingQuestion
                ? 'Hentikan pembacaan soal'
                : `Bacakan soal nomor ${currentIndex + 1} dan pilihan jawabannya`
            }
            title={
              isTtsUnsupported
                ? 'Browser belum mendukung fitur baca suara'
                : isReadingQuestion
                ? 'Hentikan pembacaan'
                : 'Bacakan soal dan pilihan jawaban'
            }
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition motion-reduce:transition-none shrink-0 min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2 ${
              isReadingQuestion
                ? 'bg-plm-error/10 border-plm-error text-[rgb(var(--plm-error-strong))]'
                : 'bg-plm-accent/10 hover:bg-plm-accent/20 border-plm-accent/30 text-[rgb(var(--plm-accent-strong))]'
            }`}
          >
            <span aria-hidden="true">{isReadingQuestion ? '⏹' : '🔊'}</span>
            <span>{isReadingQuestion ? 'Berhenti' : 'Bacakan Soal'}</span>
          </button>
        </div>

        {isReadingQuestion && (
          <p className="text-xs font-semibold text-[rgb(var(--plm-accent-strong))] -mt-3" aria-live="polite">
            🔊 Sedang membacakan soal dan pilihan jawaban...
          </p>
        )}

        {/* 4 Radio Cards Pilihan Jawaban */}
        <div className="space-y-3" role="radiogroup" aria-label="Pilihan jawaban">
          {currentQuestion.pilihan.map((opt) => {
            const isSelected = selectedOption === opt.id;
            let cardStyle =
              'border-plm-accent-muted/30 bg-plm-surface hover:border-plm-accent/50 text-plm-text';

            if (isAnswerSubmitted) {
              if (opt.id === currentQuestion.kunciJawaban) {
                cardStyle = 'border-2 border-plm-success bg-plm-success/10 text-plm-text font-bold';
              } else if (isSelected && !isCorrect) {
                cardStyle = 'border-2 border-plm-error bg-plm-error/10 text-plm-text font-bold';
              } else {
                cardStyle = 'border-plm-accent-muted/20 opacity-50 bg-plm-bg';
              }
            } else if (isSelected) {
              cardStyle = 'border-2 border-plm-accent bg-plm-accent/10 font-bold text-[rgb(var(--plm-accent-strong))]';
            }

            return (
              <motion.button
                key={opt.id}
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
                role="radio"
                aria-checked={isSelected}
                disabled={isAnswerSubmitted}
                onClick={() => handleSelectOption(opt.id)}
                className={`w-full p-4 rounded-xl border text-left flex items-center gap-3 transition motion-reduce:transition-none min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2 ${cardStyle}`}
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                    isSelected
                      ? 'bg-[rgb(var(--plm-accent-strong))] text-white'
                      : 'bg-plm-bg text-plm-text-muted border border-plm-accent-muted/30'
                  }`}
                >
                  {opt.id}
                </span>
                <span className="text-sm font-sans flex-1">{opt.teks}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Instant Feedback Panel */}
        <AnimatePresence>
          {isAnswerSubmitted && (
            <motion.div
              ref={feedbackRef}
              tabIndex={-1}
              aria-live="polite"
              variants={shouldReduceMotion ? undefined : scaleIn}
              initial={shouldReduceMotion ? false : 'hidden'}
              animate="visible"
              className={`p-4 rounded-xl border focus:outline-none ${
                isCorrect
                  ? 'bg-plm-success/15 border-plm-success text-plm-text'
                  : 'bg-plm-error/15 border-plm-error text-plm-text'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <span>{isCorrect ? '✅ Jawaban Benar!' : '❌ Jawaban Kurang Tepat'}</span>
                </div>
                <button
                  type="button"
                  disabled={isTtsUnsupported}
                  onClick={() => handleToggleReadExplanation(isCorrect)}
                  aria-label={isReadingExplanation ? 'Hentikan pembacaan penjelasan' : 'Bacakan penjelasan jawaban'}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold transition motion-reduce:transition-none cursor-pointer disabled:opacity-50 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2 ${
                    isReadingExplanation
                      ? 'bg-plm-surface border-plm-error text-[rgb(var(--plm-error-strong))]'
                      : 'bg-plm-surface/80 hover:bg-plm-surface border-plm-accent-muted/40 text-plm-text'
                  }`}
                >
                  <span aria-hidden="true">{isReadingExplanation ? '⏹' : '🔊'}</span>
                  <span>{isReadingExplanation ? 'Berhenti' : 'Bacakan Penjelasan'}</span>
                </button>
              </div>
              <p className="text-xs font-sans text-plm-text-muted leading-relaxed">
                {currentQuestion.penjelasan}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Button */}
        <div className="pt-4 border-t border-plm-accent-muted/20 flex justify-end">
          {!isAnswerSubmitted ? (
            <button
              type="button"
              disabled={!selectedOption}
              onClick={handleSubmitAnswer}
              className="w-full sm:w-auto bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 px-8 rounded-xl transition motion-reduce:transition-none shadow-md active:scale-[0.98] disabled:opacity-50 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
            >
              Jawab Soal
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleNextQuestion}
              className="w-full sm:w-auto bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 px-8 rounded-xl transition motion-reduce:transition-none shadow-md active:scale-[0.98] min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
            >
              {submitting
                ? 'Menyimpan Hasil...'
                : isLastQuestion
                ? 'Lihat Hasil Kuis'
                : 'Soal Berikutnya'}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
