import { useRouter } from 'expo-router';
import { toast } from '@/ui';
import { rpc } from '@/lib/rpc';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useRespondRequest, useSendRequest } from '@/features/profile/api';
import { demoNotice, isDemo } from '@/features/demo/demo';

/** The three moves on a person: link up (request), accept theirs, or open the chat once you're in. */
export function useLinkUp() {
  const router = useRouter();
  const send = useSendRequest();
  const respond = useRespondRequest();

  // Demo people are previews: every move just says so
  const openChat = async (userId: string, conversationId?: string | null) => {
    if (isDemo(userId)) return demoNotice();
    const conv = conversationId ?? (await rpc<string | null>('conversation_with', { other: userId }).catch(() => null));
    if (conv) router.push({ pathname: '/chat/[id]', params: { id: conv } });
  };

  const request = (userId: string, note?: string) =>
    isDemo(userId) ? demoNotice() : send.mutate(
      { userId, note },
      {
        onSuccess: (state) => {
          haptics.success();
          if (state === 'connected') {
            toast("It's mutual. You can chat now 🎉");
            openChat(userId);
          } else toast('Request sent. Fingers crossed 🤞');
        },
        onError: (e) => toast(friendlyError(e, "Couldn't send that. Try again."), 'danger'),
      },
    );

  const accept = (requestId: string, userId: string) =>
    isDemo(userId) ? demoNotice() : respond.mutate(
      { requestId, accept: true, userId },
      {
        onSuccess: (conv) => {
          haptics.success();
          toast("You're linked. Say hi 👋");
          if (conv) router.push({ pathname: '/chat/[id]', params: { id: conv } });
        },
        onError: (e) => toast(friendlyError(e, 'That request has closed.'), 'danger'),
      },
    );

  const pass = (requestId: string, userId: string) => (isDemo(userId) ? demoNotice() : respond.mutate({ requestId, accept: false, userId }));

  return { request, accept, pass, openChat, pending: send.isPending || respond.isPending };
}
