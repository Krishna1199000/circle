import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import {
  Button,
  Chip,
  Header,
  Icon,
  IconButton,
  Input,
  Screen,
  Text,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  toast,
  themedStyles,
  reflow,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { VLOG_CATEGORIES } from '@/features/vlogs/api';
import { MontagePlayer } from './MontagePlayer';
import { posterFor, useCreateMontageVlog, useMemoriesHome, type PickedClip } from './api';
import type { MontageClip } from '@/types/memories';
import type { VlogCategory } from '@/types/vlogs';
import { count } from '@/lib/plural';

const MAX = 20;
const PHOTO_S = 2.8;
let seq = 0;
const key = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * "Make a vlog": the small moments of a big day (unboxing the bike, the first photo with it,
 * Mum on the back seat, the first ride) picked in order and stitched into one movie.
 */
export function CreateMontageScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const create = useCreateMontageVlog();
  const memories = useMemoriesHome();
  const [clips, setClips] = useState<PickedClip[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<VlogCategory>('Travel');
  const [preview, setPreview] = useState(false);

  const add = async (assets: ImagePicker.ImagePickerAsset[]) => {
    const room = MAX - clips.length;
    const picked = await Promise.all(
      assets.slice(0, room).map(async (a): Promise<PickedClip> => {
        const video = a.type === 'video';
        return {
          key: key(),
          type: video ? 'video' : 'photo',
          uri: a.uri,
          mime: a.mimeType ?? (video ? 'video/mp4' : 'image/jpeg'),
          durationS: video ? Math.min((a.duration ?? 5000) / 1000, 15) : PHOTO_S,
          poster: video ? await posterFor(a.uri) : null,
          caption: '',
        };
      }),
    );
    if (assets.length > room) toast(`A vlog can hold ${MAX} shots.`);
    haptics.light();
    setClips((c) => [...c, ...picked]);
    if (!selected && picked[0]) setSelected(picked[0].key);
  };

  const fromLibrary = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: MAX - clips.length,
      orderedSelection: true,
      quality: 0.85,
      videoMaxDuration: 60,
      // iPhone re-encodes clips to 720p while picking (smaller uploads, cheaper views)
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
    });
    if (!res.canceled) add(res.assets);
  };

  const fromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast('Allow the camera to shoot a moment.');
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.85, videoMaxDuration: 15 });
    if (!res.canceled) add(res.assets);
  };

  const fromMemories = () => {
    const recent = (memories.data?.moments ?? []).slice(0, Math.min(6, MAX - clips.length));
    if (!recent.length) return toast('No moments yet. Check in or send a snap first.');
    const picked: PickedClip[] = recent.reverse().map((m) => ({
      key: key(),
      type: m.video ? 'video' : 'photo',
      uri: m.video ?? m.image,
      mime: m.video ? 'video/mp4' : 'image/jpeg',
      durationS: m.video ? Math.min(m.duration_s ?? 5, 15) : PHOTO_S,
      poster: m.video ? m.image : null,
      caption: m.place,
    }));
    haptics.light();
    setClips((c) => [...c, ...picked]);
    if (!selected && picked[0]) setSelected(picked[0].key);
  };

  const move = (dir: -1 | 1) => {
    const i = clips.findIndex((c) => c.key === selected);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= clips.length) return;
    const next = [...clips];
    [next[i], next[j]] = [next[j], next[i]];
    haptics.selection();
    setClips(next);
  };

  const remove = () => {
    const i = clips.findIndex((c) => c.key === selected);
    const next = clips.filter((c) => c.key !== selected);
    setClips(next);
    setSelected(next[Math.min(i, next.length - 1)]?.key ?? null);
  };

  const setCaption = (text: string) => setClips((list) => list.map((c) => (c.key === selected ? { ...c, caption: text } : c)));

  const montage: MontageClip[] = clips.map((c) => ({
    id: c.key,
    type: c.type,
    uri: c.uri,
    poster: c.poster,
    duration_s: c.durationS,
    caption: c.caption.trim() || null,
  }));

  const publish = () =>
    create.mutate(
      { title: title.trim() || 'A day to remember', description: '', category, clips, tagged: null },
      {
        onSuccess: (id) => {
          haptics.success();
          toast('Your vlog is up.');
          router.replace({ pathname: '/vlogs/watch/[id]', params: { id } });
        },
        onError: (e) => toast(friendlyError(e, 'That didn’t upload. Try again.'), 'danger'),
      },
    );

  const current = clips.find((c) => c.key === selected);
  const total = Math.round(clips.reduce((t, c) => t + c.durationS, 0));
  const ready = clips.length >= 2;

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button title="Preview" variant="secondary" icon={<Icon name="play" size={16} filled />} onPress={() => setPreview(true)} disabled={!ready} style={styles.flex} />
          <Button title="Publish" variant="brand" onPress={publish} loading={create.isPending} disabled={!ready} style={styles.flex} />
        </View>
      }
    >
      <Header back overline="New vlog" title="Make a vlog" />
      <Text variant="secondary" tone="secondary" style={styles.lead}>
        Pick the small photos and clips from a big day, in order. Circle turns them into one movie, with titles and smooth motion.
      </Text>

      <View style={styles.sources}>
        {[
          { label: 'Photos & videos', icon: 'images' as const, on: fromLibrary },
          { label: 'Shoot now', icon: 'camera' as const, on: fromCamera },
          { label: 'From Memories', icon: 'memories' as const, on: fromMemories },
        ].map((s) => (
          <Pressable key={s.label} onPress={s.on} style={styles.source} accessibilityRole="button" accessibilityLabel={s.label}>
            <Icon name={s.icon} size={22} />
            <Text variant="caption" align="center">
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {clips.length > 0 ? (
        <Animated.View entering={FadeIn.duration(300)}>
          <View style={styles.stripHeader}>
            <Text variant="title">
              {clips.length} shot{clips.length === 1 ? '' : 's'}
            </Text>
            <Text variant="caption" tone="tertiary">
              About {total}s
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {clips.map((c, i) => (
              <Animated.View key={c.key} entering={FadeInRight.duration(250)} layout={reflow}>
                <Pressable onPress={() => setSelected(c.key)} style={[styles.shot, selected === c.key && styles.shotOn]} accessibilityRole="button" accessibilityLabel={`Shot ${i + 1}`}>
                  <Image source={{ uri: c.type === 'photo' ? c.uri : c.poster ?? c.uri }} style={styles.shotImage} contentFit="cover" />
                  <View style={styles.order}>
                    <Text style={styles.orderText}>{i + 1}</Text>
                  </View>
                  {c.type === 'video' ? (
                    <View style={styles.video}>
                      <Icon name="play" size={10} filled />
                    </View>
                  ) : null}
                </Pressable>
              </Animated.View>
            ))}
          </ScrollView>

          {current ? (
            <View style={styles.editor}>
              <Image source={{ uri: current.type === 'photo' ? current.uri : current.poster ?? current.uri }} style={[styles.big, { height: (width - screenPadding * 2) * 0.62 }]} contentFit="cover" />
              <Input value={current.caption} onChangeText={setCaption} placeholder="Caption (Mum’s first ride)" maxLength={60} />
              <View style={styles.tools}>
                <IconButton name="prev" onPress={() => move(-1)} accessibilityLabel="Move earlier" outlined />
                <IconButton name="chevron" onPress={() => move(1)} accessibilityLabel="Move later" outlined />
                <View style={styles.flex} />
                <Button title="Remove" variant="ghost" size="md" icon={<Icon name="trash" size={16} color={color.text.secondary} />} onPress={remove} />
              </View>
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      <View style={styles.fields}>
        <Input label="Title" value={title} onChangeText={setTitle} placeholder="The new ride" maxLength={80} />
        <Text variant="overline" tone="tertiary">
          Category
        </Text>
        <View style={styles.wrap}>
          {VLOG_CATEGORIES.filter((c): c is VlogCategory => c !== 'All').map((c) => (
            <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
          ))}
        </View>
      </View>

      <Modal visible={preview} animationType="slide" onRequestClose={() => setPreview(false)}>
        <SafeAreaView style={styles.previewRoot}>
          <View style={styles.previewBar}>
            <IconButton name="close" onPress={() => setPreview(false)} accessibilityLabel="Close preview" />
            <Text variant="overline" tone="secondary">
              Preview
            </Text>
            <View style={styles.barSpace} />
          </View>
          <View style={styles.previewBody}>
            {preview ? (
              <MontagePlayer clips={montage} title={title.trim() || 'A day to remember'} subtitle={count(clips.length, 'shot')} style={styles.previewPlayer} />
            ) : null}
          </View>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  lead: {
    marginTop: -space.md,
    marginBottom: space.xl,
  },
  sources: {
    flexDirection: 'row',
    gap: space.sm,
  },
  source: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  stripHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space.xl,
    marginBottom: space.md,
  },
  strip: {
    gap: space.sm,
  },
  shot: {
    width: 72,
    height: 96,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  shotOn: {
    borderColor: color.accent.text,
  },
  shotImage: {
    width: '100%',
    height: '100%',
    backgroundColor: color.bg.raised,
  },
  order: {
    position: 'absolute',
    top: space.xs,
    left: space.xs,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.onPhoto,
  },
  orderText: {
    fontSize: 11,
    lineHeight: 13,
    color: color.text.primary,
  },
  video: {
    position: 'absolute',
    right: space.xs,
    bottom: space.xs,
  },
  editor: {
    marginTop: space.lg,
    gap: space.md,
  },
  big: {
    width: '100%',
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
  },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  fields: {
    marginTop: space.xxl,
    gap: space.md,
    paddingBottom: space.xl,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  footer: {
    flexDirection: 'row',
    gap: space.sm,
  },
  previewRoot: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  previewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.sm,
  },
  barSpace: {
    width: 44,
  },
  previewBody: {
    flex: 1,
    padding: space.lg,
  },
  previewPlayer: {
    flex: 1,
  },
}));
