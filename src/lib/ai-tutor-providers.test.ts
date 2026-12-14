import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEEPSEEK_CHAT_COMPLETIONS_URL,
  OPENAI_CHAT_COMPLETIONS_URL,
  PROVIDER_MODELS,
  askPakAlvi,
  parseOpenAICompatibleResponseText,
  type TutorLogger,
} from '@/lib/ai-tutor-providers';

function createMemoryLogger(): { logger: TutorLogger; logs: string[] } {
  const logs: string[] = [];
  return {
    logs,
    logger: {
      info: (msg) => logs.push(`INFO: ${msg}`),
      warn: (msg) => logs.push(`WARN: ${msg}`),
    },
  };
}

describe('Pak Alvi multi-provider fallback', () => {
  it('memakai 9Router sebagai provider pertama saat ketiga env NINEROUTER_* lengkap', async () => {
    const { logger, logs } = createMemoryLogger();
    const calledUrls: string[] = [];
    let geminiCalled = false;

    const result = await askPakAlvi(
      'Apa fungsi alveolus?',
      [{ role: 'user', content: 'Halo' }],
      {
        env: {
          ninerouterBaseUrl: 'https://router.example.test/v1/',
          ninerouterApiKey: 'test-ninerouter-key',
          ninerouterModel: 'custom-tutor-model',
          geminiApiKey: 'test-gemini-key',
          openaiApiKey: 'test-openai-key',
        },
        logger,
        geminiCaller: async () => {
          geminiCalled = true;
          return 'Tidak boleh dipanggil';
        },
        fetchImpl: (async (url, init) => {
          calledUrls.push(String(url));
          const headers = init?.headers as Record<string, string>;
          assert.equal(headers.Authorization, 'Bearer test-ninerouter-key');
          const body = JSON.parse(String(init?.body)) as {
            model: string;
            messages: unknown[];
            stream?: boolean;
          };
          assert.equal(body.model, 'custom-tutor-model');
          assert.equal(body.messages.length, 3);
          assert.equal(body.stream, false);
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Jawaban dari 9Router untuk alveolus!' } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }) as typeof fetch,
      }
    );

    assert.deepEqual(calledUrls, ['https://router.example.test/v1/chat/completions']);
    assert.equal(geminiCalled, false);
    assert.equal(result.provider, '9router');
    assert.equal(result.model, 'custom-tutor-model');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Jawaban dari 9Router untuk alveolus!');
    assert.ok(logs.some((l) => l.includes('Dijawab oleh provider: 9router (custom-tutor-model)')));
  });

  it('mengurai respons SSE (text/event-stream) dari 9Router dengan beberapa potongan delta dan baris [DONE]', async () => {
    const { logger } = createMemoryLogger();
    let geminiCalled = false;

    const sseBody = [
      ': komentar sse',
      'data: {"id":"chatcmpl-1","choices":[{"index":0,"delta":{"role":"assistant"}}]}',
      '',
      'data: {"id":"chatcmpl-1","choices":[{"index":0,"delta":{"content":"Saat berlari, "}}]}',
      'data: {"id":"chatcmpl-1","choices":[{"index":0,"delta":{"content":"otot membutuhkan "}}]}',
      'data: {"id":"chatcmpl-1","choices":[{"index":0,"delta":{"content":"lebih banyak oksigen!"}}]}',
      'data: [DONE]',
      '',
    ].join('\n');

    const result = await askPakAlvi(
      'Pak Alvi, kenapa kita bernapas lebih cepat setelah berlari?',
      [],
      {
        env: {
          ninerouterBaseUrl: 'https://router.example.test/v1',
          ninerouterApiKey: 'test-ninerouter-key',
          ninerouterModel: 'custom-tutor-model',
          geminiApiKey: 'test-gemini-key',
        },
        logger,
        geminiCaller: async () => {
          geminiCalled = true;
          return 'Tidak boleh jatuh ke Gemini';
        },
        fetchImpl: (async (_url, init) => {
          const body = JSON.parse(String(init?.body)) as { stream?: boolean };
          assert.equal(body.stream, false);
          return new Response(sseBody, {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
          });
        }) as typeof fetch,
      }
    );

    assert.equal(geminiCalled, false);
    assert.equal(result.provider, '9router');
    assert.equal(result.model, 'custom-tutor-model');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Saat berlari, otot membutuhkan lebih banyak oksigen!');
  });

  it('mengurai potongan SSE berisi choices[0].message.content serta menolak SSE kosong agar fallback tetap berjalan', async () => {
    const sseWithMessage = [
      'data: {"choices":[{"message":{"content":"Paru-paru mengembang saat inspirasi."}}]}',
      'data: [DONE]',
    ].join('\n');
    assert.equal(
      parseOpenAICompatibleResponseText(sseWithMessage, '9Router'),
      'Paru-paru mengembang saat inspirasi.'
    );

    const jsonBody = JSON.stringify({
      choices: [{ message: { content: '  Diafragma bergerak ke bawah.  ' } }],
    });
    assert.equal(
      parseOpenAICompatibleResponseText(jsonBody, '9Router'),
      'Diafragma bergerak ke bawah.'
    );

    // SSE hanya berisi [DONE] tanpa konten -> harus fallback ke provider berikutnya (Gemini)
    const result = await askPakAlvi('Apa itu diafragma?', [], {
      env: {
        ninerouterBaseUrl: 'https://router.example.test/v1',
        ninerouterApiKey: 'test-ninerouter-key',
        ninerouterModel: 'custom-model',
        geminiApiKey: 'test-gemini-key',
      },
      fetchImpl: (async () =>
        new Response('data: [DONE]\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        })) as typeof fetch,
      geminiCaller: async () => 'Fallback dari Gemini setelah SSE kosong!',
    });

    assert.equal(result.provider, 'gemini');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Fallback dari Gemini setelah SSE kosong!');
  });

  it('melewati 9Router secara diam-diam jika salah satu env NINEROUTER_* kosong', async () => {
    const { logger, logs } = createMemoryLogger();
    let fetchCalled = false;

    const result = await askPakAlvi('Apa fungsi alveolus?', [], {
      env: {
        ninerouterApiKey: 'test-ninerouter-key', // baseUrl & model kosong
        geminiApiKey: 'test-gemini-key',
      },
      logger,
      geminiCaller: async () => 'Jawaban dari Gemini!',
      fetchImpl: (async () => {
        fetchCalled = true;
        throw new Error('Should not call fetch');
      }) as typeof fetch,
    });

    assert.equal(fetchCalled, false);
    assert.equal(result.provider, 'gemini');
    assert.equal(result.jawaban, 'Jawaban dari Gemini!');
    assert.equal(logs.some((l) => l.toLowerCase().includes('9router')), false);
  });

  it('fallback dari 9Router ke Gemini saat 9Router error atau timeout', async () => {
    const { logger, logs } = createMemoryLogger();

    const result = await askPakAlvi('Apa itu diafragma?', [], {
      timeoutMs: 40,
      localTimeoutMs: 40,
      env: {
        ninerouterBaseUrl: 'https://router.example.test/v1',
        ninerouterApiKey: 'test-ninerouter-key',
        ninerouterModel: 'custom-model',
        geminiApiKey: 'test-gemini-key',
      },
      logger,
      fetchImpl: (async () => new Promise<Response>(() => {})) as typeof fetch, // timeout
      geminiCaller: async () => 'Jawaban fallback dari Gemini!',
    });

    assert.equal(result.provider, 'gemini');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Jawaban fallback dari Gemini!');
    assert.ok(logs.some((l) => l.includes('Provider 9router (custom-model) gagal')));
    assert.ok(logs.some((l) => l.includes('Timeout setelah 40ms (9router)')));
  });

  it('memakai Gemini terlebih dahulu saat GEMINI_API_KEY tersedia dan 9Router belum lengkap', async () => {
    const { logger, logs } = createMemoryLogger();
    let fetchCalled = false;

    const result = await askPakAlvi('Apa fungsi alveolus?', [], {
      env: {
        geminiApiKey: 'test-gemini-key',
        openaiApiKey: 'test-openai-key',
        deepseekApiKey: 'test-deepseek-key',
      },
      logger,
      geminiCaller: async (ctx) => {
        assert.equal(ctx.model, PROVIDER_MODELS.gemini);
        return 'Jawaban dari Gemini untuk alveolus!';
      },
      fetchImpl: (async () => {
        fetchCalled = true;
        throw new Error('Should not be called');
      }) as typeof fetch,
    });

    assert.equal(result.provider, 'gemini');
    assert.equal(result.model, 'gemini-2.5-flash');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Jawaban dari Gemini untuk alveolus!');
    assert.equal(fetchCalled, false);
    assert.ok(logs.some((l) => l.includes('Dijawab oleh provider: gemini (gemini-2.5-flash)')));
  });

  it('fallback ke OpenAI (gpt-4o-mini) saat Gemini gagal', async () => {
    const { logger, logs } = createMemoryLogger();
    const calledUrls: string[] = [];

    const result = await askPakAlvi(
      'Bagaimana cara diafragma bekerja?',
      [{ role: 'user', content: 'Halo Pak Alvi' }],
      {
        env: {
          geminiApiKey: 'test-gemini-key',
          openaiApiKey: 'test-openai-key',
          deepseekApiKey: 'test-deepseek-key',
        },
        logger,
        geminiCaller: async () => {
          throw new Error('503 Service Unavailable');
        },
        fetchImpl: (async (url, init) => {
          calledUrls.push(String(url));
          const body = JSON.parse(String(init?.body)) as { model: string; messages: unknown[] };
          assert.equal(body.model, 'gpt-4o-mini');
          assert.equal(body.messages.length, 3);
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Jawaban dari OpenAI tentang diafragma!' } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }) as typeof fetch,
      }
    );

    assert.deepEqual(calledUrls, [OPENAI_CHAT_COMPLETIONS_URL]);
    assert.equal(result.provider, 'openai');
    assert.equal(result.model, 'gpt-4o-mini');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Jawaban dari OpenAI tentang diafragma!');
    assert.ok(logs.some((l) => l.includes('Provider gemini (gemini-2.5-flash) gagal')));
    assert.ok(logs.some((l) => l.includes('Dijawab oleh provider: openai (gpt-4o-mini)')));
  });

  it('fallback ke OpenAI saat Gemini mengalami timeout', async () => {
    const { logger, logs } = createMemoryLogger();

    const result = await askPakAlvi('Apa itu bronkus?', [], {
      timeoutMs: 40,
      env: {
        geminiApiKey: 'test-gemini-key',
        openaiApiKey: 'test-openai-key',
      },
      logger,
      geminiCaller: async () => new Promise<string>(() => {}),
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Jawaban cepat dari OpenAI!' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch,
    });

    assert.equal(result.provider, 'openai');
    assert.equal(result.isDemo, false);
    assert.ok(logs.some((l) => l.includes('Timeout setelah 40ms (gemini)')));
  });

  it('melewati Gemini tanpa key, gagal di OpenAI, lalu fallback ke DeepSeek (deepseek-chat)', async () => {
    const { logger, logs } = createMemoryLogger();
    const calledUrls: string[] = [];

    const result = await askPakAlvi('Apa fungsi hidung?', [], {
      env: {
        geminiApiKey: '',
        openaiApiKey: 'test-openai-key',
        deepseekApiKey: 'test-deepseek-key',
      },
      logger,
      fetchImpl: (async (url, init) => {
        const target = String(url);
        calledUrls.push(target);
        if (target === OPENAI_CHAT_COMPLETIONS_URL) {
          return new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 });
        }
        const body = JSON.parse(String(init?.body)) as { model: string };
        assert.equal(body.model, 'deepseek-chat');
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Jawaban dari DeepSeek tentang hidung!' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    assert.deepEqual(calledUrls, [OPENAI_CHAT_COMPLETIONS_URL, DEEPSEEK_CHAT_COMPLETIONS_URL]);
    assert.equal(result.provider, 'deepseek');
    assert.equal(result.model, 'deepseek-chat');
    assert.equal(result.isDemo, false);
    assert.equal(result.jawaban, 'Jawaban dari DeepSeek tentang hidung!');
    assert.ok(logs.some((l) => l.includes('Melewati provider gemini')));
    assert.ok(logs.some((l) => l.includes('HTTP 429 dari OpenAI')));
    assert.ok(logs.some((l) => l.includes('Dijawab oleh provider: deepseek (deepseek-chat)')));
  });

  it('mengembalikan respons demo jika tidak ada env key yang diisi', async () => {
    const { logger, logs } = createMemoryLogger();
    let fetchCalled = false;

    const result = await askPakAlvi('Apa itu alveolus?', [], {
      env: {},
      logger,
      fetchImpl: (async () => {
        fetchCalled = true;
        throw new Error('Should not be called');
      }) as typeof fetch,
    });

    assert.equal(fetchCalled, false);
    assert.equal(result.provider, 'demo');
    assert.equal(result.isDemo, true);
    assert.ok(result.jawaban.toLowerCase().includes('alveolus'));
    assert.ok(logs.some((l) => l.includes('Melewati provider gemini')));
    assert.ok(logs.some((l) => l.includes('Melewati provider openai')));
    assert.ok(logs.some((l) => l.includes('Melewati provider deepseek')));
    assert.ok(logs.some((l) => l.includes('Dijawab oleh provider: demo')));
  });

  it('mengembalikan respons demo jika semua provider gagal', async () => {
    const { logger, logs } = createMemoryLogger();

    const result = await askPakAlvi('Kenapa paru-paru penting?', [], {
      env: {
        ninerouterBaseUrl: 'https://router.example.test/v1',
        ninerouterApiKey: 'k0',
        ninerouterModel: 'm0',
        geminiApiKey: 'k1',
        openaiApiKey: 'k2',
        deepseekApiKey: 'k3',
      },
      logger,
      geminiCaller: async () => {
        throw new Error('Gemini error');
      },
      fetchImpl: (async () => new Response('Server error', { status: 500 })) as typeof fetch,
    });

    assert.equal(result.provider, 'demo');
    assert.equal(result.isDemo, true);
    assert.ok(result.jawaban.toLowerCase().includes('paru-paru'));
    assert.ok(logs.some((l) => l.includes('Dijawab oleh provider: demo')));
  });
});
