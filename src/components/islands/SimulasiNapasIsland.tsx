import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_BREATH_RATE,
  GUIDED_DEFAULT_TARGET_CYCLES,
  MAX_BREATH_RATE,
  MIN_BREATH_RATE,
  PRESET_KONDISI_LIST,
  advanceGuidedSession,
  calculateBreathTiming,
  clampBreathRate,
  createGuidedSessionState,
  evaluateBreathFrame,
  findMatchingPreset,
  getFaseKeterangan,
  type GuidedSessionState,
  type KedalamanNapas,
  type PresetKondisi,
} from '@/lib/simulasi-napas';
import { speechController, type TtsState } from '@/lib/tts';

function formatDetik(sec: number): string {
  return sec.toFixed(2).replace('.', ',');
}

function formatDetikPendek(sec: number): string {
  return sec.toFixed(1).replace('.', ',');
}

/**
 * Menghitung posisi (x, y) partikel aliran udara di sepanjang jalur Hidung -> Trakea -> Bronkus.
 * t = 0 di hidung, t = 1 masuk jauh ke dalam paru-paru.
 */
function sampleAirflowPoint(t: number, branch: 'kiri' | 'kanan'): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.22) {
    // Hidung (248, 52) -> Faring/atas trakea (280, 88)
    const u = clamped / 0.22;
    return {
      x: 248 + (280 - 248) * u,
      y: 52 + (88 - 52) * u,
    };
  }
  if (clamped < 0.62) {
    // Trakea (280, 88) -> Cabang karina (280, 174)
    const u = (clamped - 0.22) / 0.4;
    return {
      x: 280,
      y: 88 + (174 - 88) * u,
    };
  }
  // Cabang bronkus -> dalam paru kiri (206, 236) atau paru kanan (354, 236)
  const u = (clamped - 0.62) / 0.38;
  const targetX = branch === 'kiri' ? 206 : 354;
  return {
    x: 280 + (targetX - 280) * u,
    y: 174 + (236 - 174) * u,
  };
}

const AIRFLOW_OFFSETS = [0, 0.33, 0.66];
const TTS_SPEECH_ID = 'simulasi-napas-keterangan';

export default function SimulasiNapasIsland() {
  const [ratePerMinute, setRatePerMinute] = useState<number>(DEFAULT_BREATH_RATE);
  const [kedalaman, setKedalaman] = useState<KedalamanNapas>('biasa');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  // Mode Terpandu "Bernapas Bersama"
  const [guided, setGuided] = useState<GuidedSessionState>(() =>
    createGuidedSessionState(GUIDED_DEFAULT_TARGET_CYCLES)
  );

  // TTS Langkah 8
  const [ttsState, setTtsState] = useState<TtsState>(() => speechController.getState());

  // Ref agar loop requestAnimationFrame selalu memakai nilai terbaru tanpa restart berulang
  const rateRef = useRef<number>(ratePerMinute);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const guidedActiveRef = useRef<boolean>(guided.active);
  const lastFrameTimeRef = useRef<number | null>(null);

  rateRef.current = ratePerMinute;
  isPlayingRef.current = isPlaying;
  guidedActiveRef.current = guided.active;

  useEffect(() => {
    const unsubscribe = speechController.subscribe(setTtsState);
    return () => {
      unsubscribe();
      speechController.stopIfActive(TTS_SPEECH_ID);
    };
  }, []);

  // Loop animasi mulus berbasis waktu nyata (requestAnimationFrame)
  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      // Batasi deltaMs maks 120ms agar tab background tidak melompati banyak siklus sekaligus
      const rawDelta = now - lastFrameTimeRef.current;
      const deltaMs = Math.min(120, Math.max(0, rawDelta));
      lastFrameTimeRef.current = now;

      if (guidedActiveRef.current) {
        setGuided((prev) => advanceGuidedSession(prev, deltaMs, rateRef.current));
      } else if (isPlayingRef.current) {
        setElapsedMs((prev) => prev + deltaMs);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      lastFrameTimeRef.current = null;
    };
  }, []);

  const timing = calculateBreathTiming(ratePerMinute);
  const activeElapsedMs = guided.active ? guided.cycleElapsedMs : elapsedMs;
  const frame = evaluateBreathFrame(activeElapsedMs, ratePerMinute, kedalaman);
  const faseInfo = getFaseKeterangan(frame.fase, kedalaman);
  const activePreset = findMatchingPreset(ratePerMinute);

  // Ubah laju secara mulus tanpa lompatan fase visual
  const handleChangeRate = (nextRate: number) => {
    const clamped = clampBreathRate(nextRate);
    const oldTiming = calculateBreathTiming(ratePerMinute);
    const newTiming = calculateBreathTiming(clamped);
    const progress = (elapsedMs % oldTiming.cycleDurationMs) / oldTiming.cycleDurationMs;
    setRatePerMinute(clamped);
    setElapsedMs(progress * newTiming.cycleDurationMs);
  };

  const handleSelectPreset = (preset: PresetKondisi) => {
    handleChangeRate(preset.ratePerMinute);
    setKedalaman(preset.kedalamanDefault);
  };

  const handleStartGuided = () => {
    setIsPlaying(true);
    setGuided({
      ...createGuidedSessionState(GUIDED_DEFAULT_TARGET_CYCLES),
      active: true,
    });
  };

  const handleStopGuided = () => {
    setGuided(createGuidedSessionState(GUIDED_DEFAULT_TARGET_CYCLES));
    setIsPlaying(true);
  };

  const isTtsUnsupported = ttsState.status === 'unsupported';
  const isReadingCaption =
    ttsState.activeId === TTS_SPEECH_ID &&
    (ttsState.status === 'playing' || ttsState.status === 'paused');

  const handleToggleReadCaption = () => {
    if (isReadingCaption) {
      speechController.stop();
    } else {
      speechController.speak(TTS_SPEECH_ID, faseInfo.teksSuara);
    }
  };

  // Parameter geometri SVG berbasis expansion (0..1)
  const lungScaleX = 0.88 + frame.expansion * 0.22;
  const lungScaleY = 0.88 + frame.expansion * 0.2;
  const ribOutward = frame.expansion * 11;
  const ribLift = frame.expansion * 6;
  // Diafragma: relaksasi melengkung ke atas (controlY = 294), kontraksi turun mendatar (controlY = 352)
  const diaphragmControlY = 294 + frame.expansion * 58;
  const diaphragmEdgeY = 348 + frame.expansion * 10;

  const isInspirasi = frame.fase === 'inspirasi';
  const lungFill = isInspirasi
    ? `rgba(244, 114, 132, ${0.78 + frame.expansion * 0.2})`
    : `rgba(229, 128, 142, ${0.65 + frame.expansion * 0.2})`;
  const lungStroke = isInspirasi ? '#be185d' : '#9f4a5a';

  const currentGuidedCycleDisplay = guided.isFinished
    ? guided.targetCycles
    : Math.min(guided.targetCycles, guided.completedCycles + 1);

  return (
    <div className="space-y-6">
      {/* Banner Mode Terpandu "Bernapas Bersama" */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
          guided.active
            ? 'bg-plm-accent/10 border-[rgb(var(--plm-accent-strong))] shadow-md'
            : guided.isFinished
            ? 'bg-plm-success/15 border-plm-success shadow-md'
            : 'bg-plm-surface border-plm-accent-muted/25 shadow-sm'
        }`}
      >
        {!guided.active && !guided.isFinished && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-plm-accent/15 text-2xl flex items-center justify-center shrink-0">
                🧘
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold font-display text-plm-text">
                  Mode Terpandu: Bernapas Bersama
                </h2>
                <p className="text-xs sm:text-sm text-plm-text-muted leading-relaxed mt-0.5">
                  Ikuti ritme animasi selama <strong>{GUIDED_DEFAULT_TARGET_CYCLES} siklus napas</strong>{' '}
                  (~{Math.round(timing.cycleDurationSec * GUIDED_DEFAULT_TARGET_CYCLES)} detik pada{' '}
                  {ratePerMinute} napas/menit), lalu ukur laju napas aslimu dengan stopwatch!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartGuided}
              className="inline-flex items-center justify-center gap-2 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold text-sm px-5 py-3 rounded-xl transition motion-reduce:transition-none shadow-md active:scale-[0.98] min-h-[46px] shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))]"
            >
              <span>▶</span>
              <span>Mulai Bernapas Bersama</span>
            </button>
          </div>
        )}

        {guided.active && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[rgb(var(--plm-accent-strong))] text-white flex flex-col items-center justify-center shadow-md shrink-0">
                  <span className="text-xs font-bold uppercase leading-none opacity-90">Siklus</span>
                  <span className="text-2xl font-mono font-bold leading-tight">
                    {currentGuidedCycleDisplay}/{guided.targetCycles}
                  </span>
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--plm-accent-strong))] block">
                    Mode Bernapas Bersama Sedang Berjalan
                  </span>
                  <p className="text-lg sm:text-2xl font-bold font-display text-plm-text" aria-live="polite">
                    {faseInfo.perintahTerpandu}{' '}
                    <span className="font-mono text-base sm:text-lg text-[rgb(var(--plm-accent-strong))]">
                      ({formatDetikPendek(frame.phaseRemainingSec)} dtk)
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStopGuided}
                className="inline-flex items-center justify-center gap-1.5 bg-plm-surface hover:bg-plm-error/10 text-[rgb(var(--plm-error-strong))] border border-plm-error/40 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition min-h-[44px] shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))]"
              >
                <span>⏹</span>
                <span>Hentikan Sesi</span>
              </button>
            </div>

            {/* Indikator 6 Siklus Ramah Anak */}
            <div className="grid grid-cols-6 gap-2" aria-label="Progres siklus bernapas bersama">
              {Array.from({ length: guided.targetCycles }).map((_, idx) => {
                const isDone = idx < guided.completedCycles;
                const isCurrent = idx === guided.completedCycles;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl py-2 text-center border text-xs font-bold transition ${
                      isDone
                        ? 'bg-plm-success text-white border-plm-success'
                        : isCurrent
                        ? 'bg-plm-warning/25 text-plm-text border-plm-warning animate-pulse'
                        : 'bg-plm-surface text-plm-text-muted border-plm-accent-muted/25'
                    }`}
                  >
                    {isDone ? '✓' : idx + 1}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {guided.isFinished && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-plm-warning/30 text-2xl flex items-center justify-center shrink-0">
                🎉
              </div>
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-plm-success block">
                  Sesi Bernapas Bersama Selesai!
                </span>
                <h2 className="text-lg sm:text-xl font-bold font-display text-plm-text">
                  Hebat! Kamu menyelesaikan {guided.completedCycles} dari {guided.targetCycles} siklus napas!
                </h2>
                <p className="text-xs sm:text-sm text-plm-text-muted">
                  Total durasi latihan: <strong>{Math.max(1, Math.round(guided.totalElapsedMs / 1000))} detik</strong>{' '}
                  pada ritme <strong>{ratePerMinute} napas/menit</strong>. Sekarang, yuk coba ukur laju napas aslimu dengan stopwatch!
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <a
                href="/pengukuran-napas"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold text-sm px-5 py-3.5 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[48px]"
              >
                <span>⏱️</span>
                <span>Ukur Napasmu Sendiri</span>
              </a>
              <button
                type="button"
                onClick={handleStartGuided}
                className="inline-flex items-center justify-center gap-2 bg-plm-surface hover:bg-plm-bg text-plm-text border border-plm-accent-muted/35 font-bold text-sm px-5 py-3.5 rounded-xl transition min-h-[48px] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))]"
              >
                <span>🔄</span>
                <span>Ulangi 6 Siklus</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Layout Utama: Ilustrasi SVG + Panel Kontrol */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Kolom Kiri: Kanvas SVG Animasi Pernapasan + Keterangan Fase */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-plm-surface border border-plm-accent-muted/25 rounded-2xl shadow-md p-4 sm:p-5 space-y-3">
            {/* Bar Status Fase di Atas SVG */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    isInspirasi
                      ? 'bg-sky-100 text-sky-900 border border-sky-300'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  <span>{isInspirasi ? '⬇️' : '⬆️'}</span>
                  <span>{faseInfo.judul}</span>
                </span>
                <span className="text-xs font-mono font-bold text-plm-text-muted">
                  {kedalaman === 'dalam' ? 'Napas Dalam' : 'Napas Biasa'}
                </span>
              </div>

              {!guided.active && (
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-plm-accent-muted/35 bg-plm-bg hover:border-[rgb(var(--plm-accent-strong))] text-xs font-bold text-plm-text transition cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))] min-h-[44px]"
                >
                  <span>{isPlaying ? '⏸' : '▶'}</span>
                  <span>{isPlaying ? 'Jeda Animasi' : 'Lanjut Animasi'}</span>
                </button>
              )}
            </div>

            {/* Ilustrasi SVG Interaktif Organ Pernapasan */}
            <div className="relative bg-plm-bg/70 rounded-2xl border border-plm-accent-muted/20 overflow-hidden">
              <svg
                viewBox="0 0 560 440"
                className="w-full h-auto block select-none"
                role="img"
                aria-label={`Simulasi animasi sistem pernapasan pada fase ${faseInfo.judul}`}
              >
                <defs>
                  <linearGradient id="torsoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e2efe8" />
                    <stop offset="100%" stopColor="#d1e5da" />
                  </linearGradient>
                  <linearGradient id="tracheaGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#cbd5e1" />
                    <stop offset="50%" stopColor="#f8fafc" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                  <linearGradient id="diaphragmGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d97706" />
                    <stop offset="100%" stopColor="#b45309" />
                  </linearGradient>
                </defs>

                {/* Siluet Kepala, Leher, dan Rongga Dada */}
                <path
                  d="M 244 24
                     C 262 12, 314 14, 326 42
                     C 332 58, 324 80, 316 96
                     L 318 122
                     C 386 134, 444 176, 448 258
                     L 452 392
                     L 108 392
                     L 112 258
                     C 116 176, 174 134, 242 122
                     L 244 96
                     C 238 86, 224 76, 226 62
                     C 228 50, 238 44, 244 24 Z"
                  fill="url(#torsoGrad)"
                  stroke="#92c3a5"
                  strokeWidth="2.5"
                />

                {/* Rongga Dada Bagian Dalam */}
                <ellipse
                  cx="280"
                  cy="252"
                  rx={128 + ribOutward}
                  ry={110 + ribLift}
                  fill="#ffffff"
                  fillOpacity="0.65"
                />

                {/* Hidung & Saluran Rongga Hidung */}
                <path
                  d="M 234 56 Q 254 46, 274 58 Q 282 66, 280 86"
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="12"
                  strokeLinecap="round"
                  opacity="0.28"
                />
                <circle cx="242" cy="54" r="7" fill="#38bdf8" stroke="#0369a1" strokeWidth="2" />

                {/* Trakea & Cabang Bronkus */}
                <rect
                  x="269"
                  y="84"
                  width="22"
                  height="90"
                  rx="8"
                  fill="url(#tracheaGrad)"
                  stroke="#64748b"
                  strokeWidth="2"
                />
                {/* Cincin tulang rawan trakea */}
                {[98, 112, 126, 140, 154, 166].map((ringY) => (
                  <line
                    key={ringY}
                    x1="271"
                    y1={ringY}
                    x2="289"
                    y2={ringY}
                    stroke="#94a3b8"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                ))}

                {/* Bronkus Kiri & Kanan */}
                <path
                  d="M 275 170 L 222 210 M 285 170 L 338 210"
                  stroke="#94a3b8"
                  strokeWidth="13"
                  strokeLinecap="round"
                />
                <path
                  d="M 275 170 L 222 210 M 285 170 L 338 210"
                  stroke="#f1f5f9"
                  strokeWidth="7"
                  strokeLinecap="round"
                />

                {/* PARU-PARU KIRI (Mengembang & Mengempis) */}
                <g transform={`translate(204, 240) scale(${lungScaleX}, ${lungScaleY}) translate(-204, -240)`}>
                  <path
                    d="M 254 176
                       C 226 164, 174 184, 154 224
                       C 138 258, 140 304, 166 318
                       C 194 330, 236 316, 254 298
                       C 262 270, 262 210, 254 176 Z"
                    fill={lungFill}
                    stroke={lungStroke}
                    strokeWidth="3"
                  />
                  {/* Cabang bronkiolus halus di dalam paru kiri */}
                  <path
                    d="M 232 210 L 198 232 M 214 222 L 196 262 M 208 242 L 178 264 M 224 246 L 208 286"
                    stroke="#ffffff"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                </g>

                {/* PARU-PARU KANAN (Mengembang & Mengempis) */}
                <g transform={`translate(356, 240) scale(${lungScaleX}, ${lungScaleY}) translate(-356, -240)`}>
                  <path
                    d="M 306 176
                       C 334 164, 386 184, 406 224
                       C 422 258, 420 304, 394 318
                       C 366 330, 324 316, 306 298
                       C 298 270, 298 210, 306 176 Z"
                    fill={lungFill}
                    stroke={lungStroke}
                    strokeWidth="3"
                  />
                  {/* Cabang bronkiolus halus di dalam paru kanan */}
                  <path
                    d="M 328 210 L 362 232 M 346 222 L 364 262 M 352 242 L 382 264 M 336 246 L 352 286"
                    stroke="#ffffff"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                </g>

                {/* TULANG RUSUK (Bergerak keluar & terangkat saat inspirasi) */}
                <g opacity="0.82" fill="none" stroke="#475569" strokeWidth="4.2" strokeLinecap="round">
                  {[192, 224, 256, 288].map((ribY, idx) => {
                    const spread = 96 + idx * 9 + ribOutward;
                    const yShift = ribY - ribLift * (1 - idx * 0.12);
                    return (
                      <g key={ribY}>
                        {/* Rusuk Kiri */}
                        <path
                          d={`M ${260 - idx * 2} ${yShift - 4} Q ${280 - spread} ${yShift + 2}, ${280 - spread + 16} ${yShift + 24}`}
                        />
                        {/* Rusuk Kanan */}
                        <path
                          d={`M ${300 + idx * 2} ${yShift - 4} Q ${280 + spread} ${yShift + 2}, ${280 + spread - 16} ${yShift + 24}`}
                        />
                      </g>
                    );
                  })}
                </g>

                {/* OTOT DIAFRAGMA (Melengkung ke atas saat ekspirasi, turun mendatar saat inspirasi) */}
                <path
                  d={`M 136 ${diaphragmEdgeY} Q 280 ${diaphragmControlY} 424 ${diaphragmEdgeY} L 424 ${diaphragmEdgeY + 18} Q 280 ${diaphragmControlY + 20} 136 ${diaphragmEdgeY + 18} Z`}
                  fill="url(#diaphragmGrad)"
                  stroke="#78350f"
                  strokeWidth="2.5"
                />

                {/* Panah arah gerak diafragma */}
                <g transform={`translate(280, ${diaphragmControlY + 38})`}>
                  <rect x="-54" y="-12" width="108" height="22" rx="11" fill="#ffffff" stroke="#b45309" strokeWidth="1.5" />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#92400e"
                  >
                    {isInspirasi ? '↓ Turun / Mendatar' : '↑ Naik / Melengkung'}
                  </text>
                </g>

                {/* ALIRAN UDARA TERLIHAT (Partikel O2 Masuk / CO2 Keluar) */}
                {AIRFLOW_OFFSETS.map((offset, idx) => {
                  const flowPos = isInspirasi
                    ? (frame.phaseProgress * 1.45 + offset) % 1
                    : 1 - ((frame.phaseProgress * 1.45 + offset) % 1);
                  const ptLeft = sampleAirflowPoint(flowPos, 'kiri');
                  const ptRight = sampleAirflowPoint(flowPos, 'kanan');
                  const particleColor = isInspirasi ? '#0284c7' : '#ea580c';
                  const particleBorder = isInspirasi ? '#e0f2fe' : '#ffedd5';

                  return (
                    <g key={idx}>
                      <circle
                        cx={ptLeft.x}
                        cy={ptLeft.y}
                        r={flowPos > 0.65 ? 5.5 : 4.8}
                        fill={particleColor}
                        stroke={particleBorder}
                        strokeWidth="2"
                      />
                      {flowPos >= 0.62 && (
                        <circle
                          cx={ptRight.x}
                          cy={ptRight.y}
                          r={5.5}
                          fill={particleColor}
                          stroke={particleBorder}
                          strokeWidth="2"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Badge Aliran Udara di Dekat Hidung */}
                <g transform="translate(152, 42)">
                  <rect
                    x="-54"
                    y="-14"
                    width="108"
                    height="26"
                    rx="13"
                    fill={isInspirasi ? '#0284c7' : '#ea580c'}
                  />
                  <text x="0" y="3" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
                    {isInspirasi ? 'O₂ Masuk' : '← CO₂ Keluar'}
                  </text>
                </g>

                {/* LABEL ORGAN UTAMA (Hidung, Trakea, Paru-Paru, Tulang Rusuk, Diafragma) */}
                {/* 1. Hidung */}
                <line x1="250" y1="54" x2="365" y2="54" stroke="#19455E" strokeWidth="1.5" strokeDasharray="3 3" />
                <g transform="translate(425, 54)">
                  <rect x="-56" y="-14" width="112" height="28" rx="10" fill="#ffffff" stroke="#19455E" strokeWidth="1.5" />
                  <text x="0" y="4" textAnchor="middle" fontSize="12" fontWeight="700" fill="#19455E">
                    Hidung
                  </text>
                </g>

                {/* 2. Trakea */}
                <line x1="291" y1="120" x2="365" y2="120" stroke="#19455E" strokeWidth="1.5" strokeDasharray="3 3" />
                <g transform="translate(425, 120)">
                  <rect x="-56" y="-14" width="112" height="28" rx="10" fill="#ffffff" stroke="#19455E" strokeWidth="1.5" />
                  <text x="0" y="4" textAnchor="middle" fontSize="12" fontWeight="700" fill="#19455E">
                    Trakea
                  </text>
                </g>

                {/* 3. Tulang Rusuk */}
                <line x1="158" y1="205" x2="108" y2="178" stroke="#19455E" strokeWidth="1.5" strokeDasharray="3 3" />
                <g transform="translate(64, 174)">
                  <rect x="-56" y="-14" width="112" height="28" rx="10" fill="#ffffff" stroke="#19455E" strokeWidth="1.5" />
                  <text x="0" y="4" textAnchor="middle" fontSize="12" fontWeight="700" fill="#19455E">
                    Tulang Rusuk
                  </text>
                </g>

                {/* 4. Paru-Paru */}
                <line x1="400" y1="252" x2="444" y2="252" stroke="#19455E" strokeWidth="1.5" strokeDasharray="3 3" />
                <g transform="translate(496, 252)">
                  <rect x="-52" y="-14" width="104" height="28" rx="10" fill="#ffffff" stroke="#19455E" strokeWidth="1.5" />
                  <text x="0" y="4" textAnchor="middle" fontSize="12" fontWeight="700" fill="#19455E">
                    Paru-Paru
                  </text>
                </g>

                {/* 5. Diafragma */}
                <line x1="170" y1={diaphragmEdgeY + 8} x2="104" y2="378" stroke="#19455E" strokeWidth="1.5" strokeDasharray="3 3" />
                <g transform="translate(64, 386)">
                  <rect x="-56" y="-14" width="112" height="28" rx="10" fill="#ffffff" stroke="#19455E" strokeWidth="1.5" />
                  <text x="0" y="4" textAnchor="middle" fontSize="12" fontWeight="700" fill="#19455E">
                    Diafragma
                  </text>
                </g>
              </svg>
            </div>
          </div>

          {/* Keterangan Fase Dinamis + Tombol Speaker TTS Langkah 8 */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-2.5 ${
              isInspirasi
                ? 'bg-sky-50/70 border-sky-300'
                : 'bg-amber-50/70 border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xl">{isInspirasi ? '🌬️' : '💨'}</span>
                <h3 className="text-sm sm:text-base font-bold font-display text-plm-text">
                  {faseInfo.judul}
                </h3>
              </div>

              <button
                type="button"
                disabled={isTtsUnsupported}
                onClick={handleToggleReadCaption}
                aria-label={
                  isReadingCaption
                    ? 'Hentikan pembacaan keterangan fase'
                    : 'Bacakan keterangan fase saat ini'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition min-h-[44px] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))] disabled:opacity-50 ${
                  isReadingCaption
                    ? 'bg-plm-surface border-plm-error text-[rgb(var(--plm-error-strong))]'
                    : 'bg-plm-surface hover:bg-plm-accent/10 border-plm-accent/40 text-[rgb(var(--plm-accent-strong))]'
                }`}
              >
                <span aria-hidden="true">{isReadingCaption ? '⏹' : '🔊'}</span>
                <span>{isReadingCaption ? 'Berhenti' : 'Bacakan Keterangan'}</span>
              </button>
            </div>

            <p className="text-xs sm:text-sm text-plm-text leading-relaxed font-sans">
              {faseInfo.keterangan}
            </p>
          </div>
        </div>

        {/* Kolom Kanan: Panel Kontrol Laju, Kedalaman, dan Preset Kondisi */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Preset Kondisi */}
          <div className="bg-plm-surface border border-plm-accent-muted/25 rounded-2xl shadow-sm p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold font-display text-plm-text">
                1. Pilih Kondisi Aktivitas
              </h3>
              <p className="text-xs text-plm-text-muted mt-0.5">
                Bandingkan bagaimana kecepatan napas berubah di setiap kondisi.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {PRESET_KONDISI_LIST.map((preset) => {
                const isSelected = activePreset?.id === preset.id;
                const presetTiming = calculateBreathTiming(preset.ratePerMinute);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-3.5 rounded-xl border transition flex items-start gap-3 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))] ${
                      isSelected
                        ? 'bg-plm-accent/10 border-2 border-[rgb(var(--plm-accent-strong))] shadow-sm'
                        : 'bg-plm-bg/60 border-plm-accent-muted/25 hover:border-plm-accent/50'
                    }`}
                  >
                    <span className="text-2xl shrink-0 mt-0.5">{preset.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold font-display text-plm-text">
                          {preset.label}
                        </span>
                        <span className="text-xs font-mono font-bold text-[rgb(var(--plm-accent-strong))] bg-plm-surface px-2 py-0.5 rounded-lg border border-plm-accent-muted/25">
                          {preset.ratePerMinute} /mnt • {formatDetik(presetTiming.cycleDurationSec)} dtk
                        </span>
                      </div>
                      <p className="text-xs text-plm-text-muted mt-1 leading-snug">
                        {preset.deskripsiSingkat}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Slider Laju Napas & Hubungan Durasi Siklus */}
          <div className="bg-plm-surface border border-plm-accent-muted/25 rounded-2xl shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="slider-laju-napas" className="text-sm font-bold font-display text-plm-text">
                2. Atur Laju Napas
              </label>
              <span className="text-lg font-mono font-bold text-[rgb(var(--plm-accent-strong))]">
                {ratePerMinute} <span className="text-xs font-sans font-semibold">napas/menit</span>
              </span>
            </div>

            <div className="space-y-1.5">
              <input
                id="slider-laju-napas"
                type="range"
                min={MIN_BREATH_RATE}
                max={MAX_BREATH_RATE}
                step={1}
                value={ratePerMinute}
                onChange={(e) => handleChangeRate(Number(e.target.value))}
                className="w-full accent-plm-accent h-2.5 bg-plm-accent/20 rounded-lg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))]"
              />
              <div className="flex justify-between text-xs font-mono text-plm-text-muted">
                <span>{MIN_BREATH_RATE} /mnt (Sangat Pelan)</span>
                <span>{MAX_BREATH_RATE} /mnt (Sangat Cepat)</span>
              </div>
            </div>

            {/* Kotak Hubungan Matematika 60 / Laju = Durasi 1 Siklus */}
            <div className="bg-plm-bg rounded-xl border border-plm-accent-muted/25 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-plm-text-muted">Durasi 1 Siklus (60 ÷ {ratePerMinute})</span>
                <span className="font-mono font-bold text-base text-plm-text">
                  {formatDetik(timing.cycleDurationSec)} detik
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-plm-accent-muted/20 text-xs">
                <div className="bg-plm-surface rounded-lg px-2.5 py-2 border border-plm-accent-muted/20">
                  <span className="text-xs font-bold uppercase text-sky-700 block">Inspirasi (40%)</span>
                  <span className="font-mono font-bold text-plm-text">
                    {formatDetik(timing.inspirasiDurationSec)} dtk
                  </span>
                </div>
                <div className="bg-plm-surface rounded-lg px-2.5 py-2 border border-plm-accent-muted/20">
                  <span className="text-xs font-bold uppercase text-amber-700 block">Ekspirasi (60%)</span>
                  <span className="font-mono font-bold text-plm-text">
                    {formatDetik(timing.ekspirasiDurationSec)} dtk
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Toggle Kedalaman Napas */}
          <div className="bg-plm-surface border border-plm-accent-muted/25 rounded-2xl shadow-sm p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold font-display text-plm-text">
                3. Kedalaman Napas
              </h3>
              <p className="text-xs text-plm-text-muted mt-0.5">
                Amati perbedaan besarnya pengembangan paru-paru dan turunnya diafragma.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Pilih kedalaman napas">
              <button
                type="button"
                aria-pressed={kedalaman === 'biasa'}
                onClick={() => setKedalaman('biasa')}
                className={`p-3 rounded-xl border text-center transition min-h-[48px] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))] ${
                  kedalaman === 'biasa'
                    ? 'bg-[rgb(var(--plm-accent-strong))] text-white border-[rgb(var(--plm-accent-strong))] font-bold shadow-sm'
                    : 'bg-plm-bg text-plm-text border-plm-accent-muted/30 hover:border-[rgb(var(--plm-accent-strong))]'
                }`}
              >
                <span className="block text-sm font-display">Napas Biasa</span>
                <span className={`block text-xs mt-0.5 ${kedalaman === 'biasa' ? 'text-white/85' : 'text-plm-text-muted'}`}>
                  Pengembangan sedang
                </span>
              </button>

              <button
                type="button"
                aria-pressed={kedalaman === 'dalam'}
                onClick={() => setKedalaman('dalam')}
                className={`p-3 rounded-xl border text-center transition min-h-[48px] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))] ${
                  kedalaman === 'dalam'
                    ? 'bg-[rgb(var(--plm-accent-strong))] text-white border-[rgb(var(--plm-accent-strong))] font-bold shadow-sm'
                    : 'bg-plm-bg text-plm-text border-plm-accent-muted/30 hover:border-[rgb(var(--plm-accent-strong))]'
                }`}
              >
                <span className="block text-sm font-display">Napas Dalam</span>
                <span className={`block text-xs mt-0.5 ${kedalaman === 'dalam' ? 'text-white/85' : 'text-plm-text-muted'}`}>
                  Pengembangan maksimal
                </span>
              </button>
            </div>
          </div>

          {/* Tautan Cepat ke Pengukuran Napas */}
          <div className="bg-plm-accent/10 border border-plm-accent/25 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-plm-text">Ingin tahu laju napasmu sendiri?</p>
              <p className="text-xs text-plm-text-muted">
                Gunakan stopwatch di halaman Pengukuran Napas.
              </p>
            </div>
            <a
              href="/pengukuran-napas"
              className="inline-flex items-center justify-center bg-plm-surface hover:bg-[rgb(var(--plm-accent-strong))] hover:text-white text-[rgb(var(--plm-accent-strong))] border border-plm-accent/40 font-bold text-xs px-3.5 py-2.5 rounded-xl transition shrink-0 min-h-[44px]"
            >
              Ukur Napasmu
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
