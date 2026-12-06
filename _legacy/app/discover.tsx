import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Image,
  TouchableOpacity,
  Animated,
  Easing,
  ScrollView,
  PanResponder,
  LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import CircleLogo from '../components/CircleLogo';
import ConfettiBurst from '../components/ConfettiBurst';
import { Colors, Gradients, Typography, Spacing, Radii, Shadows } from '../constants/theme';
import { haptics } from '../utils/haptics';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;

interface Profile {
  id: string;
  name: string;
  age: number;
  role: string;
  distance: string;
  matchScore: number;
  image: string;
  interests: string[];
  promptQuestion: string;
  promptAnswer: string;
}

const PROFILES: Profile[] = [
  {
    id: '1',
    name: 'Elena Ramos',
    age: 24,
    role: 'UI Designer & Coffee Brewer',
    distance: '1.8 miles away',
    matchScore: 98,
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop&q=80',
    interests: ['🎨 Design Systems', '☕ Pour-over', '🧗 Bouldering', '🎧 Lo-fi Beats'],
    promptQuestion: 'The quickest way into my circle is...',
    promptAnswer: 'Debating minimalist typography over an iced pour-over in a sunlit café.',
  },
  {
    id: '2',
    name: 'Marcus Vance',
    age: 26,
    role: 'Sound Architect & Runner',
    distance: '3.1 miles away',
    matchScore: 94,
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&auto=format&fit=crop&q=80',
    interests: ['🎵 Vinyl Records', '🐕 Dogs', '🍣 Japanese Cuisine', '🏃‍♂️ 10k Training'],
    promptQuestion: 'Together, we could...',
    promptAnswer: 'Hunt for rare jazz records and discover that secret rooftop in the city.',
  },
  {
    id: '3',
    name: 'Aria Lin',
    age: 23,
    role: 'Cognitive Science Researcher',
    distance: '2.4 miles away',
    matchScore: 91,
    image: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&auto=format&fit=crop&q=80',
    interests: ['📚 Sci-Fi', '🌿 Urban Botanist', '🎾 Tennis', '🍵 Ceremonial Matcha'],
    promptQuestion: 'I know we will vibe if...',
    promptAnswer: 'You have a niche passion and can talk about it with pure genuine excitement.',
  },
];

type Tab = 'discover' | 'chats' | 'circles' | 'profile';
const TABS: { id: Tab; icon: string; label: string; badge?: number }[] = [
  { id: 'discover', icon: '⭕', label: 'Discover' },
  { id: 'chats', icon: '💬', label: 'Messages', badge: 2 },
  { id: 'circles', icon: '👥', label: 'Circles' },
  { id: 'profile', icon: '👤', label: 'Profile' },
];

type SwipeDirection = 'left' | 'right' | 'up';

export default function DiscoverScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<Tab>('discover');
  const [matchModal, setMatchModal] = useState<Profile | null>(null);

  const currentIndexRef = useRef(0);
  currentIndexRef.current = currentIndex;

  // Drag state (JS-driven so gesture values and springs share one driver)
  const pan = useRef(new Animated.ValueXY()).current;
  const superOpacity = useRef(new Animated.Value(0)).current;
  const swiping = useRef(false);
  const lastDy = useRef(0);

  const currentProfile = PROFILES[currentIndex];
  const nextProfile = PROFILES[currentIndex + 1];

  const swipeOut = (direction: SwipeDirection) => {
    if (swiping.current || !PROFILES[currentIndexRef.current]) return;
    swiping.current = true;

    if (direction === 'left') haptics.light();
    else if (direction === 'up') haptics.heavy();
    else haptics.medium();

    if (direction === 'up') {
      Animated.timing(superOpacity, { toValue: 1, duration: 120, useNativeDriver: false }).start();
    }

    Animated.timing(pan, {
      toValue: {
        x: direction === 'right' ? SCREEN_WIDTH * 1.5 : direction === 'left' ? -SCREEN_WIDTH * 1.5 : 0,
        y: direction === 'up' ? -SCREEN_HEIGHT : lastDy.current * 1.5,
      },
      duration: direction === 'up' ? 420 : 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start(() => {
      const profile = PROFILES[currentIndexRef.current];
      if (direction !== 'left' && profile) {
        showMatchCelebration(profile);
      } else {
        advanceNextCard();
      }
    });
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Capture horizontal drags from the card's inner ScrollView; leave vertical ones for scrolling
        onMoveShouldSetPanResponderCapture: (_, g) =>
          !swiping.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          lastDy.current = g.dy;
          pan.setValue({ x: g.dx, y: g.dy * 0.35 });
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx > SWIPE_THRESHOLD || g.vx > 0.8) swipeOut('right');
          else if (g.dx < -SWIPE_THRESHOLD || g.vx < -0.8) swipeOut('left');
          else
            Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 5, tension: 70, useNativeDriver: false }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 5, useNativeDriver: false }).start();
        },
      }),
    []
  );

  const advanceNextCard = () => {
    setCurrentIndex((prev) => prev + 1);
  };

  // Reset drag state only after the next card is on top, so nothing flashes back into view
  useLayoutEffect(() => {
    pan.setValue({ x: 0, y: 0 });
    superOpacity.setValue(0);
    lastDy.current = 0;
    swiping.current = false;
  }, [currentIndex]);

  const showMatchCelebration = (profile: Profile) => {
    haptics.success();
    setMatchModal(profile);
  };

  const dismissMatchModal = () => {
    setMatchModal(null);
    advanceNextCard();
  };

  const resetDeck = () => {
    haptics.light();
    setCurrentIndex(0);
  };

  // Drag-driven interpolations
  const cardRotation = pan.x.interpolate({
    inputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
    outputRange: ['-14deg', '0deg', '14deg'],
  });
  const likeOpacity = pan.x.interpolate({ inputRange: [0, SWIPE_THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });
  const passOpacity = pan.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const nextCardScale = pan.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD * 1.5, 0, SWIPE_THRESHOLD * 1.5],
    outputRange: [1, 0.93, 1],
    extrapolate: 'clamp',
  });
  const nextCardOpacity = pan.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD, 0, SWIPE_THRESHOLD],
    outputRange: [1, 0.7, 1],
    extrapolate: 'clamp',
  });
  const passBtnScale = pan.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, 0], outputRange: [1.22, 1], extrapolate: 'clamp' });
  const likeBtnScale = pan.x.interpolate({ inputRange: [0, SWIPE_THRESHOLD], outputRange: [1, 1.22], extrapolate: 'clamp' });

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
        <View style={styles.headerBrand}>
          <CircleLogo size={38} />
        </View>

        <View style={styles.headerRight}>
          <LivePill />
          <TouchableOpacity
            style={styles.iconButton}
            activeOpacity={0.7}
            onPress={() => router.push('/auth/welcome')}
            accessibilityLabel="Log out or switch account"
          >
            <Text style={styles.iconButtonText}>🚪</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Discover Content */}
      <View style={styles.cardArea}>
        {currentProfile ? (
          <View style={styles.deck}>
            {/* Next card waiting underneath */}
            {nextProfile ? (
              <Animated.View
                style={[
                  styles.cardContainer,
                  { opacity: nextCardOpacity, transform: [{ scale: nextCardScale }] },
                ]}
                pointerEvents="none"
              >
                <View style={styles.imageWrapper}>
                  <Image source={{ uri: nextProfile.image }} style={styles.profileImage} resizeMode="cover" />
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} style={styles.imageGradient} />
                  <View style={styles.imageInfo}>
                    <Text style={styles.profileName}>
                      {nextProfile.name}, <Text style={styles.profileAge}>{nextProfile.age}</Text>
                    </Text>
                  </View>
                </View>
              </Animated.View>
            ) : null}

            <Animated.View
              key={currentProfile.id}
              {...panResponder.panHandlers}
              style={[
                styles.cardContainer,
                {
                  transform: [
                    { translateX: pan.x },
                    { translateY: pan.y },
                    { rotate: cardRotation },
                  ],
                },
              ]}
            >
              <ScrollView style={styles.cardScroll} showsVerticalScrollIndicator={false} bounces={false}>
                {/* Profile Image Banner */}
                <View style={styles.imageWrapper}>
                  <Image source={{ uri: currentProfile.image }} style={styles.profileImage} resizeMode="cover" />

                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} style={styles.imageGradient} />

                  <MatchScoreBadge key={currentProfile.id} score={currentProfile.matchScore} />

                  <View style={styles.imageInfo}>
                    <Text style={styles.profileName}>
                      {currentProfile.name}, <Text style={styles.profileAge}>{currentProfile.age}</Text>
                    </Text>
                    <Text style={styles.profileRole}>{currentProfile.role}</Text>
                    <Text style={styles.profileDistance}>📍 {currentProfile.distance}</Text>
                  </View>

                  {/* Stamps follow the drag */}
                  <Animated.View style={[styles.stampLike, { opacity: likeOpacity }]}>
                    <Text style={styles.stampLikeText}>CIRCLE IN</Text>
                  </Animated.View>
                  <Animated.View style={[styles.stampPass, { opacity: passOpacity }]}>
                    <Text style={styles.stampPassText}>PASS</Text>
                  </Animated.View>
                  <Animated.View style={[styles.stampSuper, { opacity: superOpacity }]}>
                    <Text style={styles.stampSuperText}>⚡ SUPER</Text>
                  </Animated.View>
                </View>

                {/* Profile Details & Prompts */}
                <View style={styles.cardBody}>
                  <Text style={styles.sectionHeader}>Passions & Lifestyle</Text>
                  <View style={styles.interestsRow}>
                    {currentProfile.interests.map((tag, i) => (
                      <View key={i} style={styles.interestPill}>
                        <Text style={styles.interestText}>{tag}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.promptCard}>
                    <Text style={styles.promptQuestion}>{currentProfile.promptQuestion}</Text>
                    <Text style={styles.promptAnswer}>{currentProfile.promptAnswer}</Text>
                  </View>
                </View>
              </ScrollView>

              {/* Floating Action Buttons */}
              <View style={styles.actionButtonsRow}>
                <Animated.View style={{ transform: [{ scale: passBtnScale }] }}>
                  <TouchableOpacity
                    onPress={() => swipeOut('left')}
                    style={[styles.actionBtn, styles.passBtn]}
                    activeOpacity={0.8}
                    accessibilityLabel="Pass profile"
                  >
                    <Text style={styles.passBtnIcon}>✕</Text>
                  </TouchableOpacity>
                </Animated.View>

                <TouchableOpacity
                  onPress={() => swipeOut('up')}
                  style={[styles.actionBtn, styles.superBtn]}
                  activeOpacity={0.8}
                  accessibilityLabel="Super like in circle"
                >
                  <Text style={styles.superBtnIcon}>⚡</Text>
                </TouchableOpacity>

                <Animated.View style={{ transform: [{ scale: likeBtnScale }] }}>
                  <TouchableOpacity
                    onPress={() => swipeOut('right')}
                    style={[styles.actionBtn, styles.likeBtn]}
                    activeOpacity={0.8}
                    accessibilityLabel="Connect in circle"
                  >
                    <LinearGradient
                      colors={Gradients.primary}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[StyleSheet.absoluteFill, { borderRadius: 30 }]}
                    />
                    <Text style={styles.likeBtnIcon}>💙</Text>
                  </TouchableOpacity>
                </Animated.View>
              </View>
            </Animated.View>
          </View>
        ) : (
          <EmptyDeck onReset={resetDeck} />
        )}
      </View>

      {matchModal ? <MatchModal profile={matchModal} onDismiss={dismissMatchModal} /> : null}

      <TabBar
        active={activeTab}
        onChange={(tab) => {
          haptics.tick();
          setActiveTab(tab);
        }}
        bottomInset={insets.bottom}
      />
    </View>
  );
}

/** "3 in your circle" pill with a live pulsing dot */
function LivePill() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <View style={styles.matchPill}>
      <View style={styles.liveDotWrap}>
        <Animated.View
          style={[
            styles.liveDotPulse,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
            },
          ]}
        />
        <View style={styles.liveDot} />
      </View>
      <Text style={styles.matchPillText}>3 In Your Circle</Text>
    </View>
  );
}

/** Match score that counts up each time a new card lands */
function MatchScoreBadge({ score }: { score: number }) {
  const value = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  const pop = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const id = value.addListener(({ value: v }) => setShown(Math.round(v)));
    Animated.parallel([
      Animated.timing(value, { toValue: score, duration: 900, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: false }),
    ]).start();
    return () => value.removeListener(id);
  }, []);

  return (
    <Animated.View style={[styles.matchScoreBadge, { transform: [{ scale: pop }] }]}>
      <Text style={styles.matchScoreNumber}>{shown}%</Text>
      <Text style={styles.matchScoreLabel}>MATCH</Text>
    </Animated.View>
  );
}

function EmptyDeck({ onReset }: { onReset: () => void }) {
  const float = useRef(new Animated.Value(0)).current;
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(entrance, { toValue: 1, friction: 6, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.View
      style={[
        styles.emptyContainer,
        { opacity: entrance, transform: [{ scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] },
      ]}
    >
      <Animated.View
        style={[
          styles.emptyCircleIcon,
          { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-8, 8] }) }] },
        ]}
      >
        <CircleLogo size={80} />
      </Animated.View>
      <Text style={styles.emptyTitle}>You're all caught up!</Text>
      <Text style={styles.emptySubtitle}>
        New members are stepping into your circle daily. Check back shortly.
      </Text>
      <TouchableOpacity onPress={onReset} style={styles.refreshDeckBtn} activeOpacity={0.85}>
        <Text style={styles.refreshDeckText}>🔄 Review Circle Deck</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const FLOATING_HEARTS = [
  { left: '12%', delay: 0, size: 18 },
  { left: '30%', delay: 500, size: 24 },
  { left: '52%', delay: 250, size: 16 },
  { left: '70%', delay: 750, size: 22 },
  { left: '86%', delay: 350, size: 18 },
] as const;

function FloatingHeart({ left, delay, size }: { left: string; delay: number; size: number }) {
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(rise, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(rise, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.Text
      style={[
        styles.floatingHeart,
        {
          left: left as `${number}%`,
          fontSize: size,
          opacity: rise.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 0.6, 0] }),
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -220] }) },
            { translateX: rise.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 12, -6] }) },
            { scale: rise.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.4, 1, 0.8] }) },
          ],
        },
      ]}
    >
      💙
    </Animated.Text>
  );
}

function MatchModal({ profile, onDismiss }: { profile: Profile; onDismiss: () => void }) {
  const overlay = useRef(new Animated.Value(0)).current;
  const card = useRef(new Animated.Value(0)).current;
  const photos = useRef(new Animated.Value(0)).current;
  const heart = useRef(new Animated.Value(0)).current;
  const rings = useRef(new Animated.Value(0)).current;
  const [confetti, setConfetti] = useState(0);
  const closing = useRef(false);

  useEffect(() => {
    // Fixed delays so each beat lands on time instead of waiting for the previous spring to settle
    Animated.parallel([
      Animated.timing(overlay, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(card, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.timing(photos, {
        toValue: 1,
        duration: 520,
        delay: 250,
        easing: Easing.out(Easing.back(1.4)),
        useNativeDriver: true,
      }),
      Animated.spring(heart, { toValue: 1, delay: 700, friction: 3, tension: 150, useNativeDriver: true }),
    ]).start();

    const celebrate = setTimeout(() => {
      haptics.heavy();
      setConfetti(1);
    }, 750);

    const ringLoop = Animated.loop(
      Animated.timing(rings, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    ringLoop.start();
    return () => {
      ringLoop.stop();
      clearTimeout(celebrate);
    };
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(overlay, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(card, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(onDismiss);
  };

  return (
    <Animated.View style={[styles.matchOverlay, { opacity: overlay }]}>
      <Animated.View
        style={[
          styles.matchModalCard,
          {
            transform: [
              { scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) },
              { translateY: card.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
            ],
          },
        ]}
      >
        <View style={styles.heartsLayer} pointerEvents="none">
          {FLOATING_HEARTS.map((h, i) => (
            <FloatingHeart key={i} left={h.left} delay={h.delay} size={h.size} />
          ))}
        </View>

        <CircleLogo size={60} />
        <Text style={styles.matchModalTitle}>It's a Circle Match!</Text>
        <Text style={styles.matchModalSub}>
          You and {profile.name.split(' ')[0]} stepped into each other's circle.
        </Text>

        <View style={styles.matchPhotosRow}>
          <Animated.View
            style={{
              transform: [
                { translateX: photos.interpolate({ inputRange: [0, 1], outputRange: [-90, 8] }) },
                { rotate: photos.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '-8deg'] }) },
              ],
              opacity: photos,
            }}
          >
            <Image source={{ uri: profile.image }} style={styles.matchPhotoCircle} />
          </Animated.View>

          <Animated.View
            style={{
              transform: [
                { translateX: photos.interpolate({ inputRange: [0, 1], outputRange: [90, -8] }) },
                { rotate: photos.interpolate({ inputRange: [0, 1], outputRange: ['25deg', '8deg'] }) },
              ],
              opacity: photos,
            }}
          >
            <LinearGradient colors={Gradients.violet} style={[styles.matchPhotoCircle, styles.userPhotoPlaceholder]}>
              <Text style={styles.userPhotoText}>YOU</Text>
            </LinearGradient>
          </Animated.View>

          <View style={styles.heartCenter} pointerEvents="none">
            <Animated.View
              style={[
                styles.heartRing,
                {
                  opacity: rings.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                  transform: [{ scale: rings.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
                },
              ]}
            />
            <Animated.View style={[styles.matchHeartPill, { transform: [{ scale: heart }] }]}>
              <Text style={styles.matchHeartIcon}>💙</Text>
            </Animated.View>
            <ConfettiBurst trigger={confetti} count={40} spread={200} />
          </View>
        </View>

        <TouchableOpacity onPress={close} style={styles.sayHelloBtn} activeOpacity={0.85}>
          <LinearGradient
            colors={Gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: Radii.lg }]}
          />
          <Text style={styles.sayHelloText}>Send First Message</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={close} style={styles.keepSwipingBtn} activeOpacity={0.7}>
          <Text style={styles.keepSwipingText}>Keep Exploring</Text>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
}

function TabBar({
  active,
  onChange,
  bottomInset,
}: {
  active: Tab;
  onChange: (tab: Tab) => void;
  bottomInset: number;
}) {
  const [barWidth, setBarWidth] = useState(0);
  const activeIndex = TABS.findIndex((t) => t.id === active);
  const indicator = useRef(new Animated.Value(activeIndex)).current;
  const tabWidth = barWidth / TABS.length;

  useEffect(() => {
    Animated.spring(indicator, { toValue: activeIndex, friction: 7, tension: 90, useNativeDriver: true }).start();
  }, [activeIndex]);

  return (
    <View
      style={[styles.bottomBar, { paddingBottom: bottomInset + 8 }]}
      onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}
    >
      {barWidth > 0 ? (
        <Animated.View
          style={[
            styles.tabIndicator,
            {
              width: tabWidth - 28,
              transform: [
                {
                  translateX: indicator.interpolate({
                    inputRange: TABS.map((_, i) => i),
                    outputRange: TABS.map((_, i) => i * tabWidth + 14),
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}

      {TABS.map((tab) => (
        <TabItem key={tab.id} tab={tab} active={tab.id === active} onPress={() => onChange(tab.id)} />
      ))}
    </View>
  );
}

function TabItem({
  tab,
  active,
  onPress,
}: {
  tab: (typeof TABS)[number];
  active: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(scale, { toValue: active ? 1 : 0, friction: 4, tension: 140, useNativeDriver: true }).start();
  }, [active]);

  return (
    <TouchableOpacity onPress={onPress} style={styles.tabItem} activeOpacity={0.7} accessibilityLabel={tab.label}>
      <View style={styles.tabIconContainer}>
        <Animated.Text
          style={[
            styles.tabIcon,
            {
              opacity: scale.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
              transform: [
                { scale: scale.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) },
                { translateY: scale.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
              ],
            },
          ]}
        >
          {tab.icon}
        </Animated.Text>
        {tab.badge ? (
          <View style={styles.chatBadge}>
            <Text style={styles.chatBadgeText}>{tab.badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.surfaceBorder,
    backgroundColor: Colors.white,
  },
  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  matchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accentMuted,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radii.full,
  },
  liveDotWrap: {
    width: 8,
    height: 8,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  liveDotPulse: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  matchPillText: {
    color: Colors.accentDark,
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  iconButton: {
    padding: Spacing.xs,
  },
  iconButtonText: {
    fontSize: 18,
  },
  cardArea: {
    flex: 1,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  deck: {
    flex: 1,
  },
  cardContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.white,
    borderRadius: Radii['2xl'],
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    overflow: 'hidden',
    ...Shadows.md,
  },
  cardScroll: {
    flex: 1,
  },
  imageWrapper: {
    width: '100%',
    height: SCREEN_HEIGHT * 0.44,
    position: 'relative',
    backgroundColor: Colors.surfaceElevated,
  },
  profileImage: {
    width: '100%',
    height: '100%',
  },
  imageGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 180,
  },
  matchScoreBadge: {
    position: 'absolute',
    top: Spacing.base,
    right: Spacing.base,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.full,
    alignItems: 'center',
    minWidth: 62,
    ...Shadows.sm,
  },
  matchScoreNumber: {
    color: Colors.accent,
    fontSize: Typography.size.base,
    fontWeight: '800',
  },
  matchScoreLabel: {
    color: Colors.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  imageInfo: {
    position: 'absolute',
    bottom: Spacing.lg,
    left: Spacing.lg,
    right: Spacing.lg,
  },
  profileName: {
    color: Colors.white,
    fontSize: Typography.size['3xl'],
    fontWeight: '800',
  },
  profileAge: {
    fontWeight: '400',
  },
  profileRole: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: Typography.size.sm,
    fontWeight: '500',
    marginTop: 2,
  },
  profileDistance: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: Typography.size.xs,
    marginTop: 4,
  },
  stampLike: {
    position: 'absolute',
    top: 40,
    left: 25,
    borderWidth: 3,
    borderColor: Colors.accent,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.md,
    transform: [{ rotate: '-18deg' }],
  },
  stampLikeText: {
    color: Colors.accent,
    fontSize: Typography.size.xl,
    fontWeight: '900',
    letterSpacing: 1,
  },
  stampPass: {
    position: 'absolute',
    top: 40,
    right: 25,
    borderWidth: 3,
    borderColor: Colors.error,
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.md,
    transform: [{ rotate: '18deg' }],
  },
  stampPassText: {
    color: Colors.error,
    fontSize: Typography.size.xl,
    fontWeight: '900',
    letterSpacing: 1,
  },
  stampSuper: {
    position: 'absolute',
    bottom: 110,
    alignSelf: 'center',
    borderWidth: 3,
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.md,
  },
  stampSuperText: {
    color: '#F59E0B',
    fontSize: Typography.size.xl,
    fontWeight: '900',
    letterSpacing: 1,
  },
  cardBody: {
    padding: Spacing.lg,
    paddingBottom: 100,
  },
  sectionHeader: {
    color: Colors.textPrimary,
    fontSize: Typography.size.sm,
    fontWeight: '700',
    marginBottom: Spacing.sm,
  },
  interestsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  interestPill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.full,
  },
  interestText: {
    color: Colors.textPrimary,
    fontSize: Typography.size.xs,
    fontWeight: '600',
  },
  promptCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    borderLeftWidth: 4,
    borderLeftColor: Colors.accent,
    marginTop: Spacing.xs,
  },
  promptQuestion: {
    color: Colors.textSecondary,
    fontSize: Typography.size.xs,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.xs,
  },
  promptAnswer: {
    color: Colors.textPrimary,
    fontSize: Typography.size.base,
    fontWeight: '600',
    lineHeight: 22,
  },
  actionButtonsRow: {
    position: 'absolute',
    bottom: Spacing.md,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.xl,
  },
  actionBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.md,
  },
  passBtn: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.surfaceBorder,
  },
  passBtnIcon: {
    color: Colors.textTertiary,
    fontSize: 24,
    fontWeight: '700',
  },
  superBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.accentLight,
  },
  superBtnIcon: {
    fontSize: 22,
  },
  likeBtn: {
    backgroundColor: Colors.accent,
  },
  likeBtnIcon: {
    fontSize: 26,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing['2xl'],
  },
  emptyCircleIcon: {
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.size['2xl'],
    fontWeight: '800',
    marginBottom: Spacing.xs,
  },
  emptySubtitle: {
    color: Colors.textSecondary,
    fontSize: Typography.size.base,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  refreshDeckBtn: {
    backgroundColor: Colors.accent,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.lg,
    ...Shadows.sm,
  },
  refreshDeckText: {
    color: Colors.white,
    fontSize: Typography.size.base,
    fontWeight: '700',
  },
  matchOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
    padding: Spacing.xl,
  },
  matchModalCard: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: Radii['2xl'],
    padding: Spacing['2xl'],
    alignItems: 'center',
    overflow: 'hidden',
    ...Shadows.lg,
  },
  heartsLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatingHeart: {
    position: 'absolute',
    bottom: 40,
  },
  matchModalTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.size['3xl'],
    fontWeight: '800',
    marginTop: Spacing.md,
    letterSpacing: -0.5,
  },
  matchModalSub: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
    textAlign: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.xl,
    lineHeight: 20,
  },
  matchPhotosRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing['2xl'],
    height: 110,
  },
  matchPhotoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: Colors.white,
    ...Shadows.md,
  },
  userPhotoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  userPhotoText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 16,
  },
  heartCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Colors.accent,
  },
  matchHeartPill: {
    backgroundColor: Colors.white,
    borderRadius: Radii.full,
    padding: 8,
    ...Shadows.md,
  },
  matchHeartIcon: {
    fontSize: 22,
  },
  sayHelloBtn: {
    width: '100%',
    paddingVertical: Spacing.base,
    borderRadius: Radii.lg,
    alignItems: 'center',
    marginBottom: Spacing.sm,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  sayHelloText: {
    color: Colors.white,
    fontSize: Typography.size.base,
    fontWeight: '700',
  },
  keepSwipingBtn: {
    paddingVertical: Spacing.sm,
  },
  keepSwipingText: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
    fontWeight: '600',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.surfaceBorder,
    backgroundColor: Colors.white,
    paddingTop: 10,
  },
  tabIndicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: Colors.accent,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconContainer: {
    position: 'relative',
  },
  tabIcon: {
    fontSize: 22,
  },
  tabLabel: {
    fontSize: 11,
    color: Colors.textTertiary,
    marginTop: 3,
    fontWeight: '500',
  },
  tabLabelActive: {
    color: Colors.accent,
    fontWeight: '700',
  },
  chatBadge: {
    position: 'absolute',
    top: -2,
    right: -8,
    backgroundColor: Colors.accent,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  chatBadgeText: {
    color: Colors.white,
    fontSize: 9,
    fontWeight: '800',
  },
});
