/**
 * /src/lib/kesehatan-do-dont.ts
 * Data & logika murni aktivitas drag-and-drop "Do & Don't" untuk topik
 * Modul 4 (kesehatan-pernapasan), selaras dengan materi resmi & kuis Modul 4.
 */

export type DoDontBucket = 'do' | 'dont';

export interface DoDontCard {
  id: string;
  teks: string;
  emoji: string;
  kategori: DoDontBucket;
  penjelasan: string;
}

export const DO_DONT_CARDS: readonly DoDontCard[] = [
  {
    id: 'dd-olahraga',
    teks: 'Berolahraga secara teratur',
    emoji: '🏃',
    kategori: 'do',
    penjelasan: 'Olahraga melatih otot pernapasan dan menjaga paru-paru tetap bugar.',
  },
  {
    id: 'dd-rokok',
    teks: 'Menghirup asap rokok',
    emoji: '🚬',
    kategori: 'dont',
    penjelasan: 'Asap rokok mengandung zat kimia beracun yang merusak alveolus paru-paru.',
  },
  {
    id: 'dd-masker',
    teks: 'Memakai masker di daerah berdebu',
    emoji: '😷',
    kategori: 'do',
    penjelasan: 'Masker menyaring debu halus dan polusi sebelum masuk ke saluran napas.',
  },
  {
    id: 'dd-asap-sampah',
    teks: 'Berada dekat asap pembakaran sampah',
    emoji: '🔥',
    kategori: 'dont',
    penjelasan: 'Asap pembakaran sampah mencemari udara dan dapat mengiritasi saluran napas.',
  },
  {
    id: 'dd-gizi-air',
    teks: 'Makan makanan bergizi & cukup minum air putih',
    emoji: '🥗',
    kategori: 'do',
    penjelasan: 'Gizi seimbang dan air putih menjaga daya tahan tubuh dan kelembapan saluran napas.',
  },
  {
    id: 'dd-batuk-terbuka',
    teks: 'Batuk atau bersin tanpa menutup mulut',
    emoji: '🤧',
    kategori: 'dont',
    penjelasan: 'Batuk tanpa menutup mulut menyebarkan percikan kuman ke udara sekitar.',
  },
  {
    id: 'dd-tutup-lengan',
    teks: 'Menutup mulut dengan lengan atau tisu saat batuk',
    emoji: '💪',
    kategori: 'do',
    penjelasan: 'Etika batuk melindungi teman dan keluarga dari penularan kuman pernapasan.',
  },
  {
    id: 'dd-polusi-kendaraan',
    teks: 'Sengaja menghirup asap knalpot kendaraan',
    emoji: '🛵',
    kategori: 'dont',
    penjelasan: 'Asap kendaraan mengandung gas dan partikel polusi yang berbahaya bagi paru-paru.',
  },
] as const;

export type DoDontPlacements = Record<string, DoDontBucket>;

export interface DoDontEvaluation {
  placedCount: number;
  totalCount: number;
  correctCount: number;
  wrongCount: number;
  isComplete: boolean;
  allCorrect: boolean;
  perCardCorrect: Record<string, boolean>;
}

export function placeDoDontCard(
  placements: DoDontPlacements,
  cardId: string,
  bucket: DoDontBucket
): DoDontPlacements {
  return {
    ...placements,
    [cardId]: bucket,
  };
}

export function removeDoDontCardPlacement(
  placements: DoDontPlacements,
  cardId: string
): DoDontPlacements {
  const next = { ...placements };
  delete next[cardId];
  return next;
}

export function evaluateDoDontPlacements(
  cards: readonly DoDontCard[],
  placements: DoDontPlacements
): DoDontEvaluation {
  let placedCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  const perCardCorrect: Record<string, boolean> = {};

  for (const card of cards) {
    const chosen = placements[card.id];
    if (!chosen) continue;
    placedCount += 1;
    const isRight = chosen === card.kategori;
    perCardCorrect[card.id] = isRight;
    if (isRight) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  }

  const totalCount = cards.length;
  const isComplete = placedCount === totalCount && totalCount > 0;
  const allCorrect = isComplete && wrongCount === 0;

  return {
    placedCount,
    totalCount,
    correctCount,
    wrongCount,
    isComplete,
    allCorrect,
    perCardCorrect,
  };
}
