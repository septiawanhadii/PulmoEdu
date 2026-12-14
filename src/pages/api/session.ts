/**
 * /src/pages/api/session.ts
 * Astro API Route (Server-side)
 *
 * GET    /api/session?kodeKelas=XXX → Cek apakah kode kelas valid, kembalikan namaKelas (publik)
 * GET    /api/session               → Kembalikan sesi terverifikasi saat ini (401 jika belum login)
 * POST   /api/session               → Login siswa, guru (role: 'guru'), atau super admin (role: 'admin' + kodeAksesAdmin)
 * DELETE /api/session               → Logout (hapus cookie sesi)
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { adminAuth } from '@/lib/firebase-admin';
import {
  DEFAULT_GURU_ID,
  findGuruByAccessCode,
  findSiswaByKodeAkses,
  getGuruAccountInfo,
  getKelasByKode,
  isSiswaDeactivatedForLogin,
} from '@/lib/app-store';
import {
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  isValidSameOriginRequest,
  verifyAdminAccessCode,
  verifyTeacherAccessCode,
} from '@/lib/session-cookie';
import type { UserSession } from '@/types';

export const prerender = false;

const studentLoginSchema = z.object({
  kodeKelas: z.string().trim().min(4, 'Kode kelas minimal 4 karakter.').max(20),
  kodeAkses: z.string().trim().min(2, 'Kode siswa minimal 2 karakter.').max(20),
});

const teacherLoginSchema = z.object({
  kodeAksesGuru: z.string().trim().min(1, 'Kode akses guru wajib diisi.').max(200),
});

function json(data: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

/**
 * GET: Verifikasi kode kelas (publik untuk langkah 1 login siswa)
 * atau kembalikan status sesi terautentikasi saat ini.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const rawKode = url.searchParams.get('kodeKelas');

  if (rawKode === null) {
    const session = locals.session;
    if (!session) {
      return json({ authenticated: false, error: 'Belum masuk.' }, 401);
    }

    if (session.role === 'admin') {
      return json(
        {
          authenticated: true,
          session,
          admin: {
            uid: session.uid,
            adminId: session.adminId || session.uid,
            nama: session.nama,
          },
        },
        200
      );
    }

    if (session.role === 'guru') {
      return json(
        {
          authenticated: true,
          session,
          guru: {
            uid: session.uid,
            guruId: session.guruId || session.uid,
            nama: session.nama,
            sekolah: session.sekolah,
            kelasId: session.kelasId,
            kelasIds: session.kelasIds || [],
          },
        },
        200
      );
    }

    const activeSiswa = locals.activeSiswa;
    if (!activeSiswa || activeSiswa.id !== session.uid) {
      return json({ authenticated: false, error: 'Sesi siswa tidak valid.' }, 401);
    }

    return json(
      {
        authenticated: true,
        session,
        siswa: {
          uid: activeSiswa.id,
          siswaId: activeSiswa.id,
          nama: activeSiswa.nama,
          kelasId: activeSiswa.kelasId,
          xpTotal: activeSiswa.xpTotal,
        },
      },
      200
    );
  }

  const kodeKelas = rawKode.toUpperCase().trim();
  if (!kodeKelas || kodeKelas.length < 4 || kodeKelas.length > 20) {
    return json({ error: 'Kode kelas tidak valid.' }, 400);
  }

  try {
    const kelas = await getKelasByKode(kodeKelas);
    if (!kelas) return json({ error: 'Kode kelas tidak ditemukan.' }, 404);

    return json({ namaKelas: kelas.namaKelas, kelasId: kelas.id }, 200);
  } catch (err) {
    console.error('[GET /api/session error]:', err);
    return json({ error: 'Gagal memeriksa kode kelas.' }, 500);
  }
};

/**
 * POST: Login siswa (kodeKelas + kodeAkses) atau login guru (role: 'guru' + kodeAksesGuru)
 * lalu menerbitkan cookie sesi bertanda tangan (HMAC-SHA256).
 */
export const POST: APIRoute = async ({ request, url }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  try {
    let body: {
      role?: string;
      kodeKelas?: string;
      kodeAkses?: string;
      kodeAksesGuru?: string;
      kodeAksesAdmin?: string;
      accessCode?: string;
    } = {};

    const roleParam = url.searchParams.get('role') ?? undefined;
    const kodeKelasParam = url.searchParams.get('kodeKelas') ?? undefined;
    const kodeAksesParam = url.searchParams.get('kodeAkses') ?? undefined;

    try {
      const text = await request.text();
      if (text) {
        body = JSON.parse(text);
      }
    } catch {
      // Abaikan parse error jika payload dikirim via query params
    }

    const isAdminLogin =
      body.role === 'admin' ||
      roleParam === 'admin' ||
      typeof body.kodeAksesAdmin === 'string';

    // ── Cabang 0: Login Super Admin berbasis ADMIN_ACCESS_CODE ──
    if (isAdminLogin) {
      const parsedAdmin = teacherLoginSchema.safeParse({
        kodeAksesGuru: body.kodeAksesAdmin ?? body.accessCode ?? '',
      });
      if (!parsedAdmin.success) {
        return json({ error: 'Kode akses super admin wajib diisi.' }, 400);
      }
      const verification = verifyAdminAccessCode(parsedAdmin.data.kodeAksesGuru);
      if (!verification.configured) {
        return json(
          { error: 'Kode akses super admin belum dikonfigurasi di server (ADMIN_ACCESS_CODE).' },
          503
        );
      }
      if (!verification.ok) {
        return json({ error: 'Kode akses super admin salah. Periksa kembali lalu coba lagi.' }, 401);
      }
      const sessionPayload: UserSession = {
        uid: 'super-admin',
        adminId: 'super-admin',
        nama: 'Super Admin',
        role: 'admin',
        isLoggedIn: true,
      };
      return json(
        { success: true, role: 'admin', admin: { uid: 'super-admin', nama: 'Super Admin' } },
        200,
        { 'Set-Cookie': buildSessionSetCookieHeader(sessionPayload, request, url) }
      );
    }

    const isTeacherLogin =
      body.role === 'guru' ||
      roleParam === 'guru' ||
      typeof body.kodeAksesGuru === 'string' ||
      typeof body.accessCode === 'string';

    // ── Cabang 1: Login Guru berbasis TEACHER_ACCESS_CODE ──
    if (isTeacherLogin) {
      const parsedTeacher = teacherLoginSchema.safeParse({
        kodeAksesGuru: body.kodeAksesGuru ?? body.accessCode ?? '',
      });

      if (!parsedTeacher.success) {
        return json(
          { error: parsedTeacher.error.issues[0]?.message || 'Kode akses guru wajib diisi.' },
          400
        );
      }

      const verification = verifyTeacherAccessCode(parsedTeacher.data.kodeAksesGuru);

      // Jalur kode akses pribadi guru (hasil CRUD super admin). Dicoba bila
      // kode bersama TEACHER_ACCESS_CODE tidak cocok / belum dikonfigurasi.
      if (!verification.ok) {
        const guruPribadi = await findGuruByAccessCode(parsedTeacher.data.kodeAksesGuru);
        if (guruPribadi) {
          const infoPribadi = await getGuruAccountInfo(guruPribadi.id);
          const sessionPribadi: UserSession = {
            uid: guruPribadi.id,
            guruId: guruPribadi.id,
            nama: guruPribadi.nama,
            sekolah: guruPribadi.sekolah,
            role: 'guru',
            kelasId: infoPribadi.kelasId,
            kelasIds: infoPribadi.kelasIds,
            isLoggedIn: true,
          };
          return json(
            {
              success: true,
              role: 'guru',
              guru: {
                uid: guruPribadi.id,
                guruId: guruPribadi.id,
                nama: guruPribadi.nama,
                sekolah: guruPribadi.sekolah,
                kelasId: infoPribadi.kelasId,
                kelasIds: infoPribadi.kelasIds,
              },
            },
            200,
            { 'Set-Cookie': buildSessionSetCookieHeader(sessionPribadi, request, url) }
          );
        }
        if (!verification.configured) {
          return json(
            { error: 'Kode akses guru belum dikonfigurasi di server. Hubungi administrator.' },
            503
          );
        }
        return json(
          { error: 'Kode akses guru salah. Periksa kembali lalu coba lagi.' },
          401
        );
      }

      const guruInfo = await getGuruAccountInfo(DEFAULT_GURU_ID);
      const sessionPayload: UserSession = {
        uid: guruInfo.guruId,
        guruId: guruInfo.guruId,
        nama: guruInfo.nama,
        sekolah: guruInfo.sekolah,
        role: 'guru',
        kelasId: guruInfo.kelasId,
        kelasIds: guruInfo.kelasIds,
        isLoggedIn: true,
      };

      return json(
        {
          success: true,
          role: 'guru',
          guru: {
            uid: guruInfo.guruId,
            guruId: guruInfo.guruId,
            nama: guruInfo.nama,
            sekolah: guruInfo.sekolah,
            kelasId: guruInfo.kelasId,
            kelasIds: guruInfo.kelasIds,
          },
        },
        200,
        { 'Set-Cookie': buildSessionSetCookieHeader(sessionPayload, request, url) }
      );
    }

    // ── Cabang 2: Login Siswa (kodeKelas + kodeAkses) ──
    const parsed = studentLoginSchema.safeParse({
      kodeKelas: body.kodeKelas ?? kodeKelasParam ?? '',
      kodeAkses: body.kodeAkses ?? kodeAksesParam ?? '',
    });

    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Kode kelas dan kode siswa wajib diisi.' },
        400
      );
    }

    const kodeKelasUp = parsed.data.kodeKelas.toUpperCase();
    const kodeAksesUp = parsed.data.kodeAkses.toUpperCase();

    const result = await findSiswaByKodeAkses(kodeKelasUp, kodeAksesUp);
    if (!result) {
      const deactivated = await isSiswaDeactivatedForLogin(kodeKelasUp, kodeAksesUp);
      if (deactivated) {
        return json(
          { error: 'Akun siswa ini telah dinonaktifkan oleh guru. Hubungi gurumu untuk bantuan.' },
          403
        );
      }
      return json({ error: 'Kode kelas atau kode siswa salah.' }, 404);
    }

    const { siswa, kelas } = result;
    let customToken = `demo-token-${siswa.id}`;
    if (adminAuth) {
      try {
        customToken = await adminAuth.createCustomToken(`siswa_${siswa.id}`, {
          role: 'siswa',
          kelasId: kelas.id,
          nama: siswa.nama,
        });
      } catch (tokenErr) {
        console.warn('[POST /api/session customToken warning]:', tokenErr);
      }
    }

    const sessionPayload: UserSession = {
      uid: siswa.id,
      siswaId: siswa.id,
      nama: siswa.nama,
      role: 'siswa',
      kelasId: kelas.id,
      isLoggedIn: true,
    };

    return json(
      {
        success: true,
        role: 'siswa',
        customToken,
        siswa: {
          uid: siswa.id,
          siswaId: siswa.id,
          nama: siswa.nama,
          kelasId: kelas.id,
          xpTotal: siswa.xpTotal,
        },
      },
      200,
      { 'Set-Cookie': buildSessionSetCookieHeader(sessionPayload, request, url) }
    );
  } catch (err) {
    console.error('[POST /api/session error]:', err);
    return json({ error: 'Gagal membuat sesi login.' }, 500);
  }
};

/**
 * DELETE: Menghapus cookie sesi aktif (logout siswa maupun guru)
 */
export const DELETE: APIRoute = async ({ request, url }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  return json({ success: true }, 200, {
    'Set-Cookie': buildClearSessionCookieHeader(request, url),
  });
};
