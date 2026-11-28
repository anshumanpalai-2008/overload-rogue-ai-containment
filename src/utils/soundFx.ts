/**
 * Feature Summary: Zero-Dependency Arcade Boss-Fight Web Audio Engine for VAULT BREACH
 *
 * Synthesizes punchy kinetic sound effects purely with browser Web Audio oscillators
 * and filtered noise:
 * - Action triggers (`shield-node`, `cryo-vent`, `emp-hack`)
 * - Wave VFX cues (`shield-deflect`, `cryo-blast`, `emp-stun`, `emp-backfire`, `laser-hit`)
 * - Subtle critical breach heartbeat alarm (`breach >= 75%`) and Victory/Defeat fanfare
 */

import type { ArenaVfxType, DefenseActionId } from '../types/game';

class VaultAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private alarmId: ReturnType<typeof setInterval> | null = null;
  private alarmActive = false;

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (nextMuted) {
      this.stopAlarm();
    } else if (this.alarmActive) {
      this.startAlarm();
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playSurgeIntercept(chargeLevel: number): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseFreq = 520 + Math.min(3, chargeLevel) * 145;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.085);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    if (chargeLevel >= 3) {
      this.playOverclockReady();
    }
  }

  playOverclockReady(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = now + 0.05 + idx * 0.05;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.045, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  playAction(actionId: DefenseActionId): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (actionId === 'cryo-vent') {
      const len = Math.floor(ctx.sampleRate * 0.24);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * 0.5;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.23);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.25);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (actionId === 'shield-node') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    } else {
      // emp-hack charge whine
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.18);
    }
    gain.gain.setValueAtTime(0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playWaveImpact(vfx: ArenaVfxType): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const seq: number[] =
      vfx === 'emp-stun'
        ? [520, 740, 320]
        : vfx === 'shield-deflect'
          ? [420, 630]
          : vfx === 'cryo-blast'
            ? [680, 520]
            : vfx === 'emp-backfire'
              ? [180, 125, 92]
              : [260, 180];

    const waveType: OscillatorType =
      vfx === 'emp-backfire' || vfx === 'laser-hit' ? 'sawtooth' : 'triangle';

    seq.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = waveType;
      const start = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.04, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  private playCriticalPulse(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(96, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.26);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.038, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private startAlarm(): void {
    if (this.alarmId !== null) return;
    this.playCriticalPulse();
    this.alarmId = setInterval(() => {
      if (!this.muted && this.alarmActive) this.playCriticalPulse();
    }, 2200);
  }

  private stopAlarm(): void {
    if (this.alarmId !== null) {
      clearInterval(this.alarmId);
      this.alarmId = null;
    }
  }

  setCriticalAlarm(active: boolean): void {
    this.alarmActive = active;
    if (active && !this.muted) this.startAlarm();
    else this.stopAlarm();
  }

  playOutcome(outcome: 'win' | 'loss'): void {
    this.setCriticalAlarm(false);
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = outcome === 'win' ? [330, 440, 554.37, 659.25] : [220, 174.61, 130.81];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = outcome === 'win' ? 'triangle' : 'sawtooth';
      const start = now + idx * 0.095;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.045, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }
}

export const soundFx = new VaultAudioEngine();
