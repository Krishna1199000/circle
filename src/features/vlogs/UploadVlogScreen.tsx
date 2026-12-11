import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useRouter } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button, Chip, Header, Icon, Input, Screen, Text, color, hairline, radius, space, toast, themedStyles, MediaView } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useExploreHome } from '@/features/explore/api';
import { VLOG_CATEGORIES, duration, useCreateVlog } from './api';
import type { Vlog, VlogCategory } from '@/types/vlogs';

const MAX_MINUTES = 10;
/** Upload ceiling. Supabase's free plan refuses any file over 50 MB; raise this with the Pro plan. */
const MAX_VLOG_BYTES = 200_000_000;

interface Picked {
  uri: string;
  mime: string;
  durationS: number;
  thumbnail: string | null;
}

/** Upload a mini vlog: pick a clip, name it, tag where it was filmed so people can book it. */
export function UploadVlogScreen() {
  const router = useRouter();
  const create = useCreateVlog();
  const home = useExploreHome();
  const [video, setVideo] = useState<Picked | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<VlogCategory>('Nightlife');
  const [tagged, setTagged] = useState<Vlog['tagged']>(null);

  const tagOptions = useMemo(() => {
    const d = home.data;
    if (!d) return [];
    const events = [...d.tonight, ...d.concerts].map((e) => ({ kind: 'event' as const, id: e.id, title: e.title }));
    const venues = [...d.clubs, ...d.dining].map((v) => ({ kind: 'venue' as const, id: v.id, title: v.name }));
    const seen = new Set<string>();
    return [...events, ...venues].filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))).slice(0, 10);
  }, [home.data]);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: MAX_MINUTES * 60,
      // iPhone re-encodes to 720p while picking: about a third of the size of a 4K/1080p original,
      // so uploads finish on mobile data and every view costs less. Android sends the original.
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
    });
    if (result.canceled) return;
    const a = result.assets[0];
    const durationS = a.duration ? a.duration / 1000 : 0;
    if (durationS > MAX_MINUTES * 60 + 1) {
      toast(`Vlogs can be up to ${MAX_MINUTES} minutes.`, 'danger');
      return;
    }
    // Say so now, not after a long upload that the server would refuse anyway
    if (a.fileSize && a.fileSize > MAX_VLOG_BYTES) {
      toast(`That video is ${Math.round(a.fileSize / 1_000_000)} MB. Vlogs can be up to ${MAX_VLOG_BYTES / 1_000_000} MB, so trim it or record at 720p.`, 'danger');
      return;
    }
    let thumbnail: string | null = null;
    try {
      thumbnail = (await VideoThumbnails.getThumbnailAsync(a.uri, { time: Math.min(1500, (durationS * 1000) / 2), quality: 0.8 })).uri;
    } catch {
      thumbnail = null; // not supported on web; a default cover is used
    }
    haptics.light();
    setVideo({ uri: a.uri, mime: a.mimeType ?? 'video/mp4', durationS, thumbnail });
  };

  const publish = () => {
    if (!video) return;
    create.mutate(
      {
        title,
        description,
        category,
        videoUri: video.uri,
        videoMime: video.mime,
        thumbnailUri: video.thumbnail,
        durationS: video.durationS,
        tagged,
      },
      {
        onSuccess: (id) => {
          haptics.success();
          toast('Your vlog is up.');
          router.replace({ pathname: '/vlogs/watch/[id]', params: { id } });
        },
        onError: (e) => toast(friendlyError(e, "That didn't upload. Try again."), 'danger'),
      },
    );
  };

  return (
    <Screen
      scroll
      footer={<Button title="Publish" onPress={publish} loading={create.isPending} disabled={!video || !title.trim()} />}
    >
      <Header back overline="New vlog" title="Show them the night." />

      {video ? (
        <Animated.View entering={FadeIn.duration(300)}>
          <Pressable onPress={pick} style={styles.preview} accessibilityRole="button" accessibilityLabel="Choose a different video">
            {video.thumbnail ? <Image source={{ uri: video.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <MediaView style={styles.previewMeta}>
              <Icon name="video" size={16} />
              <Text variant="caption">{duration(video.durationS)}  ·  Tap to change</Text>
            </MediaView>
          </Pressable>
        </Animated.View>
      ) : (
        <Pressable onPress={pick} style={styles.picker} accessibilityRole="button" accessibilityLabel="Choose a video">
          <Icon name="upload" size={28} color={color.text.secondary} />
          <Text variant="bodyMedium">Choose a video</Text>
          <Text variant="caption" tone="tertiary">
            Up to {MAX_MINUTES} minutes. Landscape looks best.
          </Text>
        </Pressable>
      )}

      <View style={styles.fields}>
        <Input label="Title" value={title} onChangeText={setTitle} placeholder="Saturday at Basement 9" maxLength={80} />
        <Input
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="What made it a good night?"
          maxLength={500}
          multiline
        />
      </View>

      <Text variant="overline" tone="tertiary" style={styles.label}>
        Category
      </Text>
      <View style={styles.wrap}>
        {VLOG_CATEGORIES.filter((c): c is VlogCategory => c !== 'All').map((c) => (
          <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>

      <Text variant="overline" tone="tertiary" style={styles.label}>
        Filmed at
      </Text>
      <Text variant="caption" tone="tertiary" style={styles.hint}>
        Tagging the place lets people book it straight from your vlog.
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.railContent}>
        <Chip label="Nowhere" selected={!tagged} onPress={() => setTagged(null)} />
        {tagOptions.map((t) => (
          <Chip key={t.id} label={t.title} selected={tagged?.id === t.id} onPress={() => setTagged(t)} />
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  picker: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.strong,
    borderStyle: 'dashed',
  },
  preview: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    justifyContent: 'flex-end',
  },
  previewMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    margin: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  fields: {
    gap: space.lg,
    marginTop: space.xl,
  },
  label: {
    marginTop: space.xl,
    marginBottom: space.md,
  },
  hint: {
    marginTop: -space.sm,
    marginBottom: space.md,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  rail: {
    flexGrow: 0,
    marginHorizontal: -space.xl,
  },
  railContent: {
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingBottom: space.xl,
  },
}));
