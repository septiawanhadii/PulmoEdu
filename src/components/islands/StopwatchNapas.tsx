import { useEffect, useRef, useState } from 'react';

export type DurasiPreset = 15 | 30 | 60;
type StopwatchStatus = 'idle' | 'running' | 'paused' | 'finished';

const DURASI_PRESETS: DurasiPreset[] = [15, 30, 60];

export interface StopwatchResult {
  jumlahNapas: number;
  detikBerjalan: number;
  lajuPerMenit: number | null;
  alasanSelesai: 'waktu-habis' | 'dihentikan';
}

/**
 * Menghitung laju napas per menit: (jumlahNapas / detikBerjalan) * 60, dibulatkan.
 */
export function hitungLajuNapasPerMenit(
  jumlahNapas: number,
  detikBerjalan: number
): number | null {
  if (jumlahNapas <= 0 || detikBerjalan <= 0) return null;
  return Math.round((jumlahNapas / detikBerjalan) * 60);
}

interface StopwatchNapasProps {
  onFinish: (result: StopwatchResult) => void;
  onConfirmRate: (rate: number) => void;
  onResetStopwatch?: () => void;
}

export default function StopwatchNapas({
  onFinish,
  onConfirmRate,
  onResetStopwatch,
}: StopwatchNapasProps) {
  const [presetDetik, setPresetDetik] = useState<DurasiPreset>(60);
  const [status, setStatus] = useState<StopwatchStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [jumlahNapas, setJumlahNapas] = useState<number>(0);
  const [lastResult, setLastResult] = useState<StopwatchResult | null>(null);
  const [tapPulse, setTapPulse] = useState<boolean>(false);

  const accumulatedMsRef = useRef<number>(0);
  const startedAtRef = useRef<number | null>(null);
  const jumlahNapasRef = useRef<number>(0);
  const presetDetikRef = useRef<DurasiPreset>(60);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const stopAndFinalize = (finalMs: number, alasan: 'waktu-habis' | 'dihentikan') => {
    startedAtRef.current = null;
    accumulatedMsRef.current = finalMs;
    setElapsedMs(finalMs);
    setStatus('finished');

    const detikBerjalan = Number((finalMs / 1000).toFixed(1));
    const currentTaps = jumlahNapasRef.current;
    const lajuPerMenit = hitungLajuNapasPerMenit(currentTaps, finalMs / 1000);

    const result: StopwatchResult = {
      jumlahNapas: currentTaps,
      detikBerjalan,
      lajuPerMenit,
      alasanSelesai: alasan,
    };
    setLastResult(result);
    onFinishRef.current(result);
  };

  useEffect(() => {
    if (status !== 'running') return;

    const timerId = window.setInterval(() => {
      if (startedAtRef.current === null) return;
      const totalMs = accumulatedMsRef.current + (Date.now() - startedAtRef.current);
      const targetMs = presetDetikRef.current * 1000;

      if (totalMs >= targetMs) {
        window.clearInterval(timerId);
        stopAndFinalize(targetMs, 'waktu-habis');
      } else {
        setElapsedMs(totalMs);
      }
    }, 50);

    return () => window.clearInterval(timerId);
  }, [status]);

  const handleSelectPreset = (detik: DurasiPreset) => {
    if (status === 'running') return;
    presetDetikRef.current = detik;
    setPresetDetik(detik);
    accumulatedMsRef.current = 0;
    startedAtRef.current = null;
    jumlahNapasRef.current = 0;
    setElapsedMs(0);
    setJumlahNapas(0);
    setLastResult(null);
    setStatus('idle');
    onResetStopwatch?.();
  };

  const handleMulai = () => {
    if (status === 'running') return;
    if (status === 'finished') {
      accumulatedMsRef.current = 0;
      jumlahNapasRef.current = 0;
      setElapsedMs(0);
      setJumlahNapas(0);
      setLastResult(null);
    }
    startedAtRef.current = Date.now();
    setStatus('running');
  };

  const handleJeda = () => {
    if (status !== 'running' || startedAtRef.current === null) return;
    const totalMs = Math.min(
      presetDetikRef.current * 1000,
      accumulatedMsRef.current + (Date.now() - startedAtRef.current)
    );
    accumulatedMsRef.current = totalMs;
    startedAtRef.current = null;
    setElapsedMs(totalMs);
    setStatus('paused');
  };

  const handleLanjut = () => {
    if (status !== 'paused') return;
    startedAtRef.current = Date.now();
    setStatus('running');
  };

  const handleHentikan = () => {
    if (status !== 'running' && status !== 'paused') return;
    const totalMs =
      status === 'running' && startedAtRef.current !== null
        ? Math.min(
            presetDetikRef.current * 1000,
            accumulatedMsRef.current + (Date.now() - startedAtRef.current)
          )
        : accumulatedMsRef.current;

    stopAndFinalize(totalMs, 'dihentikan');
  };

  const handleReset = () => {
    accumulatedMsRef.current = 0;
    startedAtRef.current = null;
    jumlahNapasRef.current = 0;
    setElapsedMs(0);
    setJumlahNapas(0);
    setLastResult(null);
    setStatus('idle');
    onResetStopwatch?.();
  };

  const handleTapNapas = () => {
    if (status === 'paused' || status === 'finished') return;

    if (status === 'idle') {
      startedAtRef.current = Date.now();
      setStatus('running');
    }

    const next = jumlahNapasRef.current + 1;
    jumlahNapasRef.current = next;
    setJumlahNapas(next);
    setTapPulse(true);
    window.setTimeout(() => setTapPulse(false), 140);
  };

  const detikTampil = (elapsedMs / 1000).toFixed(1);
  const progressPersen = Math.min(100, (elapsedMs / (presetDetik * 1000)) * 100);
  const isFinished = status === 'finished';
  const isRunning = status === 'running';
  const isPaused = status === 'paused';

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
        isFinished
          ? 'border-2 border-plm-success bg-plm-success/5'
          : 'border-plm-accent-muted/25 bg-plm-bg'
      }`}
    >
      {/* Header & Status Badge */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-bold font-display text-plm-text flex items-center gap-1.5">
            <span>⏱️</span> Stopwatch &amp; Ketuk Napas
          </h3>
          <p className="text-xs text-plm-text-muted">
            Bantu hitung napas otomatis, lalu gunakan hasilnya untuk mengisi input manual.
          </p>
        </div>

        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
            isFinished
              ? 'bg-plm-success text-white'
              : isRunning
              ? 'bg-[rgb(var(--plm-accent-strong))] text-white'
              : isPaused
              ? 'bg-plm-warning/25 text-plm-text'
              : 'bg-plm-surface text-plm-text-muted border border-plm-accent-muted/30'
          }`}
        >
          {isFinished
            ? '✓ Selesai'
            : isRunning
            ? '● Berjalan'
            : isPaused
            ? '⏸ Dijeda'
            : 'Siap'}
        </span>
      </div>

      {/* Pilihan Durasi Preset */}
      <div className="space-y-1.5">
        <span className="text-xs font-bold uppercase text-plm-text-muted tracking-wide block">
          Pilih Durasi
        </span>
        <div className="grid grid-cols-3 gap-2">
          {DURASI_PRESETS.map((detik) => {
            const aktif = presetDetik === detik;
            return (
              <button
                key={detik}
                type="button"
                disabled={isRunning}
                aria-pressed={aktif}
                onClick={() => handleSelectPreset(detik)}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition min-h-[44px] border disabled:opacity-60 disabled:cursor-not-allowed ${
                  aktif
                    ? 'bg-[rgb(var(--plm-accent-strong))] text-white border-[rgb(var(--plm-accent-strong))] shadow-sm'
                    : 'bg-plm-surface text-plm-text border-plm-accent-muted/30 hover:border-[rgb(var(--plm-accent-strong))]'
                }`}
              >
                {detik} detik
              </button>
            );
          })}
        </div>
      </div>

      {/* Tampilan Timer & Jumlah Napas Berdampingan */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-xl p-3.5 text-center space-y-1">
          <span className="text-xs font-bold uppercase text-plm-text-muted block">
            Waktu Berjalan
          </span>
          <div
            data-testid="stopwatch-timer"
            className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[rgb(var(--plm-accent-strong))] leading-none"
          >
            {detikTampil}
            <span className="text-sm font-sans font-semibold text-plm-text-muted ml-1">dtk</span>
          </div>
          <span className="text-xs text-plm-text-muted block">
            Target: {presetDetik} detik
          </span>
          <div className="w-full h-1.5 bg-plm-accent/15 rounded-full overflow-hidden mt-1">
            <div
              className={`h-full transition-all duration-100 ${
                isFinished ? 'bg-plm-success' : 'bg-[rgb(var(--plm-accent-strong))]'
              }`}
              style={{ width: `${progressPersen}%` }}
            />
          </div>
        </div>

        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-xl p-3.5 text-center flex flex-col justify-center space-y-1">
          <span className="text-xs font-bold uppercase text-plm-text-muted block">
            Jumlah Napas
          </span>
          <div
            data-testid="stopwatch-breath-count"
            className={`text-3xl sm:text-4xl font-bold font-mono tabular-nums text-plm-text leading-none transition-transform duration-100 ${
              tapPulse ? 'scale-110 text-[rgb(var(--plm-accent-strong))]' : 'scale-100'
            }`}
          >
            {jumlahNapas}
          </div>
          <span className="text-xs text-plm-text-muted block">kali ketukan napas</span>
        </div>
      </div>

      {/* Tombol Ketuk Besar (+1 Napas) */}
      <button
        type="button"
        onClick={handleTapNapas}
        disabled={isPaused || isFinished}
        className={`w-full min-h-[84px] rounded-2xl p-4 font-display transition motion-reduce:transition-none shadow-md flex flex-col items-center justify-center gap-1 select-none active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
          isRunning
            ? 'bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white ring-4 ring-plm-accent/20'
            : 'bg-plm-surface hover:border-[rgb(var(--plm-accent-strong))] text-plm-text border-2 border-dashed border-plm-accent/50'
        }`}
      >
        <span className="text-lg sm:text-xl font-bold flex items-center gap-2">
          <span>🫁</span> Ketuk Setiap 1 Napas (+1)
        </span>
        <span
          className={`text-xs font-sans ${
            isRunning ? 'text-white/85' : 'text-plm-text-muted'
          }`}
        >
          {isRunning
            ? 'Ketuk tombol ini setiap kali kamu menarik napas'
            : isPaused
            ? 'Lanjutkan stopwatch untuk menambah ketukan napas'
            : isFinished
            ? 'Pengukuran selesai — tekan Reset untuk mengulang'
            : 'Ketuk langsung untuk memulai stopwatch & menghitung napas ke-1'}
        </span>
      </button>

      {/* Kontrol Stopwatch: Mulai / Jeda / Lanjut / Selesai / Reset */}
      <div className="flex flex-wrap gap-2">
        {status === 'idle' && (
          <button
            type="button"
            onClick={handleMulai}
            className="flex-1 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition motion-reduce:transition-none shadow-sm min-h-[44px]"
          >
            ▶ Mulai
          </button>
        )}

        {isRunning && (
          <>
            <button
              type="button"
              onClick={handleJeda}
              className="flex-1 bg-plm-warning/25 hover:bg-plm-warning/35 text-plm-text font-semibold py-2.5 px-4 rounded-xl text-sm transition min-h-[44px]"
            >
              ⏸ Jeda
            </button>
            <button
              type="button"
              onClick={handleHentikan}
              className="flex-1 bg-plm-success hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition motion-reduce:transition-none shadow-sm min-h-[44px]"
            >
              ⏹ Selesai
            </button>
          </>
        )}

        {isPaused && (
          <>
            <button
              type="button"
              onClick={handleLanjut}
              className="flex-1 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition motion-reduce:transition-none shadow-sm min-h-[44px]"
            >
              ▶ Lanjut
            </button>
            <button
              type="button"
              onClick={handleHentikan}
              className="flex-1 bg-plm-success hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-sm transition motion-reduce:transition-none shadow-sm min-h-[44px]"
            >
              ⏹ Selesai
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleReset}
          disabled={status === 'idle' && elapsedMs === 0 && jumlahNapas === 0}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-plm-surface border border-plm-accent-muted/30 text-plm-text-muted hover:text-plm-text transition min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          ↺ Reset
        </button>
      </div>

      {/* Status Selesai & Tawaran Konfirmasi Nilai */}
      {isFinished && lastResult && (
        <div
          role="status"
          className="bg-plm-success/15 border border-plm-success rounded-xl p-4 space-y-2.5 text-left"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-plm-text">
              {lastResult.alasanSelesai === 'waktu-habis'
                ? '⏱️ Waktu Habis — Pengukuran Selesai!'
                : '✅ Pengukuran Dihentikan — Selesai!'}
            </span>
            <span className="text-xs font-mono text-plm-text-muted">
              {lastResult.jumlahNapas} napas / {lastResult.detikBerjalan.toFixed(1)} dtk
            </span>
          </div>

          {lastResult.lajuPerMenit !== null ? (
            <>
              <p className="text-sm text-plm-text">
                Perkiraan laju napasmu:{' '}
                <strong className="font-mono text-base text-[rgb(var(--plm-accent-strong))]">
                  {lastResult.lajuPerMenit} kali/menit
                </strong>
              </p>
              <p className="text-xs text-plm-text-muted leading-relaxed">
                Nilai ini sudah diisikan otomatis ke kolom <strong>Jumlah Napas / Menit</strong> di
                bawah. Konfirmasi untuk langsung melihat piktogram &amp; menyimpan, atau ubah angkanya
                terlebih dahulu.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onConfirmRate(lastResult.lajuPerMenit!)}
                  className="flex-1 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition motion-reduce:transition-none shadow-sm min-h-[44px]"
                >
                  ✅ Pakai {lastResult.lajuPerMenit} kali/menit &amp; Lihat Piktogram
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-plm-surface border border-plm-accent-muted/30 text-plm-text-muted hover:text-plm-text transition min-h-[44px]"
                >
                  Ukur Ulang
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-plm-text-muted leading-relaxed">
              Belum ada ketukan napas yang tercatat selama timer berjalan. Tekan <strong>Reset</strong>{' '}
              untuk mencoba lagi, atau masukkan angka napas langsung pada input manual di bawah.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
