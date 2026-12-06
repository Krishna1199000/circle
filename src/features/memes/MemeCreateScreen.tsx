import React, { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Button, Header, Icon, Input, Screen, Segmented, Skeleton, Text, color, font, radius, screenPadding, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useCreateMeme, useMemeIdeas, useMemeTemplates } from '@/features/social/api';
import { MemeView } from './MemeView';

type Mode = 'idea' | 'template' | 'upload';

interface Draft {
  image: string;
  template_id: string | null;
  local: boolean;
  top: string;
  bottom: string;
}

const SPARKS = ['when the DJ plays Bollywood at a techno night', 'group chat planning vs actually going out', 'me after one sip of the free shot', 'professor taking attendance at 8 AM'];

/** Make a meme: type an idea and pick a caption, choose a template, or upload your own pic. */
export function MemeCreateScreen() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const templates = useMemeTemplates();
  const ideas = useMemeIdeas();
  const create = useCreateMeme();
  const [mode, setMode] = useState<Mode>('idea');
  const [idea, setIdea] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const size = width - screenPadding * 2;
  const thumb = (size - space.sm * 2) / 3;
  const imageOf = (id: string) => templates.data?.find((t) => t.id === id)?.image ?? '';

  const memeIt = (text = idea) => {
    if (text.trim().length < 4) return;
    haptics.light();
    setIdea(text);
    ideas.mutate(text, {
      onSuccess: (list) => {
        const first = list[0];
        if (first) setDraft({ image: imageOf(first.template_id), template_id: first.template_id, local: false, top: first.top, bottom: first.bottom });
      },
    });
  };

  const upload = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true, aspect: [1, 1] });
    if (r.canceled) return;
    haptics.light();
    setDraft({ image: r.assets[0].uri, template_id: null, local: true, top: draft?.top ?? '', bottom: draft?.bottom ?? '' });
  };

  const post = () => {
    if (!draft) return;
    create.mutate(
      { image: draft.image, top: draft.top, bottom: draft.bottom, template_id: draft.template_id, local: draft.local },
      {
        onSuccess: () => {
          haptics.success();
          toast('Meme posted 💀');
          router.back();
        },
        onError: (e) => toast(friendlyError(e, "That didn't post."), 'danger'),
      },
    );
  };

  return (
    <Screen
      scroll
      footer={
        <Button title="Post meme" variant="brand" disabled={!draft || (!draft.top.trim() && !draft.bottom.trim())} loading={create.isPending} onPress={post} />
      }
    >
      <Header back overline="Memes" title="Meme it." />
      <Segmented
        value={mode}
        onChange={setMode}
        items={[
          { value: 'idea', label: 'From an idea' },
          { value: 'template', label: 'Templates' },
          { value: 'upload', label: 'Upload' },
        ]}
      />

      <View style={styles.block}>
        {mode === 'idea' ? (
          <Animated.View entering={reduce ? undefined : FadeIn} style={styles.gap}>
            <Input value={idea} onChangeText={setIdea} placeholder="what's the meme about?" maxLength={90} returnKeyType="go" onSubmitEditing={() => memeIt()} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sparksScroll} contentContainerStyle={styles.sparks}>
              {SPARKS.map((s) => (
                <Pressable key={s} onPress={() => memeIt(s)} style={styles.spark} accessibilityRole="button">
                  <Text variant="caption" numberOfLines={1}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button title="Meme it" variant="primary" icon={<Icon name="sparkle" size={16} color={color.text.inverse} />} disabled={idea.trim().length < 4} loading={ideas.isPending} onPress={() => memeIt()} />
            {ideas.data ? (
              <View style={styles.gap}>
                <Text variant="overline" tone="tertiary">
                  pick a caption
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sparksScroll} contentContainerStyle={styles.sparks}>
                  {ideas.data.map((v, i) => {
                    const on = draft?.top === v.top && draft?.bottom === v.bottom;
                    return (
                      <Animated.View key={i} entering={reduce ? undefined : FadeInDown.delay(i * 80).springify()}>
                        <Pressable
                          onPress={() => {
                            haptics.selection();
                            setDraft({ image: imageOf(v.template_id), template_id: v.template_id, local: false, top: v.top, bottom: v.bottom });
                          }}
                          style={[styles.option, on && styles.optionOn]}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                        >
                          <MemeView image={imageOf(v.template_id)} top={v.top} bottom={v.bottom} width={150} />
                        </Pressable>
                      </Animated.View>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </Animated.View>
        ) : mode === 'template' ? (
          <Animated.View entering={reduce ? undefined : FadeIn} style={styles.grid}>
            {templates.isPending
              ? [0, 1, 2].map((i) => <Skeleton key={i} width={thumb} height={thumb} corner={radius.sm} />)
              : (templates.data ?? []).map((t) => {
                  const on = draft?.template_id === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => {
                        haptics.selection();
                        setDraft({ image: t.image, template_id: t.id, local: false, top: draft?.top ?? 'top text', bottom: draft?.bottom ?? 'bottom text' });
                      }}
                      style={[styles.tpl, { width: thumb, height: thumb }, on && styles.optionOn]}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t.name}
                    >
                      <Image source={{ uri: t.image }} style={styles.tplImg} contentFit="cover" />
                    </Pressable>
                  );
                })}
          </Animated.View>
        ) : (
          <Pressable onPress={upload} style={styles.upload} accessibilityRole="button" accessibilityLabel="Pick a photo">
            <Icon name="upload" size={28} color={color.text.secondary} />
            <Text variant="bodyMedium">Pick a photo</Text>
            <Text variant="caption" tone="tertiary">
              squared up, captions on top
            </Text>
          </Pressable>
        )}
      </View>

      {draft ? (
        <Animated.View entering={reduce ? undefined : FadeInDown.springify().damping(18)} style={[styles.block, styles.gap]}>
          <Text variant="overline" tone="tertiary">
            preview
          </Text>
          <MemeView image={draft.image} top={draft.top} bottom={draft.bottom} width={size} />
          <Input label="Top text" value={draft.top} onChangeText={(top) => setDraft({ ...draft, top })} maxLength={80} />
          <Input label="Bottom text" value={draft.bottom} onChangeText={(bottom) => setDraft({ ...draft, bottom })} maxLength={80} />
        </Animated.View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  block: {
    marginTop: space.xl,
  },
  gap: {
    gap: space.md,
  },
  sparksScroll: {
    flexGrow: 0,
    marginHorizontal: -screenPadding,
  },
  sparks: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  spark: {
    maxWidth: 240,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  option: {
    borderRadius: radius.lg + 3,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  optionOn: {
    borderColor: color.accent.primary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  tpl: {
    borderRadius: radius.sm,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  tplImg: {
    width: '100%',
    height: '100%',
  },
  upload: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.line.strong,
  },
  title: {
    fontFamily: font.display,
  },
}));
