import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Divider, Header, Icon, IconButton, Input, Sheet, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles, toast } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import type { MenuItem } from '@/types/explore';
import { useSaveMenu, useVenueExtras } from '../api';

type Row = MenuItem & { key: string; priceText: string };

let seq = 0;
const newKey = () => `m${++seq}`;
const toRow = (m: MenuItem): Row => ({ ...m, key: newKey(), priceText: m.price === null ? '' : String(m.price) });

/**
 * "Paste your menu": one dish per line, a price anywhere on the line, and a line ending in ":" starts
 * a section. "Starters:" / "Paneer tikka  ₹420" / "LIIT - 650".
 */
function parsePasted(text: string): Row[] {
  let section = '';
  const rows: Row[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (/:$/.test(line) && line.length <= 31) {
      section = line.slice(0, -1).trim();
      continue;
    }
    const money = /(?:₹|rs\.?|inr)?\s*(\d{2,6})(?:\s*\/-)?\s*$/i.exec(line);
    const name = (money ? line.slice(0, money.index) : line).replace(/[\s\-–—.:|]+$/, '').trim().slice(0, 60);
    if (!name) continue;
    rows.push({ key: newKey(), section, name, price: money ? Number(money[1]) : null, priceText: money ? money[1] : '', note: '', signature: false });
  }
  return rows;
}

export function MenuEditorScreen() {
  const { venue, name } = useLocalSearchParams<{ venue: string; name?: string }>();
  const router = useRouter();
  const extras = useVenueExtras(venue, null);
  const save = useSaveMenu(venue);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');

  useEffect(() => {
    if (rows === null && extras.data) setRows(extras.data.menu.map(toRow));
  }, [extras.data, rows]);

  if (!extras.data || rows === null) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <Header back title="Menu" />
          {extras.isError ? (
            <StateView title={friendlyError(extras.error, "Couldn't load the menu.")} actionLabel="Try again" onAction={() => extras.refetch()} />
          ) : (
            <Skeleton height={220} corner={radius.lg} />
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (!extras.data.can_edit) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <Header back title="Menu" />
          <StateView icon="lock" title="Only the venue's owners and managers can edit its menu." />
        </View>
      </SafeAreaView>
    );
  }

  const update = (key: string, patch: Partial<Row>) => setRows((list) => (list ?? []).map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: string) => setRows((list) => (list ?? []).filter((r) => r.key !== key));
  const add = () => setRows((list) => [...(list ?? []), { key: newKey(), section: list?.[list.length - 1]?.section ?? '', name: '', price: null, priceText: '', note: '', signature: false }]);
  const picks = rows.filter((r) => r.signature).length;

  const submit = () => {
    const items: MenuItem[] = rows
      .filter((r) => r.name.trim())
      .map((r) => ({ section: r.section.trim(), name: r.name.trim(), price: /^\d{1,7}$/.test(r.priceText) ? Number(r.priceText) : null, note: r.note.trim(), signature: r.signature }));
    save.mutate(items, {
      onSuccess: () => {
        haptics.success();
        toast('Menu saved');
        router.back();
      },
      onError: (e) => toast(friendlyError(e, "Couldn't save the menu.")),
    });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <Header back overline={name} title="Menu" />
          <Text variant="secondary" tone="secondary">
            Star up to 6 best sellers: they open your venue page as “What to order”. Everything else shows under Menu.
          </Text>
          <View style={styles.tools}>
            <Button title="Paste a list" variant="secondary" size="md" onPress={() => setPasteOpen(true)} />
            <Button title="Add a dish" variant="ghost" size="md" onPress={add} />
          </View>

          {rows.length === 0 ? <StateView icon="dining" title="No dishes yet." body="Add them one by one, or paste your menu as a list." /> : null}

          {rows.map((r, i) => (
            <View key={r.key} style={styles.item}>
              {i ? <Divider /> : null}
              <View style={styles.itemHead}>
                <Pressable
                  onPress={() => {
                    if (!r.signature && picks >= 6) return toast('Six best sellers at most');
                    haptics.light();
                    update(r.key, { signature: !r.signature });
                  }}
                  hitSlop={10}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: r.signature }}
                  accessibilityLabel="Best seller"
                >
                  <Icon name="star" size={22} filled={r.signature} color={r.signature ? color.accent.primary : color.text.tertiary} />
                </Pressable>
                <View style={styles.flex}>
                  <Input value={r.name} onChangeText={(t) => update(r.key, { name: t })} placeholder="Dish or drink" maxLength={60} />
                </View>
                <View style={styles.price}>
                  <Input value={r.priceText} onChangeText={(t) => update(r.key, { priceText: t.replace(/\D/g, '').slice(0, 7) })} placeholder="Price" prefix="₹" keyboardType="number-pad" />
                </View>
                <IconButton name="trash" onPress={() => remove(r.key)} accessibilityLabel={`Remove ${r.name || 'dish'}`} />
              </View>
              <View style={styles.itemFoot}>
                <View style={styles.flex}>
                  <Input value={r.section} onChangeText={(t) => update(r.key, { section: t })} placeholder="Section (Starters, Cocktails…)" maxLength={30} />
                </View>
                <View style={styles.flex}>
                  <Input value={r.note} onChangeText={(t) => update(r.key, { note: t })} placeholder="Note (optional)" maxLength={120} />
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <Button title={save.isPending ? 'Saving…' : 'Save menu'} onPress={submit} disabled={save.isPending} />
        </SafeAreaView>
      </KeyboardAvoidingView>

      <Sheet visible={pasteOpen} onClose={() => setPasteOpen(false)} title="Paste your menu">
        <View style={styles.sheet}>
          <Text variant="caption" tone="secondary">
            One dish per line with its price. A line ending in “:” starts a section.
          </Text>
          <Input value={pasted} onChangeText={setPasted} placeholder={'Starters:\nPaneer tikka 420\nCocktails:\nLIIT 650'} multiline numberOfLines={8} textAlignVertical="top" />
          <Button
            title="Add these"
            disabled={!pasted.trim()}
            onPress={() => {
              const parsed = parsePasted(pasted);
              if (parsed.length === 0) return toast('No dishes found in that list');
              setRows((list) => [...(list ?? []), ...parsed].slice(0, 150));
              setPasted('');
              setPasteOpen(false);
              toast(`Added ${parsed.length} ${parsed.length === 1 ? 'dish' : 'dishes'}`);
            }}
          />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  pad: {
    paddingHorizontal: screenPadding,
    gap: space.lg,
  },
  scroll: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge * 2,
    gap: space.lg,
  },
  tools: {
    flexDirection: 'row',
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
  item: {
    gap: space.sm,
  },
  itemHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
  },
  itemFoot: {
    flexDirection: 'row',
    gap: space.sm,
    paddingLeft: space.xl,
  },
  price: {
    width: 104,
  },
  footer: {
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    backgroundColor: color.glass,
    borderTopWidth: 1,
    borderTopColor: color.glassLine,
  },
  sheet: {
    gap: space.md,
  },
}));
