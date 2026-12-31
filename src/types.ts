export type PatternMode = '3-claps' | '2-claps' | 'cough-test';

export type BuiltInTriggerId =
  | '3-claps'
  | '3-snaps'
  | '3-coughs'
  | '3-taps'
  | '2-whistles'
  | 'screen-tap'
  | 'custom';

export type MatchStrictness = 'standard' | 'high' | 'maximum';

export type CustomTriggerType = 'sound' | 'phrase' | 'tap';

export interface CustomTriggerConfig {
  id: string;
  name: string;
  repeatCount: 1 | 2 | 3 | 4 | 5;
  triggerType?: CustomTriggerType;
  phrase?: string | null;
  spectralFingerprint?: number[] | null;
  calibratedThreshold?: number | null;
  samplePeak?: number | null;
  sampleAvgIntervalMs?: number | null;
  sampleDurationMs?: number | null;
  sampleRecordedAt?: string | null;
}

export type AppPhase = 'idle' | 'armed' | 'countdown' | 'sent';

export type MicStatus = 'idle' | 'requesting' | 'listening' | 'denied' | 'error';

export type AlertChannel = 'whatsapp' | 'sms' | 'both';

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relation?: string;
  channel: AlertChannel;
  enabled: boolean;
}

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
  activeTriggerId?: string;
  enabledTriggerIds?: string[];
  customTriggers?: CustomTriggerConfig[];
  matchStrictness?: MatchStrictness;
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
  batteryPercent?: number | null;
  mapsUrl: string | null;
  locationTimestamp: string | null;
  timestamp: string;
  contactName: string;
  contactPhone: string;
  contacts: EmergencyContact[];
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
  attempts?: number;
}

export interface ContactDispatchResult {
  id: string;
  name: string;
  phone: string;
  relation?: string;
  channel: AlertChannel;
  whatsapp?: ChannelDispatchState;
  sms?: ChannelDispatchState;
  whatsappUrl?: string;
  smsUrl?: string;
}

export type WebhookStatus = 'idle' | 'sending' | 'accepted' | 'failed';

export interface DispatchState {
  telegram: ChannelDispatchState;
  whatsapp: ChannelDispatchState;
  sms: ChannelDispatchState;
  contacts: ContactDispatchResult[];
  webhookStatus: WebhookStatus;
  webhookDetail: string;
  whatsappUrl: string | null;
  smsUrl: string | null;
  gpsFetching: boolean;
  dispatchedAt: string | null;
  duplicatePrevented: boolean;
}
