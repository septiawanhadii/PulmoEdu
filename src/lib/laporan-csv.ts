/**
 * /src/lib/laporan-csv.ts
 * Pembentuk file CSV laporan progres kelas dengan UTF-8 BOM dan proteksi formula injection.
 */
import type { KelasSummary } from '@/lib/app-store';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Mengamankan satu sel CSV terhadap formula injection spreadsheet (Excel/Sheets)
 * dan meng-escape tanda kutip ganda sesuai RFC 4180.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  const raw = String(value);
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatStatusLabel(status: 'aktif' | 'belum-login' | 'nonaktif'): string {
  if (status === 'aktif') return 'Aktif';
  if (status === 'nonaktif') return 'Nonaktif';
  return 'Belum Login';
}

function formatLastActive(iso: string | null): string {
  if (!iso) return 'Belum pernah login';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Belum pernah login';
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function buildKelasReportCsv(summary: KelasSummary): string {
  const headers = [
    'No',
    'Nama Siswa',
    'Kode Siswa',
    'Status',
    'XP Total',
    'Modul Selesai (dari 5)',
    'Rata-rata Nilai Kuis',
    'Jumlah Pengukuran Napas',
    'Laju Napas Terakhir (x/menit)',
    'Rata-rata Laju Napas (x/menit)',
    'Terakhir Aktif',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  summary.siswaRows.forEach((row, index) => {
    const cells = [
      index + 1,
      row.nama,
      row.kodeAkses,
      formatStatusLabel(row.status),
      row.xpTotal,
      `${row.modulSelesai}/5`,
      row.rataKuis !== null ? row.rataKuis : '-',
      row.jumlahPengukuran,
      row.pengukuranTerakhir !== null ? row.pengukuranTerakhir : '-',
      row.rataNapas !== null ? row.rataNapas : '-',
      formatLastActive(row.lastActiveAt),
    ];
    rows.push(cells.map(escapeCsvCell).join(','));
  });

  // UTF-8 BOM agar Excel langsung membaca karakter UTF-8 dengan benar
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function buildKelasReportFilename(kodeKelas: string, date: Date = new Date()): string {
  const safeCode = kodeKelas.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase() || 'KELAS';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `laporan-kelas-${safeCode}-${yyyy}-${mm}-${dd}.csv`;
}
