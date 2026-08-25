/**
 * /src/content/config.ts
 * Skema Zod untuk Astro Content Collections (Materi Modul)
 */
import { defineCollection, z } from 'astro:content';

const materiCollection = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    modulId: z.enum(['1', '2', '3', '4', '5']),
    topicId: z.string(),
    order: z.number(),
    description: z.string(),
    estimatedMinutes: z.number().default(5),
  }),
});

export const collections = {
  materi: materiCollection,
};
