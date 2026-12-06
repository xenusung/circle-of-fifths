/**
 * Guitar Root-Explorer Fretboard & Jazz Voicing Diagram Engine
 * Renders horizontal 0–14 fret explorer (strings 1 top -> 6 bottom)
 * and 5-fret zoomed voicing popups with interval degrees (R, 3, 5, 7) and mute marks (X).
 */

(function (global) {
  'use strict';

  const { noteToPitchClass } = global.MusicTheory;

  // Standard Guitar Tuning: String 6 (lowest) to String 1 (highest)
  const OPEN_MIDI = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };
  const OPEN_PC = { 6: 4, 5: 9, 4: 2, 3: 7, 2: 11, 1: 4 };
  const STRING_LABELS = { 1: '1E', 2: '2B', 3: '3G', 4: '4D', 5: '5A', 6: '6E' };

  const PC_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const PC_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

  const QUALITY_LABEL_KO = {
    maj7: '메이저 7 (Maj7)',
    m7: '마이너 7 (m7)',
    '7': '도미넌트 7 (7)',
    m7b5: '하프 디미니쉬 (m7♭5)',
    dim7: '디미니쉬 7 (dim7)',
    mMaj7: '마이너 메이저 7 (mMaj7)',
    'maj7#5': '오그멘티드 메이저 7 (Maj7♯5)',
    maj: '메이저 트라이어드',
    min: '마이너 트라이어드',
    dim: '디미니쉬 트라이어드',
    aug: '오그멘티드 트라이어드'
  };

  /**
   * Normalize chord suffix/object from Diatonic Chords or Modal Diatonic Chords
   * into a canonical voicing template key.
   */
  function normalizeChordQuality(suffixOrChord, isSeventh) {
    if (typeof suffixOrChord === 'string') {
      const s = suffixOrChord.trim();
      if (s === 'Δ7' || s === 'maj7') return 'maj7';
      if (s === 'm7') return 'm7';
      if (s === '7') return '7';
      if (s === 'm7(b5)' || s === 'm7♭5') return 'm7b5';
      if (s === 'dim' || s === '°7') return 'dim7';
      if (s === 'mΔ7' || s === 'm(maj7)') return 'mMaj7';
      if (s === 'Δ7(#5)' || s === 'maj7♯5') return 'maj7#5';
      if (s === 'm') return 'min';
      if (s === '°') return 'dim';
      if (s === '+') return 'aug';
      if (s === '') return 'maj';
      return 'maj7';
    }

    if (suffixOrChord && typeof suffixOrChord === 'object') {
      const sym = suffixOrChord.symbol || '';
      const root = suffixOrChord.root || '';
      const suffix = sym.startsWith(root) ? sym.slice(root.length) : '';
      if (isSeventh) {
        return normalizeChordQuality(suffix, true);
      }
      if (suffix === 'm') return 'min';
      if (suffix === '°') return 'dim';
      if (suffix === '+') return 'aug';
      return 'maj';
    }

    return 'maj7';
  }

  /**
   * Representative Jazz Voicing Templates by Chord Quality & Root String (6, 5, 4).
   * Offsets are relative to rootFret; null means muted string (X).
   */
  const VOICING_TEMPLATES = {
    maj7: {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: 0, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 2, 4: 1, 3: 1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 2, 3: 1, 2: 2, 1: null } },
        { label: 'Drop 3', offsets: { 6: null, 5: 0, 4: null, 3: 1, 2: 2, 1: 0 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 2, 2: 2, 1: 2 } },
        { label: 'Close', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: -2, 1: -3 } }
      ]
    },
    m7: {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: 0, 3: 0, 2: 0, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 2, 4: 0, 3: 0, 2: null, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 2, 3: 0, 2: 1, 1: null } },
        { label: 'Drop 3', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 1, 1: 0 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 2, 2: 1, 1: 1 } }
      ]
    },
    '7': {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 0, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 2, 4: 0, 3: 1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 2, 3: 0, 2: 2, 1: null } },
        { label: 'Drop 3', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 2, 1: 0 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 2, 2: 1, 1: 2 } }
      ]
    },
    m7b5: {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: 0, 3: 0, 2: -1, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 1, 4: 0, 3: 0, 2: null, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 1, 3: 0, 2: 1, 1: null } },
        { label: 'Drop 3', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 1, 1: -1 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 1, 2: 1, 1: 1 } }
      ]
    },
    dim7: {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: -1, 3: 0, 2: -1, 1: null } },
        { label: '6-5-3-2', offsets: { 6: 0, 5: 1, 4: null, 3: 0, 2: 2, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 1, 3: -1, 2: 1, 1: null } },
        { label: '5-4-2-1', offsets: { 6: null, 5: 0, 4: 1, 3: null, 2: 1, 1: 2 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 1, 2: 0, 1: 1 } }
      ]
    },
    mMaj7: {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: 1, 3: 0, 2: 0, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 2, 4: 1, 3: 0, 2: null, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 2, 3: 1, 2: 1, 1: null } },
        { label: 'Drop 3', offsets: { 6: null, 5: 0, 4: null, 3: 1, 2: 1, 1: 0 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 2, 2: 2, 1: 1 } },
        { label: 'Close', offsets: { 6: null, 5: null, 4: 0, 3: -2, 2: -2, 1: -3 } }
      ]
    },
    'maj7#5': {
      6: [
        { label: 'Drop 3', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: 1, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 3, 4: 1, 3: 1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Drop 2', offsets: { 6: null, 5: 0, 4: 3, 3: 1, 2: 2, 1: null } },
        { label: 'Drop 3', offsets: { 6: null, 5: 0, 4: null, 3: 1, 2: 2, 1: 1 } }
      ],
      4: [
        { label: 'Drop 2', offsets: { 6: null, 5: null, 4: 0, 3: 3, 2: 2, 1: 2 } },
        { label: 'Close', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: -1, 1: -3 } }
      ]
    },
    maj: {
      6: [
        { label: 'E-Form', offsets: { 6: 0, 5: 2, 4: 2, 3: 1, 2: null, 1: null } },
        { label: 'Shell', offsets: { 6: 0, 5: null, 4: 2, 3: 1, 2: 0, 1: null } }
      ],
      5: [
        { label: 'A-Form', offsets: { 6: null, 5: 0, 4: 2, 3: 2, 2: 2, 1: null } },
        { label: 'C-Form', offsets: { 6: null, 5: 0, 4: -1, 3: -3, 2: -2, 1: null } }
      ],
      4: [
        { label: 'D-Form', offsets: { 6: null, 5: null, 4: 0, 3: 2, 2: 3, 1: 2 } },
        { label: 'F-Form', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: -2, 1: -2 } }
      ]
    },
    min: {
      6: [
        { label: 'Em-Form', offsets: { 6: 0, 5: 2, 4: 2, 3: 0, 2: null, 1: null } },
        { label: 'Shell', offsets: { 6: 0, 5: null, 4: 2, 3: 0, 2: 0, 1: null } }
      ],
      5: [
        { label: 'Am-Form', offsets: { 6: null, 5: 0, 4: 2, 3: 2, 2: 1, 1: null } },
        { label: '5-4-2-1', offsets: { 6: null, 5: 0, 4: 2, 3: null, 2: 1, 1: 0 } }
      ],
      4: [
        { label: 'Dm-Form', offsets: { 6: null, 5: null, 4: 0, 3: 2, 2: 3, 1: 1 } },
        { label: 'Fm-Form', offsets: { 6: null, 5: null, 4: 0, 3: -2, 2: -2, 1: -2 } }
      ]
    },
    dim: {
      6: [
        { label: '6-5-4-3', offsets: { 6: 0, 5: 1, 4: 2, 3: 0, 2: null, 1: null } },
        { label: '6-4-3-2', offsets: { 6: 0, 5: null, 4: 2, 3: 0, 2: -1, 1: null } }
      ],
      5: [
        { label: '5-4-3-2', offsets: { 6: null, 5: 0, 4: 1, 3: 2, 2: 1, 1: null } }
      ],
      4: [
        { label: '4-3-2-1', offsets: { 6: null, 5: null, 4: 0, 3: 1, 2: 3, 1: 1 } },
        { label: 'Close', offsets: { 6: null, 5: null, 4: 0, 3: -2, 2: -3, 1: -2 } }
      ]
    },
    aug: {
      6: [
        { label: '6-4-3-2', offsets: { 6: 0, 5: null, 4: 2, 3: 1, 2: 1, 1: null } },
        { label: '6-5-4-3', offsets: { 6: 0, 5: 3, 4: 2, 3: 1, 2: null, 1: null } }
      ],
      5: [
        { label: '5-4-3-2', offsets: { 6: null, 5: 0, 4: 3, 3: 2, 2: 2, 1: null } }
      ],
      4: [
        { label: '4-3-2-1', offsets: { 6: null, 5: null, 4: 0, 3: 3, 2: 3, 1: 2 } },
        { label: 'Close', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: -1, 1: -2 } }
      ]
    }
  };

  /**
   * Return all root positions (0..14 frets) on strings 6, 5, and 4 for the given root note.
   */
  function getRootPositions(rootNote) {
    const targetPc = noteToPitchClass(rootNote);
    const positions = [];

    [6, 5, 4].forEach((stringNum) => {
      const basePc = OPEN_PC[stringNum];
      const firstFret = ((targetPc - basePc) % 12 + 12) % 12;
      for (let fret = firstFret; fret <= 14; fret += 12) {
        positions.push({ stringNum, fret });
      }
    });

    return positions;
  }

  function getDegreeLabel(semitone, qualityKey) {
    const mod = ((semitone % 12) + 12) % 12;
    if (mod === 0) return 'R';
    if (mod === 3) return '♭3';
    if (mod === 4) return '3';
    if (mod === 6) return '♭5';
    if (mod === 7) return '5';
    if (mod === 8) return '♯5';
    if (mod === 9) return qualityKey === 'dim7' ? '°7' : '6';
    if (mod === 10) return '♭7';
    if (mod === 11) return '7';
    return String(mod);
  }

  function midiToNoteName(midi, preferFlat) {
    const table = preferFlat ? PC_FLAT : PC_SHARP;
    return table[((midi % 12) + 12) % 12];
  }

  /**
   * Compute playable chord voicings for a given root position (string 6/5/4, fret 0..14).
   */
  function getVoicingsForRoot(rootNote, qualityKey, rootString, rootFret) {
    const rootPc = noteToPitchClass(rootNote);
    const preferFlat = rootNote.includes('♭');
    const templatesByString = VOICING_TEMPLATES[qualityKey] || VOICING_TEMPLATES.maj7;
    const templates = templatesByString[rootString] || [];
    const results = [];

    templates.forEach((tpl) => {
      let valid = true;
      const strings = [];
      const midis = [];
      const notesLowToHigh = [];

      // Store in 6 -> 1 order for low-to-high audio playback
      for (let s = 6; s >= 1; s--) {
        const off = tpl.offsets[s];
        if (off === null || off === undefined) {
          strings.push({ stringNum: s, fret: null, midi: null, degree: null, noteName: null });
          continue;
        }
        const fret = rootFret + off;
        if (fret < 0 || fret > 19) {
          valid = false;
          break;
        }
        const midi = OPEN_MIDI[s] + fret;
        const semi = (((midi % 12) - rootPc) % 12 + 12) % 12;
        const degree = getDegreeLabel(semi, qualityKey);
        const noteName = midiToNoteName(midi, preferFlat);

        strings.push({ stringNum: s, fret, midi, degree, noteName });
        midis.push(midi);
        notesLowToHigh.push(noteName);
      }

      if (valid) {
        results.push({
          label: tpl.label,
          qualityKey,
          qualityDesc: QUALITY_LABEL_KO[qualityKey] || qualityKey,
          rootString,
          rootFret,
          strings,
          midis,
          notesLowToHigh
        });
      }
    });

    return results;
  }

  /**
   * Stage 1: Horizontal Full Fretboard SVG (0–14 frets, strings 1 top -> 6 bottom).
   * Displays clickable root (R) dots ONLY on strings 6, 5, and 4.
   */
  function buildFullFretboardSVG(opts) {
    const {
      rootNote,
      rootPositions,
      activeRootKey = null,
      accentColor = '#C8786A'
    } = opts;

    const W = 640;
    const H = 162;
    const nutX = 58;
    const fretSpan = 40; // 14 frets * 40 = 560 -> 58..622
    const fretsStart = 62;
    const topY = 26;
    const stringGap = 20; // 1..6 => y = 26..126

    let svg = `<svg class="fretboard-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${rootNote} 근음 위치 기타 지판 (0~14프렛)">`;

    // Warm maple/rosewood-inspired pastel fingerboard surface
    svg += `<rect x="${nutX}" y="${topY - 10}" width="${14 * fretSpan + 4}" height="${5 * stringGap + 20}" rx="8" fill="#FAF6EE" stroke="#E5DFD4" stroke-width="1.2"/>`;

    // Fret markers (inlays at 3, 5, 7, 9, 12)
    const midY = topY + 2.5 * stringGap;
    [3, 5, 7, 9].forEach((f) => {
      const fx = fretsStart + (f - 0.5) * fretSpan;
      svg += `<circle cx="${fx}" cy="${midY}" r="4.5" fill="#E3DDD1"/>`;
    });
    const f12x = fretsStart + (12 - 0.5) * fretSpan;
    svg += `<circle cx="${f12x}" cy="${topY + 1.5 * stringGap}" r="4.2" fill="#DDD6C8"/>`;
    svg += `<circle cx="${f12x}" cy="${topY + 3.5 * stringGap}" r="4.2" fill="#DDD6C8"/>`;

    // Open-string column separator & Nut
    svg += `<rect x="${nutX}" y="${topY - 10}" width="4.5" height="${5 * stringGap + 20}" rx="1.5" fill="#7C776D"/>`;

    // Fret wires 1..14
    for (let f = 1; f <= 14; f++) {
      const fx = fretsStart + f * fretSpan;
      svg += `<line x1="${fx}" y1="${topY - 10}" x2="${fx}" y2="${topY + 5 * stringGap + 10}" stroke="#CFC8BA" stroke-width="1.4"/>`;
    }

    // Bottom fret numbers 0..14
    const openCenterX = 44;
    svg += `<text class="fret-num-label" x="${openCenterX}" y="${topY + 5 * stringGap + 24}" text-anchor="middle">0</text>`;
    for (let f = 1; f <= 14; f++) {
      const fx = fretsStart + (f - 0.5) * fretSpan;
      const isMarked = f === 3 || f === 5 || f === 7 || f === 9 || f === 12;
      svg += `<text class="fret-num-label ${isMarked ? 'is-inlay' : ''}" x="${fx}" y="${topY + 5 * stringGap + 24}" text-anchor="middle">${f}</text>`;
    }

    // 6 Horizontal Strings: 1 (top) -> 6 (bottom)
    for (let s = 1; s <= 6; s++) {
      const sy = topY + (s - 1) * stringGap;
      const thickness = 1.0 + (s - 1) * 0.28;
      const isBass = s >= 4;
      const strokeCol = isBass ? '#6F6A62' : '#969087';

      svg += `<text class="string-name-label ${isBass ? 'is-bass' : ''}" x="19" y="${sy}" text-anchor="middle" dominant-baseline="central">${STRING_LABELS[s]}</text>`;
      svg += `<line x1="${openCenterX - 6}" y1="${sy}" x2="${fretsStart + 14 * fretSpan}" y2="${sy}" stroke="${strokeCol}" stroke-width="${thickness.toFixed(2)}"/>`;
    }

    // Root (R) Dots ONLY on strings 6, 5, and 4
    rootPositions.forEach((pos) => {
      const sy = topY + (pos.stringNum - 1) * stringGap;
      const cx = pos.fret === 0
        ? openCenterX
        : fretsStart + (pos.fret - 0.5) * fretSpan;
      const rootKey = `${pos.stringNum}:${pos.fret}`;
      const isActive = activeRootKey === rootKey;

      svg += `<g class="fret-root-dot ${isActive ? 'is-active' : ''}" data-string="${pos.stringNum}" data-fret="${pos.fret}" data-root-key="${rootKey}" tabindex="0" role="button" aria-label="${pos.stringNum}번줄 ${pos.fret}프렛 근음 ${rootNote} 보이싱 보기">`;
      if (isActive) {
        svg += `<circle class="root-dot-halo" cx="${cx}" cy="${sy}" r="14.5" fill="${accentColor}" opacity="0.24"/>`;
      }
      svg += `<circle class="root-dot-circle" cx="${cx}" cy="${sy}" r="10.2" fill="${accentColor}" stroke="#FFFFFF" stroke-width="1.8"/>`;
      svg += `<text class="root-dot-text" x="${cx}" y="${sy + 0.5}" text-anchor="middle" dominant-baseline="central">R</text>`;
      svg += `</g>`;
    });

    svg += '</svg>';
    return svg;
  }

  /**
   * Stage 2: Zoomed 5-Fret Horizontal Voicing Diagram SVG (1st string top -> 6th string bottom).
   */
  function buildVoicingDiagramSVG(opts) {
    const { voicing, accentColor = '#C8786A' } = opts;

    const playedFrets = voicing.strings
      .map((s) => s.fret)
      .filter((f) => f !== null);
    const positiveFrets = playedFrets.filter((f) => f > 0);
    const hasOpen = playedFrets.some((f) => f === 0);
    const minPos = positiveFrets.length ? Math.min(...positiveFrets) : 1;
    const maxPlayed = playedFrets.length ? Math.max(...playedFrets) : 4;

    let windowStart = 1;
    let showNut = false;

    if ((hasOpen && maxPlayed <= 5) || (minPos === 1 && maxPlayed <= 5)) {
      windowStart = 1;
      showNut = true;
    } else {
      const span = maxPlayed - minPos;
      windowStart = span <= 2 ? Math.max(1, minPos - 1) : minPos;
      if (windowStart === 1 && hasOpen) showNut = true;
    }

    const windowCount = Math.max(5, maxPlayed - windowStart + 1);
    const W = 312;
    const H = 168;
    const topY = 24;
    const stringGap = 22; // 1..6 -> y = 24..134
    const leftGridX = 60;
    const rightGridX = 294;
    const fretWidth = (rightGridX - leftGridX) / windowCount;

    let svg = `<svg class="voicing-diagram-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${voicing.rootString}번줄 ${voicing.rootFret}프렛 ${voicing.label} 코드 다이어그램">`;

    // Subtle fretboard box
    svg += `<rect x="${leftGridX}" y="${topY - 8}" width="${rightGridX - leftGridX}" height="${5 * stringGap + 16}" rx="6" fill="#FAF6EE" stroke="#E5DFD4" stroke-width="1.1"/>`;

    // Left Nut or Boundary Wire
    if (showNut) {
      svg += `<rect x="${leftGridX - 2.5}" y="${topY - 8}" width="5" height="${5 * stringGap + 16}" rx="1.5" fill="#5A554C"/>`;
    } else {
      svg += `<line x1="${leftGridX}" y1="${topY - 8}" x2="${leftGridX}" y2="${topY + 5 * stringGap + 8}" stroke="#CFC8BA" stroke-width="1.6"/>`;
    }

    // Internal fret wires & bottom fret numbers
    for (let i = 0; i < windowCount; i++) {
      const fretNum = windowStart + i;
      const rightWireX = leftGridX + (i + 1) * fretWidth;
      const centerX = leftGridX + (i + 0.5) * fretWidth;

      svg += `<line x1="${rightWireX.toFixed(1)}" y1="${topY - 8}" x2="${rightWireX.toFixed(1)}" y2="${topY + 5 * stringGap + 8}" stroke="#CFC8BA" stroke-width="1.4"/>`;

      const labelText = !showNut && i === 0 ? `${fretNum}fr` : `${fretNum}`;
      svg += `<text class="diagram-fret-num" x="${centerX.toFixed(1)}" y="${topY + 5 * stringGap + 23}" text-anchor="middle">${labelText}</text>`;
    }

    // 6 Horizontal Strings (1 top -> 6 bottom)
    for (let s = 1; s <= 6; s++) {
      const sy = topY + (s - 1) * stringGap;
      const thickness = 1.0 + (s - 1) * 0.28;
      svg += `<text class="diagram-string-num" x="15" y="${sy}" text-anchor="middle" dominant-baseline="central">${s}</text>`;
      svg += `<line x1="${leftGridX}" y1="${sy}" x2="${rightGridX}" y2="${sy}" stroke="#7B756B" stroke-width="${thickness.toFixed(2)}"/>`;
    }

    // Plot Mute (X), Open String (0), and Fretted Notes with Interval Degrees
    voicing.strings.forEach((st) => {
      const sy = topY + (st.stringNum - 1) * stringGap;
      const isRoot = st.degree === 'R';

      if (st.fret === null) {
        // Muted string X
        svg += `<text class="diagram-mute-x" x="38" y="${sy + 0.5}" text-anchor="middle" dominant-baseline="central">✕</text>`;
        return;
      }

      if (st.fret === 0) {
        // Open string degree badge to the left of the nut
        const fill = isRoot ? accentColor : '#FFFFFF';
        const stroke = isRoot ? accentColor : '#454957';
        const textCol = isRoot ? '#FFFFFF' : '#222530';
        svg += `<circle cx="38" cy="${sy}" r="9.5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
        svg += `<text class="diagram-degree-text" x="38" y="${sy + 0.5}" text-anchor="middle" dominant-baseline="central" style="fill:${textCol}">${st.degree}</text>`;
        return;
      }

      const colIdx = st.fret - windowStart;
      const cx = leftGridX + (colIdx + 0.5) * fretWidth;
      const fill = isRoot ? accentColor : '#2B2E3B';
      const r = isRoot ? 10.8 : 10.0;

      svg += `<circle cx="${cx.toFixed(1)}" cy="${sy}" r="${r}" fill="${fill}" stroke="#FFFFFF" stroke-width="1.6"/>`;
      svg += `<text class="diagram-degree-text" x="${cx.toFixed(1)}" y="${sy + 0.5}" text-anchor="middle" dominant-baseline="central">${st.degree}</text>`;
    });

    svg += '</svg>';
    return svg;
  }

  global.GuitarVoicings = {
    QUALITY_LABEL_KO,
    normalizeChordQuality,
    getRootPositions,
    getVoicingsForRoot,
    buildFullFretboardSVG,
    buildVoicingDiagramSVG
  };
})(window);
