import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Chip, Divider, Header, Icon, IconButton, Input, Skeleton, StateView, Text, ToggleRow, color, hairline, radius, screenPadding, space, themedStyles, toast } from '@/ui';
import { haptics } from '@/lib/haptics';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { DateChips, Stepper } from '@/features/explore/components';
import { nextDays } from '@/features/explore/format';
import type { AdminNight, ClubAdminHome, EntryKind, NightDraft } from '@/types/clubs';
import { uploadClubImage, useClubAdmin, useSaveNight } from '../api';

type EntryDraft = NightDraft['entries'][number] & { key: string; until: string | null };

const PRESETS: { kind: EntryKind; label: string; people: number; price: number; redeemable: boolean; quota: number; until: string | null }[] = [
  { kind: 'stag', label: 'Stag', people: 1, price: 1500, redeemable: true, quota: 100, until: null },
  { kind: 'couple', label: 'Couple', people: 2, price: 2000, redeemable: true, quota: 100, until: null },
  { kind: 'ladies', label: 'Ladies', people: 1, price: 0, redeemable: false, quota: 100, until: '23:00' },
  { kind: 'guestlist', label: 'Guestlist', people: 1, price: 0, redeemable: false, quota: 50, until: '23:30' },
  { kind: 'group', label: 'Group of 4', people: 4, price: 5000, redeemable: true, quota: 25, until: null },
];

const STARTS = ['20:00', '21:00', '22:00', '23:00'];
const ENDS = ['01:00', '02:00', '03:00', '04:00'];
const UNTIL = [null, '22:30', '23:00', '23:30', '00:00'];
const DEPOSITS = [0, 10, 25, 50];

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const label12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`;
};
/** A clock time on the night of `day`: times before noon belong to the morning after. */
function onNight(day: Date, t: string) {
  const [h, m] = t.split(':').map(Number);
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
  if (h < 12) d.setDate(d.getDate() + 1);
  return d;
}
let seq = 0;
const key = () => `e${++seq}`;

export function NightEditorScreen() {
  const { venue, id } = useLocalSearchParams<{ venue: string; id?: string }>();
  const admin = useClubAdmin(venue);
  if (!admin.data) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.content}>
          <Header back />
          {admin.isError ? (
            <StateView title={friendlyError(admin.error, "Couldn't load this club.")} actionLabel="Try again" onAction={() => admin.refetch()} />
          ) : (
            <Skeleton height={220} corner={radius.lg} />
          )}
        </View>
      </SafeAreaView>
    );
  }
  return <NightForm venue={venue} home={admin.data} existing={id ? admin.data.nights.find((n) => n.id === id) : undefined} />;
}

function NightForm({ venue, home, existing }: { venue: string; home: ClubAdminHome; existing?: AdminNight }) {
  const router = useRouter();
  const save = useSaveNight(venue);

  // Seed the form once from the existing night (or sensible defaults for a new one)
  const seed = useMemo(() => {
    const start = existing ? new Date(existing.starts_at) : null;
    const day = start ? new Date(start.getFullYear(), start.getMonth(), start.getDate() - (start.getHours() < 12 ? 1 : 0)) : null;
    return {
      day,
      start: start ? hm(start) : '22:00',
      end: existing ? hm(new Date(existing.ends_at)) : '03:00',
      title: existing?.title ?? '',
      lineup: existing?.lineup ?? '',
      notes: existing?.notes ?? '',
      image: existing?.image ?? null,
      deposit: existing?.deposit_pct ?? 0,
      tablesOpen: existing?.tables_open ?? true,
      status: existing?.status === 'draft' ? ('draft' as const) : ('live' as const),
      entries: (existing?.entries ?? []).map<EntryDraft>((e) => ({
        key: key(),
        id: e.id,
        kind: e.kind,
        label: e.label,
        people: e.people,
        price: e.price,
        redeemable: e.redeemable,
        quota: e.quota,
        valid_until: e.valid_until,
        until: e.valid_until ? hm(new Date(e.valid_until)) : null,
      })),
    };
  }, [existing]);

  const days = useMemo(() => {
    const list = nextDays(30);
    if (seed.day && !list.some((d) => d.toDateString() === seed.day!.toDateString())) list.unshift(seed.day);
    return list;
  }, [seed.day]);

  const [dayIdx, setDayIdx] = useState(() => (seed.day ? days.findIndex((d) => d.toDateString() === seed.day!.toDateString()) : 0));
  const [start, setStart] = useState(seed.start);
  const [end, setEnd] = useState(seed.end);
  const [title, setTitle] = useState(seed.title);
  const [lineup, setLineup] = useState(seed.lineup);
  const [notes, setNotes] = useState(seed.notes);
  const [image, setImage] = useState<string | null>(seed.image);
  const [uploading, setUploading] = useState(false);
  const [deposit, setDeposit] = useState(seed.deposit);
  const [tablesOpen, setTablesOpen] = useState(seed.tablesOpen);
  const [status, setStatus] = useState<'live' | 'draft'>(seed.status);
  const [entries, setEntries] = useState<EntryDraft[]>(seed.entries);

  const day = days[Math.max(0, dayIdx)];
  const startsAt = onNight(day, start);
  let endsAt = onNight(day, end);
  if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000);

  const patch = (k: string, p: Partial<EntryDraft>) => setEntries((list) => list.map((e) => (e.key === k ? { ...e, ...p } : e)));

  const addPreset = (p: (typeof PRESETS)[number]) => {
    haptics.selection();
    setEntries((list) => [...list, { key: key(), kind: p.kind, label: p.label, people: p.people, price: p.price, redeemable: p.redeemable, quota: p.quota, valid_until: null, until: p.until }]);
  };

  const pickPoster = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [16, 9] });
    if (res.canceled || !res.assets[0]) return;
    setUploading(true);
    try {
      setImage(await uploadClubImage(venue, res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg'));
    } catch (e) {
      toast(friendlyError(e, "Couldn't upload that photo."), 'danger');
    } finally {
      setUploading(false);
    }
  };

  const payload = (st: NightDraft['status']): NightDraft => ({
    id: existing?.id,
    title: title.trim(),
    lineup: lineup.trim(),
    notes: notes.trim(),
    image,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    deposit_pct: deposit,
    tables_open: tablesOpen,
    status: st,
    entries: entries.map((e) => ({
      id: e.id,
      kind: e.kind,
      label: e.label.trim() || 'Entry',
      people: e.people,
      price: Math.max(0, Math.round(e.price)),
      redeemable: e.price > 0 && e.redeemable,
      quota: Math.max(0, Math.round(e.quota)),
      valid_until: e.until ? onNight(day, e.until).toISOString() : null,
    })),
  });

  const submit = (st: NightDraft['status'] = status) =>
    save.mutate(payload(st), {
      onSuccess: () => {
        haptics.success();
        toast(st === 'cancelled' ? 'Night cancelled.' : st === 'draft' ? 'Saved as a draft.' : 'Saved. Guests can book it now.');
        router.back();
      },
      onError: (e) => toast(friendlyError(e, "Couldn't save the night."), 'danger'),
    });

  const cancelNight = async () => {
    if (!(await confirm('Cancel this night?', 'It disappears from Circle. People who booked keep their pass marked cancelled, so let them know.', 'Cancel night'))) return;
    submit('cancelled');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Header back overline={home.venue.name} title={existing ? 'Edit night' : 'New night'} />

        <Section title="When">
          <DateChips days={days} value={Math.max(0, dayIdx)} onChange={setDayIdx} />
          <Text variant="caption" tone="tertiary">
            Doors open
          </Text>
          <View style={styles.chips}>
            {STARTS.map((t) => (
              <Chip key={t} label={label12(t)} selected={start === t} onPress={() => setStart(t)} />
            ))}
          </View>
          <Text variant="caption" tone="tertiary">
            Last entry / close
          </Text>
          <View style={styles.chips}>
            {ENDS.map((t) => (
              <Chip key={t} label={label12(t)} selected={end === t} onPress={() => setEnd(t)} />
            ))}
          </View>
        </Section>

        <Section title="The night">
          <Input label="Name" value={title} onChangeText={setTitle} placeholder="Techno Saturdays" maxLength={80} />
          <Input label="Line-up" value={lineup} onChangeText={setLineup} placeholder="DJ names, live acts" maxLength={200} />
          <Input
            label="House rules"
            value={notes}
            onChangeText={setNotes}
            placeholder="Dress code, age limit, stag policy"
            maxLength={500}
            multiline
          />
          <Pressable onPress={pickPoster} style={styles.poster} accessibilityRole="button" accessibilityLabel="Add a poster">
            {image ? (
              <Image source={{ uri: image }} style={styles.posterImg} contentFit="cover" />
            ) : (
              <View style={styles.posterEmpty}>
                <Icon name="image" size={22} color={color.text.secondary} />
                <Text variant="caption" tone="secondary">
                  {uploading ? 'Uploading…' : 'Add a poster (optional)'}
                </Text>
              </View>
            )}
          </Pressable>
        </Section>

        <Section title="Entry">
          {entries.length === 0 ? (
            <Text variant="secondary" tone="tertiary">
              No entry types yet. Add the ones you sell at the door.
            </Text>
          ) : (
            entries.map((e, i) => (
              <View key={e.key} style={styles.entry}>
                {i > 0 ? <Divider vertical={space.sm} /> : null}
                <View style={styles.entryHead}>
                  <View style={styles.flex}>
                    <Input value={e.label} onChangeText={(v) => patch(e.key, { label: v })} maxLength={40} placeholder="Name" />
                  </View>
                  <IconButton name="trash" size={18} onPress={() => setEntries((l) => l.filter((x) => x.key !== e.key))} accessibilityLabel={`Remove ${e.label}`} />
                </View>
                <View style={styles.pair}>
                  <View style={styles.flex}>
                    <Input
                      label="Price"
                      prefix="₹"
                      keyboardType="number-pad"
                      value={String(e.price)}
                      onChangeText={(v) => patch(e.key, { price: Number(v.replace(/\D/g, '')) || 0 })}
                      hint={e.price === 0 ? 'Free' : undefined}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Input
                      label="How many"
                      keyboardType="number-pad"
                      value={String(e.quota)}
                      onChangeText={(v) => patch(e.key, { quota: Math.min(5000, Number(v.replace(/\D/g, '')) || 0) })}
                      hint={existing?.entries.find((x) => x.id === e.id)?.sold ? `${existing.entries.find((x) => x.id === e.id)!.sold} sold` : undefined}
                    />
                  </View>
                </View>
                <Stepper label="People per entry" value={e.people} min={1} max={10} onChange={(v) => patch(e.key, { people: v })} />
                {e.price > 0 ? (
                  <ToggleRow
                    title="Redeemable on food & drinks"
                    description="The cover comes back as credit at the bar."
                    value={e.redeemable}
                    onChange={(v) => patch(e.key, { redeemable: v })}
                  />
                ) : null}
                <Text variant="caption" tone="tertiary">
                  Valid
                </Text>
                <View style={styles.chips}>
                  {UNTIL.map((t) => (
                    <Chip key={t ?? 'all'} label={t ? `Before ${label12(t)}` : 'All night'} selected={e.until === t} onPress={() => patch(e.key, { until: t })} />
                  ))}
                </View>
              </View>
            ))
          )}
          <View style={styles.chips}>
            {PRESETS.map((p) => (
              <Chip key={p.label} label={`+ ${p.label}`} onPress={() => addPreset(p)} />
            ))}
          </View>
        </Section>

        <Section title="Tables">
          <ToggleRow
            title="Take table bookings"
            description={home.tables.length ? `${home.tables.length} tables on your floor map.` : 'Draw your floor map first, in the Floor tab.'}
            value={tablesOpen}
            onChange={setTablesOpen}
          />
          {tablesOpen ? (
            <>
              <Text variant="caption" tone="tertiary">
                Ask for part of the minimum spend at the door
              </Text>
              <View style={styles.chips}>
                {DEPOSITS.map((d) => (
                  <Chip key={d} label={d === 0 ? 'Nothing up front' : `${d}%`} selected={deposit === d} onPress={() => setDeposit(d)} />
                ))}
              </View>
            </>
          ) : null}
        </Section>

        <Section title="Show it on Circle">
          <View style={styles.chips}>
            <Chip label="Live: guests can book" selected={status === 'live'} onPress={() => setStatus('live')} />
            <Chip label="Draft: only your team sees it" selected={status === 'draft'} onPress={() => setStatus('draft')} />
          </View>
        </Section>

        <Button title={existing ? 'Save changes' : 'Create night'} onPress={() => submit()} loading={save.isPending} disabled={uploading} />
        {existing && existing.status !== 'cancelled' ? <Button title="Cancel this night" variant="ghost" onPress={cancelNight} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="tertiary">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  content: { paddingHorizontal: screenPadding, paddingBottom: space.xxxl, gap: space.lg },
  section: { gap: space.md, paddingTop: space.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  poster: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: hairline,
    borderColor: color.line.subtle,
    aspectRatio: 16 / 9,
  },
  posterImg: { width: '100%', height: '100%' },
  posterEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, backgroundColor: color.bg.raised },
  entry: { gap: space.md },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
}));
