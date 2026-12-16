/**
 * /src/content/quizData.ts
 * Bank Soal Kuis Resmi — Pulmo Edu (Modul 1 s/d Modul 5, total 25 soal)
 * Dilengkapi label konsep/miskonsepsi untuk analitik guru & dukungan remedial siswa.
 */

export type KonsepId =
  | 'organ-jalur-udara'
  | 'fungsi-alveolus'
  | 'perbedaan-inspirasi-ekspirasi'
  | 'arah-gerak-diafragma'
  | 'kapasitas-volume-paru'
  | 'laju-napas-dan-aktivitas'
  | 'frekuensi-napas-normal'
  | 'membaca-piktogram-napas'
  | 'bahaya-polusi-dan-asap'
  | 'gangguan-dan-etika-napas'
  | 'model-paru-dan-tekanan-udara';

export interface QuizQuestion {
  id: string;
  konsepId: KonsepId;
  konsepLabel: string;
  pertanyaan: string;
  pilihan: Array<{ id: string; teks: string }>;
  kunciJawaban: string;
  penjelasan: string;
  sumber?: 'bawaan' | 'guru';
}

export const QUIZ_DATA: Record<string, { judulKuis: string; soalList: QuizQuestion[] }> = {
  '1': {
    judulKuis: 'Kuis Modul 1: Organ Pernapasan Manusia',
    soalList: [
      {
        id: 'm1-q1',
        konsepId: 'organ-jalur-udara',
        konsepLabel: 'Organ jalur udara',
        pertanyaan: 'Organ pernapasan pertama yang dilewati udara saat menghirup napas adalah...',
        pilihan: [
          { id: 'A', teks: 'Paru-paru' },
          { id: 'B', teks: 'Hidung' },
          { id: 'C', teks: 'Trakea' },
          { id: 'D', teks: 'Bronkus' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Udara masuk pertama kali melalui hidung, di mana udara disaring oleh rambut hidung dan dihangatkan.',
      },
      {
        id: 'm1-q2',
        konsepId: 'organ-jalur-udara',
        konsepLabel: 'Organ jalur udara',
        pertanyaan: 'Fungsi dari rambut halus dan selaput lendir di dalam hidung adalah...',
        pilihan: [
          { id: 'A', teks: 'Menyaring kotoran dan debu dari udara' },
          { id: 'B', teks: 'Mengubah oksigen menjadi karbon dioksida' },
          { id: 'C', teks: 'Membuat suara saat kita berbicara' },
          { id: 'D', teks: 'Memompa darah ke paru-paru' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Rambut halus dan lendir hidung berfungsi menyaring debu dan kotoran agar udara yang masuk ke paru-paru lebih bersih.',
      },
      {
        id: 'm1-q3',
        konsepId: 'fungsi-alveolus',
        konsepLabel: 'Fungsi alveolus & pertukaran gas',
        pertanyaan: 'Tempat pertukaran antara gas oksigen (O₂) dan karbon dioksida (CO₂) terjadi di...',
        pilihan: [
          { id: 'A', teks: 'Trakea' },
          { id: 'B', teks: 'Bronkiolus' },
          { id: 'C', teks: 'Alveolus' },
          { id: 'D', teks: 'Faring' },
        ],
        kunciJawaban: 'C',
        penjelasan: 'Alveolus adalah kantung udara kecil berkapiler darah tempat terjadinya pertukaran gas O₂ dan CO₂.',
      },
      {
        id: 'm1-q4',
        konsepId: 'organ-jalur-udara',
        konsepLabel: 'Organ jalur udara',
        pertanyaan: 'Cabang dari batang tenggorokan (trakea) yang menuju ke paru-paru kanan dan kiri disebut...',
        pilihan: [
          { id: 'A', teks: 'Bronkus' },
          { id: 'B', teks: 'Alveolus' },
          { id: 'C', teks: 'Laring' },
          { id: 'D', teks: 'Diafragma' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Bronkus merupakan dua cabang dari trakea yang mengalirkan udara menuju paru-paru kanan dan kiri.',
      },
      {
        id: 'm1-q5',
        konsepId: 'fungsi-alveolus',
        konsepLabel: 'Fungsi alveolus & pertukaran gas',
        pertanyaan: 'Gas yang dibutuhkan oleh tubuh manusia saat dihirup dari udara bebas adalah...',
        pilihan: [
          { id: 'A', teks: 'Karbon Dioksida' },
          { id: 'B', teks: 'Nitrogen' },
          { id: 'C', teks: 'Oksigen' },
          { id: 'D', teks: 'Helium' },
        ],
        kunciJawaban: 'C',
        penjelasan: 'Manusia menghirup Oksigen (O₂) dari udara yang sangat dibutuhkan sel-sel tubuh untuk menghasilkan energi.',
      },
    ],
  },
  '2': {
    judulKuis: 'Kuis Modul 2: Proses Inspirasi & Ekspirasi',
    soalList: [
      {
        id: 'm2-q1',
        konsepId: 'perbedaan-inspirasi-ekspirasi',
        konsepLabel: 'Perbedaan inspirasi & ekspirasi',
        pertanyaan: 'Proses ketika kita menghirup udara masuk ke dalam paru-paru disebut...',
        pilihan: [
          { id: 'A', teks: 'Ekspirasi' },
          { id: 'B', teks: 'Inspirasi' },
          { id: 'C', teks: 'Oksidasi' },
          { id: 'D', teks: 'Sirkulasi' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Inspirasi (inhalasi) adalah proses masuknya udara luar ke dalam saluran pernapasan kita.',
      },
      {
        id: 'm2-q2',
        konsepId: 'arah-gerak-diafragma',
        konsepLabel: 'Arah gerak diafragma',
        pertanyaan: 'Saat proses inspirasi terjadi, posisi otot diafragma akan...',
        pilihan: [
          { id: 'A', teks: 'Mendatar (berkontraksi)' },
          { id: 'B', teks: 'Melengkung ke atas' },
          { id: 'C', teks: 'Mengecil dan menutup' },
          { id: 'D', teks: 'Tidak bergerak' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Saat menghirup napas, diafragma berkontraksi mendatar sehingga rongga dada membesar dan udara tertarik masuk.',
      },
      {
        id: 'm2-q3',
        konsepId: 'perbedaan-inspirasi-ekspirasi',
        konsepLabel: 'Perbedaan inspirasi & ekspirasi',
        pertanyaan: 'Apa yang terjadi pada rongga dada saat kita mengembuskan napas (ekspirasi)?',
        pilihan: [
          { id: 'A', teks: 'Rongga dada membesar' },
          { id: 'B', teks: 'Rongga dada mengecil' },
          { id: 'C', teks: 'Paru-paru mengembang maksimal' },
          { id: 'D', teks: 'Udara luar terserap masuk' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Saat ekspirasi, otot relaksasi dan rongga dada mengecil sehingga menekan udara keluar dari paru-paru.',
      },
      {
        id: 'm2-q4',
        konsepId: 'arah-gerak-diafragma',
        konsepLabel: 'Arah gerak diafragma',
        pertanyaan: 'Otot utama pembatas antara rongga dada dan rongga perut yang berperan dalam pernapasan adalah...',
        pilihan: [
          { id: 'A', teks: 'Otot Jantung' },
          { id: 'B', teks: 'Diafragma' },
          { id: 'C', teks: 'Otot Bisep' },
          { id: 'D', teks: 'Otot Polos' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Diafragma adalah lembaran otot kubah yang menjadi mesin utama penggerak pernapasan manusia.',
      },
      {
        id: 'm2-q5',
        konsepId: 'kapasitas-volume-paru',
        konsepLabel: 'Kapasitas & volume paru-paru',
        pertanyaan: 'Udara yang selalu tertinggal di dalam paru-paru agar paru-paru tidak mengempis sepenuhnya disebut...',
        pilihan: [
          { id: 'A', teks: 'Udara tidal' },
          { id: 'B', teks: 'Udara sisa (residu)' },
          { id: 'C', teks: 'Udara cadangan inspirasi' },
          { id: 'D', teks: 'Kapasitas vital' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Udara sisa (residu) selalu tertinggal di paru-paru supaya paru-paru tidak mengempis sepenuhnya.',
      },
    ],
  },
  '3': {
    judulKuis: 'Kuis Modul 3: Laju Napas & Piktogram',
    soalList: [
      {
        id: 'm3-q1',
        konsepId: 'laju-napas-dan-aktivitas',
        konsepLabel: 'Pengaruh aktivitas pada laju napas',
        pertanyaan: 'Apa yang terjadi pada laju/frekuensi napas saat seseorang selesai berlari cepat?',
        pilihan: [
          { id: 'A', teks: 'Laju napas melambat' },
          { id: 'B', teks: 'Laju napas meningkat lebih cepat' },
          { id: 'C', teks: 'Laju napas terhenti total' },
          { id: 'D', teks: 'Tidak ada perubahan' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Saat berolahraga berat, otot membutuhkan lebih banyak oksigen sehingga laju napas otomatis meningkat cepat.',
      },
      {
        id: 'm3-q2',
        konsepId: 'membaca-piktogram-napas',
        konsepLabel: 'Membaca & mencatat piktogram napas',
        pertanyaan: 'Jika 1 ikon piktogram melambangkan 4 kali napas/menit, berapa ikon jika hasil pengukuran 16 kali/menit?',
        pilihan: [
          { id: 'A', teks: '2 Ikon' },
          { id: 'B', teks: '3 Ikon' },
          { id: 'C', teks: '4 Ikon' },
          { id: 'D', teks: '8 Ikon' },
        ],
        kunciJawaban: 'C',
        penjelasan: '16 dibagi 4 = 4 ikon piktogram.',
      },
      {
        id: 'm3-q3',
        konsepId: 'frekuensi-napas-normal',
        konsepLabel: 'Frekuensi napas normal',
        pertanyaan: 'Berapa rata-rata frekuensi napas normal anak-anak saat sedang istirahat santai?',
        pilihan: [
          { id: 'A', teks: '12 - 20 kali per menit' },
          { id: 'B', teks: '80 - 100 kali per menit' },
          { id: 'C', teks: '1 - 2 kali per menit' },
          { id: 'D', teks: '30 - 40 kali per menit' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Frekuensi pernapasan wajar anak saat istirahat tenang berkisar antara 12 hingga 20 kali napas dalam satu menit.',
      },
      {
        id: 'm3-q4',
        konsepId: 'laju-napas-dan-aktivitas',
        konsepLabel: 'Pengaruh aktivitas pada laju napas',
        pertanyaan: 'Bagaimana cara sederhana mengukur laju napas secara manual?',
        pilihan: [
          { id: 'A', teks: 'Menghitung jumlah langkah kaki saat berjalan' },
          { id: 'B', teks: 'Menghitung berapa kali dada naik-turun selama 1 menit dengan stopwatch' },
          { id: 'C', teks: 'Mengukur tinggi badan dengan penggaris' },
          { id: 'D', teks: 'Menimbang berat badan sebelum makan' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Laju napas diukur secara manual dengan menghitung siklus tarikan dan embusan napas (gerakan naik-turun dada) selama 1 menit penuh.',
      },
      {
        id: 'm3-q5',
        konsepId: 'membaca-piktogram-napas',
        konsepLabel: 'Membaca & mencatat piktogram napas',
        pertanyaan: 'Mengapa kita perlu mencatat data pernapasan ke dalam Buku Piktogram-ku?',
        pilihan: [
          { id: 'A', teks: 'Untuk mengamati pola kesehatan paru-paru dari waktu ke waktu' },
          { id: 'B', teks: 'Supaya tidak perlu berolahraga lagi' },
          { id: 'C', teks: 'Hanya untuk hiasan' },
          { id: 'D', teks: 'Supaya tidak perlu membaca materi lagi' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Riwayat piktogram membantu kita dan guru memantau kebugaran serta kesehatan sistem pernapasan.',
      },
    ],
  },
  '4': {
    judulKuis: 'Kuis Modul 4: Menjaga Kesehatan Pernapasan',
    soalList: [
      {
        id: 'm4-q1',
        konsepId: 'bahaya-polusi-dan-asap',
        konsepLabel: 'Bahaya asap rokok, polusi & perlindungan',
        pertanyaan: 'Kebiasaan mana yang PALING merusak dan membahayakan organ paru-paru?',
        pilihan: [
          { id: 'A', teks: 'Menghirup udara pagi' },
          { id: 'B', teks: 'Merokok dan menghirup asap rokok' },
          { id: 'C', teks: 'Minum air putih' },
          { id: 'D', teks: 'Olahraga renang' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Asap rokok mengandung ribuan zat kimia beracun yang merusak dinding alveolus dan saluran paru-paru.',
      },
      {
        id: 'm4-q2',
        konsepId: 'bahaya-polusi-dan-asap',
        konsepLabel: 'Bahaya asap rokok, polusi & perlindungan',
        pertanyaan: 'Alat perlindungan diri yang sebaiknya dipakai saat berada di jalan raya berdebu tebal adalah...',
        pilihan: [
          { id: 'A', teks: 'Kacamata hitam' },
          { id: 'B', teks: 'Masker penutup hidung dan mulut' },
          { id: 'C', teks: 'Topi' },
          { id: 'D', teks: 'Sarung tangan' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Masker membantu menghalangi partikel debu halus dan polusi masuk ke saluran pernapasan.',
      },
      {
        id: 'm4-q3',
        konsepId: 'bahaya-polusi-dan-asap',
        konsepLabel: 'Bahaya asap rokok, polusi & perlindungan',
        pertanyaan: 'Manfaat tanaman hijau di sekitar rumah bagi sistem pernapasan kita adalah...',
        pilihan: [
          { id: 'A', teks: 'Menghasilkan gas Oksigen segar' },
          { id: 'B', teks: 'Membuat udara makin panas' },
          { id: 'C', teks: 'Menghasilkan asap' },
          { id: 'D', teks: 'Menyedot habis air' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Tumbuhan melakukan fotosintesis yang menyerap CO₂ dan menghasilkan Oksigen (O₂) segar untuk kita hirup.',
      },
      {
        id: 'm4-q4',
        konsepId: 'gangguan-dan-etika-napas',
        konsepLabel: 'Gangguan asma & etika batuk/bersin',
        pertanyaan: 'Penyakit pernapasan yang ditandai dengan penyempitan saluran napas sehingga terasa sesak disebut...',
        pilihan: [
          { id: 'A', teks: 'Asma' },
          { id: 'B', teks: 'Sakit Gigi' },
          { id: 'C', teks: 'Maag' },
          { id: 'D', teks: 'Patah Tulang' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Asma adalah gangguan pernapasan di mana saluran napas menyempit dan membengkak saat terpicu alergi/debu.',
      },
      {
        id: 'm4-q5',
        konsepId: 'gangguan-dan-etika-napas',
        konsepLabel: 'Gangguan asma & etika batuk/bersin',
        pertanyaan: 'Tindakan yang benar saat kita sedang batuk atau bersin di tempat umum adalah...',
        pilihan: [
          { id: 'A', teks: 'Menutup mulut dengan lengan bagian dalam atau tisu' },
          { id: 'B', teks: 'Batuk keras-keras ke arah teman' },
          { id: 'C', teks: 'Membuka mulut lebar-lebar' },
          { id: 'D', teks: 'Tertawa keras' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Menutup mulut saat batuk atau bersin mencegah penyebaran kuman penyakit lewat percikan di udara.',
      },
    ],
  },
  '5': {
    judulKuis: 'Kuis Modul 5: Proyek STEM Paru-Paru Virtual',
    soalList: [
      {
        id: 'm5-q1',
        konsepId: 'model-paru-dan-tekanan-udara',
        konsepLabel: 'Model paru-paru & tekanan udara',
        pertanyaan: 'Dalam model paru-paru sederhana dari botol dan balon, balon bagian dalam melambangkan...',
        pilihan: [
          { id: 'A', teks: 'Tulang Rusuk' },
          { id: 'B', teks: 'Paru-paru' },
          { id: 'C', teks: 'Jantung' },
          { id: 'D', teks: 'Perut' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Balon di dalam botol menggambarkan kantung paru-paru yang bisa mengembang dan mengempis.',
      },
      {
        id: 'm5-q2',
        konsepId: 'arah-gerak-diafragma',
        konsepLabel: 'Arah gerak diafragma',
        pertanyaan: 'Karet balon bagian bawah botol yang ditarik ke bawah melambangkan kerja dari...',
        pilihan: [
          { id: 'A', teks: 'Diafragma saat inspirasi' },
          { id: 'B', teks: 'Hidung saat bersin' },
          { id: 'C', teks: 'Trakea saat batuk' },
          { id: 'D', teks: 'Mulut saat makan' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Menarik karet balon ke bawah mensimulasikan gerak kontraksi mendatar diafragma saat menghirup udara.',
      },
      {
        id: 'm5-q3',
        konsepId: 'perbedaan-inspirasi-ekspirasi',
        konsepLabel: 'Perbedaan inspirasi & ekspirasi',
        pertanyaan: 'Apa yang terjadi pada balon di dalam botol saat karet diafragma bawah dilepaskan (kembali melengkung)?',
        pilihan: [
          { id: 'A', teks: 'Balon makin membesar' },
          { id: 'B', teks: 'Balon mengempis (udara keluar)' },
          { id: 'C', teks: 'Balon tetap mengembang' },
          { id: 'D', teks: 'Udara masuk makin banyak' },
        ],
        kunciJawaban: 'B',
        penjelasan: 'Saat karet dilepas (ekspirasi), tekanan di dalam botol meningkat dan mendesak udara keluar sehingga balon mengempis.',
      },
      {
        id: 'm5-q4',
        konsepId: 'organ-jalur-udara',
        konsepLabel: 'Organ jalur udara',
        pertanyaan: 'Sedotan plastik Y yang menghubungkan luar botol ke balon melambangkan...',
        pilihan: [
          { id: 'A', teks: 'Trakea dan Bronkus' },
          { id: 'B', teks: 'Pembuluh Darah' },
          { id: 'C', teks: 'Usus Halus' },
          { id: 'D', teks: 'Kulit' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Sedotan bercabang dua berfungsi seperti batang trakea dan dua saluran bronkus.',
      },
      {
        id: 'm5-q5',
        konsepId: 'model-paru-dan-tekanan-udara',
        konsepLabel: 'Model paru-paru & tekanan udara',
        pertanyaan: 'Apa kesimpulan utama dari eksperimen model paru-paru buatan ini?',
        pilihan: [
          { id: 'A', teks: 'Perubahan volume rongga dada mempengaruhi tekanan dan aliran udara napas' },
          { id: 'B', teks: 'Diafragma tidak berperan dalam bernapas' },
          { id: 'C', teks: 'Manusia bernapas tanpa otot' },
          { id: 'D', teks: 'Udara tidak bisa masuk ke balon' },
        ],
        kunciJawaban: 'A',
        penjelasan: 'Eksperimen membuktikan bahwa perubahan ukuran rongga akibat gerak diafragma mengontrol keluar-masuknya udara.',
      },
    ],
  },
};
