import { ClassroomQuiz } from '@/components/classroom/classroom-quiz';

export const metadata = { title: 'Classroom quiz', robots: { index: false, follow: false } };

export default async function ClassroomQuizPage({ params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const { id, assignmentId } = await params;
  return <ClassroomQuiz classroomId={id} assignmentId={assignmentId} />;
}
