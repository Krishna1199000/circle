import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { Button, Chip, Divider, Header, Icon, IconButton, Input, Screen, Text, ToggleRow, color, font, hairline, radius, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useOwnProfile } from '@/features/auth/session';
import { useSaveStage, useStage } from './api';
import { ARTIST_KINDS, type ArtistKind } from '@/types/artists';

const MAX_PHOTOS = 8;
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface Draft {
  name: string;
  duration: string;
  price: string;
  description: string;
}
const emptyPkg = (): Draft => ({ name: '', duration: '', price: '', description: '' });

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View>
        <Text variant="title">{title}</Text>
        {hint ? (
          <Text variant="caption" tone="tertiary">
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Create or edit your Circle Stage profile: photos, what you do, packages, links, availability. */
export function StageEditScreen() {
  const router = useRouter();
  const me = useOwnProfile();
  const stage = useStage();
  const save = useSaveStage();
  const existing = stage.data?.artist ?? null;

  const [photos, setPhotos] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ArtistKind>('DJ');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [packages, setPackages] = useState<Draft[]>([emptyPkg()]);
  const [links, setLinks] = useState<{ title: string; url: string }[]>([]);
  const [linkUrl, setLinkUrl] = useState('');
  const [days, setDays] = useState<number[]>([5, 6]);
  const [travels, setTravels] = useState(true);
  const [equipment, setEquipment] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || stage.isPending) return;
    if (existing) {
      setPhotos(existing.photos);
      setName(existing.stage_name);
      setKind(existing.kind);
      setTags(existing.tags);
      setCity(existing.city);
      setBio(existing.bio);
      setPackages(existing.packages.map((p) => ({ name: p.name, duration: p.duration, price: String(p.price), description: p.description })));
      setLinks(existing.links.map((l) => ({ title: l.title, url: l.url })));
      setDays(existing.available_days);
      setTravels(existing.travels);
      setEquipment(existing.equipment);
    } else {
      setName(me.data?.first_name ?? '');
      setCity(me.data?.city ?? '');
    }
    setLoaded(true);
  }, [loaded, stage.isPending, existing, me.data]);

  const validPkgs = packages.filter((p) => p.name.trim() && Number(p.price) > 0);
  const ready = photos.length > 0 && name.trim().length > 1 && validPkgs.length > 0;

  const addPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - photos.length, quality: 0.85 });
    if (res.canceled) return;
    haptics.light();
    setPhotos((p) => [...p, ...res.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS));
  };

  const addTag = () => {
    const t = tagDraft.trim();
    if (!t || tags.includes(t) || tags.length >= 6) return;
    setTags([...tags, t]);
    setTagDraft('');
  };

  const setPkg = (i: number, patch: Partial<Draft>) => setPackages((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const submit = () =>
    save.mutate(
      {
        stage_name: name,
        kind,
        tags,
        city,
        bio,
        photos,
        links,
        packages: validPkgs.map((p) => ({ name: p.name.trim(), duration: p.duration.trim() || '2 hours', price: Number(p.price), description: p.description.trim() })),
        travels,
        equipment,
        available_days: days,
      },
      {
        onSuccess: () => {
          haptics.success();
          toast(existing ? 'Saved.' : 'You’re live on Circle Stage.');
          router.replace('/stage');
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );

  return (
    <Screen scroll footer={<Button title={existing ? 'Save changes' : 'Go live on Stage'} variant="brand" onPress={submit} loading={save.isPending} disabled={!ready} />}>
      <Header back overline="Circle Stage" title={existing ? 'Edit your Stage' : 'Your artist profile'} />

      <Section title="Photos" hint={`1 to ${MAX_PHOTOS}. The first is your cover. Show yourself performing.`}>
        <View style={styles.photos}>
          {photos.map((uri, i) => (
            <Animated.View key={uri} entering={ZoomIn.duration(200)} layout={LinearTransition.springify().damping(20)} style={styles.photo}>
              <Pressable
                onPress={() => i > 0 && setPhotos((p) => [p[i], ...p.filter((_, j) => j !== i)])}
                style={styles.fill}
                accessibilityRole="button"
                accessibilityLabel={i === 0 ? 'Cover photo' : 'Make cover'}
              >
                <Image source={{ uri }} style={styles.fill} contentFit="cover" />
              </Pressable>
              {i === 0 ? (
                <View style={styles.coverTag}>
                  <Text style={styles.coverText}>COVER</Text>
                </View>
              ) : null}
              <Pressable onPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} style={styles.remove} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel="Remove photo">
                <Icon name="close" size={12} />
              </Pressable>
            </Animated.View>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <Pressable onPress={addPhotos} style={styles.add} accessibilityRole="button" accessibilityLabel="Add photos">
              <Icon name="plus" size={22} color={color.text.secondary} />
            </Pressable>
          ) : null}
        </View>
      </Section>

      <Section title="Who you are">
        <Input label="Stage name" value={name} onChangeText={setName} placeholder="DJ NYX" maxLength={40} />
        <View style={styles.chips}>
          {ARTIST_KINDS.map((k) => (
            <Chip key={k} label={k} selected={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
        <Input label="City" value={city} onChangeText={setCity} placeholder="Mumbai" maxLength={40} />
        <View style={styles.bioBox}>
          <TextInput
            value={bio}
            onChangeText={setBio}
            placeholder="What you play, where you’ve played, what a night with you feels like."
            placeholderTextColor={color.text.tertiary}
            multiline
            maxLength={400}
            style={styles.bio}
            accessibilityLabel="Bio"
          />
        </View>
      </Section>

      <Section title="Style" hint="Up to 6: genres, what you’re known for.">
        <View style={styles.chips}>
          {tags.map((t) => (
            <Pressable key={t} onPress={() => setTags(tags.filter((x) => x !== t))} style={styles.tag} accessibilityRole="button" accessibilityLabel={`Remove ${t}`}>
              <Text variant="secondaryMedium">{t}</Text>
              <Icon name="close" size={12} color={color.text.secondary} />
            </Pressable>
          ))}
        </View>
        <Input value={tagDraft} onChangeText={setTagDraft} placeholder="Techno, Bollywood, Acoustic…" onSubmitEditing={addTag} returnKeyType="done" trailing={<IconButton name="plus" size={18} onPress={addTag} accessibilityLabel="Add style" />} />
      </Section>

      <Section title="Packages" hint="What people can book, and for how much.">
        {packages.map((p, i) => (
          <Animated.View key={i} entering={FadeIn.duration(200)} style={styles.pkg}>
            <View style={styles.pkgHead}>
              <Text variant="overline" tone="tertiary" style={styles.flex}>
                Package {i + 1}
              </Text>
              {packages.length > 1 ? (
                <Pressable onPress={() => setPackages((l) => l.filter((_, j) => j !== i))} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel="Remove package">
                  <Icon name="trash" size={16} color={color.text.secondary} />
                </Pressable>
              ) : null}
            </View>
            <Input value={p.name} onChangeText={(t) => setPkg(i, { name: t })} placeholder="Headline set" maxLength={40} />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Input value={p.duration} onChangeText={(t) => setPkg(i, { duration: t })} placeholder="3 hours" maxLength={20} />
              </View>
              <View style={styles.flex}>
                <Input value={p.price} onChangeText={(t) => setPkg(i, { price: t.replace(/[^0-9]/g, '') })} placeholder="25000" prefix="₹" keyboardType="number-pad" maxLength={7} />
              </View>
            </View>
            <Input value={p.description} onChangeText={(t) => setPkg(i, { description: t })} placeholder="What’s included" maxLength={120} />
          </Animated.View>
        ))}
        {packages.length < 4 ? (
          <Button title="Add a package" variant="ghost" size="md" icon={<Icon name="plus" size={16} color={color.text.secondary} />} onPress={() => setPackages((l) => [...l, emptyPkg()])} />
        ) : null}
      </Section>

      <Section title="Your work" hint="A mix, a video, your Instagram.">
        {links.map((l, i) => (
          <View key={`${l.url}-${i}`} style={styles.linkRow}>
            <Icon name="link" size={18} />
            <Text variant="secondary" numberOfLines={1} style={styles.flex}>
              {l.url}
            </Text>
            <Pressable onPress={() => setLinks((x) => x.filter((_, j) => j !== i))} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel="Remove link">
              <Icon name="close" size={16} color={color.text.secondary} />
            </Pressable>
          </View>
        ))}
        <Input
          value={linkUrl}
          onChangeText={setLinkUrl}
          placeholder="soundcloud.com/you"
          autoCapitalize="none"
          keyboardType="url"
          trailing={
            <IconButton
              name="plus"
              size={18}
              onPress={() => {
                const raw = linkUrl.trim();
                if (!raw) return;
                setLinks((x) => [...x, { title: '', url: /^https?:\/\//.test(raw) ? raw : `https://${raw}` }]);
                setLinkUrl('');
              }}
              accessibilityLabel="Add link"
            />
          }
        />
      </Section>

      <Section title="When you play" hint="Days you take bookings. You can still decline any request.">
        <View style={styles.days}>
          {DAYS.map((d, i) => {
            const on = days.includes(i);
            return (
              <Pressable
                key={i}
                onPress={() => setDays((x) => (on ? x.filter((y) => y !== i) : [...x, i].sort()))}
                style={[styles.day, on && styles.dayOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={DAY_NAMES[i]}
              >
                <Text variant="secondaryMedium" tone={on ? 'onAccent' : 'secondary'}>
                  {d}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View>
          <ToggleRow title="I bring my own equipment" description="Sound, decks, instruments or cameras" value={equipment} onChange={setEquipment} />
          <Divider />
          <ToggleRow title="I travel across the city" value={travels} onChange={setTravels} />
        </View>
      </Section>

      <Text variant="caption" tone="tertiary" style={styles.terms}>
        Your Stage page is public on Circle. We review new artists and add a verified seal. Your personal profile stays private.
      </Text>
    </Screen>
  );
}

const PHOTO = 92;

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  section: {
    gap: space.md,
    marginTop: space.xl,
  },
  photos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  photo: {
    width: PHOTO,
    height: PHOTO * 1.25,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  add: {
    width: PHOTO,
    height: PHOTO * 1.25,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: color.line.strong,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverTag: {
    position: 'absolute',
    left: space.xs,
    bottom: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.xs,
    backgroundColor: color.accent.primary,
  },
  coverText: {
    fontFamily: font.sansBold,
    fontSize: 9,
    lineHeight: 14,
    letterSpacing: 0.5,
    color: color.accent.on,
  },
  remove: {
    position: 'absolute',
    top: space.xs,
    right: space.xs,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.onPhoto,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  bioBox: {
    padding: space.md,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  bio: {
    minHeight: 96,
    fontFamily: font.sans,
    fontSize: 16,
    lineHeight: 23,
    color: color.text.primary,
    textAlignVertical: 'top',
    outlineWidth: 0,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: 36,
    borderRadius: radius.full,
    backgroundColor: color.bg.elevated,
  },
  pkg: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  pkgHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: space.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
  },
  days: {
    flexDirection: 'row',
    gap: space.sm,
  },
  day: {
    flex: 1,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  dayOn: {
    backgroundColor: color.accent.primary,
    borderColor: color.text.primary,
  },
  terms: {
    marginTop: space.xl,
    marginBottom: space.xl,
  },
}));
