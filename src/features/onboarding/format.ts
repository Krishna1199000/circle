import type { AnswerValue, OnboardingQuestion } from '@/types/models';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Fills {first_name} etc. in Circle's lines. */
export function fillTemplate(template: string, vars: Record<string, string | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key]?.trim() || 'there');
}

/** How a saved answer reads back in the conversation. */
export function formatAnswer(question: OnboardingQuestion, value: AnswerValue): string {
  switch (question.type) {
    case 'text': {
      const text = String(value);
      if (!text) return question.meta.skip_label ?? 'Skip';
      return question.meta.prefix ? `${question.meta.prefix}${text}` : text;
    }
    case 'date': {
      const [y, m, d] = String(value).split('-').map(Number);
      return `${d} ${MONTHS[m - 1] ?? ''} ${y}`;
    }
    case 'single':
      return question.options.find((o) => o.value === value)?.label ?? String(value);
    case 'multi': {
      const labels = (Array.isArray(value) ? value : [])
        .map((v) => question.options.find((o) => o.value === v)?.label ?? v);
      return labels.join(', ');
    }
    case 'slider':
      return question.meta.labels?.[Number(value) - 1] ?? String(value);
    case 'photos':
      return `${value} photos`;
    default:
      return String(value);
  }
}

export function ageFrom(isoDate: string, today = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}
