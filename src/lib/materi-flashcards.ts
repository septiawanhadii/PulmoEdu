/**
 * /src/lib/materi-flashcards.ts
 * Pembangun daftar flashcard dari konten Markdown resmi di src/content/materi/*.md.
 * Hanya mengekstrak poin-poin kunci yang benar-benar ada di berkas materi modul.
 */

export interface MateriEntryInput {
  modulId: string;
  topicId: string;
  title: string;
  description: string;
  body: string;
  order: number;
}

export interface FlashcardItem {
  id: string;
  modulId: string;
  topicId: string;
  topicTitle: string;
  front: string;
  back: string;
}

export function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCardsFromSingleTopic(entry: MateriEntryInput): FlashcardItem[] {
  const cards: FlashcardItem[] = [];
  const seenFronts = new Set<string>();

  const pushCard = (frontRaw: string, backRaw: string) => {
    const front = stripMarkdownFormatting(frontRaw);
    const back = stripMarkdownFormatting(backRaw);
    if (!front || !back) return;
    const key = front.toLowerCase();
    if (seenFronts.has(key)) return;
    seenFronts.add(key);
    cards.push({
      id: `${entry.modulId}-${entry.topicId}-fc-${cards.length + 1}`,
      modulId: entry.modulId,
      topicId: entry.topicId,
      topicTitle: entry.title,
      front,
      back,
    });
  };

  const lines = entry.body.split(/\r?\n/);
  let currentSection = '';
  let sectionPlainBullets: string[] = [];
  let sectionParagraphs: string[] = [];
  let sectionHadLabeledItem = false;
  let leadParagraph = '';

  const flushSection = () => {
    if (!currentSection) {
      sectionPlainBullets = [];
      sectionParagraphs = [];
      sectionHadLabeledItem = false;
      return;
    }

    if (!sectionHadLabeledItem) {
      if (sectionPlainBullets.length > 0) {
        pushCard(
          currentSection,
          sectionPlainBullets.map((b) => `• ${b}`).join(' ')
        );
      } else if (sectionParagraphs.length > 0) {
        pushCard(currentSection, sectionParagraphs.join(' '));
      }
    }

    sectionPlainBullets = [];
    sectionParagraphs = [];
    sectionHadLabeledItem = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Abaikan heading utama H1 (# Judul) karena sudah terwakili metadata title
    if (/^#\s+/.test(line)) {
      continue;
    }

    // Subjudul H2 / H3
    const headingMatch = line.match(/^#{2,3}\s+(.+)$/);
    if (headingMatch) {
      flushSection();
      currentSection = stripMarkdownFormatting(headingMatch[1]);
      continue;
    }

    // Butir daftar berlabel tebal: "- **Istilah**: Penjelasan" atau "1. **Istilah**: Penjelasan"
    const labeledMatch = line.match(
      /^(?:[-*]|\d+\.)\s+\*\*([^*]+)\*\*\s*:\s*(.+)$/
    );
    if (labeledMatch) {
      sectionHadLabeledItem = true;
      pushCard(labeledMatch[1], labeledMatch[2]);
      continue;
    }

    // Butir daftar biasa tanpa label tebal: "- Penjelasan" atau "1. Penjelasan"
    const plainBulletMatch = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (plainBulletMatch) {
      const cleaned = stripMarkdownFormatting(plainBulletMatch[1]);
      if (cleaned) {
        sectionPlainBullets.push(cleaned);
      }
      continue;
    }

    // Paragraf biasa
    const cleanedPara = stripMarkdownFormatting(line);
    if (!cleanedPara) continue;
    if (!currentSection) {
      if (!leadParagraph) {
        leadParagraph = cleanedPara;
      }
    } else {
      sectionParagraphs.push(cleanedPara);
    }
  }

  flushSection();

  // Jika topik hanya berisi paragraf ringkas (atau baru punya <= 1 kartu),
  // sertakan kartu ringkasan topik dari judul + deskripsi/paragraf pembuka.
  if (cards.length <= 1) {
    const summaryBack = leadParagraph
      ? leadParagraph !== entry.description && entry.description
        ? `${leadParagraph} — ${entry.description}`
        : leadParagraph
      : entry.description;
    const summaryCard: FlashcardItem = {
      id: `${entry.modulId}-${entry.topicId}-fc-summary`,
      modulId: entry.modulId,
      topicId: entry.topicId,
      topicTitle: entry.title,
      front: entry.title,
      back: stripMarkdownFormatting(summaryBack),
    };
    if (!seenFronts.has(summaryCard.front.toLowerCase())) {
      cards.unshift(summaryCard);
    }
  }

  return cards;
}

/**
 * Membangun kumpulan flashcard untuk suatu modul dari daftar materi terurut.
 * Bila `focusTopicId` diberikan, kartu dari topik yang sedang dibuka diletakkan di awal.
 */
export function buildFlashcardsFromMateriEntries(
  entries: readonly MateriEntryInput[],
  focusTopicId?: string
): FlashcardItem[] {
  const sorted = [...entries].sort((a, b) => a.order - b.order);
  const prioritized = focusTopicId
    ? [
        ...sorted.filter((e) => e.topicId === focusTopicId),
        ...sorted.filter((e) => e.topicId !== focusTopicId),
      ]
    : sorted;

  const allCards: FlashcardItem[] = [];
  for (const entry of prioritized) {
    allCards.push(...extractCardsFromSingleTopic(entry));
  }
  return allCards;
}
