import syllabusSeed from '../../../content/seed/syllabus.json';

export interface SyllabusUnit {
  id: string;
  title: string;
  topics: string[];
}

export const units: SyllabusUnit[] = syllabusSeed;


