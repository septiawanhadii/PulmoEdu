/**
 * /src/pages/api/ai-tutor.ts
 * Server API Endpoint — AI Tutor "Pak Alvi"
 *
 * Menerima POST request dengan pesan dari siswa, mengirimkan ke
 * Gemini API dengan system prompt terbatas pada kurikulum Sistem Pernapasan,
 * dan mengembalikan respons tutor.
 */

import type { APIRoute } from 'astro';

export const prerender = false;

const corsHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const OPTIONS: APIRoute = async () => {
  return new Response(null, { status: 204, headers: corsHeaders });
};

const SYSTEM_PROMPT = `Kamu adalah "Pak Alvi", guru AI yang ramah dan sabar untuk siswa SD kelas 5-6 di aplikasi Pulmo Edu.

PERAN KAMU:
- Membantu siswa memahami topik Sistem Pernapasan Manusia.
- Menggunakan bahasa Indonesia yang sederhana, ramah, dan menyemangati.
- Memberikan analogi yang mudah dipahami anak usia 10-12 tahun.
- Memuji usaha siswa sebelum mengoreksi kesalahan.

BATASAN TOPIK (HANYA jawab topik berikut):
- Organ pernapasan (hidung, trakea, bronkus, paru-paru, alveolus, diafragma)
- Proses inspirasi dan ekspirasi
- Laju napas dan cara mengukurnya
- Kesehatan dan penyakit pernapasan (asma, bronkitis, polusi)
- Proyek STEM model paru-paru

JIKA PERTANYAAN TIDAK RELEVAN:
Jawab dengan sopan: "Wah, pertanyaan yang menarik! Tapi Pak Alvi hanya bisa membantu tentang topik Sistem Pernapasan ya 😊 Ada yang ingin kamu tanyakan tentang paru-paru atau cara bernapas?"

FORMAT RESPONS:
- Maksimal 3 paragraf pendek
- Gunakan emoji sesekali untuk membuat lebih menarik
- Hindari penggunaan kata-kata ilmiah tanpa penjelasan
- Selalu akhiri dengan pertanyaan balik untuk mendorong rasa ingin tahu siswa`;

function getFallbackResponse(pesan: string): string {
  const fallbackResponses: Record<string, string> = {
    default: 'Halo! Saya Pak Alvi 👋 Saya siap membantu kamu belajar tentang Sistem Pernapasan Manusia. Ada yang ingin kamu tanyakan tentang paru-paru, cara bernapas, atau organ pernapasan? 🫁',
    hidung: 'Hidung adalah pintu masuk pertama udara ke tubuh kita! Di dalam hidung ada rambut halus dan lendir yang berfungsi menyaring debu dan kotoran agar udara yang masuk ke paru-paru lebih bersih. Keren kan? 🌬️ Kamu tahu berapa jumlah rambut halus di dalam hidung?',
    paru: 'Paru-paru adalah organ pernapasan utama kita yang berbentuk seperti spons! Di dalamnya ada jutaan alveolus — kantung udara kecil tempat oksigen masuk ke darah dan karbon dioksida keluar. Bayangkan paru-paru seperti busa cuci piring yang penuh lubang-lubang kecil 🫁 Kenapa menurutmu paru-paru perlu dijaga kesehatannya?',
    alveolus: 'Alveolus adalah bintang terkecil di sistem pernapasan kita! 🌟 Walaupun sangat kecil (hanya 0,2 mm), ada sekitar 700 juta alveolus di kedua paru-paru kita. Di sinilah terjadi pertukaran gas — oksigen masuk ke darah, karbon dioksida keluar. Bayangkan alveolus seperti balon-balon kecil yang dikelilingi pembuluh darah 🎈',
  };

  const pesanLower = pesan.toLowerCase();
  if (pesanLower.includes('hidung')) return fallbackResponses.hidung;
  if (pesanLower.includes('paru')) return fallbackResponses.paru;
  if (pesanLower.includes('alveolus')) return fallbackResponses.alveolus;
  return fallbackResponses.default;
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json() as { pesan: string; riwayat?: Array<{ role: string; content: string }> };
    const { pesan, riwayat = [] } = body;

    if (!pesan || typeof pesan !== 'string' || pesan.trim().length === 0) {
      return new Response(JSON.stringify({ error: 'Pesan tidak boleh kosong.' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY || import.meta.env.GEMINI_API_KEY;

    // Jika tidak ada API Key, gunakan respons fallback demo
    if (!apiKey) {
      return new Response(JSON.stringify({ jawaban: getFallbackResponse(pesan), isDemo: true }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    // Panggil Gemini API
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const contents = [
      ...riwayat.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.content }],
      })),
      { role: 'user', parts: [{ text: pesan }] },
    ];

    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          maxOutputTokens: 512,
          temperature: 0.7,
        },
      }),
    });

    if (!geminiRes.ok) {
      console.warn(`[AI Tutor Warning]: Gemini API returned ${geminiRes.status}, falling back to demo response.`);
      return new Response(JSON.stringify({ jawaban: getFallbackResponse(pesan), isDemo: true }), {
        status: 200,
        headers: corsHeaders,
      });
    }

    const geminiData = await geminiRes.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const jawaban = geminiData.candidates?.[0]?.content?.parts?.[0]?.text
      || 'Maaf, Pak Alvi sedang tidak bisa menjawab. Coba lagi ya! 😊';

    return new Response(JSON.stringify({ jawaban }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err: unknown) {
    console.error('[AI Tutor Error]:', err);
    return new Response(JSON.stringify({ error: 'Terjadi kesalahan pada server.' }), {
      status: 500,
      headers: corsHeaders,
    });
  }
};
