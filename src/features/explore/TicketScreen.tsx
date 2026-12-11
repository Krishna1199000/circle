import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import {
  Button,
  Divider,
  Header,
  Screen,
  Sheet,
  Skeleton,
  StateView,
  Text,
  color,
  font,
  radius,
  screenPadding,
  space,
  toast,
  themedStyles,
} from "@/ui";
import { friendlyError } from "@/lib/errors";
import { ShareSheet, type SharePayload } from "@/features/share/ShareSheet";
import { TicketPattern } from "./components";
import { price, whenLabel } from "./format";
import { useBooking, useCancelBooking } from "./api";
import type { Booking } from "@/types/explore";

function payloadFor(b: Booking): SharePayload | null {
  if (b.kind === "event") return `event:${b.ref_id}`;
  if (b.kind === "party") return `party:${b.ref_id}`;
  if (b.kind === "host_club") return null;
  return `venue:${b.ref_id}`;
}

/** The pass for a booking: code to show at the door, details, share, cancel. */
export function TicketScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const router = useRouter();
  const reduce = useReducedMotion();
  const booking = useBooking(id);
  const cancel = useCancelBooking();
  const [shareOpen, setShareOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (booking.isPending) {
    return (
      <Screen>
        <Header back />
        <Skeleton width="100%" height={420} corner={radius.lg} />
      </Screen>
    );
  }
  // Club nights booked on Circle have their own pass (a QR that changes every 30 s)
  if (booking.data?.club_booking) {
    return <Redirect href={{ pathname: "/club/pass/[id]", params: { id: booking.data.club_booking } }} />;
  }
  if (booking.isError || !booking.data) {
    return (
      <Screen>
        <Header back />
        <StateView
          title="This plan isn't available."
          actionLabel="All plans"
          onAction={() => router.replace("/plans")}
        />
      </Screen>
    );
  }

  const b = booking.data;
  const payload = payloadFor(b);
  const requested = b.status === "requested";
  const planned = b.status === "planned";

  return (
    <Screen padded={false} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Header
          back
          overline={
            fresh
              ? requested
                ? "Request sent"
                : planned
                  ? "Saved to your plans"
                  : "You’re booked"
              : "Your plan"
          }
          title={requested ? "We’ll confirm shortly." : b.title}
        />

        <Animated.View
          entering={reduce || !fresh ? undefined : FadeInDown.duration(600)}
          style={styles.ticket}
        >
          <Image
            source={{ uri: b.image }}
            style={styles.cover}
            contentFit="cover"
            transition={300}
          />
          <View style={styles.ticketBody}>
            <Text variant="h2">{b.title}</Text>
            <Text variant="secondary" tone="secondary">
              {whenLabel(b.when)}
            </Text>
            <Text variant="caption" tone="tertiary">
              {b.subtitle}
            </Text>

            <View style={styles.perforation} />

            {planned ? (
              <Text variant="secondary" tone="secondary">
                {`${b.guests} ${b.guests === 1 ? "person" : "people"}. Circle doesn’t take payment for this: reserve or buy tickets with the place directly. We’ll keep it in your plans and you can ask people to come.`}
              </Text>
            ) : requested ? (
              <Text variant="secondary" tone="secondary">
                {b.kind === "host_club"
                  ? "Our partnerships team will confirm the venue, artist availability and the final quote within 24 hours."
                  : "The venue will confirm availability. You’ll get a notification as soon as they do."}
              </Text>
            ) : (
              <View style={styles.pass}>
                <TicketPattern value={b.code} />
                <Text style={styles.code} selectable>
                  {b.code}
                </Text>
                <Text variant="caption" tone="tertiary">
                  Show this at the door
                </Text>
              </View>
            )}

            {planned ? null : <Divider vertical={space.sm} />}
            {planned ? null : (
              <View style={styles.line}>
                <Text variant="secondary" tone="secondary">
                  {b.package_name}
                </Text>
                <Text variant="secondaryMedium">
                  {b.total
                    ? price(b.total)
                    : b.discount
                      ? `${b.discount}% off your bill`
                      : "Pay at venue"}
                </Text>
              </View>
            )}
          </View>
        </Animated.View>

        <View style={styles.actions}>
          {payload ? (
            <Button
              title="Ask someone to come"
              variant="secondary"
              onPress={() => setShareOpen(true)}
            />
          ) : null}
          <Button
            title={
              requested
                ? "Withdraw request"
                : planned
                  ? "Remove from plans"
                  : "Cancel booking"
            }
            variant="ghost"
            size="md"
            onPress={() => setCancelOpen(true)}
          />
        </View>
      </ScrollView>

      {payload ? (
        <ShareSheet
          payload={payload}
          visible={shareOpen}
          onClose={() => setShareOpen(false)}
          title="Ask someone to come"
        />
      ) : null}

      <Sheet
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={
          requested
            ? "Withdraw this request?"
            : planned
              ? "Remove this plan?"
              : "Cancel this booking?"
        }
      >
        <View style={styles.sheet}>
          <Text variant="secondary" tone="secondary">
            {requested
              ? "The venue won’t hold anything for you."
              : planned
                ? "If you reserved with the place, cancel with them too."
                : "Refunds follow the venue’s cancellation policy."}
          </Text>
          <Button
            title={
              requested ? "Withdraw" : planned ? "Remove" : "Cancel booking"
            }
            variant="secondary"
            loading={cancel.isPending}
            onPress={() =>
              cancel.mutate(b.id, {
                onSuccess: () => {
                  setCancelOpen(false);
                  router.replace("/plans");
                },
                onError: (e) => toast(friendlyError(e), "danger"),
              })
            }
          />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  content: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge,
  },
  ticket: {
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  cover: {
    width: "100%",
    height: 160,
  },
  ticketBody: {
    padding: space.xl,
    gap: space.sm,
  },
  perforation: {
    height: 0,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: color.line.strong,
    marginVertical: space.lg,
  },
  pass: {
    alignItems: "center",
    gap: space.md,
  },
  code: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: 2,
    color: color.text.primary,
  },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  actions: {
    marginTop: space.xl,
    gap: space.sm,
  },
  sheet: {
    gap: space.lg,
  },
}));
