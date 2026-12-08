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
    maj9: '메이저 9 (Maj9 · 5음 생략)',
    maj13: '메이저 13 (Maj13 · 5음 생략)',
    'maj7#11': '메이저 7(♯11) (5음 생략)',
    'maj9#11': '메이저 9(♯11) (5음 생략)',
    m7: '마이너 7 (m7)',
    m9: '마이너 9 (m9 · 5음 생략)',
    m11: '마이너 11 (m11 · 5음 생략)',
    m13: '마이너 13 (m13 · 5음 생략)',
    '7': '도미넌트 7 (7)',
    '9': '도미넌트 9 (9 · 5음 생략)',
    '13': '도미넌트 13 (13 · 5음 생략)',
    '13b9': '도미넌트 13(♭9) (5음 생략)',
    '7b9': '도미넌트 7(♭9) (5음 생략)',
    '7#9': '도미넌트 7(♯9) (5음 생략)',
    '7b13': '도미넌트 7(♭13) (5음 생략)',
    '7#11': '도미넌트 7(♯11) (5음 생략)',
    '7alt': '얼터드 도미넌트 (5음 생략)',
    '69': '식스 나인 (6/9)',
    m69: '마이너 식스 나인 (m6/9)',
    m7b5: '하프 디미니쉬 (m7♭5)',
    dim7: '디미니쉬 7 (dim7)',
    mMaj7: '마이너 메이저 7 (mMaj7)',
    'maj7#5': '오그멘티드 메이저 7 (Maj7♯5)',
    maj: '메이저 트라이어드',
    min: '마이너 트라이어드',
    dim: '디미니쉬 트라이어드',
    aug: '오그멘티드 트라이어드'
  };

  const BASE_QUALITY_FALLBACK = {
    maj9: 'maj7',
    maj13: 'maj7',
    'maj7#11': 'maj7',
    'maj9#11': 'maj7',
    m9: 'm7',
    m11: 'm7',
    m13: 'm7',
    '9': '7',
    '13': '7',
    '13b9': '7',
    '7b9': '7',
    '7#9': '7',
    '7b13': '7',
    '7#11': '7',
    '7alt': '7',
    '69': 'maj',
    m69: 'min'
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
      if (s === '7(#11)' || s === '7(♯11)' || s === '7#11') return '7#11';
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
    },
    m9: {
      6: [
        { label: 'Omit 5 (6-4-3-1)', offsets: { 6: 0, 5: null, 4: 0, 3: 0, 2: null, 1: 2 } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -2, 4: 0, 3: -1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: -2, 3: 0, 2: 0, 1: null } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 4, 2: 1, 1: 3 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -2, 2: 1, 1: 0 } }
      ]
    },
    maj9: {
      6: [
        { label: 'Omit 5 (6-4-3-1)', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: null, 1: 2 } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -1, 4: 1, 3: -1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: -1, 3: 1, 2: 0, 1: null } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 4, 2: 2, 1: 4 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 2, 1: 0 } }
      ]
    },
    '9': {
      6: [
        { label: 'Omit 5 (6-4-3-1)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: null, 1: 2 } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -1, 4: 0, 3: -1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: 0, 1: null } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 4, 2: 2, 1: 3 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 1, 1: 0 } }
      ]
    },
    '13': {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 2, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-1)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: null, 1: 2 } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 2, 1: 2 } },
        { label: '9·13 (5-4-3-2-1)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: 0, 1: 2 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 4, 2: 1, 1: 2 } }
      ]
    },
    '13b9': {
      6: [
        { label: 'Omit 5 (6-4-3-2-1)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 2, 1: 1 } },
        { label: 'Omit 5 (13)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 2, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2-1)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: -1, 1: 2 } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 2, 1: 2 } }
      ],
      4: [
        { label: 'Omit 5 (7♭9)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 1, 1: -1 } },
        { label: 'Omit 5 (13)', offsets: { 6: null, 5: null, 4: 0, 3: 4, 2: 1, 1: 2 } }
      ]
    },
    '7b9': {
      6: [
        { label: 'Omit 5 (6-4-3-1)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: null, 1: 1 } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -1, 4: 0, 3: -2, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: -1, 1: null } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 3, 2: 2, 1: 3 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 1, 1: -1 } }
      ]
    },
    '7#9': {
      6: [
        { label: 'Omit 5 (6-4-3-1)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: null, 1: 3 } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -1, 4: 0, 3: 0, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (Hendrix)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: 1, 1: null } },
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 5, 2: 2, 1: 3 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 1, 1: 1 } }
      ]
    },
    '7b13': {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 1, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 2, 1: 1 } },
        { label: 'Omit 5 (5-4-3-1)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: null, 1: 1 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 3, 2: 1, 1: 2 } }
      ]
    },
    '7#11': {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: -1, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-1)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: null, 1: -1 } },
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: 1, 3: 0, 2: 2, 1: null } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 1, 2: 1, 1: 2 } }
      ]
    },
    '7alt': {
      6: [
        { label: 'Omit 5 (♭9·♭13)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 1, 1: 1 } },
        { label: 'Omit 5 (♭13)', offsets: { 6: 0, 5: null, 4: 0, 3: 1, 2: 1, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (♭9·♭13)', offsets: { 6: null, 5: 0, 4: -1, 3: 0, 2: -1, 1: 1 } },
        { label: 'Omit 5 (♭13)', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 2, 1: 1 } }
      ],
      4: [
        { label: 'Omit 5 (♭13)', offsets: { 6: null, 5: null, 4: 0, 3: 3, 2: 1, 1: 2 } },
        { label: 'Omit 5 (♭9)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 1, 1: -1 } }
      ]
    },
    m11: {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 0, 3: 0, 2: -2, 1: null } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: 0, 4: 0, 3: 0, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: 0, 3: 0, 2: 1, 1: null } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 0, 2: 1, 1: 1 } }
      ]
    },
    m13: {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 0, 3: 0, 2: 2, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 0, 2: 1, 1: 2 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 4, 2: 1, 1: 1 } }
      ]
    },
    maj13: {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: 2, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-3-2-1)', offsets: { 6: null, 5: 0, 4: null, 3: 1, 2: 2, 1: 2 } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 4, 2: 2, 1: 2 } }
      ]
    },
    'maj7#11': {
      6: [
        { label: 'Omit 5 (6-4-3-2)', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: -1, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: 1, 3: 1, 2: 2, 1: null } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 1, 2: 2, 1: 2 } }
      ]
    },
    'maj9#11': {
      6: [
        { label: 'Omit 5 (6-4-3-2-1)', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: -1, 1: 2 } },
        { label: 'Omit 5 (♯11)', offsets: { 6: 0, 5: null, 4: 1, 3: 1, 2: -1, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2-1)', offsets: { 6: null, 5: 0, 4: -1, 3: 1, 2: 0, 1: -1 } },
        { label: 'Omit 5 (♯11)', offsets: { 6: null, 5: 0, 4: 1, 3: 1, 2: 2, 1: null } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: 1, 2: 2, 1: 2 } }
      ]
    },
    '69': {
      6: [
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -1, 4: -1, 3: -1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: -1, 3: -1, 2: 0, 1: null } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -1, 2: 0, 1: 0 } }
      ]
    },
    m69: {
      6: [
        { label: 'Omit 5 (6-4-3-1)', offsets: { 6: 0, 5: null, 4: -1, 3: 0, 2: null, 1: 2 } },
        { label: 'Omit 5 (6-5-4-3)', offsets: { 6: 0, 5: -2, 4: -1, 3: -1, 2: null, 1: null } }
      ],
      5: [
        { label: 'Omit 5 (5-4-3-2)', offsets: { 6: null, 5: 0, 4: -2, 3: -1, 2: 0, 1: null } }
      ],
      4: [
        { label: 'Omit 5 (4-3-2-1)', offsets: { 6: null, 5: null, 4: 0, 3: -2, 2: 0, 1: 0 } }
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
    if (mod === 1) return '♭9';
    if (mod === 2) return '9';
    if (mod === 3) {
      if (qualityKey === '7#9' || qualityKey === '7alt') return '♯9';
      return '♭3';
    }
    if (mod === 4) return '3';
    if (mod === 5) return '11';
    if (mod === 6) {
      if (qualityKey === 'maj7#11' || qualityKey === 'maj9#11' || qualityKey === '7#11') return '♯11';
      return '♭5';
    }
    if (mod === 7) return '5';
    if (mod === 8) {
      if (qualityKey === '7b13' || qualityKey === '7alt') return '♭13';
      return '♯5';
    }
    if (mod === 9) {
      if (qualityKey === 'dim7') return '°7';
      if (qualityKey === '13' || qualityKey === '13b9' || qualityKey === 'm13' || qualityKey === 'maj13') return '13';
      return '6';
    }
    if (mod === 10) return '♭7';
    if (mod === 11) return '7';
    return String(mod);
  }

  function midiToNoteName(midi, degree, preferFlat) {
    const idx = ((midi % 12) + 12) % 12;
    if (degree && degree.includes('♭')) return PC_FLAT[idx];
    if (degree && degree.includes('♯')) return PC_SHARP[idx];
    return preferFlat ? PC_FLAT[idx] : PC_SHARP[idx];
  }

  /**
   * Compute playable chord voicings for a given root position (string 6/5/4, fret 0..14).
   */
  function getVoicingsForRoot(rootNote, qualityKey, rootString, rootFret) {
    const rootPc = noteToPitchClass(rootNote);
    const preferFlat = rootNote.includes('♭');

    const buildFromTemplates = (qKey) => {
      const templatesByString = VOICING_TEMPLATES[qKey] || VOICING_TEMPLATES.maj7;
      const templates = templatesByString[rootString] || [];
      const out = [];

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
          const degree = getDegreeLabel(semi, qKey);
          const noteName = midiToNoteName(midi, degree, preferFlat);

          strings.push({ stringNum: s, fret, midi, degree, noteName });
          midis.push(midi);
          notesLowToHigh.push(noteName);
        }

        if (valid) {
          out.push({
            label: tpl.label,
            qualityKey: qKey,
            qualityDesc: QUALITY_LABEL_KO[qKey] || qKey,
            rootString,
            rootFret,
            strings,
            midis,
            notesLowToHigh
          });
        }
      });

      return out;
    };

    const primary = buildFromTemplates(qualityKey);
    if (primary.length > 0) return primary;

    const fallbackKey = BASE_QUALITY_FALLBACK[qualityKey];
    if (fallbackKey) {
      return buildFromTemplates(fallbackKey);
    }
    return primary;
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
    const H = 144;
    const nutX = 58;
    const fretSpan = 40; // 14 frets * 40 = 560 -> 58..622
    const fretsStart = 62;
    const topY = 20;
    const stringGap = 18; // 1..6 => y = 20..110

    let svg = `<svg class="fretboard-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${rootNote} 근음 위치 기타 지판 (0~14프렛)">`;

    // Warm maple/rosewood-inspired pastel fingerboard surface
    svg += `<rect x="${nutX}" y="${topY - 9}" width="${14 * fretSpan + 4}" height="${5 * stringGap + 18}" rx="8" fill="#FAF6EE" stroke="#E5DFD4" stroke-width="1.2"/>`;

    // Fret markers (inlays at 3, 5, 7, 9, 12)
    const midY = topY + 2.5 * stringGap;
    [3, 5, 7, 9].forEach((f) => {
      const fx = fretsStart + (f - 0.5) * fretSpan;
      svg += `<circle cx="${fx}" cy="${midY}" r="4.2" fill="#E3DDD1"/>`;
    });
    const f12x = fretsStart + (12 - 0.5) * fretSpan;
    svg += `<circle cx="${f12x}" cy="${topY + 1.5 * stringGap}" r="4" fill="#DDD6C8"/>`;
    svg += `<circle cx="${f12x}" cy="${topY + 3.5 * stringGap}" r="4" fill="#DDD6C8"/>`;

    // Open-string column separator & Nut
    svg += `<rect x="${nutX}" y="${topY - 9}" width="4.5" height="${5 * stringGap + 18}" rx="1.5" fill="#7C776D"/>`;

    // Fret wires 1..14
    for (let f = 1; f <= 14; f++) {
      const fx = fretsStart + f * fretSpan;
      svg += `<line x1="${fx}" y1="${topY - 9}" x2="${fx}" y2="${topY + 5 * stringGap + 9}" stroke="#CFC8BA" stroke-width="1.4"/>`;
    }

    // Bottom fret numbers 0..14
    const openCenterX = 44;
    svg += `<text class="fret-num-label" x="${openCenterX}" y="${topY + 5 * stringGap + 21}" text-anchor="middle">0</text>`;
    for (let f = 1; f <= 14; f++) {
      const fx = fretsStart + (f - 0.5) * fretSpan;
      const isMarked = f === 3 || f === 5 || f === 7 || f === 9 || f === 12;
      svg += `<text class="fret-num-label ${isMarked ? 'is-inlay' : ''}" x="${fx}" y="${topY + 5 * stringGap + 21}" text-anchor="middle">${f}</text>`;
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
      const degFontStyle = st.degree && st.degree.length >= 3 ? ' style="font-size:8px"' : '';
      svg += `<text class="diagram-degree-text"${degFontStyle} x="${cx.toFixed(1)}" y="${sy + 0.5}" text-anchor="middle" dominant-baseline="central">${st.degree}</text>`;
    });

    svg += '</svg>';
    return svg;
  }

  /**
   * Scale Fretboard SVG (0–14 frets, strings 1E top -> 6E bottom).
   * Displays all 7 scale tones across all 6 strings; clicking any dot plays that guitar pitch.
   */
  function buildScaleFretboardSVG(opts) {
    const {
      rootNote,
      scaleNotes = [],
      accentColor = '#C8786A'
    } = opts;

    const scaleMap = new Map();
    scaleNotes.forEach((n, idx) => {
      const pc = noteToPitchClass(n);
      if (!scaleMap.has(pc)) {
        scaleMap.set(pc, { noteName: n, isRoot: idx === 0 });
      }
    });

    const W = 640;
    const H = 144;
    const nutX = 58;
    const fretSpan = 40;
    const fretsStart = 62;
    const topY = 20;
    const stringGap = 18;
    const openCenterX = 44;

    let svg = `<svg class="fretboard-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${rootNote} 스케일 기타 지판 (0~14프렛)">`;

    svg += `<rect x="${nutX}" y="${topY - 9}" width="${14 * fretSpan + 4}" height="${5 * stringGap + 18}" rx="8" fill="#FAF6EE" stroke="#E5DFD4" stroke-width="1.2"/>`;

    const midY = topY + 2.5 * stringGap;
    [3, 5, 7, 9].forEach((f) => {
      const fx = fretsStart + (f - 0.5) * fretSpan;
      svg += `<circle cx="${fx}" cy="${midY}" r="4.2" fill="#E3DDD1"/>`;
    });
    const f12x = fretsStart + (12 - 0.5) * fretSpan;
    svg += `<circle cx="${f12x}" cy="${topY + 1.5 * stringGap}" r="4" fill="#DDD6C8"/>`;
    svg += `<circle cx="${f12x}" cy="${topY + 3.5 * stringGap}" r="4" fill="#DDD6C8"/>`;

    svg += `<rect x="${nutX}" y="${topY - 9}" width="4.5" height="${5 * stringGap + 18}" rx="1.5" fill="#7C776D"/>`;

    for (let f = 1; f <= 14; f++) {
      const fx = fretsStart + f * fretSpan;
      svg += `<line x1="${fx}" y1="${topY - 9}" x2="${fx}" y2="${topY + 5 * stringGap + 9}" stroke="#CFC8BA" stroke-width="1.4"/>`;
    }

    svg += `<text class="fret-num-label" x="${openCenterX}" y="${topY + 5 * stringGap + 21}" text-anchor="middle">0</text>`;
    for (let f = 1; f <= 14; f++) {
      const fx = fretsStart + (f - 0.5) * fretSpan;
      const isMarked = f === 3 || f === 5 || f === 7 || f === 9 || f === 12;
      svg += `<text class="fret-num-label ${isMarked ? 'is-inlay' : ''}" x="${fx}" y="${topY + 5 * stringGap + 21}" text-anchor="middle">${f}</text>`;
    }

    for (let s = 1; s <= 6; s++) {
      const sy = topY + (s - 1) * stringGap;
      const thickness = 1.0 + (s - 1) * 0.28;
      const isBass = s >= 4;
      const strokeCol = isBass ? '#6F6A62' : '#969087';

      svg += `<text class="string-name-label ${isBass ? 'is-bass' : ''}" x="19" y="${sy}" text-anchor="middle" dominant-baseline="central">${STRING_LABELS[s]}</text>`;
      svg += `<line x1="${openCenterX - 6}" y1="${sy}" x2="${fretsStart + 14 * fretSpan}" y2="${sy}" stroke="${strokeCol}" stroke-width="${thickness.toFixed(2)}"/>`;
    }

    for (let s = 1; s <= 6; s++) {
      const sy = topY + (s - 1) * stringGap;
      for (let f = 0; f <= 14; f++) {
        const pc = (OPEN_PC[s] + f) % 12;
        const info = scaleMap.get(pc);
        if (!info) continue;

        const cx = f === 0 ? openCenterX : fretsStart + (f - 0.5) * fretSpan;
        const midi = OPEN_MIDI[s] + f;
        const r = info.isRoot ? 9.4 : 8.5;
        const fill = info.isRoot ? accentColor : '#353947';

        svg += `<g class="fret-scale-dot ${info.isRoot ? 'is-root' : ''}" data-midi="${midi}" tabindex="0" role="button" aria-label="${s}번줄 ${f}프렛 ${info.noteName} 듣기">`;
        svg += `<circle class="scale-dot-circle" cx="${cx}" cy="${sy}" r="${r}" fill="${fill}" stroke="#FFFFFF" stroke-width="1.4"/>`;
        svg += `<text class="scale-dot-text" x="${cx}" y="${sy + 0.5}" text-anchor="middle" dominant-baseline="central">${info.noteName}</text>`;
        svg += `</g>`;
      }
    }

    svg += '</svg>';
    return svg;
  }

  /**
   * 2-Octave Mini Piano Keyboard SVG (C3 MIDI 48 to B4 MIDI 71, 24 keys).
   * Highlights active chord pitches or scale pitch classes and lets users click any key.
   */
  function buildMiniPianoSVG(opts) {
    const {
      highlightedPcs = [],
      rootPc = null,
      exactMidis = [],
      accentColor = '#C8786A',
      accentSoft = '#F3D6CE',
      accentText = '#5A322B',
      pcLabels = {}
    } = opts;

    const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
    const BLACK_AFTER_WHITE = [
      { whiteOffset: 0, semi: 1 },
      { whiteOffset: 1, semi: 3 },
      { whiteOffset: 3, semi: 6 },
      { whiteOffset: 4, semi: 8 },
      { whiteOffset: 5, semi: 10 }
    ];

    const whiteW = 33;
    const whiteH = 70;
    const blackW = 21;
    const blackH = 42;
    const totalW = 14 * whiteW; // 462
    const totalH = 74;

    const pcSet = new Set(highlightedPcs);
    const midiSet = new Set();
    if (Array.isArray(exactMidis) && exactMidis.length > 0) {
      exactMidis.forEach((m) => {
        let wrapped = m;
        while (wrapped < 48) wrapped += 12;
        while (wrapped > 71) wrapped -= 12;
        midiSet.add(wrapped);
      });
    }
    const useExactMidi = midiSet.size > 0;

    let whiteSvg = '';
    let blackSvg = '';

    for (let oct = 0; oct < 2; oct++) {
      const baseMidi = 48 + oct * 12; // C3, C4
      const octLabel = oct + 3;

      WHITE_SEMITONES.forEach((semi, idx) => {
        const whiteIdx = oct * 7 + idx;
        const x = whiteIdx * whiteW;
        const midi = baseMidi + semi;
        const pc = semi % 12;
        const isActive = useExactMidi ? midiSet.has(midi) : pcSet.has(pc);
        const isRoot = isActive && rootPc !== null && pc === rootPc;

        let fill = '#FFFFFF';
        let labelCol = '#9A9EA9';
        if (isRoot) {
          fill = accentColor;
          labelCol = '#FFFFFF';
        } else if (isActive) {
          fill = accentSoft;
          labelCol = accentText;
        }

        const noteText = isActive
          ? (pcLabels[pc] || PC_SHARP[pc])
          : (semi === 0 ? `C${octLabel}` : '');

        whiteSvg += `<g class="piano-key is-white ${isActive ? 'is-active' : ''} ${isRoot ? 'is-root' : ''}" data-midi="${midi}" tabindex="0" role="button" aria-label="피아노 ${PC_SHARP[pc]}${octLabel}">`;
        whiteSvg += `<rect x="${x + 0.6}" y="1" width="${whiteW - 1.2}" height="${whiteH}" rx="4" fill="${fill}" stroke="#D8D2C6" stroke-width="1.1"/>`;
        if (noteText) {
          whiteSvg += `<text class="piano-key-label" x="${x + whiteW / 2}" y="${whiteH - 10}" text-anchor="middle" dominant-baseline="central" style="fill:${labelCol}">${noteText}</text>`;
        }
        whiteSvg += `</g>`;
      });

      BLACK_AFTER_WHITE.forEach((bk) => {
        const boundaryX = (oct * 7 + bk.whiteOffset + 1) * whiteW;
        const x = boundaryX - blackW / 2;
        const midi = baseMidi + bk.semi;
        const pc = bk.semi % 12;
        const isActive = useExactMidi ? midiSet.has(midi) : pcSet.has(pc);
        const isRoot = isActive && rootPc !== null && pc === rootPc;

        let fill = '#363A47';
        if (isRoot) {
          fill = accentColor;
        } else if (isActive) {
          fill = '#5B6275';
        }

        blackSvg += `<g class="piano-key is-black ${isActive ? 'is-active' : ''} ${isRoot ? 'is-root' : ''}" data-midi="${midi}" tabindex="0" role="button" aria-label="피아노 ${PC_SHARP[pc]}${octLabel}">`;
        blackSvg += `<rect x="${x.toFixed(1)}" y="1" width="${blackW}" height="${blackH}" rx="3" fill="${fill}" stroke="#232630" stroke-width="1"/>`;
        if (isActive) {
          blackSvg += `<circle cx="${(x + blackW / 2).toFixed(1)}" cy="${blackH - 9}" r="3.2" fill="#FFFFFF" opacity="0.92"/>`;
        }
        blackSvg += `</g>`;
      });
    }

    return `<svg class="mini-piano-svg" viewBox="0 0 ${totalW} ${totalH}" role="img" aria-label="2옥타브 미니 피아노 건반">${whiteSvg}${blackSvg}</svg>`;
  }

  global.GuitarVoicings = {
    QUALITY_LABEL_KO,
    normalizeChordQuality,
    getRootPositions,
    getVoicingsForRoot,
    buildFullFretboardSVG,
    buildScaleFretboardSVG,
    buildVoicingDiagramSVG,
    buildMiniPianoSVG
  };
})(window);
