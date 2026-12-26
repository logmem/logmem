import { requireSpace } from '../../../../../lib/server/auth';
import { ChatPanel } from '../components/chat-panel';

export const dynamic = 'force-dynamic';

export default async function ChatPage({ params }: { params: Promise<{ space: string }> }) {
  const { space } = await params;
  await requireSpace(space, 'read');
  return <ChatPanel space={space} />;
}
