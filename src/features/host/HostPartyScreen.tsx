import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeIn, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { Button, Chip, Divider, Header, Icon, Input, Screen, Text, ToggleRow, color, font, hairline, radius, space, toast, type IconName, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { DateChips, SlotChips, Stepper } from '@/features/explore/components';
import { nextDays, withSlot } from '@/features/explore/format';
import { shareInvite, useCreateParty } from '@/features/explore/api';
import { PlacePicker, areaFrom, type PickedPlace } from './PlacePicker';

const TIMES = ['7:00 PM', '8:00 PM', '9:00 PM', '10:00 PM', '11:00 PM'];
const ENDS = [
  { label: '3 hours', hours: 3 },
  { label: '5 hours', hours: 5 },
  { label: 'Till late', hours: 7 },
  { label: 'No end time', hours: 0 },
];
const ENTRY = [0, 300, 500, 1000];
const VIBES = ['House', 'Techno', 'Bollywood', 'Hip-hop', 'Chill', 'Games', 'Dinner', 'Pool'];
const MAX_PHOTOS = 6;

const linkIcon = (url: string): IconName =>
  /spotify\.com/.test(url) ? 'spotify' : /youtu\.?be/.test(url) ? 'youtube' : /instagram\.com/.test(url) ? 'instagram' : 'link';

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.block}>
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

/** Host a house party: photos, a host note, the place on a map, links, then the usual date, price and guest rules. */
export function HostPartyScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const club = kind === 'club';
  const router = useRouter();
  const create = useCreateParty();
  const days = useMemo(() => nextDays(14), []);
  const [photos, setPhotos] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(1);
  const [time, setTime] = useState<string | null>('9:00 PM');
  const [endsIdx, setEndsIdx] = useState(1);
  const [place, setPlace] = useState<PickedPlace | null>(null);
  const [area, setArea] = useState('');
  const [links, setLinks] = useState<{ title: string; url: string }[]>([]);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [capacity, setCapacity] = useState(20);
  const [entry, setEntry] = useState(0);
  const [vibe, setVibe] = useState<string[]>([]);
  const [byob, setByob] = useState(true);
  const [approval, setApproval] = useState(true);

  const ready = photos.length >= 1 && title.trim().length > 2 && !!place;

  const addPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      orderedSelection: true,
      quality: 0.85,
    });
    if (res.canceled) return;
    haptics.light();
    setPhotos((p) => [...p, ...res.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS));
  };

  const makeCover = (i: number) => {
    if (i === 0) return;
    haptics.selection();
    setPhotos((p) => [p[i], ...p.filter((_, j) => j !== i)]);
  };

  const onPlace = (p: PickedPlace | null) => {
    setPlace(p);
    setArea(p ? areaFrom(p.address) : '');
  };

  const addLink = () => {
    const raw = linkUrl.trim();
    if (!raw) return;
    const url = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
    setLinks((l) => [...l, { url, title: linkTitle.trim() }]);
    setLinkUrl('');
    setLinkTitle('');
    haptics.light();
  };

  const publish = () => {
    const starts = withSlot(days[day], time);
    const hours = ENDS[endsIdx].hours;
    const endsAt = hours ? new Date(Date.parse(starts) + hours * 3600_000).toISOString() : null;
    create.mutate(
      {
        title,
        host_note: note,
        starts_at: starts,
        ends_at: endsAt,
        area: area.trim() || (place ? areaFrom(place.address) : ''),
        place,
        links,
        capacity,
        entry,
        byob,
        approval,
        vibe,
        photos,
        kind: club ? 'club' : 'house',
      },
      {
        onSuccess: (party) => {
          haptics.success();
          toast('Your invite is ready.');
          router.replace({ pathname: '/explore/party/[id]', params: { id: party.id } });
          setTimeout(() => shareInvite(party), 900);
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };

  return (
    <Screen scroll footer={<Button title="Create invite" variant="brand" onPress={publish} loading={create.isPending} disabled={!ready} />}>
      <Header back overline={club ? 'Club night' : 'House party'} title={club ? 'Your night, your list' : 'Throw a house party'} />

      <Section title="Photos" hint={`At least 1, up to ${MAX_PHOTOS}. The first is the cover; tap another to make it the cover.`}>
        <View style={styles.photos}>
          {photos.map((uri, i) => (
            <Animated.View key={uri} entering={ZoomIn.duration(220)} layout={LinearTransition.springify().damping(20)} style={i === 0 ? styles.coverSlot : styles.slot}>
              <Pressable onPress={() => makeCover(i)} style={styles.fill} accessibilityRole="button" accessibilityLabel={i === 0 ? 'Cover photo' : `Photo ${i + 1}, make cover`}>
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
            <Pressable onPress={addPhotos} style={photos.length === 0 ? styles.coverSlotEmpty : styles.slotEmpty} accessibilityRole="button" accessibilityLabel="Add photos">
              <Icon name="plus" size={22} color={color.text.secondary} />
              <Text variant="caption" tone="secondary">
                {photos.length === 0 ? 'Add photos' : 'Add'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Section>

      <View style={styles.form}>
        <Input label="Name it" value={title} onChangeText={setTitle} placeholder="Rooftop & Records" maxLength={60} />

        <Section title="Host note" hint="What it’s about, who should come, what to bring.">
          <View style={styles.noteBox}>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="An evening where art meets chaos. Good music, dim lights, flowing conversations…"
              placeholderTextColor={color.text.tertiary}
              multiline
              maxLength={500}
              style={styles.note}
              accessibilityLabel="Host note"
            />
            <Text variant="caption" tone="tertiary" align="right">
              {note.length}/500
            </Text>
          </View>
        </Section>

        <Section title="When">
          <DateChips days={days} value={day} onChange={setDay} />
          <SlotChips slots={TIMES} value={time} onChange={setTime} />
          <View style={styles.chips}>
            {ENDS.map((e, i) => (
              <Chip key={e.label} label={e.label} selected={endsIdx === i} onPress={() => setEndsIdx(i)} />
            ))}
          </View>
        </Section>

        <Section title="Where" hint="Guests see the neighbourhood. The exact pin is shared once they’re going.">
          <PlacePicker value={place} onChange={onPlace} />
          {place ? <Input label="Shown publicly as" value={area} onChangeText={setArea} placeholder="Bandra West" maxLength={40} /> : null}
        </Section>

        <Section title="Links" hint="A playlist, a dress-code board, last year’s video.">
          {links.map((l, i) => (
            <Animated.View key={`${l.url}-${i}`} entering={FadeIn.duration(200)} style={styles.linkRow}>
              <Icon name={linkIcon(l.url)} size={20} />
              <View style={styles.flex}>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {l.title || l.url.replace(/^https?:\/\//, '').split('/')[0]}
                </Text>
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {l.url}
                </Text>
              </View>
              <Pressable onPress={() => setLinks((x) => x.filter((_, j) => j !== i))} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel="Remove link">
                <Icon name="close" size={16} color={color.text.secondary} />
              </Pressable>
            </Animated.View>
          ))}
          <Input value={linkUrl} onChangeText={setLinkUrl} placeholder="open.spotify.com/playlist/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          {linkUrl.trim() ? (
            <View style={styles.linkAdd}>
              <View style={styles.flex}>
                <Input value={linkTitle} onChangeText={setLinkTitle} placeholder="Title (optional)" maxLength={50} />
              </View>
              <Button title="Add" variant="secondary" size="md" onPress={addLink} />
            </View>
          ) : null}
        </Section>

        <Stepper label="Guests" value={capacity} min={5} max={150} increment={5} onChange={setCapacity} />

        <Section title="Entry">
          <View style={styles.chips}>
            {ENTRY.map((e) => (
              <Chip key={e} label={e === 0 ? 'Free' : `₹${e}`} selected={entry === e} onPress={() => setEntry(e)} />
            ))}
          </View>
        </Section>

        <Section title="Vibe">
          <View style={styles.chips}>
            {VIBES.map((v) => (
              <Chip
                key={v}
                label={v}
                kind="checkbox"
                selected={vibe.includes(v)}
                onPress={() => setVibe((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]))}
              />
            ))}
          </View>
        </Section>

        <View>
          <ToggleRow title="Approve every guest" description="People request to join; you say yes or no." value={approval} onChange={setApproval} />
          <Divider />
          <ToggleRow title="Bring your own drinks" value={byob} onChange={setByob} />
        </View>
      </View>
    </Screen>
  );
}

const SLOT = 96;

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  photos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  coverSlot: {
    width: SLOT * 2 + space.sm,
    height: SLOT * 2 + space.sm,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  slot: {
    width: SLOT,
    height: SLOT,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  coverSlotEmpty: {
    width: '100%',
    height: 200,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.strong,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  slotEmpty: {
    width: SLOT,
    height: SLOT,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: color.line.strong,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  coverTag: {
    position: 'absolute',
    left: space.sm,
    bottom: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.xs,
    backgroundColor: color.accent.primary,
  },
  coverText: {
    fontFamily: font.sansBold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.6,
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
  form: {
    marginTop: space.xl,
    gap: space.xxl,
    paddingBottom: space.xl,
  },
  block: {
    gap: space.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  noteBox: {
    padding: space.md,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  note: {
    minHeight: 110,
    fontFamily: font.sans,
    fontSize: 16,
    lineHeight: 23,
    color: color.text.primary,
    textAlignVertical: 'top',
    outlineWidth: 0,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  linkAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
}));
