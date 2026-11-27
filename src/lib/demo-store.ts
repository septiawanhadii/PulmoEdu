/**
 * /src/lib/demo-store.ts
 * Backward-compatible re-export menuju single source of truth di /src/lib/app-store.ts.
 */
export {
  getAllKelas,
  getKelasByKode,
  createKelas,
  deleteKelas,
  addSiswa,
  deleteSiswa,
  findSiswaByKodeAkses,
  type KelasDemo,
  type SiswaDemo,
} from './app-store';
