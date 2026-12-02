import type { LocalStorageAdapter } from '../storage/adapter';
import { apiClient, generateUuid } from './api-client';

export interface BufferedTelemetryEvent {
  eventType: string;
  attributes?: Record<string, unknown>;
  eventTimestamp: string;
}

const TELEMETRY_BUFFER_KEY = 'telemetry_buffer';
const CLIENT_ID_KEY = 'telemetry_client_id';
const MAX_BUFFER_SIZE = 100;

export function isDntEnabled(userOptOut?: boolean): boolean {
  if (userOptOut) return true;
  if (typeof navigator !== 'undefined' && navigator.doNotTrack === '1') {
    return true;
  }
  return false;
}

export class TelemetryService {
  private storage: LocalStorageAdapter;
  private clientId: string | null = null;

  constructor(storage: LocalStorageAdapter) {
    this.storage = storage;
  }

  private async getClientId(): Promise<string> {
    if (this.clientId) return this.clientId;
    const saved = await this.storage.getKV<string>(CLIENT_ID_KEY);
    if (saved) {
      this.clientId = saved;
      return saved;
    }
    const created = `cli_${generateUuid()}`;
    this.clientId = created;
    await this.storage.setKV(CLIENT_ID_KEY, created);
    return created;
  }

  async track(
    eventType: string,
    attributes: Record<string, unknown> = {},
    opts: { userOptOut?: boolean } = {},
  ): Promise<void> {
    if (isDntEnabled(opts.userOptOut)) {
      return;
    }
    const buffer = (await this.storage.getKV<BufferedTelemetryEvent[]>(TELEMETRY_BUFFER_KEY)) ?? [];
    const next: BufferedTelemetryEvent[] = [
      ...buffer.slice(-(MAX_BUFFER_SIZE - 1)),
      {
        eventType,
        attributes,
        eventTimestamp: new Date().toISOString(),
      },
    ];
    await this.storage.setKV(TELEMETRY_BUFFER_KEY, next);
  }

  async flush(
    token: string | null,
    opts: { userOptOut?: boolean; simulatedOffline?: boolean } = {},
  ): Promise<number> {
    const dnt = isDntEnabled(opts.userOptOut);
    if (dnt) {
      await this.storage.removeKV(TELEMETRY_BUFFER_KEY);
      return 0;
    }
    if (opts.simulatedOffline) {
      return 0;
    }
    const buffer = (await this.storage.getKV<BufferedTelemetryEvent[]>(TELEMETRY_BUFFER_KEY)) ?? [];
    if (buffer.length === 0) return 0;

    try {
      const clientId = await this.getClientId();
      const res = await apiClient.sendTelemetryBatch(
        {
          clientId,
          dnt: false,
          events: buffer,
        },
        token,
        false,
      );
      await this.storage.removeKV(TELEMETRY_BUFFER_KEY);
      return res.accepted;
    } catch {
      return 0;
    }
  }
}
