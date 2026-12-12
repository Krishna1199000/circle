import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { Easing, FadeIn, FadeInDown, FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import {
  Button,
  LoadingDots,
  ProgressLine,
  Skeleton,
  StateView,
  Text,
  toast,
  color,
  hairline,
  motion,
  radius,
  screenPadding,
  space,
  themedStyles,
} from '@/ui';
import { errorCode, friendlyError } from '@/lib/errors';
import { signOut, useOwnProfile } from '@/features/auth/session';
import { useAnswers, usePhotos, useQuestions, useSaveAnswer } from './api';
import { ageFrom, fillTemplate, formatAnswer } from './format';
import { TextComposer } from './composers/TextComposer';
import { UsernameComposer } from './composers/UsernameComposer';
import { DateComposer } from './composers/DateComposer';
import { ChoiceComposer } from './composers/ChoiceComposer';
import { SliderComposer } from './composers/SliderComposer';
import { PhotosComposer } from './composers/PhotosComposer';
import { PhotoStrip } from './PhotoStrip';
import { OnboardingHero, useHeroHeight } from './OnboardingHero';
import type { AnswerValue, OnboardingQuestion } from '@/types/models';

type Item =
  | { kind: 'circle'; id: string; template: string; animate: boolean }
  | { kind: 'answer'; id: string; questionKey: string; animate: boolean };

const OUTRO = [
  "That's everything I need to find your people.",
  'Last step: let Circle know roughly where you are.',
];
const UNDER_18 = "Circle is only for people 18 and over, so we can't go further. Come back when it's time.";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const newId = () => Crypto.randomUUID();

export function ConversationScreen() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const questionsQuery = useQuestions();
  const answersQuery = useAnswers();
  const photosQuery = usePhotos();
  const profile = useOwnProfile();
  const save = useSaveAnswer();

  const questions = questionsQuery.data;
  const [local, setLocal] = useState<Record<string, AnswerValue>>({});
  const [items, setItems] = useState<Item[]>([]);
  const [typing, setTyping] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const started = useRef(false);
  const runId = useRef(0);
  const scrollRef = useRef<ScrollView>(null);

  // Answers by question key: server state overlaid with what was just said
  const answers = useMemo(() => {
    const byKey: Record<string, AnswerValue> = {};
    for (const q of questions ?? []) {
      const saved = answersQuery.data?.[q.id];
      if (saved !== undefined) byKey[q.key] = saved;
    }
    return { ...byKey, ...local };
  }, [questions, answersQuery.data, local]);

  const firstName = typeof answers.first_name === 'string' ? answers.first_name : profile.data?.first_name ?? '';

  const isAnswered = useCallback(
    (q: OnboardingQuestion) => {
      if (q.type === 'photos') return (photosQuery.data?.length ?? 0) >= (q.meta.min_count ?? 2) && answers[q.key] !== undefined;
      return answers[q.key] !== undefined;
    },
    [answers, photosQuery.data],
  );

  const pace = reduce ? { min: 200, max: 200, gap: 0 } : { min: motion.typing.min, max: motion.typing.max, gap: 160 };

  /** Circle "types" each line, one at a time, then hands the floor to `then`. */
  const say = useCallback(
    async (lines: string[], then: () => void) => {
      const id = ++runId.current;
      setActiveIndex(null);
      for (const template of lines) {
        setTyping(true);
        await wait(pace.min + Math.random() * (pace.max - pace.min));
        if (id !== runId.current) return;
        setTyping(false);
        setItems((prev) => [...prev, { kind: 'circle', id: newId(), template, animate: true }]);
        await wait(pace.gap);
        if (id !== runId.current) return;
      }
      then();
    },
    [pace.gap, pace.max, pace.min],
  );

  const askFrom = useCallback(
    (index: number, lead: string[] = []) => {
      if (!questions) return;
      if (index >= questions.length) {
        say([...lead, ...OUTRO], () => setFinished(true));
        return;
      }
      say([...lead, ...questions[index].prompts], () => setActiveIndex(index));
    },
    [questions, say],
  );

  // Build the transcript once: answered questions appear instantly, then Circle picks up the thread
  useEffect(() => {
    if (started.current || !questions || !answersQuery.data || !photosQuery.data) return;
    started.current = true;

    const firstOpen = questions.findIndex((q) => !isAnswered(q));
    const upTo = firstOpen === -1 ? questions.length : firstOpen;
    const history: Item[] = [];
    for (const q of questions.slice(0, upTo)) {
      for (const template of q.prompts) history.push({ kind: 'circle', id: newId(), template, animate: false });
      history.push({ kind: 'answer', id: newId(), questionKey: q.key, animate: false });
      if (q.meta.reply) history.push({ kind: 'circle', id: newId(), template: q.meta.reply, animate: false });
    }
    setItems(history);
    askFrom(upTo, upTo > 0 ? ['Welcome back. Picking up where we left off.'] : []);
  }, [questions, answersQuery.data, photosQuery.data, isAnswered, askFrom]);

  useEffect(
    () => () => {
      runId.current += 1;
    },
    [],
  );

  /** Saves an answer. Resolves to null on success, or the error. Under-18 is caught before the network. */
  const persist = async (q: OnboardingQuestion, value: AnswerValue): Promise<unknown> => {
    if (q.type === 'date' && ageFrom(String(value)) < (q.meta.min_age ?? 18)) {
      return new Error('under_18');
    }
    try {
      await save.mutateAsync({ key: q.key, value });
      return null;
    } catch (e) {
      return e;
    }
  };

  const block = () => {
    setBlocked(true);
    setEditingKey(null);
    say([UNDER_18], () => undefined);
  };

  const answer = async (value: AnswerValue) => {
    if (!questions) return;

    // Changing an earlier answer: the conversation stays where it is
    if (editingKey) {
      const q = questions.find((x) => x.key === editingKey);
      if (!q) return;
      const previous = answers[q.key];
      setEditingKey(null);
      setLocal((prev) => ({ ...prev, [q.key]: value }));
      const error = await persist(q, value);
      if (error) {
        if (errorCode(error) === 'under_18') return block();
        setLocal((prev) => {
          const next = { ...prev };
          if (previous === undefined) delete next[q.key];
          else next[q.key] = previous;
          return next;
        });
        toast(friendlyError(error), 'danger');
      }
      return;
    }

    if (activeIndex === null) return;
    const index = activeIndex;
    const q = questions[index];
    setActiveIndex(null);
    setLocal((prev) => ({ ...prev, [q.key]: value }));
    setItems((prev) => [...prev, { kind: 'answer', id: newId(), questionKey: q.key, animate: true }]);
    setTyping(true);

    const error = await persist(q, value);
    if (error) {
      setTyping(false);
      setLocal((prev) => {
        const next = { ...prev };
        delete next[q.key];
        return next;
      });
      setItems((prev) => prev.filter((it) => !(it.kind === 'answer' && it.questionKey === q.key)));
      if (errorCode(error) === 'under_18') return block();
      say([friendlyError(error)], () => setActiveIndex(index));
      return;
    }
    askFrom(index + 1, q.meta.reply ? [q.meta.reply] : []);
  };

  const composerQuestion = useMemo(() => {
    if (!questions || blocked) return null;
    if (editingKey) return questions.find((q) => q.key === editingKey) ?? null;
    return activeIndex !== null ? questions[activeIndex] : null;
  }, [questions, blocked, editingKey, activeIndex]);

  const answeredCount = questions?.filter(isAnswered).length ?? 0;
  const heroH = useHeroHeight();
  const insets = useSafeAreaInsets();
  const progress = questions ? (answeredCount + (finished ? 1 : 0)) / (questions.length + 2) : 0;

  const scrollToEnd = () => scrollRef.current?.scrollToEnd({ animated: !reduce });

  if (questionsQuery.isError || answersQuery.isError || photosQuery.isError) {
    return (
      <SafeAreaView style={styles.root}>
        <OnboardingHero step={0} />
        <View style={styles.padded}>
          <StateView
            icon="chat"
            title="We lost the thread."
            body="Check your connection and we'll pick up where we left off."
            actionLabel="Try again"
            onAction={() => {
              questionsQuery.refetch();
              answersQuery.refetch();
              photosQuery.refetch();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* The photo sits on top of the chat (older lines fade away under it); the light status bar reads on it */}
      <StatusBar style="light" />

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[styles.transcript, { paddingTop: Math.max(space.xxxl, Math.round(heroH * 0.86) - insets.top) }]}
          onContentSizeChange={scrollToEnd}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!questions ? (
            <View style={styles.loading}>
              <Skeleton width="70%" height={22} />
              <Skeleton width="50%" height={22} />
            </View>
          ) : null}

          {items.map((item) => {
            if (item.kind === 'circle') {
              return (
                <Animated.View
                  key={item.id}
                  entering={item.animate && !reduce ? FadeInDown.duration(560).easing(Easing.out(Easing.cubic)) : undefined}
                  style={styles.circleLine}
                >
                  <Text variant="h2">{fillTemplate(item.template, { first_name: firstName })}</Text>
                </Animated.View>
              );
            }
            const q = questions?.find((x) => x.key === item.questionKey);
            const value = answers[item.questionKey];
            if (!q || value === undefined) return null;
            const editable = !blocked && !typing && (activeIndex !== null || finished);
            return (
              <Animated.View
                key={item.id}
                entering={item.animate && !reduce ? FadeInRight.springify().damping(20).stiffness(180) : undefined}
                style={styles.answerRow}
              >
                <Pressable
                  onPress={() => editable && setEditingKey(q.key)}
                  disabled={!editable}
                  accessibilityRole="button"
                  accessibilityLabel={`Your answer: ${formatAnswer(q, value)}`}
                  accessibilityHint={editable ? 'Double tap to change this answer' : undefined}
                  style={[styles.answer, editingKey === q.key && styles.answerEditing]}
                >
                  {q.type === 'photos' ? (
                    <PhotoStrip />
                  ) : (
                    <Text variant="secondaryMedium">{formatAnswer(q, value)}</Text>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}

          {typing ? (
            <Animated.View entering={reduce ? undefined : FadeIn.duration(200)} style={styles.typing}>
              <LoadingDots />
            </Animated.View>
          ) : null}
        </ScrollView>

        <View style={styles.composer}>
          {blocked ? (
            <Button title="Sign out" variant="secondary" onPress={signOut} />
          ) : finished && !editingKey ? (
            <Animated.View entering={reduce ? undefined : FadeInDown.duration(420)}>
              <Button title="Continue" onPress={() => router.push('/onboarding/location')} />
            </Animated.View>
          ) : composerQuestion ? (
            <Animated.View key={`${composerQuestion.key}-${editingKey ?? 'ask'}`} entering={reduce ? undefined : FadeInDown.duration(460).easing(Easing.out(Easing.cubic))}>
              {editingKey ? (
                <View style={styles.editingBar}>
                  <Text variant="caption" tone="secondary">
                    Changing your answer
                  </Text>
                  <Pressable onPress={() => setEditingKey(null)} accessibilityRole="button" hitSlop={space.sm}>
                    <Text variant="caption" tone="primary">
                      Cancel
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              <Composer
                question={composerQuestion}
                initial={editingKey ? answers[composerQuestion.key] : undefined}
                onSubmit={answer}
              />
            </Animated.View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <OnboardingHero step={answeredCount} />
      <View style={[styles.progress, { top: insets.top + space.sm }]} pointerEvents="none">
        <ProgressLine progress={progress} />
      </View>
    </SafeAreaView>
  );
}

function Composer({
  question,
  initial,
  onSubmit,
}: {
  question: OnboardingQuestion;
  initial?: AnswerValue;
  onSubmit: (value: AnswerValue) => void;
}) {
  switch (question.type) {
    case 'text':
      if (question.meta.unique) {
        return <UsernameComposer question={question} initial={typeof initial === 'string' ? initial : ''} onSubmit={onSubmit} />;
      }
      return <TextComposer question={question} initial={typeof initial === 'string' ? initial : ''} onSubmit={onSubmit} />;
    case 'date':
      return <DateComposer initial={typeof initial === 'string' ? initial : undefined} onSubmit={onSubmit} />;
    case 'single':
    case 'multi':
      return (
        <ChoiceComposer
          question={question}
          initial={typeof initial === 'string' || Array.isArray(initial) ? initial : undefined}
          onSubmit={onSubmit}
        />
      );
    case 'slider':
      return <SliderComposer question={question} initial={typeof initial === 'number' ? initial : undefined} onSubmit={onSubmit} />;
    case 'photos':
      return <PhotosComposer question={question} onSubmit={onSubmit} />;
    default:
      return null;
  }
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  flex: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: screenPadding,
  },
  progress: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
  },
  transcript: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xxxl,
    paddingBottom: space.xl,
    gap: space.lg,
  },
  loading: {
    gap: space.md,
  },
  circleLine: {
    maxWidth: '88%',
  },
  answerRow: {
    alignItems: 'flex-end',
    marginVertical: space.sm,
  },
  answer: {
    maxWidth: '80%',
    backgroundColor: color.bg.raised,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  answerEditing: {
    borderColor: color.text.secondary,
  },
  typing: {
    height: 29,
    justifyContent: 'center',
  },
  composer: {
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    paddingBottom: space.lg,
  },
  editingBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
}));
