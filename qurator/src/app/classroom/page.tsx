import { ClassroomHome } from '@/components/classroom/classroom-home';

export const metadata = {
  title: 'The Classroom',
  description: 'Teach, assign and track progress together. Synced with the Quobby app.',
  robots: { index: false, follow: false },
};

export default function ClassroomPage() {
  return <ClassroomHome />;
}
