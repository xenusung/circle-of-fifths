/**
 * Hollow-Body Electric Jazz Guitar Audio Engine
 * Plays local MusyngKite `electric_guitar_jazz` MP3 samples (with offline file:// bundle
 * and automatic Web Audio synth fallback), shaped through a warm archtop lowpass +
 * body EQ, stereo room reverb, gentle compression, and natural 30ms strum timing.
 */

(function (global) {
  'use strict';

  const MIN_SAMPLE_MIDI = 40; // E2
  const MAX_SAMPLE_MIDI = 84; // C6
  const MIDI_NOTE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const LOCAL_MP3_BASE = 'sounds/jazz-guitar/';

  let enabled = true;
  let audioCtx = null;
  let toneBus = null;
  let compressor = null;
  let masterGain = null;
  let preloadStarted = false;
  let lastSourceMode = 'uninitialized';

  const bufferCache = new Map(); // sampleMidi -> AudioBuffer
  const pendingLoads = new Map(); // sampleMidi -> Promise<AudioBuffer | null>
  const activeChordVoices = []; // Array of { source, gainNode }

  function midiToSampleName(midi) {
    const pc = ((midi % 12) + 12) % 12;
    const octave = Math.floor(midi / 12) - 1;
    return MIDI_NOTE_NAMES[pc] + octave;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function clampSampleMidi(midi) {
    const sampleMidi = Math.max(MIN_SAMPLE_MIDI, Math.min(MAX_SAMPLE_MIDI, Math.round(midi)));
    const playbackRate = Math.pow(2, (midi - sampleMidi) / 12);
    return { sampleMidi, playbackRate };
  }

  /**
   * Generate a smooth 1.35s stereo Room Reverb impulse response with a 12ms pre-delay
   * and gentle early reflections suitable for warm jazz guitar ambience.
   */
  function createRoomReverbIR(ctx) {
    const sampleRate = ctx.sampleRate;
    const durationSec = 1.35;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    const preDelaySamples = Math.floor(0.012 * sampleRate);

    // Deterministic pseudo-random LCG for clean reproducible stereo room tail
    let seedL = 1337;
    let seedR = 7331;
    const nextRand = (isRight) => {
      if (isRight) {
        seedR = (seedR * 1664525 + 1013904223) >>> 0;
        return (seedR / 4294967296) * 2 - 1;
      }
      seedL = (seedL * 1664525 + 1013904223) >>> 0;
      return (seedL / 4294967296) * 2 - 1;
    };

    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    // Subtle early room reflections (ms -> gain)
    const reflections = [
      { ms: 18, l: 0.32, r: 0.22 },
      { ms: 31, l: 0.21, r: 0.29 },
      { ms: 47, l: 0.16, r: 0.19 },
      { ms: 63, l: 0.12, r: 0.14 }
    ];

    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const decay = Math.pow(1 - t, 2.8);
      left[i] = nextRand(false) * decay * 0.42;
      right[i] = nextRand(true) * decay * 0.42;
    }

    reflections.forEach((ref) => {
      const idx = Math.floor((ref.ms / 1000) * sampleRate);
      if (idx < length) {
        left[idx] += ref.l;
        right[idx] += ref.r;
      }
    });

    return impulse;
  }

  function ensureContext() {
    if (!enabled) return null;
    if (!audioCtx) {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();

      // Master Dynamics Compressor -> Master Output
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, audioCtx.currentTime);
      compressor.knee.setValueAtTime(16, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(3.5, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.008, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.18, audioCtx.currentTime);

      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.95, audioCtx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(audioCtx.destination);

      // Warm Hollow-Body Guitar Tone Bus
      toneBus = audioCtx.createGain();
      toneBus.gain.setValueAtTime(1.0, audioCtx.currentTime);

      const toneLowpass = audioCtx.createBiquadFilter();
      toneLowpass.type = 'lowpass';
      toneLowpass.frequency.setValueAtTime(2500, audioCtx.currentTime);
      toneLowpass.Q.setValueAtTime(0.65, audioCtx.currentTime);

      const bodyEQ = audioCtx.createBiquadFilter();
      bodyEQ.type = 'peaking';
      bodyEQ.frequency.setValueAtTime(240, audioCtx.currentTime);
      bodyEQ.Q.setValueAtTime(0.9, audioCtx.currentTime);
      bodyEQ.gain.setValueAtTime(2.2, audioCtx.currentTime);

      const dryGain = audioCtx.createGain();
      dryGain.gain.setValueAtTime(0.85, audioCtx.currentTime);

      const reverbSend = audioCtx.createGain();
      reverbSend.gain.setValueAtTime(0.26, audioCtx.currentTime);

      const convolver = audioCtx.createConvolver();
      convolver.buffer = createRoomReverbIR(audioCtx);

      const reverbDamp = audioCtx.createBiquadFilter();
      reverbDamp.type = 'lowpass';
      reverbDamp.frequency.setValueAtTime(2200, audioCtx.currentTime);

      toneBus.connect(toneLowpass);
      toneLowpass.connect(bodyEQ);

      bodyEQ.connect(dryGain);
      dryGain.connect(compressor);

      bodyEQ.connect(reverbSend);
      reverbSend.connect(convolver);
      convolver.connect(reverbDamp);
      reverbDamp.connect(compressor);
    }

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    if (!preloadStarted) {
      preloadStarted = true;
      preloadCoreRange();
    }

    return audioCtx;
  }

  function decodeBase64DataUri(ctx, dataUri) {
    const commaIdx = dataUri.indexOf(',');
    const b64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    const binStr = global.atob(b64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return ctx.decodeAudioData(bytes.buffer);
  }

  async function loadSampleBuffer(sampleMidi) {
    if (bufferCache.has(sampleMidi)) {
      return bufferCache.get(sampleMidi);
    }
    if (pendingLoads.has(sampleMidi)) {
      return pendingLoads.get(sampleMidi);
    }

    const ctx = ensureContext();
    if (!ctx) return null;

    const noteName = midiToSampleName(sampleMidi);

    const promise = (async () => {
      // 1. Over HTTP/HTTPS, load individual local MP3 file first
      if (global.location && global.location.protocol !== 'file:') {
        try {
          const res = await global.fetch(LOCAL_MP3_BASE + noteName + '.mp3');
          if (res.ok) {
            const arrBuf = await res.arrayBuffer();
            const audioBuf = await ctx.decodeAudioData(arrBuf);
            bufferCache.set(sampleMidi, audioBuf);
            lastSourceMode = 'http';
            return audioBuf;
          }
        } catch (_) {
          // Fall through to local offline bundle
        }
      }

      // 2. Offline file:// or HTTP fallback: decode from local samples-bundle.js
      try {
        const bundle = global.JAZZ_GUITAR_SAMPLES;
        if (bundle && typeof bundle[noteName] === 'string') {
          const audioBuf = await decodeBase64DataUri(ctx, bundle[noteName]);
          bufferCache.set(sampleMidi, audioBuf);
          if (lastSourceMode !== 'http') {
            lastSourceMode = 'bundle';
          }
          return audioBuf;
        }
      } catch (_) {
        // Fall through to synth fallback
      }

      return null;
    })();

    pendingLoads.set(sampleMidi, promise);
    try {
      return await promise;
    } finally {
      pendingLoads.delete(sampleMidi);
    }
  }

  /**
   * Warm up the core guitar/chord sample range (E2..G5) in small staggered batches
   * after the first user gesture so subsequent chord strums have zero latency.
   */
  function preloadCoreRange() {
    const midis = [];
    for (let m = 40; m <= 79; m++) {
      midis.push(m);
    }
    const batchSize = 6;
    for (let i = 0; i < midis.length; i += batchSize) {
      const slice = midis.slice(i, i + batchSize);
      const delayMs = 60 + Math.floor(i / batchSize) * 45;
      global.setTimeout(() => {
        if (!enabled) return;
        slice.forEach((m) => {
          loadSampleBuffer(m).catch(() => {});
        });
      }, delayMs);
    }
  }

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((resolve) => global.setTimeout(() => resolve(null), ms))
    ]);
  }

  function fadeOutGroup(voices, fadeSec) {
    if (!audioCtx || !voices.length) return;
    const now = audioCtx.currentTime;
    const fade = fadeSec || 0.065;
    while (voices.length > 0) {
      const voice = voices.pop();
      try {
        voice.gainNode.gain.cancelScheduledValues(now);
        voice.gainNode.gain.setValueAtTime(Math.max(0.0001, voice.gainNode.gain.value), now);
        voice.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + fade);
        voice.source.stop(now + fade + 0.02);
      } catch (_) {
        // Voice may already have stopped
      }
    }
  }

  function scheduleSampleVoice(ctx, buffer, playbackRate, startTime, duration, gainLevel, trackAsChord) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (playbackRate !== 1) {
      source.playbackRate.setValueAtTime(playbackRate, startTime);
    }

    const gainNode = ctx.createGain();
    const fadeStart = startTime + Math.max(0.18, duration * 0.72);
    const endTime = startTime + duration;

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.linearRampToValueAtTime(gainLevel, startTime + 0.004);
    gainNode.gain.setValueAtTime(gainLevel, fadeStart);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, endTime);

    source.connect(gainNode);
    gainNode.connect(toneBus);

    source.start(startTime);
    source.stop(endTime + 0.06);

    if (trackAsChord) {
      const entry = { source, gainNode };
      activeChordVoices.push(entry);
      source.onended = () => {
        const idx = activeChordVoices.indexOf(entry);
        if (idx >= 0) activeChordVoices.splice(idx, 1);
      };
    }
  }

  /**
   * Warm Web Audio Synthesizer Fallback (used if sample fetch/decode fails or is forced).
   */
  function playSynthFallback(ctx, midi, startTime, duration, gainLevel, trackAsChord) {
    const freq = midiToFreq(midi);
    const dur = duration || 0.9;
    const peak = Math.min(0.16, (gainLevel || 0.8) * 0.18);

    const envGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, startTime);
    filter.frequency.exponentialRampToValueAtTime(580, startTime + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, startTime);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.28, startTime);

    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(peak, startTime + 0.015);
    envGain.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(envGain);
    envGain.connect(toneBus);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.05);
    osc2.stop(startTime + dur + 0.05);

    if (trackAsChord) {
      const entry = { source: osc1, gainNode: envGain };
      activeChordVoices.push(entry);
      osc1.onended = () => {
        const idx = activeChordVoices.indexOf(entry);
        if (idx >= 0) activeChordVoices.splice(idx, 1);
      };
    }
  }

  async function playNote(midi, opts) {
    if (!enabled || typeof midi !== 'number' || Number.isNaN(midi)) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const options = opts || {};
    const duration = options.duration || 0.9;
    const gainLevel = options.gain || 0.88;
    const startOffset = options.startOffset || 0;
    const forceFallback = Boolean(options.forceFallback);

    const { sampleMidi, playbackRate } = clampSampleMidi(midi);
    let buffer = null;

    if (!forceFallback) {
      buffer = bufferCache.get(sampleMidi) || (await withTimeout(loadSampleBuffer(sampleMidi), 160));
    }

    if (!enabled) return;
    const startTime = Math.max(ctx.currentTime, ctx.currentTime + startOffset);

    if (buffer) {
      scheduleSampleVoice(ctx, buffer, playbackRate, startTime, duration, gainLevel, false);
    } else {
      if (lastSourceMode === 'uninitialized' || forceFallback) {
        lastSourceMode = forceFallback ? 'fallback-test' : 'synth-fallback';
      }
      playSynthFallback(ctx, midi, startTime, duration, gainLevel, false);
    }
  }

  async function playChord(midis, opts) {
    if (!enabled || !Array.isArray(midis) || midis.length === 0) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const options = opts || {};
    const duration = options.duration || 1.95;
    const strumStepSec = options.strumStepSec !== undefined ? options.strumStepSec : 0.030;
    const clearPrevious = options.clearPrevious !== false;
    const forceFallback = Boolean(options.forceFallback);

    // Ensure low-to-high bass-to-treble strum order
    const sortedMidis = midis.slice().sort((a, b) => a - b);

    const prepared = await Promise.all(
      sortedMidis.map(async (midi) => {
        const { sampleMidi, playbackRate } = clampSampleMidi(midi);
        let buffer = null;
        if (!forceFallback) {
          buffer = bufferCache.get(sampleMidi) || (await withTimeout(loadSampleBuffer(sampleMidi), 220));
        }
        return { midi, playbackRate, buffer };
      })
    );

    if (!enabled) return;

    if (clearPrevious) {
      fadeOutGroup(activeChordVoices, 0.065);
    }

    const baseTime = ctx.currentTime + (clearPrevious ? 0.015 : 0);
    const count = prepared.length;
    const baseScale = Math.min(0.62, 0.78 / Math.sqrt(count));

    prepared.forEach((item, idx) => {
      const startTime = baseTime + idx * strumStepSec;
      // Subtle bass anchoring + top voice clarity, warm inner voices
      const voiceWeight = idx === 0 ? 1.0 : (idx === count - 1 ? 0.94 : 0.86);
      const gainLevel = baseScale * voiceWeight;

      if (item.buffer) {
        scheduleSampleVoice(ctx, item.buffer, item.playbackRate, startTime, duration, gainLevel, true);
      } else {
        if (lastSourceMode === 'uninitialized' || forceFallback) {
          lastSourceMode = forceFallback ? 'fallback-test' : 'synth-fallback';
        }
        playSynthFallback(ctx, item.midi, startTime, duration, gainLevel, true);
      }
    });
  }

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    if (!enabled) {
      stopAll();
    }
  }

  function isEnabled() {
    return enabled;
  }

  function stopAll() {
    fadeOutGroup(activeChordVoices, 0.05);
  }

  function getStatus() {
    return {
      enabled,
      contextState: audioCtx ? audioCtx.state : 'uncreated',
      loadedCount: bufferCache.size,
      totalSamples: MAX_SAMPLE_MIDI - MIN_SAMPLE_MIDI + 1,
      sourceMode: lastSourceMode
    };
  }

  global.JazzGuitarAudio = {
    setEnabled,
    isEnabled,
    playNote,
    playChord,
    stopAll,
    getStatus
  };
})(window);
