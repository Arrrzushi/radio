import { createHmac, timingSafeEqual } from 'node:crypto';

/** Twilio signs the full address, followed by each form field in order. A WebSocket has no fields. */
export function signed(token: string, url: string, given: string | undefined, fields: Record<string, string> = {}): boolean {
  if (!given) return false;
  const check = (u: string) => {
    const body = Object.keys(fields).sort().reduce((s, k) => s + k + fields[k], u);
    const a = Buffer.from(createHmac('sha1', token).update(body).digest('base64')), b = Buffer.from(given);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  return check(url) || check(url.endsWith('/') ? url.slice(0, -1) : `${url}/`);
}

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One voice for both languages, so the host is the same person in English and in Hindi. Speech is recognised in either. */
export function twiml(o: { host: string; voice?: string; hints?: string }): string {
  const voice = o.voice ? ` ttsProvider="ElevenLabs" voice="${esc(o.voice)}"` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect action="https://${esc(o.host)}/ended">
    <ConversationRelay url="wss://${esc(o.host)}/relay" ttsLanguage="en-IN" transcriptionLanguage="multi" transcriptionProvider="Deepgram"${voice} interruptible="speech" interruptSensitivity="medium" reportInputDuringAgentSpeech="speech" ignoreBackchannel="true" echoPromptFiltering="true" partialPrompts="true" applicationReconnect="true" events="speaker-events" hints="${esc(o.hints ?? '')}">
      <Language code="en-IN"${voice} />
      <Language code="hi-IN"${voice} />
    </ConversationRelay>
  </Connect>
</Response>`;
}

export type FromTwilio =
  | { type: 'setup'; sessionId: string; callSid: string; from?: string; connectionType?: 'initial' | 'reconnect'; reconnectAttempt?: number; customParameters?: Record<string, string> }
  | { type: 'prompt'; voicePrompt: string; lang?: string; last?: boolean }
  | { type: 'interrupt'; utteranceUntilInterrupt: string; durationUntilInterruptMs: number }
  | { type: 'dtmf'; digit: string }
  | { type: 'info'; name?: string; value?: unknown }
  | { type: 'error'; description: string };

export type ToTwilio =
  | { type: 'text'; token: string; last?: boolean; lang?: string; interruptible?: boolean; preemptible?: boolean }
  | { type: 'play'; source: string; loop?: number; interruptible?: boolean; preemptible?: boolean }
  | { type: 'end'; handoffData?: string };
