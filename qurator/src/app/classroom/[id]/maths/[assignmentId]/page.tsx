import { ClassroomMaths } from '@/components/classroom/classroom-maths';

export const metadata = { title: 'Maths task', robots: { index: false, follow: false } };

export default async function ClassroomMathsPage({ params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const { id, assignmentId } = await params;
  return <ClassroomMaths classroomId={id} assignmentId={assignmentId} />;
}
