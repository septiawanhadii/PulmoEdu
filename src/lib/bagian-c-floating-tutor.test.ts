import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

test('LayoutSiswa memasang FloatingTutorDrawerIsland agar tombol Tanya Pak Alvi hadir di seluruh halaman siswa', () => {
  const layout = readProjectFile('src/layouts/LayoutSiswa.astro');
  assert.match(layout, /import FloatingTutorDrawerIsland from '@\/components\/islands\/FloatingTutorDrawerIsland'/);
  assert.match(layout, /<FloatingTutorDrawerIsland client:load \/>/);
});

test('FloatingTutorDrawerIsland menggunakan kembali ChatTutorIsland tanpa menduplikasi backend chat, serta aksesibel', () => {
  const drawer = readProjectFile('src/components/islands/FloatingTutorDrawerIsland.tsx');
  assert.match(drawer, /import ChatTutorIsland from '@\/components\/islands\/ChatTutorIsland'/);
  assert.match(drawer, /<ChatTutorIsland \/>/);
  assert.match(drawer, /Tanya Pak Alvi/);
  assert.match(drawer, /role="dialog"/);
  assert.match(drawer, /aria-modal="true"/);
  assert.match(drawer, /aria-expanded=\{isOpen\}/);
  assert.match(drawer, /event\.key === 'Escape'/);
  assert.equal(drawer.includes('fetch('), false, 'Drawer tidak boleh menduplikasi pemanggilan fetch backend chat');
});

test('Halaman /tutor dan ChatTutorIsland tetap menggunakan API /api/ai-tutor tanpa perubahan perilaku', () => {
  const tutorPage = readProjectFile('src/pages/tutor.astro');
  const chatIsland = readProjectFile('src/components/islands/ChatTutorIsland.tsx');
  assert.match(tutorPage, /<ChatTutorIsland client:load \/>/);
  assert.match(chatIsland, /fetch\('\/api\/ai-tutor'/);
});
