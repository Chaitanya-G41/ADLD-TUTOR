import { parseMcqFromStem } from '../components/practice/QuestionRenderer';
import { allTopics } from '../content';
import type { CourseOutcome, PracticeQuestion, QuestionKind } from '../types/domain';

const ID_REGEX = /^U[1-5]-[A-Z0-9-]+$/;

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** RFC-4180 CSV parser supporting quoted commas, newlines, escaped quotes, BOM, and ; fallback. */
export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = text.split('\n', 1)[0] ?? '';
  const delimiter = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

function getField(record: Record<string, string>, aliases: string[]): string {
  for (const key of aliases) {
    const val = record[key];
    if (val !== undefined && val.trim() !== '') return val.trim();
  }
  return '';
}

function resolveTopic(rawTopic: string): { id: string; co: CourseOutcome; title: string } | null {
  const clean = rawTopic.trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();
  const exact = allTopics.find((t) => t.id === upper);
  if (exact) return { id: exact.id, co: exact.co, title: exact.title };

  const lower = clean.toLowerCase();
  const byTitle = allTopics.find(
    (t) => t.title.toLowerCase() === lower || t.title.toLowerCase().includes(lower),
  );
  if (byTitle) return { id: byTitle.id, co: byTitle.co, title: byTitle.title };
  return null;
}

function resolveCo(rawCo: string, fallbackCo: CourseOutcome): CourseOutcome {
  const m = rawCo.trim().toUpperCase().match(/^CO?([1-5])$/);
  if (m) return `CO${m[1]}` as CourseOutcome;
  return fallbackCo;
}

function resolveDifficulty(rawDiff: string): 1 | 2 | 3 {
  const lower = rawDiff.trim().toLowerCase();
  if (lower === '2' || lower.startsWith('med') || lower === 'moderate') return 2;
  if (lower === '3' || lower === 'hard' || lower === 'difficult' || lower === 'advanced') return 3;
  return 1;
}

function resolveKind(rawKind: string, stem: string, expected: string, hasMcqOptions: boolean): QuestionKind {
  const lower = rawKind.trim().toLowerCase();
  if (['binary', 'bin'].includes(lower)) return 'binary';
  if (['hex', 'hexadecimal'].includes(lower)) return 'hex';
  if (['numeric', 'number', 'num', 'int', 'integer', 'decimal', 'float'].includes(lower)) return 'numeric';
  if (['trace', 'sequence', 'steps', 'truthtable'].includes(lower)) return 'trace';
  if (['choice', 'mcq', 'multiplechoice', 'tf', 'truefalse', 'true/false', 'boolean', 'bool'].includes(lower)) {
    return 'choice';
  }
  if (hasMcqOptions || /^(true|false|t|f)$/i.test(expected.trim())) return 'choice';
  if (expected.includes('|')) return 'trace';
  if (/^0b[01]+$/i.test(expected.trim()) || (/^[01]{3,}$/.test(expected.trim()) && /binary|bit|2's|twos/i.test(stem))) {
    return 'binary';
  }
  if (/^0x[0-9a-f]+$/i.test(expected.trim()) || (/^[0-9a-f]+$/i.test(expected.trim()) && /hex/i.test(stem))) {
    return 'hex';
  }
  if (/^-?\d+(\.\d+)?$/.test(expected.trim())) return 'numeric';
  return 'choice';
}

function normalizeExpectedForKind(kind: QuestionKind, rawExpected: string): string {
  const trimmed = rawExpected.trim();
  if (kind === 'binary') return trimmed.replace(/^0b/i, '').replace(/\s+/g, '');
  if (kind === 'hex') return trimmed.replace(/^0x/i, '').replace(/\s+/g, '').toUpperCase();
  if (kind === 'trace') {
    return trimmed
      .split(/\s*\|\s*|\s*,\s*/)
      .map((p) => p.trim())
      .filter(Boolean)
      .join('|');
  }
  return trimmed;
}

function escapeCsvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export interface CsvParseOutput {
  ok: boolean;
  canonicalCsv?: string;
  count?: number;
  error?: string;
}

export function normalizeAnyCsvForBackend(
  rawCsv: string,
  existingQuestions: PracticeQuestion[],
): CsvParseOutput {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length < 2) {
    return {
      ok: false,
      error: 'CSV must include a header row and at least one question row.',
    };
  }

  const headers = matrix[0].map(normalizeHeaderKey);
  const existingIds = new Set(existingQuestions.map((q) => q.id));
  let autoSeq = existingQuestions.length + 1;

  const outRows: string[] = [
    'id,topic,stem,kind,expected,difficulty,co,hint1,hint2,hint3,hint4,ai_generated',
  ];

  for (let rIdx = 1; rIdx < matrix.length; rIdx += 1) {
    const lineNum = rIdx + 1;
    const rawRow = matrix[rIdx];
    const rec: Record<string, string> = {};
    headers.forEach((h, cIdx) => {
      if (h) rec[h] = (rawRow[cIdx] ?? '').trim();
    });

    const rawTopic = getField(rec, ['topic', 'topicid', 'unit', 'unittopic', 'chapter']);
    const resolvedTopic = resolveTopic(rawTopic);
    if (!resolvedTopic) {
      return {
        ok: false,
        error: `Row ${lineNum}: unrecognized topic "${rawTopic || '(empty)'}". Use a syllabus topic ID (e.g. U1-SIGNED, U1-KMAP) or title.`,
      };
    }

    let stem = getField(rec, ['stem', 'question', 'questiontext', 'prompt', 'text']);
    if (!stem) {
      return { ok: false, error: `Row ${lineNum}: question stem is required.` };
    }

    const optCols = [
      getField(rec, ['optiona', 'opta', 'a', 'choicea', 'choice1', 'option1']),
      getField(rec, ['optionb', 'optb', 'b', 'choiceb', 'choice2', 'option2']),
      getField(rec, ['optionc', 'optc', 'c', 'choicec', 'choice3', 'option3']),
      getField(rec, ['optiond', 'optd', 'd', 'choiced', 'choice4', 'option4']),
    ].filter(Boolean);

    const optionsCol = getField(rec, ['options', 'choices']);
    const parsedInline = parseMcqFromStem(stem);

    let rawExpected = getField(rec, ['expected', 'answer', 'correctanswer', 'correct', 'key']);
    if (!rawExpected) {
      return { ok: false, error: `Row ${lineNum}: expected answer is required.` };
    }

    // Collect options from either inline stem, optionA-D columns, or combined options column
    let optionList: string[] = [];
    if (parsedInline.options.length > 0) {
      optionList = parsedInline.options.map((o) => o.label);
    } else if (optCols.length >= 2) {
      optionList = optCols.slice(0, 4);
    } else if (optionsCol) {
      const split = optionsCol
        .split(/\s*\|\s*|\s*;\s*|\n/)
        .map((s) => s.replace(/^[A-D]\)\s*/i, '').trim())
        .filter(Boolean);
      if (split.length >= 2) optionList = split.slice(0, 4);
    }

    const rawKind = getField(rec, ['kind', 'type', 'questiontype', 'format']);
    const kind = resolveKind(rawKind, stem, rawExpected, optionList.length > 0);

    // Handle True/False vs A-D MCQ cleanly
    const isTfOptions =
      optionList.length === 2 &&
      optionList.every((o) => /^(true|false)$/i.test(o.trim()));
    const tfExpectedMatch = rawExpected.trim().match(/^(true|false|t|f)$/i);
    const isExplicitTfKind = ['tf', 'truefalse', 'true/false', 'boolean', 'bool'].includes(
      rawKind.trim().toLowerCase(),
    );

    if (kind === 'choice' && (isTfOptions || isExplicitTfKind || (optionList.length === 0 && tfExpectedMatch))) {
      stem = parsedInline.options.length > 0 ? parsedInline.prompt : stem;
      let normTf = rawExpected.trim().toLowerCase();
      if (normTf === 't' || normTf === '1') normTf = 'true';
      else if (normTf === 'f' || normTf === '0') normTf = 'false';
      else if (isTfOptions && /^[ab]$/i.test(normTf)) {
        const idx = normTf === 'a' ? 0 : 1;
        normTf = optionList[idx].trim().toLowerCase();
      }
      if (normTf !== 'true' && normTf !== 'false') {
        return {
          ok: false,
          error: `Row ${lineNum}: True/False expected answer must be True or False (got "${rawExpected}").`,
        };
      }
      rawExpected = normTf === 'true' ? 'True' : 'False';
    } else if (kind === 'choice' && optionList.length >= 2) {
      const basePrompt = parsedInline.options.length > 0 ? parsedInline.prompt : stem;
      stem = `${basePrompt}\n\nOptions:\n${optionList
        .map((opt, idx) => `${String.fromCharCode(65 + idx)}) ${opt}`)
        .join('\n')}`;

      const cleanAns = rawExpected.trim();
      const letterMatch = cleanAns.match(/^(?:option\s*)?([A-D])(?:\))?$/i);
      if (letterMatch) {
        rawExpected = letterMatch[1].toUpperCase();
      } else {
        const textIdx = optionList.findIndex(
          (o) => o.trim().toLowerCase() === cleanAns.toLowerCase(),
        );
        if (textIdx >= 0) {
          rawExpected = String.fromCharCode(65 + textIdx);
        }
      }
    }

    const expected = normalizeExpectedForKind(kind, rawExpected);
    if (kind === 'binary' && !/^[01]+$/.test(expected)) {
      return { ok: false, error: `Row ${lineNum}: binary answer must contain only 0 and 1 (got "${expected}").` };
    }
    if (kind === 'hex' && !/^[0-9A-F]+$/i.test(expected)) {
      return { ok: false, error: `Row ${lineNum}: hex answer must use digits 0-9 / A-F (got "${expected}").` };
    }
    if (kind === 'numeric' && (!expected || Number.isNaN(Number(expected)))) {
      return { ok: false, error: `Row ${lineNum}: numeric answer must be a valid number (got "${expected}").` };
    }

    let id = getField(rec, ['id', 'questionid', 'qid', 'code']).toUpperCase();
    if (!id || !ID_REGEX.test(id)) {
      const prefix = resolvedTopic.id.split('-').slice(0, 2).join('-');
      do {
        id = `${prefix}-CSV${String(autoSeq++).padStart(3, '0')}`;
      } while (existingIds.has(id));
    }
    existingIds.add(id);

    const co = resolveCo(getField(rec, ['co', 'courseoutcome', 'outcome']), resolvedTopic.co);
    const difficulty = resolveDifficulty(getField(rec, ['difficulty', 'diff', 'level']));

    const explanation = getField(rec, ['explanation', 'solution', 'rationale']);
    const combinedHints = getField(rec, ['hints']);
    const splitHints = combinedHints
      ? combinedHints.split(/\s*\|\s*|\n/).map((h) => h.trim()).filter(Boolean)
      : [];

    const h1 = getField(rec, ['hint1', 'h1']) || splitHints[0] || `Recall the core concept for ${resolvedTopic.title}.`;
    const h2 = getField(rec, ['hint2', 'h2']) || splitHints[1] || `Identify the inputs/parameters in the question and apply the standard rule.`;
    const h3 = getField(rec, ['hint3', 'h3']) || splitHints[2] || (explanation || `Work out the intermediate values carefully before finalizing.`);
    const h4 = getField(rec, ['hint4', 'h4']) || splitHints[3] || (explanation || `Verify your final ${kind} answer against the question prompt.`);

    const aiGen = getField(rec, ['aigenerated', 'ai']).toLowerCase() === 'true' ? 'true' : 'false';

    outRows.push(
      [
        id,
        resolvedTopic.id,
        stem,
        kind,
        expected,
        difficulty,
        co,
        h1,
        h2,
        h3,
        h4,
        aiGen,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return {
    ok: true,
    canonicalCsv: `${outRows.join('\n')}\n`,
    count: outRows.length - 1,
  };
}
