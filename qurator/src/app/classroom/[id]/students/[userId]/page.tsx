import { ClassroomStudentProgress } from '@/components/classroom/classroom-student';

export const metadata = { title: 'Student progress', robots: { index: false, follow: false } };

export default async function ClassroomStudentPage({ params }: { params: Promise<{ id: string; userId: string }> }) {
  const { id, userId } = await params;
  return <ClassroomStudentProgress classroomId={id} userId={userId} />;
}
