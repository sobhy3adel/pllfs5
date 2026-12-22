import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { RealtimeClientConfig } from '../shared/types.ts';

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^["']|["']$/g, '');
}

function cleanUrl(raw?: string): string {
  const cleaned = cleanEnv(raw);
  if (!cleaned) return '';
  try {
    return new URL(cleaned).origin;
  } catch {
    return cleaned.replace(/\/+$/, '');
  }
}

/**
 * Checks whether a key is safe to expose publicly to browser clients.
 * Strictly blocks `service_role` and `sb_secret_*` keys from ever leaving the server.
 */
function isPublicBrowserSafeKey(key: string): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return true;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        role?: string;
      };
      return payload.role === 'anon';
    } catch {
      return false;
    }
  }
  return false;
}

const CHANNEL_PREFIX = 'play_room_';

let serverClient: SupabaseClient | null = null;
let initialized = false;
const activeChannels = new Map<string, RealtimeChannel>();

export function getRealtimeClientConfig(): RealtimeClientConfig {
  const url = cleanUrl(process.env.SUPABASE_URL);
  const explicitAnon = cleanEnv(
    process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY
  );
  const fallbackKey = cleanEnv(process.env.SUPABASE_KEY);
  const candidate = explicitAnon || (isPublicBrowserSafeKey(fallbackKey) ? fallbackKey : '');

  if (url && candidate && isPublicBrowserSafeKey(candidate)) {
    return {
      mode: 'supabase',
      supabaseUrl: url,
      publishableKey: candidate,
      channelPrefix: CHANNEL_PREFIX,
    };
  }
  return { mode: 'ws' };
}

function getServerSupabaseClient(): SupabaseClient | null {
  if (initialized) return serverClient;
  initialized = true;

  const cfg = getRealtimeClientConfig();
  if (cfg.mode !== 'supabase' || !cfg.supabaseUrl || !cfg.publishableKey) {
    serverClient = null;
    return null;
  }

  try {
    serverClient = createClient(cfg.supabaseUrl, cfg.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: {
        params: {
          // Strict free-tier cap: max 6 events/sec per client
          eventsPerSecond: 6,
        },
      },
    });
  } catch {
    serverClient = null;
  }
  return serverClient;
}

export function isSupabaseRealtimeActive(): boolean {
  return getRealtimeClientConfig().mode === 'supabase';
}

export function getOrCreateRoomChannel(roomCode: string): RealtimeChannel | null {
  const client = getServerSupabaseClient();
  if (!client) return null;

  const key = roomCode.toUpperCase();
  const existing = activeChannels.get(key);
  if (existing) return existing;

  const channel = client.channel(`${CHANNEL_PREFIX}${key}`, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: 'server' },
    },
  });
  channel.subscribe();
  activeChannels.set(key, channel);
  return channel;
}

/**
 * Emits a minimal, free-tier-friendly ephemeral Broadcast event for a room.
 * Uses zero Postgres writes and zero 1-second timer spam.
 */
export function broadcastRoomEvent(
  roomCode: string,
  event: string,
  payload: Record<string, unknown>
): void {
  const channel = getOrCreateRoomChannel(roomCode);
  if (!channel) return;
  void channel.send({
    type: 'broadcast',
    event,
    payload,
  });
}

export function removeRoomChannel(roomCode: string): void {
  const key = roomCode.toUpperCase();
  const existing = activeChannels.get(key);
  const client = getServerSupabaseClient();
  if (existing && client) {
    void client.removeChannel(existing);
  }
  activeChannels.delete(key);
}
