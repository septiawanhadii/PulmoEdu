import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addSiswa,
  createGuruAdmin,
  deleteGuruAdmin,
  findGuruByAccessCode,
  getAllGuruAdmin,
  getAllSiswaAdmin,
  resetAppStoreForTests,
  setFirestoreAdminForTests,
  updateGuruAdmin,
  updateSiswaAdmin,
  DEFAULT_KELAS_ID,
  DEFAULT_GURU_ID,
} from './app-store';
import { evaluateRequestAccess, requireAdminApi } from './auth-guard';
import {
  decodeSessionCookieValue,
  encodeSessionCookieValue,
  verifyAdminAccessCode,
} from './session-cookie';
import type { UserSession } from '@/types';

const sesiAdmin: UserSession = {
  uid: 'super-admin',
  adminId: 'super-admin',
  nama: 'Super Admin',
  role: 'admin',
  isLoggedIn: true,
};
const sesiGuru: UserSession = {
  uid: DEFAULT_GURU_ID,
  guruId: DEFAULT_GURU_ID,
  nama: 'Ibu Sari',
  role: 'guru',
  kelasId: DEFAULT_KELAS_ID,
  kelasIds: [DEFAULT_KELAS_ID],
  isLoggedIn: true,
};
const sesiSiswa: UserSession = {
  uid: 'siswa-02',
  siswaId: 'siswa-02',
  nama: 'Budi Santoso',
  role: 'siswa',
  kelasId: DEFAULT_KELAS_ID,
  isLoggedIn: true,
};

test('cookie sesi admin round-trip dan tidak tercampur role lain', () => {
  const encoded = encodeSessionCookieValue(sesiAdmin);
  const decoded = decodeSessionCookieValue(encoded);
  assert.equal(decoded?.role, 'admin');
  assert.equal(decoded?.adminId, 'super-admin');
  assert.equal(decoded?.siswaId, undefined);
  assert.equal(decoded?.guruId, undefined);
});

test('verifyAdminAccessCode membaca ADMIN_ACCESS_CODE', () => {
  const lama = process.env.ADMIN_ACCESS_CODE;
  process.env.ADMIN_ACCESS_CODE = 'kode-uji-admin';
  try {
    assert.deepEqual(verifyAdminAccessCode('kode-uji-admin'), { ok: true, configured: true });
    assert.equal(verifyAdminAccessCode('salah').ok, false);
  } finally {
    if (lama === undefined) delete process.env.ADMIN_ACCESS_CODE;
    else process.env.ADMIN_ACCESS_CODE = lama;
  }
});

test('guard: admin hanya untuk role admin, sesi admin ditolak di area siswa/guru', () => {
  assert.equal(evaluateRequestAccess('/admin/dashboard', sesiAdmin, null).action, 'allow');
  assert.equal(evaluateRequestAccess('/admin/login', null, null).action, 'allow');

  const tanpaSesi = evaluateRequestAccess('/admin/dashboard', null, null);
  assert.equal(tanpaSesi.action, 'redirect');

  for (const sesi of [sesiGuru, sesiSiswa]) {
    const keputusan = evaluateRequestAccess('/admin/dashboard', sesi, null);
    assert.equal(keputusan.action, 'response');
    if (keputusan.action === 'response') assert.equal(keputusan.response.status, 403);
    const api = evaluateRequestAccess('/api/admin/guru', sesi, null);
    assert.equal(api.action, 'response');
    if (api.action === 'response') assert.equal(api.response.status, 403);
  }

  assert.equal(evaluateRequestAccess('/api/admin/siswa', sesiAdmin, null).action, 'allow');
  const adminDiGuru = evaluateRequestAccess('/guru/dashboard', sesiAdmin, null);
  assert.equal(adminDiGuru.action, 'response');
  const adminDiSiswa = evaluateRequestAccess('/dashboard', sesiAdmin, null);
  assert.equal(adminDiSiswa.action, 'response');
  const adminApiSiswa = evaluateRequestAccess('/api/progress', sesiAdmin, null);
  assert.equal(adminApiSiswa.action, 'response');

  assert.equal(requireAdminApi({ session: sesiAdmin }).ok, true);
  assert.equal(requireAdminApi({ session: sesiGuru }).ok, false);
  assert.equal(requireAdminApi({ session: null }).ok, false);
});

test('CRUD guru: buat, kode akses pribadi, edit assignment, hapus', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();
  try {
    const awal = await getAllGuruAdmin();
    assert.ok(awal.some((g) => g.id === DEFAULT_GURU_ID && g.isDefault));

    const { guru, kodeAkses } = await createGuruAdmin({
      nama: 'Pak Budi Guru',
      sekolah: 'SD Merdeka',
      kelasIds: [],
    });
    assert.ok(kodeAkses.startsWith('GURU-'));
    const ditemukan = await findGuruByAccessCode(kodeAkses);
    assert.equal(ditemukan?.id, guru.id);
    assert.equal(await findGuruByAccessCode('GURU-SALAH'), null);

    const diedit = await updateGuruAdmin(guru.id, {
      nama: 'Pak Budi Diperbarui',
      sekolah: 'SD Merdeka',
      kelasIds: [DEFAULT_KELAS_ID],
      isActive: true,
    });
    assert.equal(diedit?.nama, 'Pak Budi Diperbarui');
    assert.deepEqual(diedit?.kelasIds, [DEFAULT_KELAS_ID]);

    const hapusDefault = await deleteGuruAdmin(DEFAULT_GURU_ID);
    assert.equal(hapusDefault.success, false);

    const hapus = await deleteGuruAdmin(guru.id);
    assert.equal(hapus.success, true);
    const sesudah = await getAllGuruAdmin();
    assert.ok(!sesudah.some((g) => g.id === guru.id));
    const ibuSari = sesudah.find((g) => g.id === DEFAULT_GURU_ID);
    assert.ok(ibuSari?.kelasIds.includes(DEFAULT_KELAS_ID));
  } finally {
    setFirestoreAdminForTests(undefined);
    resetAppStoreForTests();
  }
});

test('CRUD murid admin: tambah, edit kode unik, daftar lintas kelas', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();
  try {
    const baru = await addSiswa(DEFAULT_KELAS_ID, 'Murid Baru Uji');
    assert.ok(baru);
    const semua = await getAllSiswaAdmin();
    assert.ok(semua.some((s) => s.id === baru!.id));

    const bentrok = await updateSiswaAdmin(baru!.id, {
      nama: 'Murid Baru Uji',
      kelasId: DEFAULT_KELAS_ID,
      kodeAkses: 'C3D4', // kode Budi Santoso
      isActive: true,
    });
    assert.equal(bentrok.success, false);

    const ok = await updateSiswaAdmin(baru!.id, {
      nama: 'Murid Baru Diperbarui',
      kelasId: DEFAULT_KELAS_ID,
      kodeAkses: 'ZZ99',
      isActive: false,
    });
    assert.equal(ok.success, true);
    assert.equal(ok.siswa?.nama, 'Murid Baru Diperbarui');
    assert.equal(ok.siswa?.status, 'nonaktif');
  } finally {
    setFirestoreAdminForTests(undefined);
    resetAppStoreForTests();
  }
});
