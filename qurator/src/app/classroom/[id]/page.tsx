import { ClassroomDetail } from '@/components/classroom/classroom-detail';

export const metadata = { title: 'Classroom', robots: { index: false, follow: false } };

export default async function ClassroomDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClassroomDetail classroomId={id} />;
}
