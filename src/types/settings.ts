export type Audience = 'everyone' | 'circle' | 'off';
export type RequestsFrom = 'everyone' | 'nearby' | 'nobody';
export type Autoplay = 'always' | 'wifi' | 'never';

export interface NotificationPrefs {
  requests: boolean;
  messages: boolean;
  snaps: boolean;
  live: boolean;
  parties: boolean;
  fomo: boolean;
  memories: boolean;
}

/** Everything in Settings that isn't a profile column. Stored server-side so it follows you. */
export interface UserSettings {
  requests_from: RequestsFrom;
  comments_from: Audience;
  live_comments_from: Audience;
  screenshot_alerts: boolean;
  hide_vibe: boolean;
  save_moments: boolean;
  auto_memories: boolean;
  auto_checkin: boolean;
  notify: NotificationPrefs;
  pause_all_until: string | null;
  autoplay: Autoplay;
  upload_hd: boolean;
  save_to_phone: boolean;
  language: string;
  translate_chats: boolean;
  two_step: boolean;
  has_password: boolean;
}

export interface LoginSession {
  id: string;
  device: string;
  place: string;
  last_active: string;
  current: boolean;
}

export interface ActivitySummary {
  /** Minutes per day, oldest first, last 7 days */
  minutes: { day: string; value: number }[];
  checkins: number;
  vlogs_watched: number;
  comments: number;
  requests_sent: number;
}
