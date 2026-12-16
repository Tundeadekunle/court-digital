import { DocketHub } from '@/components/DocketHub';

interface CourtRoomPageProps {
  params: Promise<{ roomId: string }>;
}

export default async function CourtRoomPage({ params }: CourtRoomPageProps) {
  const { roomId } = await params;
  return <DocketHub initialRoomId={roomId} />;
}
