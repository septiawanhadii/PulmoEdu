/// <reference path="../.astro/types.d.ts" />

import type { UserSession } from '@/types';
import type { SiswaRecord } from '@/lib/app-store';

declare global {
  namespace App {
    interface Locals {
      session: UserSession | null;
      activeSiswa: SiswaRecord | null;
    }
  }
}

export {};