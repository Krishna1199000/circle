import { themedStyles } from '@/ui';
import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import Animated, { FadeIn } from "react-native-reanimated";
import {
  AmbientBackdrop,
  Button,
  Icon,
  IconButton,
  Input,
  Sheet,
  Skeleton,
  StateView,
  Text,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  toast,
} from "@/ui";
import { haptics } from "@/lib/haptics";
import { friendlyError } from "@/lib/errors";
import { MontagePlayer } from "./MontagePlayer";
import { usePublishMemory, useRenameMemory, useMemory } from "./api";

/** One memory: its mini vlog, the moments in it (tap to leave some out), and "Add to my Vlogs". */
export function MemoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const memory = useMemory(id);
  const rename = useRenameMemory(id);
  const publish = usePublishMemory(id);
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (memory.data) setTitle(memory.data.title);
  }, [memory.data]);

  const clips = useMemo(
    () => (memory.data?.clips ?? []).filter((c) => !excluded.has(c.id)),
    [memory.data?.clips, excluded],
  );
  const playerW = width - screenPadding * 2;

  if (memory.isPending) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <Skeleton width="100%" height={playerW * 1.25} corner={radius.lg} />
        </View>
      </SafeAreaView>
    );
  }
  if (memory.isError || !memory.data) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <IconButton
            name="back"
            onPress={() => router.back()}
            accessibilityLabel="Back"
          />
          <StateView icon="memories" title="This memory isn’t available." />
        </View>
      </SafeAreaView>
    );
  }

  const m = memory.data;

  const toggle = (clipId: string) => {
    haptics.selection();
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(clipId)) next.delete(clipId);
      else if (m.clips.length - next.size > 2) next.add(clipId);
      else toast("A mini vlog needs at least two shots.");
      return next;
    });
  };

  const addToVlogs = () =>
    publish.mutate(
      { title, clipIds: clips.map((c) => c.id) },
      {
        onSuccess: (vlogId) => {
          haptics.success();
          toast("Added to your Vlogs.");
          router.push({
            pathname: "/vlogs/watch/[id]",
            params: { id: vlogId },
          });
        },
        onError: (e) => toast(friendlyError(e), "danger"),
      },
    );

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <AmbientBackdrop image={m.cover} height={720} />
      <SafeAreaView edges={["top"]} style={styles.flex}>
        <View style={styles.bar}>
          <IconButton
            name="back"
            onPress={() => router.back()}
            accessibilityLabel="Back"
          />
          <Text variant="overline" tone="secondary">
            Memories
          </Text>
          <View style={styles.barSpace} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
        >
          <Animated.View entering={FadeIn.duration(400)}>
            <MontagePlayer
              key={clips.map((c) => c.id).join()}
              clips={clips}
              title={title || m.title}
              subtitle={m.subtitle}
              style={{ width: playerW, height: playerW * 1.25 }}
            />
          </Animated.View>

          <View style={styles.info}>
            <Pressable
              onPress={() => {
                setDraft(title);
                setEditing(true);
              }}
              style={styles.titleRow}
              accessibilityRole="button"
              accessibilityLabel="Rename"
            >
              <Text variant="h1" style={styles.flex} numberOfLines={2}>
                {title}
              </Text>
              <Icon name="edit" size={18} color={color.text.secondary} />
            </Pressable>
            <Text variant="secondary" tone="secondary">
              {m.subtitle}
            </Text>
            <View style={styles.places}>
              {m.places.map((p) => (
                <View key={p} style={styles.placeChip}>
                  <Icon name="pin" size={12} color={color.text.secondary} />
                  <Text variant="caption">{p}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.shotsHeader}>
            <Text variant="title">Shots</Text>
            <Text variant="caption" tone="tertiary">
              Tap to leave one out
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.shots}
          >
            {m.clips.map((c) => {
              const off = excluded.has(c.id);
              const moment = m.moments.find((x) => x.id === c.id);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => toggle(c.id)}
                  style={styles.shot}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !off }}
                  accessibilityLabel={c.caption ?? "Shot"}
                >
                  <Image
                    source={{
                      uri:
                        c.type === "photo"
                          ? c.uri
                          : (c.poster ?? moment?.image),
                    }}
                    style={[styles.shotImage, off && styles.shotOff]}
                    contentFit="cover"
                  />
                  <View style={[styles.check, !off && styles.checkOn]}>
                    {!off ? <Icon name="check" size={12} color={color.accent.on} /> : null}
                  </View>
                  {c.type === "video" ? (
                    <View style={styles.clipTag}>
                      <Icon name="play" size={10} filled />
                      <Text style={styles.clipText}>
                        {Math.round(c.duration_s)}s
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <Text variant="caption" tone="tertiary" style={styles.privacy}>
            Memories are private. Adding one to your Vlogs shares the mini vlog
            only, with your Circle’s usual privacy rules.
          </Text>
        </ScrollView>
      </SafeAreaView>

      <SafeAreaView edges={["bottom"]} style={styles.footer}>
        <View style={styles.footerInner}>
          {m.vlog_id ? (
            <Button
              title="Watch in your Vlogs"
              variant="secondary"
              icon={<Icon name="film" size={16} />}
              onPress={() =>
                router.push({
                  pathname: "/vlogs/watch/[id]",
                  params: { id: m.vlog_id as string },
                })
              }
            />
          ) : (
            <Button
              title="Add to my Vlogs"
              variant="brand"
              icon={<Icon name="upload" size={16} />}
              loading={publish.isPending}
              onPress={addToVlogs}
            />
          )}
        </View>
      </SafeAreaView>

      <Sheet
        visible={editing}
        onClose={() => setEditing(false)}
        title="Name this memory"
      >
        <View style={styles.sheet}>
          <Input
            value={draft}
            onChangeText={setDraft}
            maxLength={60}
            autoFocus
            placeholder="Goa with the gang"
          />
          <Button
            title="Save"
            onPress={() => {
              const t = draft.trim();
              if (!t) return;
              setTitle(t);
              rename.mutate(t);
              setEditing(false);
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  flex: {
    flex: 1,
  },
  pad: {
    padding: screenPadding,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.sm,
  },
  barSpace: {
    width: 44,
  },
  scroll: {
    paddingHorizontal: screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.huge * 2,
  },
  info: {
    marginTop: space.xl,
    gap: space.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  places: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginTop: space.xs,
  },
  placeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  shotsHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: space.xxl,
    marginBottom: space.md,
  },
  shots: {
    gap: space.sm,
  },
  shot: {
    width: 76,
    height: 104,
  },
  shotImage: {
    width: "100%",
    height: "100%",
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  shotOff: {
    opacity: 0.3,
  },
  check: {
    position: "absolute",
    top: space.xs,
    right: space.xs,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: color.text.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: {
    backgroundColor: color.accent.primary,
    borderColor: color.accent.text,
  },
  clipTag: {
    position: "absolute",
    left: space.xs,
    bottom: space.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: space.xs,
    borderRadius: radius.xs,
    backgroundColor: color.fill.onPhoto,
  },
  clipText: {
    fontSize: 10,
    lineHeight: 14,
    color: color.text.primary,
  },
  privacy: {
    marginTop: space.xl,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.glass,
  },
  footerInner: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.md,
  },
  sheet: {
    gap: space.lg,
  },
}));
