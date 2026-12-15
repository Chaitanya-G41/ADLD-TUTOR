import misconceptionsJson from '../../../content/seed/misconceptions.json';
import syllabusJson from '../../../content/seed/syllabus.json';
import youtubeSourcesJson from '../../../content/seed/youtube-sources.json';
import { QUESTION_MISCONCEPTION_MAP } from './content/questionMisconceptions';
import type {
  MisconceptionCard,
  SyllabusData,
  SyllabusTopic,
  SyllabusUnit,
  YouTubeSource,
} from './types/domain';

export const syllabus = syllabusJson as SyllabusData;
export const units: SyllabusUnit[] = syllabus.units;
export const allTopics: SyllabusTopic[] = syllabus.units.flatMap((unit) => unit.topics);
export const youtubeSources = youtubeSourcesJson as YouTubeSource[];
export const misconceptions = misconceptionsJson as MisconceptionCard[];

export function findTopic(topicId: string | undefined): {
  unit: SyllabusUnit;
  topic: SyllabusTopic;
} | null {
  if (!topicId) return null;
  for (const unit of syllabus.units) {
    const topic = unit.topics.find((item) => item.id === topicId);
    if (topic) return { unit, topic };
  }
  return null;
}

export function findMisconception(id: string | null | undefined): MisconceptionCard | null {
  if (!id) return null;
  return misconceptions.find((item) => item.id === id) ?? null;
}

export function findMisconceptionForQuestion(
  questionId: string | undefined,
  topicId: string | undefined,
): MisconceptionCard | null {
  if (questionId) {
    const mappedId = QUESTION_MISCONCEPTION_MAP[questionId];
    const mappedCard = findMisconception(mappedId);
    if (mappedCard) return mappedCard;
  }
  if (topicId) {
    return misconceptions.find((item) => item.topicId === topicId) ?? null;
  }
  return null;
}
