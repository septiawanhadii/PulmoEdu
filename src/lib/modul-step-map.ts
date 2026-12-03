/**
 * /src/lib/modul-step-map.ts
 * Menghitung status peta langkah modul (module step map) secara deterministik
 * dari daftar topik terurut dan array `completedTopics` asli milik siswa
 * (dari Firestore/sesi). Tidak mengubah aturan progres maupun sertifikat.
 */

export type ModuleStepStatus = 'selesai' | 'saat_ini' | 'terkunci_berikutnya';

export interface ModuleStepTopicInput {
  topicId: string;
  title: string;
  order: number;
  description?: string;
  estimatedMinutes?: number;
}

export interface ModuleStepItem {
  topicId: string;
  title: string;
  order: number;
  stepNumber: number;
  description: string;
  estimatedMinutes: number;
  status: ModuleStepStatus;
  canOpen: boolean;
}

export interface ModuleStepMapResult {
  steps: ModuleStepItem[];
  completedCount: number;
  totalCount: number;
  allTopicsDone: boolean;
  currentTopicId: string | null;
}

/**
 * Aturan penentuan status langkah:
 * - Topik yang sudah ada di `completedTopics` selalu berstatus `selesai` dan dapat dibuka kembali.
 * - Topik pertama (berdasarkan `order`) yang belum selesai berstatus `saat_ini` dan dapat dibuka.
 * - Topik berikutnya yang belum selesai setelah langkah `saat_ini` berstatus `terkunci_berikutnya`.
 */
export function buildModuleStepMap(
  topics: readonly ModuleStepTopicInput[],
  completedTopics: readonly string[]
): ModuleStepMapResult {
  const sorted = [...topics].sort((a, b) => a.order - b.order);
  const completedSet = new Set(completedTopics);

  const firstIncompleteIndex = sorted.findIndex(
    (topic) => !completedSet.has(topic.topicId)
  );

  const steps: ModuleStepItem[] = sorted.map((topic, index) => {
    const isDone = completedSet.has(topic.topicId);
    let status: ModuleStepStatus;
    if (isDone) {
      status = 'selesai';
    } else if (index === firstIncompleteIndex) {
      status = 'saat_ini';
    } else {
      status = 'terkunci_berikutnya';
    }

    return {
      topicId: topic.topicId,
      title: topic.title,
      order: topic.order,
      stepNumber: index + 1,
      description: topic.description ?? '',
      estimatedMinutes: topic.estimatedMinutes ?? 5,
      status,
      canOpen: status !== 'terkunci_berikutnya',
    };
  });

  const completedCount = steps.filter((s) => s.status === 'selesai').length;
  const totalCount = steps.length;
  const allTopicsDone = totalCount > 0 && completedCount === totalCount;
  const currentTopicId =
    firstIncompleteIndex >= 0 ? sorted[firstIncompleteIndex].topicId : null;

  return {
    steps,
    completedCount,
    totalCount,
    allTopicsDone,
    currentTopicId,
  };
}
