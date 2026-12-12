import { askConfirm } from '@/ui/Confirm';

/**
 * A yes/no question with a destructive action, shown in the app's own sheet (ui/Confirm.tsx) on
 * every platform. Resolves true when confirmed.
 */
export function confirm(title: string, body: string, action = 'Delete'): Promise<boolean> {
  return askConfirm(title, body, action);
}
