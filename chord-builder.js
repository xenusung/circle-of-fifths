/**
 * Wheel-Picker Chord Builder & Jazz Spread Voicing Engine
 * Supports 12 roots, 19 chord qualities (triads, sus, 6th, all modal/jazz 7ths),
 * multi-select tensions (9/b9/#9, 11/#11, 13/b13), slash basses, and progression presets.
 */

(function (global) {
  'use strict';

  const PC_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const PC_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

  const ROOT_OPTIONS = [
    { label: 'C', pc: 0, preferFlat: false },
    { label: 'D♭', pc: 1, preferFlat: true },
    { label: 'D', pc: 2, preferFlat: false },
    { label: 'E♭', pc: 3, preferFlat: true },
    { label: 'E', pc: 4, preferFlat: false },
    { label: 'F', pc: 5, preferFlat: true },
    { label: 'F♯', pc: 6, preferFlat: false },
    { label: 'G', pc: 7, preferFlat: false },
    { label: 'A♭', pc: 8, preferFlat: true },
    { label: 'A', pc: 9, preferFlat: false },
    { label: 'B♭', pc: 10, preferFlat: true },
    { label: 'B', pc: 11, preferFlat: false }
  ];

  const QUALITY_OPTIONS = [
    {
      id: 'maj',
      label: 'Maj',
      symbol: '',
      nameKo: '메이저 트라이어드',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 7, degree: '5' }],
      availableTensions: ['9', '#11', '13'],
      hasSeventh: false,
      guitarQuality: 'maj'
    },
    {
      id: 'min',
      label: 'm',
      symbol: 'm',
      nameKo: '마이너 트라이어드',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 7, degree: '5' }],
      availableTensions: ['9', '11', '13'],
      hasSeventh: false,
      guitarQuality: 'min'
    },
    {
      id: 'dim',
      label: 'dim',
      symbol: '°',
      nameKo: '디미니쉬 트라이어드',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 6, degree: '♭5' }],
      availableTensions: ['9', '11', 'b13'],
      hasSeventh: false,
      guitarQuality: 'dim'
    },
    {
      id: 'aug',
      label: 'aug',
      symbol: '+',
      nameKo: '오그멘티드 트라이어드',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 8, degree: '♯5' }],
      availableTensions: ['9', '#11'],
      hasSeventh: false,
      guitarQuality: 'aug'
    },
    {
      id: 'sus2',
      label: 'sus2',
      symbol: 'sus2',
      nameKo: '서스펜디드 2',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 2, degree: '2' }, { semi: 7, degree: '5' }],
      availableTensions: ['11', '13'],
      hasSeventh: false,
      guitarQuality: null
    },
    {
      id: 'sus4',
      label: 'sus4',
      symbol: 'sus4',
      nameKo: '서스펜디드 4',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 5, degree: '4' }, { semi: 7, degree: '5' }],
      availableTensions: ['9', '13'],
      hasSeventh: false,
      guitarQuality: null
    },
    {
      id: '5',
      label: '5 (Power)',
      symbol: '5',
      nameKo: '파워 코드',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 7, degree: '5' }],
      availableTensions: ['9'],
      hasSeventh: false,
      guitarQuality: null
    },
    {
      id: '6',
      label: '6',
      symbol: '6',
      nameKo: '메이저 식스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 7, degree: '5' }, { semi: 9, degree: '6' }],
      availableTensions: ['9', '#11'],
      hasSeventh: true,
      guitarQuality: null
    },
    {
      id: 'm6',
      label: 'm6',
      symbol: 'm6',
      nameKo: '마이너 식스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 7, degree: '5' }, { semi: 9, degree: '6' }],
      availableTensions: ['9', '11'],
      hasSeventh: true,
      guitarQuality: null
    },
    {
      id: 'maj7',
      label: 'Δ7 (Maj7)',
      symbol: 'Δ7',
      nameKo: '메이저 세븐스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 7, degree: '5' }, { semi: 11, degree: '7' }],
      availableTensions: ['9', '#11', '13'],
      hasSeventh: true,
      guitarQuality: 'maj7'
    },
    {
      id: 'm7',
      label: 'm7',
      symbol: 'm7',
      nameKo: '마이너 세븐스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 7, degree: '5' }, { semi: 10, degree: '♭7' }],
      availableTensions: ['9', '11', '13'],
      hasSeventh: true,
      guitarQuality: 'm7'
    },
    {
      id: '7',
      label: '7 (Dom7)',
      symbol: '7',
      nameKo: '도미넌트 세븐스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 7, degree: '5' }, { semi: 10, degree: '♭7' }],
      availableTensions: ['b9', '9', '#9', '#11', 'b13', '13'],
      hasSeventh: true,
      guitarQuality: '7'
    },
    {
      id: '7sus4',
      label: '7sus4',
      symbol: '7sus4',
      nameKo: '도미넌트 세븐 서스포',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 5, degree: '4' }, { semi: 7, degree: '5' }, { semi: 10, degree: '♭7' }],
      availableTensions: ['9', 'b9', '13'],
      hasSeventh: true,
      guitarQuality: null
    },
    {
      id: 'm7b5',
      label: 'm7(♭5)',
      symbol: 'm7(♭5)',
      nameKo: '하프 디미니쉬 (ø7)',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 6, degree: '♭5' }, { semi: 10, degree: '♭7' }],
      availableTensions: ['9', '11', 'b13'],
      hasSeventh: true,
      guitarQuality: 'm7b5'
    },
    {
      id: 'dim7',
      label: 'dim7',
      symbol: 'dim7',
      nameKo: '디미니쉬 세븐스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 6, degree: '♭5' }, { semi: 9, degree: '°7' }],
      availableTensions: ['9', '11', 'b13'],
      hasSeventh: true,
      guitarQuality: 'dim7'
    },
    {
      id: 'mMaj7',
      label: 'mΔ7',
      symbol: 'mΔ7',
      nameKo: '마이너 메이저 세븐스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 3, degree: '♭3' }, { semi: 7, degree: '5' }, { semi: 11, degree: '7' }],
      availableTensions: ['9', '11', '13'],
      hasSeventh: true,
      guitarQuality: 'mMaj7'
    },
    {
      id: 'maj7#5',
      label: 'Δ7(♯5)',
      symbol: 'Δ7(♯5)',
      nameKo: '오그멘티드 메이저 세븐스',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 8, degree: '♯5' }, { semi: 11, degree: '7' }],
      availableTensions: ['9', '#11'],
      hasSeventh: true,
      guitarQuality: 'maj7#5'
    },
    {
      id: '7#5',
      label: '7(♯5)',
      symbol: '7(♯5)',
      nameKo: '오그멘티드 도미넌트 7',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 8, degree: '♯5' }, { semi: 10, degree: '♭7' }],
      availableTensions: ['b9', '9', '#9', '#11'],
      hasSeventh: true,
      guitarQuality: null
    },
    {
      id: '7b5',
      label: '7(♭5)',
      symbol: '7(♭5)',
      nameKo: '도미넌트 7 플랫 파이브',
      intervals: [{ semi: 0, degree: 'R' }, { semi: 4, degree: '3' }, { semi: 6, degree: '♭5' }, { semi: 10, degree: '♭7' }],
      availableTensions: ['b9', '9', '#9', 'b13', '13'],
      hasSeventh: true,
      guitarQuality: null
    }
  ];

  const TENSION_GROUPS = [
    {
      key: 'ninth',
      title: '9th',
      options: [
        { id: 'b9', label: '♭9', semi: 13 },
        { id: '9', label: '9', semi: 14 },
        { id: '#9', label: '♯9', semi: 15 }
      ]
    },
    {
      key: 'eleventh',
      title: '11th',
      options: [
        { id: '11', label: '11', semi: 17 },
        { id: '#11', label: '♯11', semi: 18 }
      ]
    },
    {
      key: 'thirteenth',
      title: '13th',
      options: [
        { id: 'b13', label: '♭13', semi: 20 },
        { id: '13', label: '13', semi: 21 }
      ]
    }
  ];

  const BASS_OPTIONS = [
    { label: '기본 (Root)', note: null, pc: null },
    ...ROOT_OPTIONS.map((r) => ({ label: '/' + r.label, note: r.label, pc: r.pc }))
  ];

  function findTensionOption(groupKey, id) {
    if (!id) return null;
    const grp = TENSION_GROUPS.find((g) => g.key === groupKey);
    return grp ? grp.options.find((o) => o.id === id) || null : null;
  }

  function qualityIndexById(id) {
    const idx = QUALITY_OPTIONS.findIndex((q) => q.id === id);
    return idx >= 0 ? idx : 9; // default maj7
  }

  function rootIndexByLabel(label) {
    const idx = ROOT_OPTIONS.findIndex((r) => r.label === label);
    return idx >= 0 ? idx : 0;
  }

  const PROGRESSION_PRESETS = {
    'ii-v-i': {
      name: 'II–V–I (C)',
      basePc: 0,
      items: [
        { rootIdx: rootIndexByLabel('D'), qualityIdx: qualityIndexById('m7'), tensions: { ninth: '9', eleventh: null, thirteenth: null }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('G'), qualityIdx: qualityIndexById('7'), tensions: { ninth: 'b9', eleventh: null, thirteenth: '13' }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('C'), qualityIdx: qualityIndexById('maj7'), tensions: { ninth: '9', eleventh: null, thirteenth: null }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('A'), qualityIdx: qualityIndexById('7'), tensions: { ninth: 'b9', eleventh: null, thirteenth: 'b13' }, bassIdx: 0 }
      ]
    },
    'minor-ii-v-i': {
      name: 'Minor II–V–i (Am)',
      basePc: 9,
      items: [
        { rootIdx: rootIndexByLabel('B'), qualityIdx: qualityIndexById('m7b5'), tensions: { ninth: null, eleventh: '11', thirteenth: null }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('E'), qualityIdx: qualityIndexById('7'), tensions: { ninth: 'b9', eleventh: null, thirteenth: 'b13' }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('A'), qualityIdx: qualityIndexById('m7'), tensions: { ninth: '9', eleventh: null, thirteenth: null }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('A'), qualityIdx: qualityIndexById('m6'), tensions: { ninth: '9', eleventh: null, thirteenth: null }, bassIdx: 0 }
      ]
    },
    'dorian-modal': {
      name: 'Modal (Dorian / Lydian)',
      basePc: 0,
      items: [
        { rootIdx: rootIndexByLabel('C'), qualityIdx: qualityIndexById('m7'), tensions: { ninth: '9', eleventh: null, thirteenth: null }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('F'), qualityIdx: qualityIndexById('7'), tensions: { ninth: null, eleventh: null, thirteenth: '13' }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('E♭'), qualityIdx: qualityIndexById('maj7'), tensions: { ninth: '9', eleventh: '#11', thirteenth: null }, bassIdx: 0 },
        { rootIdx: rootIndexByLabel('D'), qualityIdx: qualityIndexById('m7'), tensions: { ninth: null, eleventh: '11', thirteenth: null }, bassIdx: 0 }
      ]
    }
  };

  /**
   * Format Real-Book-style chord symbol from root, quality, tensions, and optional slash bass.
   */
  function formatChordSymbol(rootObj, qualityObj, tensions, bassObj) {
    const t9 = tensions ? tensions.ninth : null;
    const t11 = tensions ? tensions.eleventh : null;
    const t13 = tensions ? tensions.thirteenth : null;

    let base = rootObj.label;
    const parens = [];
    const qId = qualityObj.id;

    // Natural extension folding (e.g. CΔ7 + 9 -> CΔ9, Gm7 + 9 -> Gm9, G7 + 13 -> G13)
    if (qId === 'maj7') {
      if (t13 === '13') {
        base += 'Δ13';
        if (t9 === '9') { /* folded into Δ13 */ }
        else if (t9) parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
      } else if (t9 === '9') {
        base += 'Δ9';
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push('♭13');
      } else if (t11 === '11' && !t9 && !t13) {
        base += 'Δ11';
      } else {
        base += 'Δ7';
        if (t9) parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push(t13 === 'b13' ? '♭13' : '13');
      }
    } else if (qId === 'm7') {
      if (t13 === '13') {
        base += 'm13';
        if (t9 && t9 !== '9') parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11 && t11 !== '11') parens.push('♯11');
      } else if (t11 === '11') {
        base += 'm11';
        if (t9 && t9 !== '9') parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t13) parens.push('♭13');
      } else if (t9 === '9') {
        base += 'm9';
        if (t11) parens.push('♯11');
        if (t13) parens.push('♭13');
      } else {
        base += 'm7';
        if (t9) parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push(t13 === 'b13' ? '♭13' : '13');
      }
    } else if (qId === '7') {
      if (t13 === '13') {
        base += '13';
        if (t9 && t9 !== '9') parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
      } else if (t11 === '11') {
        base += '11';
        if (t9 && t9 !== '9') parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t13) parens.push('♭13');
      } else if (t9 === '9') {
        base += '9';
        if (t11) parens.push('♯11');
        if (t13) parens.push('♭13');
      } else {
        base += '7';
        if (t9) parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push(t13 === 'b13' ? '♭13' : '13');
      }
    } else if (qId === '7sus4') {
      if (t13 === '13') {
        base += '13sus4';
        if (t9 && t9 !== '9') parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
      } else if (t9 === '9') {
        base += '9sus4';
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push('♭13');
      } else {
        base += '7sus4';
        if (t9) parens.push(t9 === '#9' ? '♯9' : '♭9');
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push('♭13');
      }
    } else if (qId === '6' || qId === 'm6') {
      if (t9 === '9' && !t11 && !t13) {
        base += qId === '6' ? '6/9' : 'm6/9';
      } else {
        base += qualityObj.symbol;
        if (t9) parens.push(t9 === '#9' ? '♯9' : (t9 === 'b9' ? '♭9' : '9'));
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push(t13 === 'b13' ? '♭13' : '13');
      }
    } else if (!qualityObj.hasSeventh) {
      // Triads / sus / power chords
      base += qualityObj.symbol;
      if (t9 === '9' && !t11 && !t13 && (qId === 'maj' || qId === 'min')) {
        base += qId === 'maj' ? 'add9' : '(add9)';
      } else {
        if (t9) parens.push(t9 === '#9' ? '♯9' : (t9 === 'b9' ? '♭9' : '9'));
        if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
        if (t13) parens.push(t13 === 'b13' ? '♭13' : '13');
      }
    } else {
      // Altered 7th qualities with existing parentheses: m7(b5), mΔ7, Δ7(#5), 7(#5), 7(b5), dim7
      const rawSym = qualityObj.symbol;
      if (rawSym.endsWith(')')) {
        const openIdx = rawSym.lastIndexOf('(');
        const prefix = rawSym.slice(0, openIdx);
        const inner = rawSym.slice(openIdx + 1, -1);
        base += prefix;
        parens.push(inner);
      } else {
        base += rawSym;
      }
      if (t9) parens.push(t9 === '#9' ? '♯9' : (t9 === 'b9' ? '♭9' : '9'));
      if (t11) parens.push(t11 === '#11' ? '♯11' : '11');
      if (t13) parens.push(t13 === 'b13' ? '♭13' : '13');
    }

    if (parens.length > 0) {
      base += `(${parens.join(', ')})`;
    }

    if (bassObj && bassObj.pc !== null && bassObj.pc !== rootObj.pc) {
      base += `/${bassObj.note}`;
    }

    return base;
  }

  function resolveGuitarVoicingQuality(qualityObj, t9Opt, t11Opt, t13Opt) {
    const qId = qualityObj.id;
    const t9 = t9Opt ? t9Opt.id : null;
    const t11 = t11Opt ? t11Opt.id : null;
    const t13 = t13Opt ? t13Opt.id : null;

    if (qId === 'm7') {
      if (t13 === '13') return 'm13';
      if (t11 === '11') return 'm11';
      if (t9 === '9') return 'm9';
      return 'm7';
    }
    if (qId === 'maj7') {
      if (t11 === '#11' && t9 === '9') return 'maj9#11';
      if (t11 === '#11') return 'maj7#11';
      if (t13 === '13') return 'maj13';
      if (t9 === '9') return 'maj9';
      return 'maj7';
    }
    if (qId === '7') {
      if ((t9 === 'b9' || t9 === '#9') && t13 === 'b13') return '7alt';
      if (t13 === '13' && t9 === 'b9') return '13b9';
      if (t13 === '13') return '13';
      if (t13 === 'b13') return '7b13';
      if (t9 === 'b9') return '7b9';
      if (t9 === '#9') return '7#9';
      if (t9 === '9') return '9';
      return '7';
    }
    if (qId === '6' && t9 === '9') return '69';
    if (qId === 'm6' && t9 === '9') return 'm69';
    return qualityObj.guitarQuality;
  }

  function spellNote(pc, degree, rootPreferFlat) {
    const mod = ((pc % 12) + 12) % 12;
    if (degree.includes('♭')) return PC_FLAT[mod];
    if (degree.includes('♯')) return PC_SHARP[mod];
    return rootPreferFlat ? PC_FLAT[mod] : PC_SHARP[mod];
  }

  /**
   * Build chord symbol, smart jazz guitar spread voicing (MIDI 40..84),
   * and ordered tone badges for display & audio playback.
   */
  function buildChord(spec) {
    const rootIdx = ((spec.rootIdx % ROOT_OPTIONS.length) + ROOT_OPTIONS.length) % ROOT_OPTIONS.length;
    const qualityIdx = Math.max(0, Math.min(QUALITY_OPTIONS.length - 1, spec.qualityIdx));
    const bassIdx = Math.max(0, Math.min(BASS_OPTIONS.length - 1, spec.bassIdx || 0));

    const rootObj = ROOT_OPTIONS[rootIdx];
    const qualityObj = QUALITY_OPTIONS[qualityIdx];
    const bassObj = BASS_OPTIONS[bassIdx];
    const tensions = spec.tensions || {};

    const t9Opt = findTensionOption('ninth', tensions.ninth);
    const t11Opt = findTensionOption('eleventh', tensions.eleventh);
    const t13Opt = findTensionOption('thirteenth', tensions.thirteenth);
    const activeTensions = [t9Opt, t11Opt, t13Opt].filter(Boolean);

    const hasSlashBass = bassObj.pc !== null && bassObj.pc !== rootObj.pc;
    const bassPc = hasSlashBass ? bassObj.pc : rootObj.pc;

    // Warm non-muddy jazz guitar bass register: A2 (45) .. G#3 (56)
    let bassMidi = 48 + bassPc;
    if (bassMidi > 56) bassMidi -= 12;
    if (bassMidi < 45) bassMidi += 12;

    const shouldOmitFifth = activeTensions.length > 0 && qualityObj.hasSeventh;

    // Collect core intervals above the bass
    const upperCore = [];
    if (hasSlashBass) {
      upperCore.push({ semi: 0, degree: 'R', isTension: false });
    }
    qualityObj.intervals.forEach((iv) => {
      if (iv.semi === 0 && !hasSlashBass) return;
      if (iv.semi === 0 && hasSlashBass) return; // already added above
      if (shouldOmitFifth && iv.semi === 7) return; // omit redundant P5 when extensions present
      upperCore.push({ semi: iv.semi, degree: iv.degree, isTension: false });
    });

    // For bare power chord or sparse triad without tensions, add octave root for fuller guitar strum
    if (!hasSlashBass && activeTensions.length === 0 && upperCore.length <= 2) {
      upperCore.push({ semi: 12, degree: 'R', isTension: false });
    }

    const usedMidis = new Set([bassMidi]);
    const midis = [bassMidi];

    // Place core guide tones in clean mid-register above bass (G3 = 55 .. G4 = 67)
    const minGuideMidi = Math.max(bassMidi + 5, 55);
    upperCore.forEach((item) => {
      const pc = (rootObj.pc + item.semi) % 12;
      let m = Math.floor(minGuideMidi / 12) * 12 + pc;
      while (m < minGuideMidi) m += 12;
      while (usedMidis.has(m) && m + 12 <= 79) m += 12;
      m = Math.max(40, Math.min(84, m));
      if (!usedMidis.has(m)) {
        usedMidis.add(m);
        midis.push(m);
      }
    });

    // Place selected tensions cleanly in upper voice register (D4 = 62 .. G#5 = 80)
    let tensionMinMidi = Math.max(bassMidi + 13, 62);
    activeTensions.forEach((tOpt) => {
      const pc = (rootObj.pc + tOpt.semi) % 12;
      let m = Math.floor(tensionMinMidi / 12) * 12 + pc;
      while (m < tensionMinMidi) m += 12;
      while (usedMidis.has(m) && m + 12 <= 84) m += 12;
      if (m > 84) m -= 12;
      m = Math.max(40, Math.min(84, m));
      if (!usedMidis.has(m)) {
        usedMidis.add(m);
        midis.push(m);
        tensionMinMidi = Math.min(76, m + 1);
      }
    });

    midis.sort((a, b) => a - b);

    // Build ordered chord tones for visual badges
    const tones = [];
    if (hasSlashBass) {
      tones.push({
        noteName: bassObj.note,
        degree: 'Bass',
        isTension: false,
        isBass: true
      });
    }
    qualityObj.intervals.forEach((iv) => {
      if (shouldOmitFifth && iv.semi === 7) return;
      const pc = (rootObj.pc + iv.semi) % 12;
      tones.push({
        noteName: spellNote(pc, iv.degree, rootObj.preferFlat),
        degree: iv.degree,
        isTension: false,
        isBass: false
      });
    });
    activeTensions.forEach((tOpt) => {
      const pc = (rootObj.pc + tOpt.semi) % 12;
      tones.push({
        noteName: spellNote(pc, tOpt.label, rootObj.preferFlat),
        degree: tOpt.label,
        isTension: true,
        isBass: false
      });
    });

    const symbol = formatChordSymbol(rootObj, qualityObj, tensions, bassObj);
    const resolvedGuitarQuality = hasSlashBass
      ? null
      : resolveGuitarVoicingQuality(qualityObj, t9Opt, t11Opt, t13Opt);

    return {
      symbol,
      rootNote: rootObj.label,
      qualityId: qualityObj.id,
      qualityNameKo: qualityObj.nameKo,
      availableTensions: qualityObj.availableTensions,
      guitarQuality: resolvedGuitarQuality,
      hasSlashBass,
      midis,
      tones,
      spec: {
        rootIdx,
        qualityIdx,
        tensions: {
          ninth: t9Opt ? t9Opt.id : null,
          eleventh: t11Opt ? t11Opt.id : null,
          thirteenth: t13Opt ? t13Opt.id : null
        },
        bassIdx
      }
    };
  }

  global.ChordBuilder = {
    ROOT_OPTIONS,
    QUALITY_OPTIONS,
    TENSION_GROUPS,
    BASS_OPTIONS,
    PROGRESSION_PRESETS,
    buildChord
  };
})(window);
