import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { liveGet, liveGetOrThrow } from '@/lib/liveApi';
import { uploadFile } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import type {
  CampusGroup,
  CampusHome,
  CircleEvent,
  Fest,
  GroupMessage,
  Icebreakers,
  InvitesHome,
  Meme,
  MemeComment,
  MemeTemplate,
} from '@/types/social';

export const socialKeys = {
  invites: ['invites'] as const,
  ice: (other: string) => ['icebreakers', other] as const,
  memes: (tag: string) => ['memes', tag] as const,
  /** Ready-made memes from the open web (server/memes.js); under 'memes' so laughs patch them too */
  externalMemes: ['memes', '~external'] as const,
  meme: (id: string) => ['meme', id] as const,
  memeComments: (id: string) => ['meme', id, 'comments'] as const,
  templates: ['meme-templates'] as const,
  campus: ['campus'] as const,
  group: (id: string) => ['campus', 'group', id] as const,
  fest: (id: string) => ['campus', 'fest', id] as const,
  events: ['circle-events'] as const,
  event: (id: string) => ['circle-events', id] as const,
};

// ── Invites you host ──
export function useInvites() {
  return useQuery({ queryKey: socialKeys.invites, refetchInterval: 4000, queryFn: () => rpc<InvitesHome>('my_invites') });
}

export function useRespondGuest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { party_id: string; user_id: string; approve: boolean }) => rpc<string>('respond_guest', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.invites }),
  });
}

export function useInvitePeople() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { party_id: string; user_ids: string[] }) => rpc<number>('invite_people', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.invites }),
  });
}

// ── Icebreakers ──
export function useIcebreakers(other: string | null | undefined) {
  return useQuery({
    queryKey: socialKeys.ice(other ?? ''),
    enabled: !!other,
    staleTime: 5 * 60_000,
    queryFn: () => rpc<Icebreakers>('icebreakers', { other }),
  });
}

// ── Memes ──
export function useMemes(tag = 'all') {
  return useQuery({ queryKey: socialKeys.memes(tag), queryFn: () => rpc<Meme[]>('memes_feed', { tag }) });
}

/** Ready-made memes from the open web, shaped like Circle memes. They live only in this cache, not the database. */
interface ExternalMemeItem {
  id: string;
  image: string;
  title: string;
  source: string;
  link: string | null;
  tag: string;
  ups: number;
}

export const isExternalMeme = (id: string) => id.startsWith('ext-');

async function fetchExternalMemes(): Promise<Meme[]> {
  const body = await liveGet<{ items: ExternalMemeItem[] }>('memes/trending');
  return (body?.items ?? []).map((m) => ({
    id: m.id,
    image: m.image,
    top: '',
    bottom: '',
    template_id: null,
    author: { id: m.source, name: m.source, photo: null, is_me: false },
    laughs: m.ups,
    laughed: false,
    shares: 0,
    comment_count: 0,
    saved: false,
    created_at: '',
    tag: m.tag,
    external: { title: m.title, source: m.source, link: m.link },
  }));
}

/**
 * The Memes tab: what people on Circle made (newest first), then a long tail of trending memes so there's
 * always something to scroll. Circle memes show as soon as they arrive; the trending ones join when ready.
 */
export function useMemeFeed() {
  const mine = useMemes('all');
  const external = useQuery({ queryKey: socialKeys.externalMemes, staleTime: 30 * 60_000, queryFn: fetchExternalMemes });
  const data = useMemo(() => [...(mine.data ?? []), ...(external.data ?? [])], [mine.data, external.data]);
  return {
    data,
    isPending: data.length === 0 && (mine.isPending || external.isPending),
    isError: data.length === 0 && mine.isError && external.isError,
    isRefetching: mine.isRefetching || external.isRefetching,
    refetch: () => Promise.all([mine.refetch(), external.refetch()]),
  };
}

export function useMeme(id: string) {
  return useQuery({ queryKey: socialKeys.meme(id), queryFn: () => rpc<Meme>('meme_detail', { id }) });
}

export function useMemeTemplates() {
  return useQuery({
    queryKey: socialKeys.templates,
    staleTime: Infinity,
    // Imgflip's most-used templates (via Circle's server), most popular first
    queryFn: async () => (await liveGetOrThrow<{ items: MemeTemplate[] }>('meme-templates')).items,
  });
}

export function useLaugh() {
  const qc = useQueryClient();
  return useMutation({
    // Laughs on web memes stay on this phone: they aren't in the database
    mutationFn: async (id: string) => (isExternalMeme(id) ? true : rpc<boolean>('laugh_meme', { id })),
    // Optimistic: the laugh lands instantly
    onMutate: (id) => patchMeme(qc, id, (m) => ({ ...m, laughed: !m.laughed, laughs: m.laughs + (m.laughed ? -1 : 1) })),
  });
}

/** Flip a field on a meme everywhere it's cached (feeds and the single view) */
function patchMeme(qc: ReturnType<typeof useQueryClient>, id: string, fn: (m: Meme) => Meme) {
  qc.setQueriesData<Meme[]>({ queryKey: ['memes'] }, (list) => list?.map((m) => (m.id === id ? fn(m) : m)));
  qc.setQueryData<Meme>(socialKeys.meme(id), (m) => (m ? fn(m) : m));
}

export function useSaveMeme() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rpc<boolean>('save_meme', { id }),
    onMutate: (id) => patchMeme(qc, id, (m) => ({ ...m, saved: !m.saved })),
  });
}

export function useMemeComments(id: string, enabled: boolean) {
  return useQuery({
    queryKey: socialKeys.memeComments(id),
    enabled,
    refetchInterval: enabled ? 3000 : false,
    queryFn: () => rpc<MemeComment[]>('meme_comments', { id }),
  });
}

export function useAddMemeComment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => rpc<MemeComment>('add_meme_comment', { id, body }),
    onSuccess: (c) => {
      qc.setQueryData<MemeComment[]>(socialKeys.memeComments(id), (list) => [...(list ?? []), c]);
      patchMeme(qc, id, (m) => ({ ...m, comment_count: m.comment_count + 1 }));
    },
  });
}

export function useLikeMemeComment(memeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rpc<boolean>('like_meme_comment', { id }),
    onMutate: (id) =>
      qc.setQueryData<MemeComment[]>(socialKeys.memeComments(memeId), (list) =>
        list?.map((c) => (c.id === id ? { ...c, liked: !c.liked, likes: c.likes + (c.liked ? -1 : 1) } : c)),
      ),
  });
}

/** Words in an idea that suit a template; matched against the template's name. */
const TEMPLATE_HINTS: [RegExp, string[]][] = [
  [/drake/i, ['vs', 'instead', 'rather', 'prefer', 'better', 'no', 'yes', 'over']],
  [/distracted boyfriend/i, ['new', 'distracted', 'ignore', 'other', 'instead', 'when']],
  [/two buttons/i, ['or', 'choose', 'decide', 'either', 'both', 'dilemma']],
  [/change my mind/i, ['opinion', 'unpopular', 'fact', 'truth', 'hot', 'take']],
  [/this is fine/i, ['fine', 'okay', 'exam', 'deadline', 'burning', 'stress', 'monday']],
  [/expanding brain/i, ['smart', 'big', 'brain', 'level', 'genius']],
  [/left exit/i, ['exit', 'last', 'minute', 'swerve', 'suddenly', 'skip']],
  [/disaster girl/i, ['chaos', 'fire', 'burn', 'smile']],
  [/hide the pain/i, ['pain', 'smile', 'pretend', 'awkward', 'fine', 'broke']],
  [/one does not simply/i, ['simply', 'just', 'easy', 'cannot']],
  [/success kid/i, ['finally', 'won', 'success', 'made', 'got']],
  [/batman slapping/i, ['stop', 'shut', 'slap', 'no']],
  [/woman yelling at cat/i, ['yell', 'argue', 'fight', 'angry']],
];

const splitCaption = (idea: string) => {
  const t = idea.trim().replace(/\s+/g, ' ');
  const m = /^(.+?)\s+(vs\.?|but|when|then|and then|me:)\s+(.+)$/i.exec(t);
  if (m) return { top: m[1], bottom: /^vs\.?$/i.test(m[2]) ? m[3] : `${m[2]} ${m[3]}` };
  const words = t.split(' ');
  if (words.length > 8) return { top: words.slice(0, Math.ceil(words.length / 2)).join(' '), bottom: words.slice(Math.ceil(words.length / 2)).join(' ') };
  return { top: t, bottom: '' };
};

/** Turns an idea into three template + caption drafts, on the device (no AI call). */
export function useMemeIdeas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (idea: string) => {
      const templates = qc.getQueryData<MemeTemplate[]>(socialKeys.templates) ?? (await liveGetOrThrow<{ items: MemeTemplate[] }>('meme-templates')).items;
      const words = idea.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
      const scored = templates.map((t, i) => {
        const hints = TEMPLATE_HINTS.find(([re]) => re.test(t.name))?.[1] ?? [];
        const hits = words.filter((w) => hints.includes(w) || t.tags.includes(w)).length;
        // Ties go to the more popular template (Imgflip lists them by use)
        return { t, score: hits * 100 - i };
      });
      const { top, bottom } = splitCaption(idea);
      return scored
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map(({ t }) => ({ template_id: t.id, top, bottom }));
    },
  });
}

export function useCreateMeme() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (v: { image: string; top: string; bottom: string; template_id: string | null; local: boolean }) => {
      let image = v.image;
      if (v.local) {
        const path = await uploadFile({ bucket: 'meme-media', folder: userId ?? 'me', uri: v.image, contentType: 'image/jpeg' });
        image = supabase.storage.from('meme-media').getPublicUrl(path).data.publicUrl;
      }
      return rpc<Meme>('create_meme', { image, top: v.top, bottom: v.bottom, template_id: v.template_id });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['memes'] }),
  });
}

// ── Campus ──
export function useCampus() {
  return useQuery({ queryKey: socialKeys.campus, queryFn: () => rpc<CampusHome>('campus_home') });
}

export function useVerifyCampus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { campus_id: string | null; email: string }) => rpc<boolean>('verify_campus', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.campus }),
  });
}

export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; join: boolean }) => rpc<boolean>('join_group', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.campus }),
  });
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; kind: CampusGroup['kind']; about: string }) => rpc<CampusGroup>('create_group', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.campus }),
  });
}

export function useGroup(id: string) {
  return useQuery({
    queryKey: socialKeys.group(id),
    refetchInterval: 2000,
    queryFn: () => rpc<{ group: CampusGroup; messages: GroupMessage[] }>('group_detail', { id }),
  });
}

export function useSendGroupMessage(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => rpc<null>('send_group_message', { id, body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.group(id) }),
  });
}

export function useFest(id: string) {
  return useQuery({ queryKey: socialKeys.fest(id), queryFn: () => rpc<Fest>('fest_detail', { id }) });
}

export function useFestPass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; pass_id: string }) => rpc<boolean>('get_fest_pass', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['campus'] }),
  });
}

export function useFestSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rpc<string>('create_fest_squad', { id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['campus'] }),
  });
}

// ── Circle Presents ──
export function useCircleEvents() {
  return useQuery({ queryKey: socialKeys.events, queryFn: () => rpc<CircleEvent[]>('circle_events') });
}

export function useCircleEvent(id: string) {
  return useQuery({ queryKey: socialKeys.event(id), refetchInterval: 2500, queryFn: () => rpc<CircleEvent>('circle_event', { id }) });
}

export function useApplyCircleEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rpc<string>('apply_circle_event', { id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: socialKeys.events }),
  });
}

export function useSendSparks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; user_ids: string[] }) => rpc<{ user_id: string; first_name: string }[]>('send_sparks', v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: socialKeys.events });
      qc.invalidateQueries({ queryKey: ['circle'] });
      qc.invalidateQueries({ queryKey: ['scene'] });
    },
  });
}
