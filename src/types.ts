export type PatternMode = '3-claps' | '2-claps' | 'cough-test';

export type AppPhase = 'idle' | 'armed' | 'countdown' | 'sent';

export type MicStatus = 'idle' | 'requesting' | 'listening' | 'denied' | 'error';

export interface PingSettings {
  userName: string;
  userPhone: string;
  contactName: string;
  contactPhone: string;
  onboardingCompleted: boolean;
  messageTemplate: string;
  pattern: PatternMode;
  threshold: number; // 0.1 - 0.9
  countdownSeconds: 5 | 10;
  webhookUrl: string;
  alarmSoundEnabled: boolean;
  vibrationEnabled: boolean;
  cancelLockEnabled: boolean;
  stealthCountdown: boolean;
}

export type LogTone = 'neutral' | 'emerald' | 'amber' | 'red';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  message: string;
  tone: LogTone;
}

export interface GeoLocationData {
  lat: number;
  lng: number;
  accuracy: number;
  mapsUrl: string;
  updatedAt: number;
}

export type GeoStatus = 'idle' | 'locating' | 'ready' | 'denied' | 'unavailable';

export interface SosPayload {
  eventId: string;
  message: string;
  userName: string;
  userPhone: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  mapsUrl: string | null;
  locationTimestamp: string | null;
  timestamp: string;
  contactName: string;
  contactPhone: string;
  pattern: PatternMode;
}

export type ChannelDeliveryStatus =
  | 'pending'
  | 'accepted'
  | 'failed'
  | 'delivered'
  | 'not_configured';

export interface ChannelDispatchState {
  status: ChannelDeliveryStatus;
  detail: string;
  provider?: string;
  providerMessageId?: string;
}

export type WebhookStatus = 'idle' | 'sending' | 'accepted' | 'failed';

export interface DispatchState {
  telegram: ChannelDispatchState;
  whatsapp: ChannelDispatchState;
  sms: ChannelDispatchState;
  webhookStatus: WebhookStatus;
  webhookDetail: string;
  whatsappUrl: string | null;
  smsUrl: string | null;
  gpsFetching: boolean;
  dispatchedAt: string | null;
  duplicatePrevented: boolean;
}
