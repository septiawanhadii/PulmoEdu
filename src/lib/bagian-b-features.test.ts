import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildFlashcardsFromMateriEntries,
  type MateriEntryInput,
} from '@/lib/materi-flashcards';
import { buildModuleStepMap } from '@/lib/modul-step-map';
import {
  DO_DONT_CARDS,
  evaluateDoDontPlacements,
  placeDoDontCard,
  removeDoDontCardPlacement,
  type DoDontPlacements,
} from '@/lib/kesehatan-do-dont';

function loadMateriEntriesFromDisk(modulIdFilter?: string): MateriEntryInput[] {
  const dir = path.resolve(process.cwd(), 'src/content/materi');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  const entries: MateriEntryInput[] = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf-8');
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) continue;
    const frontmatter = match[1];
    const body = match[2];

    const getStr = (key: string) => {
      const m = frontmatter.match(new RegExp(`^${key}:\\s*"([^"]+)"`, 'm'));
      return m ? m[1] : '';
    };
    const getNum = (key: string) => {
      const m = frontmatter.match(new RegExp(`^${key}:\\s*(\\d+)`, 'm'));
      return m ? Number(m[1]) : 0;
    };

    const modulId = getStr('modulId');
    if (modulIdFilter && modulId !== modulIdFilter) continue;

    entries.push({
      modulId,
      topicId: getStr('topicId'),
      title: getStr('title'),
      description: getStr('description'),
      order: getNum('order'),
      body,
    });
  }

  return entries.sort((a, b) => a.order - b.order);
}

test('Flashcard: mengekstrak kartu dari seluruh berkas materi nyata untuk setiap modul (1 s/d 5)', () => {
  const m1 = buildFlashcardsFromMateriEntries(loadMateriEntriesFromDisk('1'));
  assert.equal(m1.length, 5);
  assert.equal(m1[0].front, 'Hidung');
  assert.ok(m1.some((c) => c.front.includes('Paru-Paru & Alveolus')));

  const m2 = buildFlashcardsFromMateriEntries(
    loadMateriEntriesFromDisk('2'),
    'kapasitas-paru'
  );
  assert.ok(m2.length >= 3);
  assert.equal(m2[0].topicId, 'kapasitas-paru');
  assert.ok(m2.some((c) => c.front.includes('Inspirasi')));
  assert.ok(m2.some((c) => c.front.includes('Ekspirasi')));

  const m3 = buildFlashcardsFromMateriEntries(loadMateriEntriesFromDisk('3'));
  assert.ok(m3.length >= 3);
  assert.ok(m3.some((c) => c.front === 'Saat Istirahat'));
  assert.ok(m3.some((c) => c.topicId === 'piktogram-napas'));

  const m4 = buildFlashcardsFromMateriEntries(loadMateriEntriesFromDisk('4'));
  assert.ok(m4.length >= 2);
  assert.ok(m4.some((c) => c.front === 'Kebiasaan Baik'));

  const m5 = buildFlashcardsFromMateriEntries(
    loadMateriEntriesFromDisk('5'),
    'proyek-stem-paru'
  );
  assert.ok(m5.length >= 9);
  assert.equal(m5[0].topicId, 'proyek-stem-paru');
  assert.ok(m5.some((c) => c.front === 'Botol Plastik'));
  assert.ok(m5.some((c) => c.front === 'Balon di Dalam Botol'));
});

test('Peta Langkah Modul: status selesai, saat_ini, dan terkunci_berikutnya mengikuti completedTopics asli', () => {
  const modul5Topics = loadMateriEntriesFromDisk('5').map((m) => ({
    topicId: m.topicId,
    title: m.title,
    order: m.order,
    description: m.description,
  }));

  // 1. Belum ada topik selesai -> order 1 (proyek-stem-paru) saat_ini, order 2 terkunci_berikutnya
  const initial = buildModuleStepMap(modul5Topics, []);
  assert.equal(initial.totalCount, 2);
  assert.equal(initial.completedCount, 0);
  assert.equal(initial.allTopicsDone, false);
  assert.equal(initial.steps[0].topicId, 'proyek-stem-paru');
  assert.equal(initial.steps[0].status, 'saat_ini');
  assert.equal(initial.steps[0].canOpen, true);
  assert.equal(initial.steps[1].topicId, 'proyek-model-paru-paru');
  assert.equal(initial.steps[1].status, 'terkunci_berikutnya');
  assert.equal(initial.steps[1].canOpen, false);

  // 2. Topik 1 sudah ada di completedTopics -> topik 1 selesai (bisa dibuka kembali), topik 2 saat_ini
  const afterStep1 = buildModuleStepMap(modul5Topics, ['proyek-stem-paru']);
  assert.equal(afterStep1.completedCount, 1);
  assert.equal(afterStep1.allTopicsDone, false);
  assert.equal(afterStep1.steps[0].status, 'selesai');
  assert.equal(afterStep1.steps[0].canOpen, true);
  assert.equal(afterStep1.steps[1].status, 'saat_ini');
  assert.equal(afterStep1.steps[1].canOpen, true);

  // 3. Semua selesai -> semua dapat dibuka kembali dan allTopicsDone = true
  const allDone = buildModuleStepMap(modul5Topics, [
    'proyek-stem-paru',
    'proyek-model-paru-paru',
  ]);
  assert.equal(allDone.completedCount, 2);
  assert.equal(allDone.allTopicsDone, true);
  assert.equal(allDone.currentTopicId, null);
  assert.ok(allDone.steps.every((s) => s.status === 'selesai' && s.canOpen));

  // 4. Kasus 3 langkah: langkah #1 dan #3 sudah selesai sebelumnya, langkah #2 belum -> #1 & #3 tetap terbuka (selesai), #2 saat_ini
  const threeTopics = [
    { topicId: 't1', title: 'Topik 1', order: 1 },
    { topicId: 't2', title: 'Topik 2', order: 2 },
    { topicId: 't3', title: 'Topik 3', order: 3 },
  ];
  const outOfOrder = buildModuleStepMap(threeTopics, ['t1', 't3']);
  assert.equal(outOfOrder.steps[0].status, 'selesai');
  assert.equal(outOfOrder.steps[1].status, 'saat_ini');
  assert.equal(outOfOrder.steps[2].status, 'selesai');
  assert.equal(outOfOrder.steps[2].canOpen, true);
});

test('Aktivitas Do & Don’t Kesehatan Pernapasan: menilai penempatan benar/salah, penghapusan, dan skor lengkap', () => {
  assert.equal(DO_DONT_CARDS.length, 8);
  assert.equal(DO_DONT_CARDS.filter((c) => c.kategori === 'do').length, 4);
  assert.equal(DO_DONT_CARDS.filter((c) => c.kategori === 'dont').length, 4);

  let placements: DoDontPlacements = {};
  for (const card of DO_DONT_CARDS) {
    // Sengaja salahkan satu kartu
    const chosen =
      card.id === 'dd-rokok' ? 'do' : card.kategori;
    placements = placeDoDontCard(placements, card.id, chosen);
  }

  const partialWrong = evaluateDoDontPlacements(DO_DONT_CARDS, placements);
  assert.equal(partialWrong.placedCount, 8);
  assert.equal(partialWrong.correctCount, 7);
  assert.equal(partialWrong.wrongCount, 1);
  assert.equal(partialWrong.isComplete, true);
  assert.equal(partialWrong.allCorrect, false);
  assert.equal(partialWrong.perCardCorrect['dd-rokok'], false);

  // Hapus lalu pindahkan ke kolom yang benar ('dont')
  placements = removeDoDontCardPlacement(placements, 'dd-rokok');
  assert.equal(evaluateDoDontPlacements(DO_DONT_CARDS, placements).placedCount, 7);

  placements = placeDoDontCard(placements, 'dd-rokok', 'dont');
  const finalEval = evaluateDoDontPlacements(DO_DONT_CARDS, placements);
  assert.equal(finalEval.correctCount, 8);
  assert.equal(finalEval.wrongCount, 0);
  assert.equal(finalEval.allCorrect, true);
});
