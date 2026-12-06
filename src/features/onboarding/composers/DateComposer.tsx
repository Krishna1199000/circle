import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Button, Text, color, font, hairline, radius, space, themedStyles } from '@/ui';

interface Props {
  initial?: string;
  onSubmit: (isoDate: string) => void;
}

function isRealDate(y: number, m: number, d: number) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** DD · MM · YYYY with auto-advance. Birthdays don't need a calendar widget. */
export function DateComposer({ initial, onSubmit }: Props) {
  const [iy, im, id] = initial ? initial.split('-') : ['', '', ''];
  const [day, setDay] = useState(id ?? '');
  const [month, setMonth] = useState(im ?? '');
  const [year, setYear] = useState(iy ?? '');
  const [error, setError] = useState<string | null>(null);
  const monthRef = useRef<TextInput>(null);
  const yearRef = useRef<TextInput>(null);

  const complete = day.length >= 1 && month.length >= 1 && year.length === 4;

  const submit = () => {
    const d = Number(day);
    const m = Number(month);
    const y = Number(year);
    const thisYear = new Date().getFullYear();
    if (!isRealDate(y, m, d) || y < 1900 || y > thisYear) {
      setError("That date doesn't look right.");
      return;
    }
    setError(null);
    onSubmit(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  };

  const digits = (v: string) => v.replace(/[^0-9]/g, '');

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Field
          label="Day"
          value={day}
          maxLength={2}
          placeholder="DD"
          autoFocus
          onChangeText={(v) => {
            const next = digits(v);
            setDay(next);
            if (next.length === 2) monthRef.current?.focus();
          }}
        />
        <Field
          ref={monthRef}
          label="Month"
          value={month}
          maxLength={2}
          placeholder="MM"
          onChangeText={(v) => {
            const next = digits(v);
            setMonth(next);
            if (next.length === 2) yearRef.current?.focus();
          }}
        />
        <Field
          ref={yearRef}
          label="Year"
          value={year}
          maxLength={4}
          placeholder="YYYY"
          wide
          onChangeText={(v) => setYear(digits(v))}
          onSubmitEditing={submit}
        />
      </View>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : (
        <Text variant="caption" tone="tertiary">
          Your age is shown. Your birthday isn't.
        </Text>
      )}
      <Button title="Continue" variant="secondary" size="md" disabled={!complete} onPress={submit} />
    </View>
  );
}

interface FieldProps {
  label: string;
  value: string;
  placeholder: string;
  maxLength: number;
  wide?: boolean;
  autoFocus?: boolean;
  onChangeText: (v: string) => void;
  onSubmitEditing?: () => void;
}

const Field = React.forwardRef<TextInput, FieldProps>(function Field(
  { label, wide, ...props },
  ref,
) {
  return (
    <View style={[styles.field, wide && styles.fieldWide]}>
      <Text variant="overline" tone="tertiary">
        {label}
      </Text>
      <TextInput
        ref={ref}
        {...props}
        keyboardType="number-pad"
        keyboardAppearance="dark"
        placeholderTextColor={color.text.tertiary}
        selectionColor={color.accent.text}
        style={styles.input}
        accessibilityLabel={label}
      />
    </View>
  );
});

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
  row: {
    flexDirection: 'row',
    gap: space.md,
  },
  field: {
    flex: 1,
    gap: space.sm,
  },
  fieldWide: {
    flex: 1.6,
  },
  input: {
    minHeight: 56,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
    color: color.text.primary,
    fontFamily: font.display,
    fontSize: 22,
    textAlign: 'center',
    outlineWidth: 0,
  },
}));
