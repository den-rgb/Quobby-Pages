import { ClassroomStudy } from '@/components/classroom/classroom-study';

export const metadata = { title: 'Classroom study', robots: { index: false, follow: false } };

export default async function ClassroomStudyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; deckId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const [{ id, deckId }, { mode }] = await Promise.all([params, searchParams]);
  return <ClassroomStudy classroomId={id} deckId={deckId} mode={mode === 'typing' ? 'typing' : 'flashcards'} />;
}
