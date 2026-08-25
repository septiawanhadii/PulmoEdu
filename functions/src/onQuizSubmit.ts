/**
 * /functions/src/onQuizSubmit.ts
 * Firebase Cloud Function (HTTPS Callable)
 * 
 * Menghitung skor kuis, meng-update XP total siswa di Firestore,
 * dan mengevaluasi pemenuhan lencana baru secara aman di server.
 */

export interface QuizSubmitRequest {
  siswaId: string;
  modulId: string;
  jawaban: Array<{ soalId: string; jawabanDipilih: string; benar: boolean }>;
  durasiDetik: number;
}

export interface QuizSubmitResponse {
  skor: number;          // 0 - 100
  totalBenar: number;
  totalSoal: number;
  xpGained: number;
  badgeUnlocked?: string;
}

/**
 * Logika murni perhitungan skor kuis & kalkulasi XP
 */
export function processQuizResult(req: QuizSubmitRequest): QuizSubmitResponse {
  const totalSoal = req.jawaban.length || 5;
  const totalBenar = req.jawaban.filter((j) => j.benar).length;
  const skor = Math.round((totalBenar / totalSoal) * 100);
  
  // +20 XP per jawaban benar + bonus 20 XP jika skor 100
  const xpGained = totalBenar * 20 + (skor === 100 ? 20 : 0);

  let badgeUnlocked: string | undefined;
  if (skor === 100 && req.modulId === '1') {
    badgeUnlocked = 'ahli-alveolus';
  }

  return {
    skor,
    totalBenar,
    totalSoal,
    xpGained,
    badgeUnlocked,
  };
}
