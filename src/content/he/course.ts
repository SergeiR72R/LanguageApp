import type { HeConjugation, MockExam, PlacementItem, RektionItem, Unit, UnitMore, VocabItem } from '../types';

// Hebrew course modules (loaded only for Hebrew profiles; see ../index.ts)
export const unitModules = import.meta.glob<{ unit: Unit }>('./{a1,a2,b1}/u*.ts', { eager: true });
export const wordModules = import.meta.glob<{ words: VocabItem[] }>('./{a1,a2,b1}/words/u*.ts', { eager: true });
export const moreModules = import.meta.glob<{ more: UnitMore }>('./{a1,a2,b1}/more/u*.ts', { eager: true });
// mock exams are large: loaded on demand
export const examModules = import.meta.glob<{ exam: MockExam }>('./exams/*.ts');
export const rektionModules = import.meta.glob<{ rektion: RektionItem[] }>('./rektion/*.ts', { eager: true });
export const conjugationModules = import.meta.glob<{ conjugations: HeConjugation[] }>('./conjugations/*.ts', { eager: true });
export const placementModules = import.meta.glob<{ placementItems: PlacementItem[] }>('./placement.ts', { eager: true });
