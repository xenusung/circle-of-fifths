/**
 * Circle of Fifths — Music Theory Data & Harmonic Calculations
 * Supports all 12 positions (+ enharmonic alternatives at 5, 6, 7 o'clock),
 * Major & Relative Minor (Natural & Harmonic), Triads & 7th chords, and MIDI pitches.
 */

(function (global) {
  'use strict';

  const SHARP_ORDER = ['F♯', 'C♯', 'G♯', 'D♯', 'A♯', 'E♯', 'B♯'];
  const FLAT_ORDER = ['B♭', 'E♭', 'A♭', 'D♭', 'G♭', 'C♭', 'F♭'];

  // Diatonic letter base semitones from C
  const LETTER_SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  // Solfège / Korean note names for base letters
  const KOREAN_LETTER = { C: '도', D: '레', E: '미', F: '파', G: '솔', A: '라', B: '시' };

  /**
   * Soft, harmonious low-saturation pastel palette around the 12-step circle.
   * Each entry shares gentle luminosity so the wheel feels unified and calm.
   */
  const PASTEL_PALETTE = [
    // 0: C / Am — Warm Blush Cream
    { major: '#F8EAE6', minor: '#F0DDD8', staff: '#FDF7F5', accent: '#C8786A', accentSoft: '#F3D6CE', text: '#5A322B' },
    // 1: G / Em — Soft Apricot Peach
    { major: '#F8EFE3', minor: '#EFE2D1', staff: '#FDF9F3', accent: '#C98952', accentSoft: '#F3DFC5', text: '#5B3D22' },
    // 2: D / Bm — Buttercream Sand
    { major: '#F7F4E1', minor: '#ECE7CC', staff: '#FCFBF2', accent: '#B39B43', accentSoft: '#EDE5B9', text: '#4E441E' },
    // 3: A / F#m — Pale Pistachio
    { major: '#EEF4E4', minor: '#E0EBD1', staff: '#F8FBF3', accent: '#7D9E52', accentSoft: '#DAE8C6', text: '#354820' },
    // 4: E / C#m — Misty Sage Mint
    { major: '#E6F4EC', minor: '#D6EBDF', staff: '#F4FBF7', accent: '#569A78', accentSoft: '#CBE8D8', text: '#224735' },
    // 5: B / G#m — Soft Seafoam Aqua
    { major: '#E5F3F4', minor: '#D4E9EC', staff: '#F3FAFB', accent: '#4C939C', accentSoft: '#C7E4E8', text: '#1E4348' },
    // 6: F# / Gb — Powder Sky Blue
    { major: '#E7F0F9', minor: '#D7E5F4', staff: '#F4F8FD', accent: '#5882B8', accentSoft: '#CADDF2', text: '#233A59' },
    // 7: Db / Bbm — Calm Periwinkle
    { major: '#ECECF9', minor: '#DFDFF3', staff: '#F7F7FD', accent: '#6E72B8', accentSoft: '#D5D6F2', text: '#2D3059' },
    // 8: Ab / Fm — Soft Lavender
    { major: '#F2ECF8', minor: '#E7DDF2', staff: '#FAF7FD', accent: '#8C6CB3', accentSoft: '#DFD2F0', text: '#3F2D57' },
    // 9: Eb / Cm — Wisteria Mauve
    { major: '#F6EBF5', minor: '#ECDCeb', staff: '#FCF6FB', accent: '#A6699F', accentSoft: '#EAD0E7', text: '#4E2B4A' },
    // 10: Bb / Gm — Dusty Rose Petal
    { major: '#F9EBF0', minor: '#F0DCE4', staff: '#FDF6F9', accent: '#BC6B86', accentSoft: '#F1D0DC', text: '#572B3B' },
    // 11: F / Dm — Coral Whisper
    { major: '#F9EAEB', minor: '#F0DBDD', staff: '#FDF6F6', accent: '#C56F74', accentSoft: '#F2D2D4', text: '#592D30' }
  ];

  // Fix lowercase typo in index 9 minor
  PASTEL_PALETTE[9].minor = '#ECDCEB';

  /**
   * All 12 clock positions (0 = 12 o'clock, clockwise).
   * Positions 5, 6, 7 carry enharmonic variants selectable by the user.
   */
  const CIRCLE_POSITIONS = [
    {
      index: 0,
      defaultVariant: 0,
      variants: [
        {
          id: 'C',
          majorLabel: 'C',
          minorLabel: 'Am',
          majorKo: '다장조',
          minorKo: '가단조',
          accidentalType: 'none',
          accidentalCount: 0,
          majorScale: ['C', 'D', 'E', 'F', 'G', 'A', 'B']
        }
      ]
    },
    {
      index: 1,
      defaultVariant: 0,
      variants: [
        {
          id: 'G',
          majorLabel: 'G',
          minorLabel: 'Em',
          majorKo: '사장조',
          minorKo: '마단조',
          accidentalType: 'sharp',
          accidentalCount: 1,
          majorScale: ['G', 'A', 'B', 'C', 'D', 'E', 'F♯']
        }
      ]
    },
    {
      index: 2,
      defaultVariant: 0,
      variants: [
        {
          id: 'D',
          majorLabel: 'D',
          minorLabel: 'Bm',
          majorKo: '라장조',
          minorKo: '나단조',
          accidentalType: 'sharp',
          accidentalCount: 2,
          majorScale: ['D', 'E', 'F♯', 'G', 'A', 'B', 'C♯']
        }
      ]
    },
    {
      index: 3,
      defaultVariant: 0,
      variants: [
        {
          id: 'A',
          majorLabel: 'A',
          minorLabel: 'F♯m',
          majorKo: '가장조',
          minorKo: '올림바단조',
          accidentalType: 'sharp',
          accidentalCount: 3,
          majorScale: ['A', 'B', 'C♯', 'D', 'E', 'F♯', 'G♯']
        }
      ]
    },
    {
      index: 4,
      defaultVariant: 0,
      variants: [
        {
          id: 'E',
          majorLabel: 'E',
          minorLabel: 'C♯m',
          majorKo: '마장조',
          minorKo: '올림다단조',
          accidentalType: 'sharp',
          accidentalCount: 4,
          majorScale: ['E', 'F♯', 'G♯', 'A', 'B', 'C♯', 'D♯']
        }
      ]
    },
    {
      index: 5,
      defaultVariant: 0,
      variants: [
        {
          id: 'B',
          majorLabel: 'B',
          minorLabel: 'G♯m',
          majorKo: '나장조',
          minorKo: '올림사단조',
          accidentalType: 'sharp',
          accidentalCount: 5,
          majorScale: ['B', 'C♯', 'D♯', 'E', 'F♯', 'G♯', 'A♯']
        },
        {
          id: 'Cb',
          majorLabel: 'C♭',
          minorLabel: 'A♭m',
          majorKo: '내림다장조',
          minorKo: '내림가단조',
          accidentalType: 'flat',
          accidentalCount: 7,
          majorScale: ['C♭', 'D♭', 'E♭', 'F♭', 'G♭', 'A♭', 'B♭']
        }
      ]
    },
    {
      index: 6,
      defaultVariant: 0,
      variants: [
        {
          id: 'F#',
          majorLabel: 'F♯',
          minorLabel: 'D♯m',
          majorKo: '올림바장조',
          minorKo: '올림라단조',
          accidentalType: 'sharp',
          accidentalCount: 6,
          majorScale: ['F♯', 'G♯', 'A♯', 'B', 'C♯', 'D♯', 'E♯']
        },
        {
          id: 'Gb',
          majorLabel: 'G♭',
          minorLabel: 'E♭m',
          majorKo: '내림사장조',
          minorKo: '내림마단조',
          accidentalType: 'flat',
          accidentalCount: 6,
          majorScale: ['G♭', 'A♭', 'B♭', 'C♭', 'D♭', 'E♭', 'F']
        }
      ]
    },
    {
      index: 7,
      defaultVariant: 0,
      variants: [
        {
          id: 'Db',
          majorLabel: 'D♭',
          minorLabel: 'B♭m',
          majorKo: '내림라장조',
          minorKo: '내림나단조',
          accidentalType: 'flat',
          accidentalCount: 5,
          majorScale: ['D♭', 'E♭', 'F', 'G♭', 'A♭', 'B♭', 'C']
        },
        {
          id: 'C#',
          majorLabel: 'C♯',
          minorLabel: 'A♯m',
          majorKo: '올림다장조',
          minorKo: '올림가단조',
          accidentalType: 'sharp',
          accidentalCount: 7,
          majorScale: ['C♯', 'D♯', 'E♯', 'F♯', 'G♯', 'A♯', 'B♯']
        }
      ]
    },
    {
      index: 8,
      defaultVariant: 0,
      variants: [
        {
          id: 'Ab',
          majorLabel: 'A♭',
          minorLabel: 'Fm',
          majorKo: '내림가장조',
          minorKo: '바단조',
          accidentalType: 'flat',
          accidentalCount: 4,
          majorScale: ['A♭', 'B♭', 'C', 'D♭', 'E♭', 'F', 'G']
        }
      ]
    },
    {
      index: 9,
      defaultVariant: 0,
      variants: [
        {
          id: 'Eb',
          majorLabel: 'E♭',
          minorLabel: 'Cm',
          majorKo: '내림마장조',
          minorKo: '다단조',
          accidentalType: 'flat',
          accidentalCount: 3,
          majorScale: ['E♭', 'F', 'G', 'A♭', 'B♭', 'C', 'D']
        }
      ]
    },
    {
      index: 10,
      defaultVariant: 0,
      variants: [
        {
          id: 'Bb',
          majorLabel: 'B♭',
          minorLabel: 'Gm',
          majorKo: '내림나장조',
          minorKo: '사단조',
          accidentalType: 'flat',
          accidentalCount: 2,
          majorScale: ['B♭', 'C', 'D', 'E♭', 'F', 'G', 'A']
        }
      ]
    },
    {
      index: 11,
      defaultVariant: 0,
      variants: [
        {
          id: 'F',
          majorLabel: 'F',
          minorLabel: 'Dm',
          majorKo: '바장조',
          minorKo: '라단조',
          accidentalType: 'flat',
          accidentalCount: 1,
          majorScale: ['F', 'G', 'A', 'B♭', 'C', 'D', 'E']
        }
      ]
    }
  ];

  // Diatonic chord quality definitions
  const MAJOR_CHORD_SPECS = [
    { degree: 1, roman: 'I', roman7: 'Imaj7', triadSuffix: '', seventhSuffix: 'maj7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '장7화음', func: 'T', funcName: '토닉 (으뜸)', ring: 'major', offset: 0 },
    { degree: 2, roman: 'ii', roman7: 'ii7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'SD', funcName: '서브도미넌트', ring: 'minor', offset: -1 },
    { degree: 3, roman: 'iii', roman7: 'iii7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'T', funcName: '토닉 대리', ring: 'minor', offset: 1 },
    { degree: 4, roman: 'IV', roman7: 'IVmaj7', triadSuffix: '', seventhSuffix: 'maj7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '장7화음', func: 'SD', funcName: '서브도미넌트', ring: 'major', offset: -1 },
    { degree: 5, roman: 'V', roman7: 'V7', triadSuffix: '', seventhSuffix: '7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '도미넌트7', func: 'D', funcName: '도미넌트', ring: 'major', offset: 1 },
    { degree: 6, roman: 'vi', roman7: 'vi7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'T', funcName: '나란한단조', ring: 'minor', offset: 0 },
    { degree: 7, roman: 'vii°', roman7: 'viiø7', triadSuffix: '°', seventhSuffix: 'm7♭5', quality: 'dim', qualityKo: '감3화음', quality7Ko: '반감7화음', func: 'D', funcName: '이끔화음', ring: 'dim', offset: 5 }
  ];

  const MINOR_CHORD_SPECS = [
    { degree: 1, roman: 'i', roman7: 'im7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'T', funcName: '토닉 (으뜸)', ring: 'minor', offset: 0 },
    { degree: 2, roman: 'ii°', roman7: 'iiø7', triadSuffix: '°', seventhSuffix: 'm7♭5', quality: 'dim', qualityKo: '감3화음', quality7Ko: '반감7화음', func: 'SD', funcName: '서브도미넌트', ring: 'dim', offset: 5 },
    { degree: 3, roman: 'III', roman7: 'IIImaj7', triadSuffix: '', seventhSuffix: 'maj7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '장7화음', func: 'T', funcName: '나란한장조', ring: 'major', offset: 0 },
    { degree: 4, roman: 'iv', roman7: 'iv7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'SD', funcName: '서브도미넌트', ring: 'minor', offset: -1 },
    { degree: 5, roman: 'v', roman7: 'v7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'D', funcName: '도미넌트', ring: 'minor', offset: 1 },
    { degree: 6, roman: 'VI', roman7: 'VImaj7', triadSuffix: '', seventhSuffix: 'maj7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '장7화음', func: 'SD', funcName: '서브도미넌트', ring: 'major', offset: -1 },
    { degree: 7, roman: 'VII', roman7: 'VII7', triadSuffix: '', seventhSuffix: '7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '도미넌트7', func: 'D', funcName: '서브토닉', ring: 'major', offset: 1 }
  ];

  const HARMONIC_MINOR_CHORD_SPECS = [
    { degree: 1, roman: 'i', roman7: 'im(maj7)', triadSuffix: 'm', seventhSuffix: 'm(maj7)', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단장7화음', func: 'T', funcName: '토닉 (으뜸)', ring: 'minor', offset: 0 },
    { degree: 2, roman: 'ii°', roman7: 'iiø7', triadSuffix: '°', seventhSuffix: 'm7♭5', quality: 'dim', qualityKo: '감3화음', quality7Ko: '반감7화음', func: 'SD', funcName: '서브도미넌트', ring: 'dim', offset: 5 },
    { degree: 3, roman: 'III+', roman7: 'IIImaj7♯5', triadSuffix: '+', seventhSuffix: 'maj7♯5', quality: 'aug', qualityKo: '증3화음', quality7Ko: '증장7화음', func: 'T', funcName: '토닉 대리', ring: 'major', offset: 0 },
    { degree: 4, roman: 'iv', roman7: 'iv7', triadSuffix: 'm', seventhSuffix: 'm7', quality: 'minor', qualityKo: '단3화음', quality7Ko: '단7화음', func: 'SD', funcName: '서브도미넌트', ring: 'minor', offset: -1 },
    { degree: 5, roman: 'V', roman7: 'V7', triadSuffix: '', seventhSuffix: '7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '도미넌트7', func: 'D', funcName: '도미넌트', ring: 'major', offset: 4 },
    { degree: 6, roman: 'VI', roman7: 'VImaj7', triadSuffix: '', seventhSuffix: 'maj7', quality: 'Major', qualityKo: '장3화음', quality7Ko: '장7화음', func: 'SD', funcName: '서브도미넌트', ring: 'major', offset: -1 },
    { degree: 7, roman: 'vii°', roman7: 'vii°7', triadSuffix: '°', seventhSuffix: '°7', quality: 'dim', qualityKo: '감3화음', quality7Ko: '감7화음', func: 'D', funcName: '이끔화음', ring: 'dim', offset: 8 }
  ];

  // =========================================================================
  // Modal Diatonic Chords (9 Scales/Modes × 7 Degrees, Major-Tonic Parallel)
  // =========================================================================
  const MODAL_CHORD_INTERVALS = {
    'Δ7': [0, 4, 7, 11],
    'm7': [0, 3, 7, 10],
    '7': [0, 4, 7, 10],
    'm7(b5)': [0, 3, 6, 10],
    'mΔ7': [0, 3, 7, 11],
    'Δ7(#5)': [0, 4, 8, 11],
    'dim': [0, 3, 6, 9]
  };

  /**
   * Exact 9-row Modal Diatonic Chords table matching the reference chart.
   * degIdx: 0..6 (1st..7th scale degree of the selected Major key)
   * alt: 0 = natural Major degree, -1 = lowered (b), +1 = raised (#)
   */
  const MODAL_DIATONIC_ROWS = [
    {
      id: 'ionian',
      title: 'Ionian',
      sub: '',
      chords: [
        { roman: 'IΔ7', degIdx: 0, alt: 0, suffix: 'Δ7' },
        { roman: 'IIm7', degIdx: 1, alt: 0, suffix: 'm7' },
        { roman: 'IIIm7', degIdx: 2, alt: 0, suffix: 'm7' },
        { roman: 'IVΔ7', degIdx: 3, alt: 0, suffix: 'Δ7' },
        { roman: 'V7', degIdx: 4, alt: 0, suffix: '7' },
        { roman: 'VIm7', degIdx: 5, alt: 0, suffix: 'm7' },
        { roman: 'VIIm7(b5)', degIdx: 6, alt: 0, suffix: 'm7(b5)' }
      ]
    },
    {
      id: 'aeolian',
      title: 'Aeolian',
      sub: '',
      chords: [
        { roman: 'Im7', degIdx: 0, alt: 0, suffix: 'm7' },
        { roman: 'IIm7(b5)', degIdx: 1, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bIIIΔ7', degIdx: 2, alt: -1, suffix: 'Δ7' },
        { roman: 'IVm7', degIdx: 3, alt: 0, suffix: 'm7' },
        { roman: 'Vm7', degIdx: 4, alt: 0, suffix: 'm7' },
        { roman: 'bVIΔ7', degIdx: 5, alt: -1, suffix: 'Δ7' },
        { roman: 'bVII7', degIdx: 6, alt: -1, suffix: '7' }
      ]
    },
    {
      id: 'harmonic-minor',
      title: 'Harmonic Minor',
      sub: '',
      chords: [
        { roman: 'ImΔ7', degIdx: 0, alt: 0, suffix: 'mΔ7' },
        { roman: 'IIm7(b5)', degIdx: 1, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bIIIΔ7(#5)', degIdx: 2, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'IVm7', degIdx: 3, alt: 0, suffix: 'm7' },
        { roman: 'V7', degIdx: 4, alt: 0, suffix: '7' },
        { roman: 'bVIΔ7', degIdx: 5, alt: -1, suffix: 'Δ7' },
        { roman: 'VIIdim', degIdx: 6, alt: 0, suffix: 'dim' }
      ]
    },
    {
      id: 'melodic-minor',
      title: 'Melodic Minor',
      sub: '',
      chords: [
        { roman: 'ImΔ7', degIdx: 0, alt: 0, suffix: 'mΔ7' },
        { roman: 'IIm7', degIdx: 1, alt: 0, suffix: 'm7' },
        { roman: 'bIIIΔ7(#5)', degIdx: 2, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'IV7', degIdx: 3, alt: 0, suffix: '7' },
        { roman: 'V7', degIdx: 4, alt: 0, suffix: '7' },
        { roman: 'VIm7(b5)', degIdx: 5, alt: 0, suffix: 'm7(b5)' },
        { roman: 'VIIm7(b5)', degIdx: 6, alt: 0, suffix: 'm7(b5)' }
      ]
    },
    {
      id: 'dorian',
      title: 'Dorian',
      sub: '',
      chords: [
        { roman: 'Im7', degIdx: 0, alt: 0, suffix: 'm7' },
        { roman: 'IIm7', degIdx: 1, alt: 0, suffix: 'm7' },
        { roman: 'bIIIΔ7', degIdx: 2, alt: -1, suffix: 'Δ7' },
        { roman: 'IV7', degIdx: 3, alt: 0, suffix: '7' },
        { roman: 'Vm7', degIdx: 4, alt: 0, suffix: 'm7' },
        { roman: 'VIm7(b5)', degIdx: 5, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bVIIΔ7', degIdx: 6, alt: -1, suffix: 'Δ7' }
      ]
    },
    {
      id: 'phrygian',
      title: 'Phrygian',
      sub: '',
      chords: [
        { roman: 'Im7', degIdx: 0, alt: 0, suffix: 'm7' },
        { roman: 'bIIΔ7', degIdx: 1, alt: -1, suffix: 'Δ7' },
        { roman: 'bIII7', degIdx: 2, alt: -1, suffix: '7' },
        { roman: 'IVm7', degIdx: 3, alt: 0, suffix: 'm7' },
        { roman: 'Vm7(b5)', degIdx: 4, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bVIΔ7', degIdx: 5, alt: -1, suffix: 'Δ7' },
        { roman: 'bVIIm7', degIdx: 6, alt: -1, suffix: 'm7' }
      ]
    },
    {
      id: 'lydian',
      title: 'Lydian',
      sub: '',
      chords: [
        { roman: 'IΔ7', degIdx: 0, alt: 0, suffix: 'Δ7' },
        { roman: 'II7', degIdx: 1, alt: 0, suffix: '7' },
        { roman: 'IIIm7', degIdx: 2, alt: 0, suffix: 'm7' },
        { roman: '#IVm7(b5)', degIdx: 3, alt: 1, suffix: 'm7(b5)' },
        { roman: 'VΔ7', degIdx: 4, alt: 0, suffix: 'Δ7' },
        { roman: 'VIm7', degIdx: 5, alt: 0, suffix: 'm7' },
        { roman: 'VIIm7', degIdx: 6, alt: 0, suffix: 'm7' }
      ]
    },
    {
      id: 'mixolydian',
      title: 'Mixolydian',
      sub: '',
      chords: [
        { roman: 'I7', degIdx: 0, alt: 0, suffix: '7' },
        { roman: 'IIm7', degIdx: 1, alt: 0, suffix: 'm7' },
        { roman: 'IIIm7(b5)', degIdx: 2, alt: 0, suffix: 'm7(b5)' },
        { roman: 'IVΔ7', degIdx: 3, alt: 0, suffix: 'Δ7' },
        { roman: 'Vm7', degIdx: 4, alt: 0, suffix: 'm7' },
        { roman: 'VIm7', degIdx: 5, alt: 0, suffix: 'm7' },
        { roman: 'bVIIΔ7', degIdx: 6, alt: -1, suffix: 'Δ7' }
      ]
    },
    {
      id: 'locrian',
      title: 'Locrian',
      sub: '',
      chords: [
        { roman: 'Im7(b5)', degIdx: 0, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bIIΔ7', degIdx: 1, alt: -1, suffix: 'Δ7' },
        { roman: 'bIIIm7', degIdx: 2, alt: -1, suffix: 'm7' },
        { roman: 'IVm7', degIdx: 3, alt: 0, suffix: 'm7' },
        { roman: 'bVΔ7', degIdx: 4, alt: -1, suffix: 'Δ7' },
        { roman: 'bVI7', degIdx: 5, alt: -1, suffix: '7' },
        { roman: 'bVIIm7', degIdx: 6, alt: -1, suffix: 'm7' }
      ]
    }
  ];

  const MAJOR_MODE_INTERVALS = [
    { name: 'Ionian mode', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '3', altered: false }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '7', altered: false }] },
    { name: 'Dorian mode', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '♭7', altered: true }] },
    { name: 'Phrygian mode', degrees: [{ text: '1', altered: false }, { text: '♭2', altered: true }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '♭6', altered: true }, { text: '♭7', altered: true }] },
    { name: 'Lydian mode', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '3', altered: false }, { text: '♯4', altered: true }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '7', altered: false }] },
    { name: 'Mixolydian mode', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '3', altered: false }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '♭7', altered: true }] },
    { name: 'Aeolian mode', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '♭6', altered: true }, { text: '♭7', altered: true }] },
    { name: 'Locrian mode', degrees: [{ text: '1', altered: false }, { text: '♭2', altered: true }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '♭5', altered: true }, { text: '♭6', altered: true }, { text: '♭7', altered: true }] }
  ];

  const MELODIC_MINOR_MODE_INTERVALS = [
    { name: '멜로딕 마이너', sub: '(Jazz Minor)', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '7', altered: false }] },
    { name: '도리안 b2(b9)', sub: '(Dorian ♭2)', degrees: [{ text: '1', altered: false }, { text: '♭2', altered: true }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '♭7', altered: true }] },
    { name: '리디안 어그멘티드', sub: '(Lydian Aug)', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '3', altered: false }, { text: '♯4', altered: true }, { text: '♯5', altered: true }, { text: '6', altered: false }, { text: '7', altered: false }] },
    { name: '리디안 도미넌트', sub: '(Lydian Dom)', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '3', altered: false }, { text: '♯4', altered: true }, { text: '5', altered: false }, { text: '6', altered: false }, { text: '♭7', altered: true }] },
    { name: '믹솔리디안 b6', sub: '(Mixolydian ♭6)', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '3', altered: false }, { text: '4', altered: false }, { text: '5', altered: false }, { text: '♭6', altered: true }, { text: '♭7', altered: true }] },
    { name: '로크리안 #2', sub: '(Locrian ♯2)', degrees: [{ text: '1', altered: false }, { text: '2', altered: false }, { text: '♭3', altered: true }, { text: '4', altered: false }, { text: '♭5', altered: true }, { text: '♭6', altered: true }, { text: '♭7', altered: true }] },
    { name: '얼터드', sub: '(Altered)', degrees: [{ text: '1', altered: false }, { text: '♭2', altered: true }, { text: '♭3', altered: true }, { text: '♭4', altered: true }, { text: '♭5', altered: true }, { text: '♭6', altered: true }, { text: '♭7', altered: true }] }
  ];

  const MELODIC_MINOR_MODAL_ROWS = [
    {
      id: 'mm-jazz-minor',
      title: 'Melodic Minor',
      sub: '',
      chords: [
        { roman: 'ImΔ7', degIdx: 0, alt: 0, suffix: 'mΔ7' },
        { roman: 'IIm7', degIdx: 1, alt: 0, suffix: 'm7' },
        { roman: 'bIIIΔ7(#5)', degIdx: 2, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'IV7', degIdx: 3, alt: 0, suffix: '7' },
        { roman: 'V7', degIdx: 4, alt: 0, suffix: '7' },
        { roman: 'VIm7(b5)', degIdx: 5, alt: 0, suffix: 'm7(b5)' },
        { roman: 'VIIm7(b5)', degIdx: 6, alt: 0, suffix: 'm7(b5)' }
      ]
    },
    {
      id: 'mm-dorian-b2',
      title: 'Dorian b2(b9)',
      sub: '',
      chords: [
        { roman: 'Im7', degIdx: 0, alt: 0, suffix: 'm7' },
        { roman: 'bIIΔ7(#5)', degIdx: 1, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'bIII7', degIdx: 2, alt: -1, suffix: '7' },
        { roman: 'IV7', degIdx: 3, alt: 0, suffix: '7' },
        { roman: 'Vm7(b5)', degIdx: 4, alt: 0, suffix: 'm7(b5)' },
        { roman: 'VIm7(b5)', degIdx: 5, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bVIImΔ7', degIdx: 6, alt: -1, suffix: 'mΔ7' }
      ]
    },
    {
      id: 'mm-lydian-aug',
      title: 'Lydian Augmented',
      sub: '',
      chords: [
        { roman: 'IΔ7(#5)', degIdx: 0, alt: 0, suffix: 'Δ7(#5)' },
        { roman: 'II7', degIdx: 1, alt: 0, suffix: '7' },
        { roman: 'III7', degIdx: 2, alt: 0, suffix: '7' },
        { roman: '#IVm7(b5)', degIdx: 3, alt: 1, suffix: 'm7(b5)' },
        { roman: '#Vm7(b5)', degIdx: 4, alt: 1, suffix: 'm7(b5)' },
        { roman: 'VImΔ7', degIdx: 5, alt: 0, suffix: 'mΔ7' },
        { roman: 'VIIm7', degIdx: 6, alt: 0, suffix: 'm7' }
      ]
    },
    {
      id: 'mm-lydian-dom',
      title: 'Lydian Dominant',
      sub: '',
      chords: [
        { roman: 'I7', degIdx: 0, alt: 0, suffix: '7' },
        { roman: 'II7', degIdx: 1, alt: 0, suffix: '7' },
        { roman: 'IIIm7(b5)', degIdx: 2, alt: 0, suffix: 'm7(b5)' },
        { roman: '#IVm7(b5)', degIdx: 3, alt: 1, suffix: 'm7(b5)' },
        { roman: 'VmΔ7', degIdx: 4, alt: 0, suffix: 'mΔ7' },
        { roman: 'VIm7', degIdx: 5, alt: 0, suffix: 'm7' },
        { roman: 'bVIIΔ7(#5)', degIdx: 6, alt: -1, suffix: 'Δ7(#5)' }
      ]
    },
    {
      id: 'mm-mixolydian-b6',
      title: 'Mixolydian b6',
      sub: '',
      chords: [
        { roman: 'I7', degIdx: 0, alt: 0, suffix: '7' },
        { roman: 'IIm7(b5)', degIdx: 1, alt: 0, suffix: 'm7(b5)' },
        { roman: 'IIIm7(b5)', degIdx: 2, alt: 0, suffix: 'm7(b5)' },
        { roman: 'IVmΔ7', degIdx: 3, alt: 0, suffix: 'mΔ7' },
        { roman: 'Vm7', degIdx: 4, alt: 0, suffix: 'm7' },
        { roman: 'bVIΔ7(#5)', degIdx: 5, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'bVII7', degIdx: 6, alt: -1, suffix: '7' }
      ]
    },
    {
      id: 'mm-locrian-sharp2',
      title: 'Locrian #2',
      sub: '',
      chords: [
        { roman: 'Im7(b5)', degIdx: 0, alt: 0, suffix: 'm7(b5)' },
        { roman: 'IIm7(b5)', degIdx: 1, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bIIImΔ7', degIdx: 2, alt: -1, suffix: 'mΔ7' },
        { roman: 'IVm7', degIdx: 3, alt: 0, suffix: 'm7' },
        { roman: 'bVΔ7(#5)', degIdx: 4, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'bVI7', degIdx: 5, alt: -1, suffix: '7' },
        { roman: 'bVII7', degIdx: 6, alt: -1, suffix: '7' }
      ]
    },
    {
      id: 'mm-altered',
      title: 'Altered',
      sub: '',
      chords: [
        { roman: 'Im7(b5)', degIdx: 0, alt: 0, suffix: 'm7(b5)' },
        { roman: 'bIImΔ7', degIdx: 1, alt: -1, suffix: 'mΔ7' },
        { roman: 'bIIIm7', degIdx: 2, alt: -1, suffix: 'm7' },
        { roman: 'bIVΔ7(#5)', degIdx: 3, alt: -1, suffix: 'Δ7(#5)' },
        { roman: 'bV7', degIdx: 4, alt: -1, suffix: '7' },
        { roman: 'bVI7', degIdx: 5, alt: -1, suffix: '7' },
        { roman: 'bVIIm7(b5)', degIdx: 6, alt: -1, suffix: 'm7(b5)' }
      ]
    }
  ];

  // Clean enharmonic simplification for theoretical double-flats / double-sharps / white-key accidentals
  const WHITE_KEY_SIMPLIFY = {
    'E♯': 'F',
    'B♯': 'C',
    'F♭': 'E',
    'C♭': 'B'
  };

  function simplifyEnharmonicNote(note) {
    if (WHITE_KEY_SIMPLIFY[note]) return WHITE_KEY_SIMPLIFY[note];
    return note;
  }

  function getParallelMajorScaleForNote(tonicNote) {
    for (let i = 0; i < CIRCLE_POSITIONS.length; i += 1) {
      const variants = CIRCLE_POSITIONS[i].variants;
      for (let j = 0; j < variants.length; j += 1) {
        if (variants[j].majorLabel === tonicNote) {
          return variants[j].majorScale;
        }
      }
    }
    const extraSharpMajorScales = {
      'G♯': ['G♯', 'A♯', 'C', 'C♯', 'D♯', 'F', 'G'],
      'D♯': ['D♯', 'F', 'G', 'G♯', 'A♯', 'C', 'D'],
      'A♯': ['A♯', 'C', 'D', 'D♯', 'F', 'G', 'A']
    };
    if (extraSharpMajorScales[tonicNote]) {
      return extraSharpMajorScales[tonicNote];
    }
    const tonicPc = noteToPitchClass(tonicNote);
    const preferFlat = tonicNote.includes('♭');
    const majorSemis = [0, 2, 4, 5, 7, 9, 11];
    return majorSemis.map((s) => pcToChordRoot(tonicPc + s, preferFlat));
  }

  // Clean enharmonic simplification for theoretical double-flats / double-sharps
  const DOUBLE_FLAT_TO_CLEAN = {
    C: 'B♭', D: 'C', E: 'D', F: 'E♭', G: 'F', A: 'G', B: 'A'
  };
  const DOUBLE_SHARP_TO_CLEAN = {
    C: 'D', D: 'E', E: 'F♯', F: 'G', G: 'A', A: 'B', B: 'C♯'
  };

  function alterScaleDegreeNote(diatonicNote, alt) {
    if (alt === 0) return diatonicNote;
    const letter = diatonicNote[0];
    const acc = diatonicNote.slice(1);

    if (alt === -1) {
      if (acc === '♯') return letter;
      if (acc === '') return letter + '♭';
      if (acc === '♭') return DOUBLE_FLAT_TO_CLEAN[letter] || diatonicNote;
    }
    if (alt === 1) {
      if (acc === '♭') return letter;
      if (acc === '') return letter + '♯';
      if (acc === '♯') return DOUBLE_SHARP_TO_CLEAN[letter] || diatonicNote;
    }
    return diatonicNote;
  }

  /**
   * Compute the full 9×7 Modal Diatonic Chords table for a given Major key variant.
   */
  function getModalDiatonicTable(majorVariant) {
    const majorScale = majorVariant.majorScale;

    return MODAL_DIATONIC_ROWS.map((row) => {
      const cells = row.chords.map((spec, colIdx) => {
        const root = alterScaleDegreeNote(majorScale[spec.degIdx], spec.alt);
        const symbol = root + spec.suffix;
        const rootPc = noteToPitchClass(root);
        let rootMidi = 60 + rootPc;
        if (rootMidi > 67) rootMidi -= 12;
        const intervals = MODAL_CHORD_INTERVALS[spec.suffix] || [0, 4, 7, 11];
        const midis = intervals.map((semi) => rootMidi + semi);

        return {
          colIdx,
          roman: spec.roman,
          root,
          suffix: spec.suffix,
          symbol,
          midis
        };
      });

      const scaleNotes = cells.map((c) => c.root);

      return {
        id: row.id,
        title: row.title,
        sub: row.sub,
        scaleNotes,
        cells
      };
    });
  }

  /**
   * Compute the 7×7 Melodic Minor Modes table for a given Minor key variant.
   */
  function getMelodicMinorModalTable(minorVariant) {
    const minorRoot = minorVariant.minorLabel.replace(/m$/, '');
    const parallelMajor = getParallelMajorScaleForNote(minorRoot);

    return MELODIC_MINOR_MODAL_ROWS.map((row) => {
      const cells = row.chords.map((spec, colIdx) => {
        const rawRoot = alterScaleDegreeNote(parallelMajor[spec.degIdx], spec.alt);
        const root = simplifyEnharmonicNote(rawRoot);
        const symbol = root + spec.suffix;
        const rootPc = noteToPitchClass(root);
        let rootMidi = 60 + rootPc;
        if (rootMidi > 67) rootMidi -= 12;
        const intervals = MODAL_CHORD_INTERVALS[spec.suffix] || [0, 4, 7, 11];
        const midis = intervals.map((semi) => rootMidi + semi);

        return {
          colIdx,
          roman: spec.roman,
          root,
          suffix: spec.suffix,
          symbol,
          midis
        };
      });

      const scaleNotes = cells.map((c) => c.root);

      return {
        id: row.id,
        title: row.title,
        sub: row.sub,
        scaleNotes,
        cells
      };
    });
  }

  function raiseNoteOneSemitone(note) {
    const letter = note[0];
    const acc = note.slice(1);
    if (acc === '♭') return letter;
    if (acc === '') return letter + '♯';
    if (acc === '♯') return letter + '𝄪';
    return note;
  }

  function noteToPitchClass(note) {
    const letter = note[0];
    const acc = note.slice(1);
    let semi = LETTER_SEMITONE[letter];
    if (acc === '♯') semi += 1;
    else if (acc === '♭') semi -= 1;
    else if (acc === '𝄪') semi += 2;
    else if (acc === '𝄫') semi -= 2;
    return ((semi % 12) + 12) % 12;
  }

  function noteToKorean(note) {
    const letter = note[0];
    const acc = note.slice(1);
    const base = KOREAN_LETTER[letter] || letter;
    if (acc === '♯') return base + '♯';
    if (acc === '♭') return base + '♭';
    if (acc === '𝄪') return base + '𝄪';
    return base;
  }

  function getAccidentalList(variant) {
    if (variant.accidentalType === 'sharp') {
      return SHARP_ORDER.slice(0, variant.accidentalCount);
    }
    if (variant.accidentalType === 'flat') {
      return FLAT_ORDER.slice(0, variant.accidentalCount);
    }
    return [];
  }

  function getScaleNotes(variant, mode, minorType) {
    const major = variant.majorScale;
    if (mode === 'major') {
      return major.slice();
    }
    // Natural minor starts on 6th degree (index 5) of relative major
    const naturalMinor = [
      major[5], major[6], major[0], major[1], major[2], major[3], major[4]
    ];
    if (minorType === 'harmonic') {
      naturalMinor[6] = raiseNoteOneSemitone(naturalMinor[6]);
    }
    return naturalMinor;
  }

  function getDiatonicChords(variant, mode, chordType, minorType) {
    const scale = getScaleNotes(variant, mode, minorType);
    const specs = mode === 'major'
      ? MAJOR_CHORD_SPECS
      : (minorType === 'harmonic' ? HARMONIC_MINOR_CHORD_SPECS : MINOR_CHORD_SPECS);

    return specs.map((spec, idx) => {
      const root = scale[idx];
      const third = scale[(idx + 2) % 7];
      const fifth = scale[(idx + 4) % 7];
      const seventh = scale[(idx + 6) % 7];

      const isSeventh = chordType === 'seventh';
      const tones = isSeventh ? [root, third, fifth, seventh] : [root, third, fifth];
      const symbol = root + (isSeventh ? spec.seventhSuffix : spec.triadSuffix);
      const roman = isSeventh ? spec.roman7 : spec.roman;
      const qualityKo = isSeventh ? spec.quality7Ko : spec.qualityKo;

      return {
        degree: spec.degree,
        roman,
        symbol,
        root,
        tones,
        toneIndices: isSeventh
          ? [idx, (idx + 2) % 7, (idx + 4) % 7, (idx + 6) % 7]
          : [idx, (idx + 2) % 7, (idx + 4) % 7],
        quality: spec.quality,
        qualityKo,
        func: spec.func,
        funcName: spec.funcName,
        ring: spec.ring,
        offset: spec.offset
      };
    });
  }

  /**
   * Convert an ordered ascending scale or chord tone list into concrete MIDI note numbers
   * starting near C4 (MIDI 60) for pleasant, well-voiced playback.
   */
  function notesToAscendingMidi(notes, baseOctaveMidi) {
    const startBase = baseOctaveMidi || 60; // C4
    const result = [];
    let prevMidi = null;

    notes.forEach((n, idx) => {
      const pc = noteToPitchClass(n);
      let midi;
      if (idx === 0) {
        midi = startBase + pc;
        // Keep root nicely in range F3 (53) .. G4 (67)
        if (midi > 67) midi -= 12;
        if (midi < 53) midi += 12;
      } else {
        midi = Math.floor(prevMidi / 12) * 12 + pc;
        while (midi <= prevMidi) midi += 12;
      }
      result.push(midi);
      prevMidi = midi;
    });
    return result;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  const PC_SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const PC_FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

  function pcToChordRoot(pc, preferFlat) {
    const mod = ((pc % 12) + 12) % 12;
    return (preferFlat ? PC_FLAT_NAMES : PC_SHARP_NAMES)[mod];
  }

  function buildVoicingFromRootPc(rootPc, intervals) {
    let rootMidi = 48 + (((rootPc % 12) + 12) % 12);
    if (rootMidi > 58) rootMidi -= 12;
    return intervals.map((semi) => rootMidi + semi);
  }

  /**
   * Compute Secondary Dominants (V7/x) and Tritone Substitutes (SubV7 / ♭II7)
   * for the active Major or Minor key.
   */
  function getSecondaryDominants(variant, mode) {
    const isMajor = mode === 'major';
    const scale = isMajor
      ? variant.majorScale
      : getScaleNotes(variant, 'minor', 'natural');
    const preferFlat = variant.accidentalType === 'flat';
    const domIntervals = [0, 4, 7, 10];

    const targets = isMajor
      ? [
          { id: 'I', roman: 'subV7/I', subDegreeRoman: 'bII7', targetIdx: 0, targetLabel: `${scale[0]} (I)`, primaryLabel: 'V7 (본래 5도)', includePrimary: false },
          { id: 'ii', roman: 'V7/ii', subDegreeRoman: 'bIII7', targetIdx: 1, targetLabel: `${scale[1]}m (ii)`, includePrimary: true },
          { id: 'iii', roman: 'V7/iii', subDegreeRoman: 'IV7', targetIdx: 2, targetLabel: `${scale[2]}m (iii)`, includePrimary: true },
          { id: 'IV', roman: 'V7/IV', subDegreeRoman: 'bV7', targetIdx: 3, targetLabel: `${scale[3]} (IV)`, includePrimary: true },
          { id: 'V', roman: 'V7/V', subDegreeRoman: 'bVI7', targetIdx: 4, targetLabel: `${scale[4]} (V)`, includePrimary: true },
          { id: 'vi', roman: 'V7/vi', subDegreeRoman: 'bVII7', targetIdx: 5, targetLabel: `${scale[5]}m (vi)`, includePrimary: true }
        ]
      : [
          { id: 'i', roman: 'subV7/i', subDegreeRoman: 'bII7', targetIdx: 0, targetLabel: `${scale[0]}m (i)`, primaryLabel: 'V7 (본래 5도)', includePrimary: false },
          { id: 'III', roman: 'V7/III', subDegreeRoman: 'bIV7', targetIdx: 2, targetLabel: `${scale[2]} (III)`, includePrimary: true },
          { id: 'iv', roman: 'V7/iv', subDegreeRoman: 'bV7', targetIdx: 3, targetLabel: `${scale[3]}m (iv)`, includePrimary: true },
          { id: 'v', roman: 'V7/v', subDegreeRoman: 'bVI7', targetIdx: 4, targetLabel: `${scale[4]}m (v)`, includePrimary: true },
          { id: 'VI', roman: 'V7/VI', subDegreeRoman: 'VI7', targetIdx: 5, targetLabel: `${scale[5]} (VI)`, includePrimary: true },
          { id: 'VII', roman: 'V7/VII', subDegreeRoman: 'VII7', targetIdx: 6, targetLabel: `${scale[6]} (VII)`, includePrimary: true }
        ];

    return targets.map((t) => {
      const targetPc = noteToPitchClass(scale[t.targetIdx]);
      const domPc = (targetPc + 7) % 12;
      const subPc = (targetPc + 1) % 12;

      const domRoot = pcToChordRoot(domPc, preferFlat);
      const subRoot = pcToChordRoot(subPc, true); // ♭II7 always uses flat spelling

      return {
        id: t.id,
        roman: t.roman,
        subDegreeRoman: t.subDegreeRoman,
        targetLabel: t.targetLabel,
        includePrimary: t.includePrimary,
        domRoot,
        domPc,
        domSymbol: `${domRoot}7`,
        domMidis: buildVoicingFromRootPc(domPc, domIntervals),
        subRoot,
        subPc,
        subSymbol: `${subRoot}7`,
        subMidis: buildVoicingFromRootPc(subPc, domIntervals)
      };
    });
  }

  /**
   * Compute 3 auto-transposed 4-chord progressions for the active Major or Minor key.
   */
  function getKeyQuickProgressions(variant, mode) {
    const isMajor = mode === 'major';
    const scale = isMajor
      ? variant.majorScale
      : getScaleNotes(variant, 'minor', 'natural');

    const QUALITY_SPECS = {
      maj: { suffix: '', intervals: [0, 4, 7] },
      min: { suffix: 'm', intervals: [0, 3, 7] },
      maj7: { suffix: 'Δ7', intervals: [0, 4, 7, 11] },
      m7: { suffix: 'm7', intervals: [0, 3, 7, 10] },
      '7': { suffix: '7', intervals: [0, 4, 7, 10] },
      m7b5: { suffix: 'm7(♭5)', intervals: [0, 3, 6, 10] }
    };

    const makeChord = (degIdx, qualityId) => {
      const rootNote = scale[degIdx];
      const rootPc = noteToPitchClass(rootNote);
      const qSpec = QUALITY_SPECS[qualityId] || QUALITY_SPECS.maj7;
      return {
        symbol: `${rootNote}${qSpec.suffix}`,
        rootNote,
        rootPc,
        qualityId,
        midis: buildVoicingFromRootPc(rootPc, qSpec.intervals)
      };
    };

    if (isMajor) {
      return [
        {
          id: 'maj-ii-v-i',
          title: 'II–V–I (재즈)',
          chords: [makeChord(1, 'm7'), makeChord(4, '7'), makeChord(0, 'maj7'), makeChord(5, 'm7')]
        },
        {
          id: 'maj-turnaround',
          title: 'I–vi–IV–V (스탠다드)',
          chords: [makeChord(0, 'maj7'), makeChord(5, 'm7'), makeChord(3, 'maj7'), makeChord(4, '7')]
        },
        {
          id: 'maj-pop',
          title: 'I–V–vi–IV (팝)',
          chords: [makeChord(0, 'maj'), makeChord(4, 'maj'), makeChord(5, 'min'), makeChord(3, 'maj')]
        }
      ];
    }

    return [
      {
        id: 'min-ii-v-i',
        title: 'Minor II–V–i',
        chords: [makeChord(1, 'm7b5'), makeChord(4, '7'), makeChord(0, 'm7'), makeChord(3, 'm7')]
      },
      {
        id: 'min-natural',
        title: 'i–VI–III–VII',
        chords: [makeChord(0, 'm7'), makeChord(5, 'maj7'), makeChord(2, 'maj7'), makeChord(6, '7')]
      },
      {
        id: 'min-harmonic',
        title: 'i–iv–V7–i',
        chords: [makeChord(0, 'm7'), makeChord(3, 'm7'), makeChord(4, '7'), makeChord(0, 'm7')]
      }
    ];
  }

  global.MusicTheory = {
    SHARP_ORDER,
    FLAT_ORDER,
    PASTEL_PALETTE,
    CIRCLE_POSITIONS,
    MODAL_DIATONIC_ROWS,
    MELODIC_MINOR_MODAL_ROWS,
    MAJOR_MODE_INTERVALS,
    MELODIC_MINOR_MODE_INTERVALS,
    noteToPitchClass,
    noteToKorean,
    getAccidentalList,
    getScaleNotes,
    getDiatonicChords,
    getModalDiatonicTable,
    getMelodicMinorModalTable,
    getSecondaryDominants,
    getKeyQuickProgressions,
    notesToAscendingMidi,
    midiToFreq
  };
})(window);
