/**
 * Zero-dependency Web Audio API notification chimes for broadcast popups.
 * No external MP3 assets required; gracefully unlocks on the first user gesture
 * and silently skips playback if autoplay is blocked or sound is muted.
 */
import type { BroadcastCategory } from "@/lib/platform/broadcast-schemas";

export type NotificationSoundTone = "chime" | "bell" | "alert" | "silent";

export const SOUND_TONES: { value: NotificationSoundTone; label: string; hint: string }[] = [
  { value: "chime", label: "Soft chime", hint: "Warm two-note chime for general announcements" },
  { value: "bell", label: "Gentle bell", hint: "Crisp shimmer bell for exams and payouts" },
  { value: "alert", label: "Alert ping", hint: "Three-note cue for urgent maintenance & security" },
  { value: "silent", label: "Silent", hint: "Visual popup only, no audio" },
];

export function defaultSoundForCategory(category: string | undefined): NotificationSoundTone {
  if (category === "maintenance") return "alert";
  if (category === "exam") return "bell";
  if (category === "reward") return "bell";
  return "chime";
}

export function soundToneLabel(tone: NotificationSoundTone): string {
  return SOUND_TONES.find((t) => t.value === tone)?.label ?? tone;
}

export function categoryFromNotifKind(kind: string | undefined): BroadcastCategory {
  if (kind === "exam" || kind === "update" || kind === "reward" || kind === "maintenance") {
    return kind;
  }
  return "announcement";
}

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

let sharedCtx: AudioContext | null = null;
let unlockInstalled = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new Ctor();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

/** Attach one-shot listeners so the browser unlocks Web Audio on the first interaction. */
export function installSoundUnlock() {
  if (typeof window === "undefined" || unlockInstalled) return;
  unlockInstalled = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  };
  for (const evt of ["pointerdown", "keydown", "touchstart"] as const) {
    window.addEventListener(evt, unlock, { passive: true, once: true });
  }
}

function playNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = "sine",
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffset;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

/** Plays a pleasant subtle notification tone. Returns true if audio was triggered. */
export function playNotificationSound(tone: NotificationSoundTone = "chime"): boolean {
  if (tone === "silent" || typeof window === "undefined") return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    if (tone === "chime") {
      // Warm major-third ascending chime (C6 → E6)
      playNote(ctx, 1046.5, 0, 0.28, 0.09, "sine");
      playNote(ctx, 1318.5, 0.11, 0.42, 0.08, "sine");
    } else if (tone === "bell") {
      // Clear desk bell (A5 fundamental + soft octave shimmer)
      playNote(ctx, 880, 0, 0.55, 0.085, "triangle");
      playNote(ctx, 1760, 0.02, 0.35, 0.035, "sine");
      playNote(ctx, 1318.5, 0.14, 0.45, 0.055, "sine");
    } else if (tone === "alert") {
      // Crisp 3-note attention ping (G5 → B5 → D6)
      playNote(ctx, 783.99, 0, 0.18, 0.085, "triangle");
      playNote(ctx, 987.77, 0.12, 0.18, 0.085, "triangle");
      playNote(ctx, 1174.66, 0.24, 0.32, 0.09, "sine");
    }
    return true;
  } catch {
    return false;
  }
}
