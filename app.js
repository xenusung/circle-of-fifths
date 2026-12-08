/**
 * Circle of Fifths Interactive Web App
 * Handles SVG wheel rendering, pastel theming, diatonic highlighting,
 * right-hand Key Inspector panel, and soft Web Audio playback.
 */

(function () {
  'use strict';

  const {
    PASTEL_PALETTE,
    CIRCLE_POSITIONS,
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
    notesToAscendingMidi
  } = window.MusicTheory;

  const JazzAudio = window.JazzGuitarAudio;

  const { buildMiniStaffGroup, buildDetailStaffSVG } = window.StaffSVG;
  const {
    QUALITY_LABEL_KO,
    normalizeChordQuality,
    getRootPositions,
    getVoicingsForRoot,
    buildFullFretboardSVG,
    buildScaleFretboardSVG,
    buildVoicingDiagramSVG,
    buildMiniPianoSVG
  } = window.GuitarVoicings;
  const {
    ROOT_OPTIONS,
    QUALITY_OPTIONS,
    QUALITY_CATEGORIES,
    TENSION_GROUPS,
    BASS_OPTIONS,
    PROGRESSION_PRESET_LIST,
    PROGRESSION_PRESETS,
    buildChord
  } = window.ChordBuilder;
  const {
    analyzeChordInKey,
    getSubstitutions,
    formatSpecKey
  } = window.ReharmonyEngine;

  function formatRomanDisplay(roman) {
    return String(roman || '').replace(/♭/g, 'b').replace(/♯/g, '#');
  }

  function cloneBuilderSpec(spec) {
    const prefAcc = spec.preferAccidental || (spec.preferSharp ? 'sharp' : null);
    return {
      rootIdx: spec.rootIdx,
      qualityIdx: spec.qualityIdx,
      tensions: {
        ninth: spec.tensions ? spec.tensions.ninth : null,
        eleventh: spec.tensions ? spec.tensions.eleventh : null,
        thirteenth: spec.tensions ? spec.tensions.thirteenth : null
      },
      bassIdx: spec.bassIdx || 0,
      roman: spec.roman || null,
      preferSharp: prefAcc === 'sharp',
      preferAccidental: prefAcc
    };
  }

  // =========================================================================
  // Application State
  // =========================================================================
  const savedTab = (() => {
    try {
      return sessionStorage.getItem('cof_active_tab');
    } catch (_) {
      return null;
    }
  })();

  const CORE_MI_CELL_KEYS = new Set([
    'aeolian:0', 'aeolian:1', 'aeolian:2', 'aeolian:3', 'aeolian:4', 'aeolian:5', 'aeolian:6',
    'melodic-minor:5',
    'dorian:3', 'dorian:6',
    'phrygian:1'
  ]);

  const defaultPreset = PROGRESSION_PRESET_LIST[0];
  const initialPreset = defaultPreset ? defaultPreset.items.map(cloneBuilderSpec) : [];

  const state = {
    positionIndex: 0, // 0..11 (0 = 12 o'clock C / Am)
    mode: 'major', // 'major' | 'minor'
    activeTab: ['diatonic', 'modal', 'builder', 'reharmony'].includes(savedTab) ? savedTab : 'modal',
    modalMajorPosIndex: 0, // Updated ONLY when a Major key is selected
    selectedModalCellKey: null, // e.g. 'dorian:2'
    activeModalScale: null, // { modeId, title, keyRoot, notes } — Mini Piano only
    showCoreMI: true,
    chordType: 'triad', // 'triad' | 'seventh'
    minorType: 'natural', // 'natural' | 'harmonic'
    selectedChordDegree: null, // 1..7 or null
    activeSecondaryKey: null, // e.g. 'ii:dom' or 'I:sub'
    activeQuickProgId: null, // e.g. 'maj-ii-v-i'
    fretboardMode: 'root', // 'root' | 'scale'
    activeGuitarChord: null, // { symbol, root, qualityKey, midis, roman, source }
    activeVoicingPopup: null, // { rootString, rootFret, formIndex, anchorRect }
    isWheelModalOpen: false,
    isModalChordsExpandOpen: false,
    builder: {
      rootIdx: 0, // C
      qualityIdx: 9, // Δ7 (Maj7)
      tensions: { ninth: null, eleventh: null, thirteenth: null },
      bassIdx: 0, // Root
      isBassOpen: false,
      preferSharp: false,
      preferAccidental: null,
      autoPlay: true
    },
    progression: {
      activePresetId: defaultPreset ? defaultPreset.id : null,
      items: initialPreset,
      isPlaying: false,
      loop: true,
      bpm: 96,
      beatsPerChord: 2,
      activeStepIdx: -1,
      selectedSlotIdx: -1
    },
    reharmony: {
      selectedIdx: 0,
      previewSpec: null,
      previewSymbol: null,
      originals: {}
    },
    soundEnabled: true,
    // Active enharmonic variant index per clock position (relevant for 5, 6, 7)
    variantByPos: CIRCLE_POSITIONS.map((p) => p.defaultVariant)
  };

  // =========================================================================
  // Electric Jazz Guitar Audio Bridge (Local Samples + Reverb + 30ms Strum)
  // =========================================================================
  let scaleTimers = [];

  function playMidiList(midis, durationSec, strumStepSec) {
    if (!state.soundEnabled || !midis || !midis.length || !JazzAudio) return;
    JazzAudio.playChord(midis, {
      duration: durationSec || 1.95,
      strumStepSec: strumStepSec !== undefined ? strumStepSec : 0.030
    });
  }

  function playChordNotes(notes) {
    if (!state.soundEnabled || !JazzAudio) return;
    const midis = notesToAscendingMidi(notes, 60);
    JazzAudio.playChord(midis, {
      duration: 1.95,
      strumStepSec: 0.030
    });
  }

  function playSingleNote(note, scaleIndex, scaleNotes) {
    if (!state.soundEnabled || !JazzAudio) return;
    const midis = notesToAscendingMidi(scaleNotes, 60);
    const midi = midis[scaleIndex];
    if (midi !== undefined) {
      JazzAudio.playNote(midi, { duration: 0.92, gain: 0.88 });
    }
  }

  function stopScheduledScale() {
    scaleTimers.forEach((id) => clearTimeout(id));
    scaleTimers = [];
    document.querySelectorAll('.note-pill.is-playing, .modal-chord-card.is-playing, .quick-prog-row.is-playing').forEach((el) => {
      el.classList.remove('is-playing');
    });
    state.activeQuickProgId = null;
    if (typeof stopProgressionPlayback === 'function') {
      stopProgressionPlayback(true);
    }
  }

  function playCurrentScale() {
    stopScheduledScale();
    if (!state.soundEnabled || !JazzAudio) return;
    state.fretboardMode = 'scale';
    state.activeVoicingPopup = null;
    renderGuitarFretboard();
    renderVoicingPopup();

    const variant = getActiveVariant();
    const scale = getScaleNotes(variant, state.mode, state.minorType);
    const midis = notesToAscendingMidi(scale, 60);
    midis.push(midis[0] + 12); // Top octave tonic

    const stepMs = 240;
    midis.forEach((m, i) => {
      const timer = setTimeout(() => {
        const isEdge = i === 0 || i === midis.length - 1;
        JazzAudio.playNote(m, {
          duration: i === midis.length - 1 ? 1.55 : 0.62,
          gain: isEdge ? 0.92 : 0.82
        });
        const pills = document.querySelectorAll('.note-pill');
        pills.forEach((p) => p.classList.remove('is-playing'));
        const pill = pills[i % 7];
        if (pill) pill.classList.add('is-playing');
        if (i === midis.length - 1) {
          const endTimer = setTimeout(() => {
            if (pill) pill.classList.remove('is-playing');
          }, 480);
          scaleTimers.push(endTimer);
        }
      }, i * stepMs);
      scaleTimers.push(timer);
    });
  }

  // =========================================================================
  // Helpers
  // =========================================================================
  function getVariantForPos(posIndex) {
    const pos = CIRCLE_POSITIONS[posIndex];
    const vIdx = state.variantByPos[posIndex] || 0;
    return pos.variants[vIdx] || pos.variants[0];
  }

  function getActiveVariant() {
    return getVariantForPos(state.positionIndex);
  }

  function getActivePalette() {
    return PASTEL_PALETTE[state.positionIndex];
  }

  function mod12(n) {
    return ((n % 12) + 12) % 12;
  }

  function formatAccidentalShort(variant) {
    if (variant.accidentalType === 'sharp') return `${variant.accidentalCount}♯`;
    if (variant.accidentalType === 'flat') return `${variant.accidentalCount}♭`;
    return '0';
  }

  function formatAccidentalKorean(variant) {
    if (variant.accidentalType === 'sharp') return `♯ ${variant.accidentalCount}개`;
    if (variant.accidentalType === 'flat') return `♭ ${variant.accidentalCount}개`;
    return '조표 없음';
  }

  // SVG Geometry Helpers (0 deg = 12 o'clock, clockwise)
  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  }

  function describeAnnularSector(cx, cy, rInner, rOuter, startDeg, endDeg) {
    const p1 = polarToCartesian(cx, cy, rOuter, startDeg);
    const p2 = polarToCartesian(cx, cy, rOuter, endDeg);
    const p3 = polarToCartesian(cx, cy, rInner, endDeg);
    const p4 = polarToCartesian(cx, cy, rInner, startDeg);
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;

    return [
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
      `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
      'Z'
    ].join(' ');
  }

  // =========================================================================
  // Theme Update
  // =========================================================================
  function applyActiveTheme() {
    const pal = getActivePalette();
    const root = document.documentElement.style;
    root.setProperty('--active-accent', pal.accent);
    root.setProperty('--active-soft', pal.major);
    root.setProperty('--active-soft-2', pal.accentSoft);
    root.setProperty('--active-text', pal.text);
  }

  // =========================================================================
  // Circle of Fifths SVG Renderer
  // =========================================================================
  function renderWheel() {
    const container = document.getElementById('wheelContainer');
    const CX = 420;
    const CY = 420;

    // Concentric Ring Radii (expanded outer staff ring for large, crisp staves)
    const R_STAFF_OUT = 406;
    const R_STAFF_IN = 256;
    const R_STAFF_MID = 332;

    const R_MAJOR_OUT = 252;
    const R_MAJOR_IN = 170;
    const R_MAJOR_MID = 211;

    const R_MINOR_OUT = 166;
    const R_MINOR_IN = 94;
    const R_MINOR_MID = 130;

    const R_CENTER = 86;

    const activeVariant = getActiveVariant();
    const activePal = getActivePalette();
    const diatonicChords = getDiatonicChords(activeVariant, state.mode, state.chordType, state.minorType);

    // Map diatonic relationships onto wheel coordinates: key = `${posIndex}:${ring}`
    const diatonicMap = new Map();
    let focusedWheelKey = null;

    diatonicChords.forEach((ch) => {
      const targetPos = mod12(state.positionIndex + ch.offset);
      const targetRing = ch.ring === 'dim' ? 'major' : ch.ring;
      const mapKey = `${targetPos}:${targetRing}`;
      diatonicMap.set(mapKey, ch);
      if (state.selectedChordDegree === ch.degree) {
        focusedWheelKey = mapKey;
      }
    });

    // Determine which staff positions are active (tonic + neighbors or selected)
    const activeStaffPositions = new Set([
      state.positionIndex,
      mod12(state.positionIndex - 1),
      mod12(state.positionIndex + 1)
    ]);

    let svg = `<svg class="cof-svg" viewBox="0 0 840 840" role="img" aria-label="화성학 5도권 원형 휠">`;

    // Soft outer background halo
    svg += `<circle cx="${CX}" cy="${CY}" r="${R_STAFF_OUT + 6}" fill="#FAF8F5" stroke="#DDD6CA" stroke-width="1.4"/>`;

    // -----------------------------------------------------------------------
    // 1. Outermost Miniature Staff Ring (조표 악보)
    // -----------------------------------------------------------------------
    svg += '<g class="ring-staves">';
    CIRCLE_POSITIONS.forEach((pos, idx) => {
      const variant = getVariantForPos(idx);
      const pal = PASTEL_PALETTE[idx];
      const centerDeg = idx * 30;
      const startDeg = centerDeg - 15;
      const endDeg = centerDeg + 15;

      const isSelectedPos = idx === state.positionIndex;
      const isRelatedStaff = activeStaffPositions.has(idx);
      const pathD = describeAnnularSector(CX, CY, R_STAFF_IN, R_STAFF_OUT, startDeg, endDeg);
      const staffCenter = polarToCartesian(CX, CY, R_STAFF_MID, centerDeg);

      const fill = isSelectedPos ? pal.major : pal.staff;
      const stroke = isSelectedPos ? activePal.accent : '#FAF8F5';
      const strokeW = isSelectedPos ? 2.4 : 2.2;
      const dimClass = isRelatedStaff ? '' : 'is-dimmed';

      svg += `<g class="staff-wedge ${dimClass}" data-pos="${idx}" data-ring="major" tabindex="0" role="button" aria-label="${variant.majorLabel} Major 조표 악보">`;
      svg += `<path class="wedge-path" d="${pathD}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>`;

      // Upright horizontal miniature staff centered cleanly inside the wedge
      const miniStaff = buildMiniStaffGroup({
        accidentalType: variant.accidentalType,
        accidentalCount: variant.accidentalCount,
        inkColor: '#141720',
        lineColor: isSelectedPos ? '#363B4A' : '#585E70',
        accentColor: isSelectedPos ? pal.text : '#141720'
      });
      svg += `<g transform="translate(${staffCenter.x.toFixed(2)}, ${staffCenter.y.toFixed(2)})">${miniStaff}</g>`;
      svg += `</g>`;
    });
    svg += '</g>';

    // -----------------------------------------------------------------------
    // 2. Outer Key Ring — Major Keys (장조)
    // -----------------------------------------------------------------------
    svg += '<g class="ring-major">';
    CIRCLE_POSITIONS.forEach((pos, idx) => {
      const variant = getVariantForPos(idx);
      const pal = PASTEL_PALETTE[idx];
      const centerDeg = idx * 30;
      const startDeg = centerDeg - 15;
      const endDeg = centerDeg + 15;

      const mapKey = `${idx}:major`;
      const diaChord = diatonicMap.get(mapKey);
      const isSelected = idx === state.positionIndex && state.mode === 'major';
      const isDiatonic = Boolean(diaChord);
      const isDimChord = diaChord && diaChord.ring === 'dim';
      const isChordFocus = focusedWheelKey === mapKey;

      const pathD = describeAnnularSector(CX, CY, R_MAJOR_IN, R_MAJOR_OUT, startDeg, endDeg);
      const pt = polarToCartesian(CX, CY, R_MAJOR_MID, centerDeg);

      let fill = pal.major;
      let stroke = '#FAF8F5';
      let strokeW = 2.5;

      if (isSelected) {
        fill = pal.accentSoft;
        stroke = pal.accent;
        strokeW = 2.8;
      } else if (isChordFocus) {
        fill = activePal.accentSoft;
        stroke = activePal.accent;
        strokeW = 2.4;
      } else if (isDiatonic && !isDimChord) {
        fill = pal.major;
        stroke = activePal.accent;
        strokeW = 1.6;
      } else if (isDimChord) {
        fill = pal.major;
        stroke = activePal.accent;
        strokeW = 1.2;
      }

      const classes = [
        'wheel-wedge',
        isSelected ? 'is-selected' : '',
        isDiatonic ? 'is-diatonic' : 'is-dimmed',
        isChordFocus ? 'is-chord-focus' : ''
      ].filter(Boolean).join(' ');

      const dashAttr = isDimChord && !isChordFocus ? ' stroke-dasharray="4 3"' : '';

      svg += `<g class="${classes}" data-pos="${idx}" data-ring="major" tabindex="0" role="button" aria-label="${variant.majorLabel} Major (${variant.majorKo})">`;
      svg += `<path class="wedge-path" d="${pathD}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"${dashAttr} stroke-linejoin="round"/>`;

      // Major Key Label
      const textY = pt.y - 9;
      const keyColor = isSelected ? pal.text : '#151821';
      svg += `<text class="wedge-key-text wedge-major-text" x="${pt.x.toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="middle" dominant-baseline="central" style="fill:${keyColor}">${variant.majorLabel}</text>`;

      // Sub-label: Roman numeral badge if diatonic, else accidental count
      if (diaChord) {
        const pillW = Math.max(38, diaChord.roman.length * 9.8 + 15);
        const pillH = 21;
        const pillY = pt.y + 11;
        const pillFill = isSelected || isChordFocus
          ? activePal.accent
          : (isDimChord ? 'rgba(255,255,255,0.92)' : '#FFFFFF');
        const pillStroke = activePal.accent;
        const pillTextCol = isSelected || isChordFocus ? '#FFFFFF' : activePal.text;

        svg += `<rect class="wedge-roman-pill" x="${(pt.x - pillW / 2).toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH}" rx="10.5" fill="${pillFill}" stroke="${pillStroke}" stroke-width="${isDimChord ? '1.2' : '1.4'}"${isDimChord ? ' stroke-dasharray="2.5 2"' : ''}/>`;
        svg += `<text class="wedge-roman-text" x="${pt.x.toFixed(1)}" y="${(pillY + pillH / 2 + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${pillTextCol}">${diaChord.roman}</text>`;
      } else {
        svg += `<text class="wedge-acc-label" x="${pt.x.toFixed(1)}" y="${(pt.y + 19).toFixed(1)}" text-anchor="middle" dominant-baseline="central">${formatAccidentalShort(variant)}</text>`;
      }

      svg += `</g>`;
    });
    svg += '</g>';

    // -----------------------------------------------------------------------
    // 3. Inner Key Ring — Relative Minor Keys (나란한단조)
    // -----------------------------------------------------------------------
    svg += '<g class="ring-minor">';
    CIRCLE_POSITIONS.forEach((pos, idx) => {
      const variant = getVariantForPos(idx);
      const pal = PASTEL_PALETTE[idx];
      const centerDeg = idx * 30;
      const startDeg = centerDeg - 15;
      const endDeg = centerDeg + 15;

      const mapKey = `${idx}:minor`;
      const diaChord = diatonicMap.get(mapKey);
      const isSelected = idx === state.positionIndex && state.mode === 'minor';
      const isDiatonic = Boolean(diaChord);
      const isChordFocus = focusedWheelKey === mapKey;

      const pathD = describeAnnularSector(CX, CY, R_MINOR_IN, R_MINOR_OUT, startDeg, endDeg);
      const pt = polarToCartesian(CX, CY, R_MINOR_MID, centerDeg);

      let fill = pal.minor;
      let stroke = '#FAF8F5';
      let strokeW = 2.4;

      if (isSelected) {
        fill = pal.accentSoft;
        stroke = pal.accent;
        strokeW = 2.8;
      } else if (isChordFocus) {
        fill = activePal.accentSoft;
        stroke = activePal.accent;
        strokeW = 2.4;
      } else if (isDiatonic) {
        fill = pal.minor;
        stroke = activePal.accent;
        strokeW = 1.6;
      }

      const classes = [
        'wheel-wedge',
        isSelected ? 'is-selected' : '',
        isDiatonic ? 'is-diatonic' : 'is-dimmed',
        isChordFocus ? 'is-chord-focus' : ''
      ].filter(Boolean).join(' ');

      svg += `<g class="${classes}" data-pos="${idx}" data-ring="minor" tabindex="0" role="button" aria-label="${variant.minorLabel} Minor (${variant.minorKo})">`;
      svg += `<path class="wedge-path" d="${pathD}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>`;

      const textY = diaChord ? pt.y - 9 : pt.y;
      const keyColor = isSelected ? pal.text : '#1F2330';
      svg += `<text class="wedge-key-text wedge-minor-text" x="${pt.x.toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="middle" dominant-baseline="central" style="fill:${keyColor}">${variant.minorLabel}</text>`;

      if (diaChord) {
        const pillW = Math.max(34, diaChord.roman.length * 9.2 + 14);
        const pillH = 19;
        const pillY = pt.y + 8;
        const pillFill = isSelected || isChordFocus ? activePal.accent : '#FFFFFF';
        const pillTextCol = isSelected || isChordFocus ? '#FFFFFF' : activePal.text;

        svg += `<rect class="wedge-roman-pill" x="${(pt.x - pillW / 2).toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH}" rx="9.5" fill="${pillFill}" stroke="${activePal.accent}" stroke-width="1.35"/>`;
        svg += `<text class="wedge-roman-text" x="${pt.x.toFixed(1)}" y="${(pillY + pillH / 2 + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${pillTextCol}" style="font-size:13.5px">${diaChord.roman}</text>`;
      }

      svg += `</g>`;
    });
    svg += '</g>';

    // -----------------------------------------------------------------------
    // 4. Center Medallion
    // -----------------------------------------------------------------------
    const mainLabel = state.mode === 'major' ? activeVariant.majorLabel : activeVariant.minorLabel;
    const modeSub = state.mode === 'major' ? `${activeVariant.majorKo} · Major` : `${activeVariant.minorKo} · Minor`;
    const sigSub = formatAccidentalKorean(activeVariant);

    svg += `<g class="center-medallion">`;
    svg += `<circle class="center-medallion-bg" cx="${CX}" cy="${CY}" r="${R_CENTER}"/>`;
    svg += `<circle class="center-medallion-ring" cx="${CX}" cy="${CY}" r="${R_CENTER - 7}"/>`;
    svg += `<text class="center-key-label" x="${CX}" y="${CY - 28}" text-anchor="middle" dominant-baseline="central">${mainLabel}</text>`;
    svg += `<text class="center-mode-label" x="${CX}" y="${CY + 3}" text-anchor="middle" dominant-baseline="central">${modeSub}</text>`;
    svg += `<text class="center-sig-label" x="${CX}" y="${CY + 22}" text-anchor="middle" dominant-baseline="central">${sigSub}</text>`;

    // Compact Play button inside center medallion
    svg += `<g class="center-play-btn" tabindex="0" role="button" aria-label="스케일 재생">`;
    svg += `<rect x="${CX - 43}" y="${CY + 36}" width="86" height="27" rx="13.5"/>`;
    svg += `<text x="${CX}" y="${CY + 50}" text-anchor="middle" dominant-baseline="central">▶ 스케일</text>`;
    svg += `</g>`;
    svg += `</g>`;

    svg += '</svg>';

    mountWheelInto(container, svg);
    if (state.isWheelModalOpen) {
      mountWheelInto(document.getElementById('wheelModalContainer'), svg);
    }
  }

  function mountWheelInto(container, svg) {
    if (!container) return;
    container.innerHTML = svg;

    // Bind Wheel Events
    container.querySelectorAll('.wheel-wedge, .staff-wedge').forEach((el) => {
      const handleSelect = () => {
        const pos = Number(el.dataset.pos);
        const ring = el.dataset.ring;
        selectKey(pos, ring, true);
      };
      el.addEventListener('click', handleSelect);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSelect();
        }
      });
    });

    const centerPlayBtn = container.querySelector('.center-play-btn');
    if (centerPlayBtn) {
      centerPlayBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playCurrentScale();
      });
      centerPlayBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          playCurrentScale();
        }
      });
    }
  }

  // =========================================================================
  // Enharmonic Footer Chips Update
  // =========================================================================
  function updateEnharmonicChips() {
    [5, 6, 7].forEach((posIdx) => {
      const chips = document.querySelectorAll(`.enh-chip[data-pos="${posIdx}"]`);
      if (!chips.length) return;
      const pos = CIRCLE_POSITIONS[posIdx];
      const activeVarIdx = state.variantByPos[posIdx];
      const v0 = pos.variants[0];
      const v1 = pos.variants[1];
      const html = activeVarIdx === 0
        ? `<strong>${v0.majorLabel}</strong> / ${v1.majorLabel}`
        : `${v0.majorLabel} / <strong>${v1.majorLabel}</strong>`;
      chips.forEach((btn) => {
        btn.innerHTML = html;
        btn.classList.toggle('is-alt', activeVarIdx === 1);
      });
    });
  }

  function openWheelModal() {
    if (state.isWheelModalOpen) return;
    if (state.activeVoicingPopup) {
      state.activeVoicingPopup = null;
      renderGuitarFretboard();
      renderVoicingPopup();
      renderMiniPiano();
    }
    state.isWheelModalOpen = true;
    const modal = document.getElementById('wheelModal');
    if (modal) modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderWheel();
    updateEnharmonicChips();
  }

  function closeWheelModal() {
    if (!state.isWheelModalOpen) return;
    state.isWheelModalOpen = false;
    const modal = document.getElementById('wheelModal');
    if (modal) modal.classList.add('hidden');
    const modalContainer = document.getElementById('wheelModalContainer');
    if (modalContainer) modalContainer.innerHTML = '';
    if (!state.isModalChordsExpandOpen) {
      document.body.style.overflow = '';
    }
  }

  function openModalChordsExpand() {
    if (state.isModalChordsExpandOpen) return;
    if (state.activeVoicingPopup) {
      state.activeVoicingPopup = null;
      renderGuitarFretboard();
      renderVoicingPopup();
      renderMiniPiano();
    }
    state.isModalChordsExpandOpen = true;
    const modal = document.getElementById('modalChordsExpandModal');
    if (modal) modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderModalDiatonicPanel();
  }

  function closeModalChordsExpand() {
    if (!state.isModalChordsExpandOpen) return;
    state.isModalChordsExpandOpen = false;
    const modal = document.getElementById('modalChordsExpandModal');
    if (modal) modal.classList.add('hidden');
    const expandList = document.getElementById('modalExpandModesList');
    if (expandList) expandList.innerHTML = '';
    if (!state.isWheelModalOpen) {
      document.body.style.overflow = '';
    }
  }

  // =========================================================================
  // Right-Side Key Inspector Renderer
  // =========================================================================
  function renderInspector() {
    const variant = getActiveVariant();
    const pal = getActivePalette();
    const pos = CIRCLE_POSITIONS[state.positionIndex];
    const isMajor = state.mode === 'major';

    const scaleNotes = getScaleNotes(variant, state.mode, state.minorType);
    const diatonicChords = getDiatonicChords(variant, state.mode, state.chordType, state.minorType);
    const activeChord = diatonicChords.find((c) => c.degree === state.selectedChordDegree) || null;
    const highlightedIndices = activeChord ? activeChord.toneIndices : [];

    // 1. Key Hero
    const btnMajor = document.getElementById('modeBtnMajor');
    const btnMinor = document.getElementById('modeBtnMinor');

    btnMajor.textContent = `장조 · ${variant.majorLabel}`;
    btnMajor.classList.toggle('is-active', isMajor);
    btnMajor.setAttribute('aria-pressed', String(isMajor));

    btnMinor.textContent = `나란한단조 · ${variant.minorLabel}`;
    btnMinor.classList.toggle('is-active', !isMajor);
    btnMinor.setAttribute('aria-pressed', String(!isMajor));

    document.getElementById('keyTitle').textContent = isMajor
      ? `${variant.majorLabel} Major`
      : `${variant.minorLabel} (${variant.minorLabel.replace('m', '')} Minor)`;
    document.getElementById('keyKo').textContent = isMajor ? variant.majorKo : variant.minorKo;

    // Contextual Hero Options (Enharmonic switch & Minor type toggle)
    const enhWrap = document.getElementById('enharmonicSwitchWrap');
    const minorWrap = document.getElementById('minorTypeSwitchWrap');
    const optionsRow = document.getElementById('keyHeroOptions');

    if (pos.variants.length > 1) {
      enhWrap.classList.remove('hidden');
      const v0 = pos.variants[0];
      const v1 = pos.variants[1];
      const opt0 = document.getElementById('enhOpt0');
      const opt1 = document.getElementById('enhOpt1');
      const curIdx = state.variantByPos[state.positionIndex];

      opt0.textContent = isMajor
        ? `${v0.majorLabel} (${formatAccidentalShort(v0)})`
        : `${v0.minorLabel} (${formatAccidentalShort(v0)})`;
      opt1.textContent = isMajor
        ? `${v1.majorLabel} (${formatAccidentalShort(v1)})`
        : `${v1.minorLabel} (${formatAccidentalShort(v1)})`;

      opt0.classList.toggle('is-active', curIdx === 0);
      opt1.classList.toggle('is-active', curIdx === 1);
    } else {
      enhWrap.classList.add('hidden');
    }

    if (!isMajor) {
      minorWrap.classList.remove('hidden');
      minorWrap.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.minorType === state.minorType);
      });
    } else {
      minorWrap.classList.add('hidden');
    }

    optionsRow.classList.toggle('is-empty', pos.variants.length <= 1 && isMajor);

    // Related Keys Quick Jump (Subdominant, Dominant, Parallel Major/Minor)
    const relatedBar = document.getElementById('relatedKeysBar');
    const subDomPos = mod12(state.positionIndex - 1);
    const domPos = mod12(state.positionIndex + 1);
    const parallelPos = isMajor ? mod12(state.positionIndex - 3) : mod12(state.positionIndex + 3);
    const parallelMode = isMajor ? 'minor' : 'major';

    const subDomVar = getVariantForPos(subDomPos);
    const domVar = getVariantForPos(domPos);
    const parVar = getVariantForPos(parallelPos);

    const relatedItems = [
      {
        role: '버금딸림조 (IV)',
        label: isMajor ? subDomVar.majorLabel : subDomVar.minorLabel,
        pos: subDomPos,
        mode: state.mode
      },
      {
        role: '딸림조 (V)',
        label: isMajor ? domVar.majorLabel : domVar.minorLabel,
        pos: domPos,
        mode: state.mode
      },
      {
        role: isMajor ? '같은으뜸음단조' : '같은으뜸음장조',
        label: parallelMode === 'major' ? parVar.majorLabel : parVar.minorLabel,
        pos: parallelPos,
        mode: parallelMode
      }
    ];

    relatedBar.innerHTML =
      `<span class="related-keys-label">근친조 이동</span>` +
      relatedItems
        .map((rk) =>
          `<button type="button" class="related-key-chip" data-rk-pos="${rk.pos}" data-rk-mode="${rk.mode}" title="${rk.role} (${rk.label})로 이동">` +
          `<span>${rk.role}</span>${rk.label}` +
          `</button>`
        )
        .join('');

    relatedBar.querySelectorAll('.related-key-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectKey(Number(btn.dataset.rkPos), btn.dataset.rkMode, true);
      });
    });

    // 2. Key Signature & Detailed Staff
    const sigPill = document.getElementById('sigCountPill');
    sigPill.textContent = formatAccidentalKorean(variant);

    const detailStaffBox = document.getElementById('detailStaffBox');
    detailStaffBox.innerHTML = buildDetailStaffSVG({
      accidentalType: variant.accidentalType,
      accidentalCount: variant.accidentalCount,
      scaleNotes,
      highlightedNoteIndices: highlightedIndices,
      accentColor: pal.accent,
      raisedSeventh: !isMajor && state.minorType === 'harmonic'
    });

    // Clicking notes on the detail staff plays them too!
    detailStaffBox.querySelectorAll('.staff-note').forEach((noteEl) => {
      noteEl.addEventListener('click', () => {
        const idx = Number(noteEl.dataset.scaleIndex);
        playSingleNote(scaleNotes[idx], idx, scaleNotes);
      });
    });

    const accListEl = document.getElementById('accidentalList');
    const accidentals = getAccidentalList(variant);
    if (accidentals.length === 0) {
      accListEl.innerHTML = `<span class="acc-empty">붙는 임시표(♯/♭) 없이 흰건반만으로 이루어집니다.</span>`;
    } else {
      const label = variant.accidentalType === 'sharp' ? '올림표 순서' : '내림표 순서';
      accListEl.innerHTML =
        `<span class="acc-empty" style="margin-right:2px">${label}:</span>` +
        accidentals.map((a) => `<span class="acc-chip">${a}</span>`).join('');
    }

    // 3. Scale Notes
    const scaleHint = document.getElementById('scaleHint');
    if (activeChord) {
      scaleHint.textContent = `${activeChord.symbol} 구성음 강조 중`;
      scaleHint.style.color = pal.accent;
      scaleHint.style.fontWeight = '600';
    } else {
      scaleHint.textContent = '음을 클릭해 들어보세요';
      scaleHint.style.color = '';
      scaleHint.style.fontWeight = '';
    }

    const scaleGrid = document.getElementById('scaleNotesGrid');
    const hlSet = new Set(highlightedIndices);
    scaleGrid.innerHTML = scaleNotes
      .map((note, idx) => {
        const isHl = hlSet.has(idx);
        const isTonic = idx === 0;
        const cls = ['note-pill', isTonic ? 'is-tonic' : '', isHl ? 'is-highlighted' : '']
          .filter(Boolean)
          .join(' ');
        return (
          `<button type="button" class="${cls}" data-scale-idx="${idx}" role="listitem" title="${note} (${noteToKorean(note)}) 듣기">` +
          `<span class="note-degree">${idx + 1}</span>` +
          `<span class="note-name">${note}</span>` +
          `<span class="note-ko">${noteToKorean(note)}</span>` +
          `</button>`
        );
      })
      .join('');

    scaleGrid.querySelectorAll('.note-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.scaleIdx);
        playSingleNote(scaleNotes[idx], idx, scaleNotes);
        btn.classList.add('is-playing');
        setTimeout(() => btn.classList.remove('is-playing'), 260);
      });
    });

    // 4. Diatonic Chords
    const rangeLabel = document.getElementById('diatonicRangeLabel');
    if (isMajor) {
      rangeLabel.textContent = state.chordType === 'seventh' ? 'Imaj7 ~ viiø7' : 'I ~ vii°';
    } else if (state.minorType === 'harmonic') {
      rangeLabel.textContent = state.chordType === 'seventh' ? 'im(maj7) ~ vii°7' : 'i ~ vii°';
    } else {
      rangeLabel.textContent = state.chordType === 'seventh' ? 'im7 ~ VII7' : 'i ~ VII';
    }

    const chordsList = document.getElementById('chordsList');
    chordsList.innerHTML = diatonicChords
      .map((ch) => {
        const isActive = state.selectedChordDegree === ch.degree;
        return (
          `<button type="button" class="chord-row ${isActive ? 'is-active' : ''}" data-degree="${ch.degree}" title="${ch.symbol} (${ch.qualityKo} · ${ch.funcName}) 재생">` +
          `<span class="chord-roman">${ch.roman}</span>` +
          `<span class="chord-symbol">${ch.symbol}</span>` +
          `<span class="chord-tones">${ch.tones.join(' · ')}</span>` +
          `<span class="chord-meta">` +
          `<span class="func-pill func-${ch.func}">${ch.func}</span>` +
          `</span>` +
          `</button>`
        );
      })
      .join('');

    chordsList.querySelectorAll('.chord-row').forEach((row) => {
      row.addEventListener('click', () => {
        const deg = Number(row.dataset.degree);
        const chordObj = diatonicChords.find((c) => c.degree === deg);
        if (!chordObj) return;

        // Toggle active chord highlight; always play the clicked chord for crisp tactile feedback
        const isTurningOn = state.selectedChordDegree !== deg;
        state.selectedChordDegree = isTurningOn ? deg : null;
        state.selectedModalCellKey = null;
        state.activeModalScale = null;
        state.activeSecondaryKey = null;
        state.activeVoicingPopup = null;
        state.fretboardMode = 'root';

        if (isTurningOn) {
          state.activeGuitarChord = {
            symbol: chordObj.symbol,
            root: chordObj.root,
            qualityKey: normalizeChordQuality(chordObj, state.chordType === 'seventh'),
            midis: notesToAscendingMidi(chordObj.tones, 60),
            roman: chordObj.roman,
            source: 'diatonic'
          };
        } else {
          state.activeGuitarChord = null;
        }

        playChordNotes(chordObj.tones);
        renderAll();
        flashFretboardCard();
      });
    });

    // 5. Secondary Dominants & Tritone Substitutes Card
    const secDoms = getSecondaryDominants(variant, state.mode);
    const secDomListEl = document.getElementById('secDomList');
    secDomListEl.innerHTML = secDoms
      .map((item) => {
        const domKey = `${item.id}:dom`;
        const subKey = `${item.id}:sub`;
        const isDomActive = state.activeSecondaryKey === domKey;
        const isSubActive = state.activeSecondaryKey === subKey;

        const primaryHtml = item.includePrimary
          ? `<button type="button" class="sec-dom-btn ${isDomActive ? 'is-active' : ''}" data-sec-key="${domKey}" title="${item.roman} (${item.domSymbol}) 재생">${item.domSymbol}</button>`
          : `<span class="sec-dom-btn is-placeholder">본래 5도</span>`;

        return (
          `<div class="sec-dom-row">` +
          `<div class="sec-dom-target">` +
          `<span class="sec-dom-roman">${formatRomanDisplay(item.roman)}</span>` +
          `<span class="sec-dom-dest">→ ${item.targetLabel}</span>` +
          `</div>` +
          `${primaryHtml}` +
          `<button type="button" class="sec-dom-btn ${isSubActive ? 'is-active' : ''}" data-sec-key="${subKey}" title="${item.targetLabel} 트라이톤 대리코드 (${item.subSymbol} (${formatRomanDisplay(item.subDegreeRoman)})) 재생">${item.subSymbol} (${formatRomanDisplay(item.subDegreeRoman)})</button>` +
          `</div>`
        );
      })
      .join('');

    secDomListEl.querySelectorAll('button.sec-dom-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const secKey = btn.dataset.secKey;
        const [targetId, kind] = secKey.split(':');
        const entry = secDoms.find((s) => s.id === targetId);
        if (!entry) return;

        const isTurningOn = state.activeSecondaryKey !== secKey;
        state.activeSecondaryKey = isTurningOn ? secKey : null;
        state.selectedChordDegree = null;
        state.selectedModalCellKey = null;
        state.activeModalScale = null;
        state.activeVoicingPopup = null;
        state.fretboardMode = 'root';

        const chordRoot = kind === 'dom' ? entry.domRoot : entry.subRoot;
        const chordSymbol = kind === 'dom' ? entry.domSymbol : entry.subSymbol;
        const chordMidis = kind === 'dom' ? entry.domMidis : entry.subMidis;

        if (isTurningOn) {
          state.activeGuitarChord = {
            symbol: chordSymbol,
            root: chordRoot,
            qualityKey: '7',
            midis: chordMidis,
            roman: kind === 'dom' ? entry.roman : `subV7/${entry.id}`,
            source: 'secondary'
          };
        } else {
          state.activeGuitarChord = null;
        }

        playMidiList(chordMidis, 1.95, 0.030);
        renderAll();
        flashFretboardCard();
      });
    });
  }

  // =========================================================================
  // Modal Diatonic Chords Panel Renderer (Major Key Exclusive)
  // =========================================================================
  function renderTabState() {
    const isModalTab = state.activeTab === 'modal';
    const isBuilderTab = state.activeTab === 'builder';
    const isReharmonyTab = state.activeTab === 'reharmony';
    const isDiatonicTab = state.activeTab === 'diatonic';

    document.getElementById('diatonicTabView').classList.toggle('hidden', !isDiatonicTab);
    document.getElementById('modalTabView').classList.toggle('hidden', !isModalTab);
    document.getElementById('builderTabView').classList.toggle('hidden', !isBuilderTab);
    document.getElementById('reharmonyTabView').classList.toggle('hidden', !isReharmonyTab);

    const btnDiatonic = document.getElementById('tabBtnDiatonic');
    const btnModal = document.getElementById('tabBtnModal');
    const btnBuilder = document.getElementById('tabBtnBuilder');
    const btnReharmony = document.getElementById('tabBtnReharmony');
    const headerModal = document.getElementById('headerModalToggle');
    const headerBuilder = document.getElementById('headerBuilderToggle');

    btnDiatonic.classList.toggle('is-active', isDiatonicTab);
    btnDiatonic.setAttribute('aria-selected', String(isDiatonicTab));

    btnModal.classList.toggle('is-active', isModalTab);
    btnModal.setAttribute('aria-selected', String(isModalTab));

    btnBuilder.classList.toggle('is-active', isBuilderTab);
    btnBuilder.setAttribute('aria-selected', String(isBuilderTab));

    btnReharmony.classList.toggle('is-active', isReharmonyTab);
    btnReharmony.setAttribute('aria-selected', String(isReharmonyTab));

    headerModal.classList.toggle('is-active', isModalTab);
    headerBuilder.classList.toggle('is-active', isBuilderTab);
  }

  function renderModeIntervalsCard(isMajorActive) {
    const titleEl = document.getElementById('modeIntervalsTitle');
    const listEl = document.getElementById('modeIntervalsList');
    if (!titleEl || !listEl) return;

    titleEl.textContent = isMajorActive
      ? '동일한 으뜸음으로 시작하는 모드의 구성음 관계'
      : '멜로딕 마이너 모드의 구성음 관계';

    const intervalRows = isMajorActive ? MAJOR_MODE_INTERVALS : MELODIC_MINOR_MODE_INTERVALS;
    listEl.innerHTML = intervalRows
      .map((row) => {
        const nameHtml = row.sub
          ? `<span>${row.name}</span><span class="interval-name-sub">${row.sub}</span>`
          : `<span>${row.name}</span>`;
        const chipsHtml = row.degrees
          .map((deg) => `<span class="interval-chip${deg.altered ? ' is-altered' : ''}">${deg.text}</span>`)
          .join('');
        return (
          `<div class="mode-interval-row">` +
          `<div class="mode-interval-name">${nameHtml}</div>` +
          `<div class="mode-interval-chips">${chipsHtml}</div>` +
          `</div>`
        );
      })
      .join('');
  }

  function mountModalModesTable(modesListEl, rows, isMajorActive, activeKeyRoot) {
    if (!modesListEl) return;

    modesListEl.innerHTML = rows
      .map((row) => {
        const isModeSel =
          state.activeModalScale &&
          state.activeModalScale.modeId === row.id;
        const modeTitleHtml = row.sub
          ? `<span class="modal-mode-title">${row.title} <span class="mode-sub">${row.sub}</span></span>`
          : `<span class="modal-mode-title">${row.title}</span>`;
        const modeNotesHtml = `<span class="modal-mode-notes">${row.scaleNotes.join(' ')}</span>`;

        const chordCardsHtml = row.cells
          .map((c) => {
            const cellKey = `${row.id}:${c.colIdx}`;
            const isCoreMI = isMajorActive && CORE_MI_CELL_KEYS.has(cellKey);
            const isSel = state.selectedModalCellKey === cellKey;
            return (
              `<button type="button" class="modal-chord-card ${isCoreMI ? 'is-core-mi' : ''} ${isSel ? 'is-selected' : ''}" ` +
              `data-row-id="${row.id}" data-col-idx="${c.colIdx}" data-cell-key="${cellKey}" ` +
              `title="${row.title} · ${c.roman} → ${c.symbol} 듣기">` +
              `<span class="modal-card-roman">${formatRomanDisplay(c.roman)}</span>` +
              `<span class="modal-card-symbol">${c.symbol}</span>` +
              `</button>`
            );
          })
          .join('');

        return (
          `<div class="modal-mode-row">` +
          `<button type="button" class="modal-mode-label ${isModeSel ? 'is-selected' : ''}" data-row-id="${row.id}" title="${row.title} 지판/건반 표시">${modeTitleHtml}${modeNotesHtml}</button>` +
          `<div class="modal-chords-grid">${chordCardsHtml}</div>` +
          `</div>`
        );
      })
      .join('');

    modesListEl.querySelectorAll('.modal-chord-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopScheduledScale();
        const rowId = btn.dataset.rowId;
        const colIdx = Number(btn.dataset.colIdx);
        const cellKey = btn.dataset.cellKey;
        const rowObj = rows.find((r) => r.id === rowId);
        const cellObj = rowObj && rowObj.cells[colIdx];
        if (!cellObj) return;

        const isTurningOn = state.selectedModalCellKey !== cellKey;
        state.selectedModalCellKey = isTurningOn ? cellKey : null;
        state.activeModalScale = null;
        state.selectedChordDegree = null;
        state.activeSecondaryKey = null;
        state.activeVoicingPopup = null;
        state.fretboardMode = 'root';

        if (isTurningOn) {
          state.activeGuitarChord = {
            symbol: cellObj.symbol,
            root: cellObj.root,
            qualityKey: normalizeChordQuality(cellObj.suffix, true),
            midis: cellObj.midis,
            roman: cellObj.roman,
            source: 'modal'
          };
        } else {
          state.activeGuitarChord = null;
        }

        playMidiList(cellObj.midis, 1.95, 0.030);
        renderAll();
        flashFretboardCard();
      });
    });

    modesListEl.querySelectorAll('.modal-mode-label').forEach((th) => {
      th.addEventListener('click', () => {
        const rowObj = rows.find((r) => r.id === th.dataset.rowId);
        if (!rowObj) return;
        stopScheduledScale();
        state.selectedModalCellKey = null;
        state.activeGuitarChord = null;
        state.activeVoicingPopup = null;
        state.fretboardMode = 'scale';
        state.activeModalScale = {
          modeId: rowObj.id,
          title: rowObj.title,
          keyRoot: activeKeyRoot,
          notes: rowObj.scaleNotes.slice()
        };
        document.querySelectorAll('#modalModesList .modal-chord-card, #modalExpandModesList .modal-chord-card').forEach((el) => {
          el.classList.remove('is-selected');
        });
        document.querySelectorAll('#modalModesList .modal-mode-label, #modalExpandModesList .modal-mode-label').forEach((el) => {
          el.classList.toggle('is-selected', el.dataset.rowId === rowObj.id);
        });
        renderGuitarFretboard();
        renderVoicingPopup();
        renderMiniPiano();
        flashFretboardCard();
      });
    });
  }

  function renderModalDiatonicPanel() {
    const isMajorActive = state.mode === 'major';
    const currentVariant = getActiveVariant();
    const rows = isMajorActive
      ? getModalDiatonicTable(currentVariant)
      : getMelodicMinorModalTable(currentVariant);
    const minorRoot = currentVariant.minorLabel.replace(/m$/, '');
    const activeKeyRoot = isMajorActive ? currentVariant.majorLabel : minorRoot;

    const keyBadgeText = isMajorActive
      ? `1도(I) 기준: ${currentVariant.majorLabel} Major (${currentVariant.majorKo})`
      : `1도(Im) 기준: ${minorRoot} Melodic Minor (${currentVariant.minorKo.replace(/단조$/, ' 가락단조')})`;

    const syncTargets = [
      {
        keyBadge: document.getElementById('modalKeyBadge'),
        tableWrap: document.getElementById('modalTableWrap'),
        miToggle: document.getElementById('modalCoreMiToggle'),
        miWrap: document.getElementById('modalCoreMiWrap'),
        minorFooterNote: document.getElementById('modalMinorFooterNote')
      },
      {
        keyBadge: document.getElementById('modalExpandKeyBadge'),
        tableWrap: document.getElementById('modalExpandTableWrap'),
        miToggle: document.getElementById('modalExpandCoreMiToggle'),
        miWrap: document.getElementById('modalExpandCoreMiWrap'),
        minorFooterNote: document.getElementById('modalExpandMinorFooterNote')
      }
    ];

    syncTargets.forEach((t) => {
      if (t.tableWrap) {
        t.tableWrap.classList.remove('is-disabled');
        t.tableWrap.classList.toggle('show-core-mi', isMajorActive && state.showCoreMI);
      }
      if (t.keyBadge) {
        t.keyBadge.classList.remove('is-disabled-badge');
        t.keyBadge.textContent = keyBadgeText;
      }
      if (t.miToggle) {
        t.miToggle.checked = state.showCoreMI;
      }
      if (t.miWrap) {
        t.miWrap.classList.toggle('hidden', !isMajorActive);
      }
      if (t.minorFooterNote) {
        t.minorFooterNote.classList.toggle('hidden', isMajorActive);
      }
    });

    renderModeIntervalsCard(isMajorActive);

    mountModalModesTable(document.getElementById('modalModesList'), rows, isMajorActive, activeKeyRoot);
    if (state.isModalChordsExpandOpen) {
      mountModalModesTable(document.getElementById('modalExpandModesList'), rows, isMajorActive, activeKeyRoot);
    }
  }

  // =========================================================================
  // Guitar Dual-Mode Fretboard (Always Visible), Voicing Popup & Mini Piano
  // =========================================================================
  function getEffectiveGuitarChord() {
    if (state.activeGuitarChord) return state.activeGuitarChord;
    const variant = getActiveVariant();
    const chords = getDiatonicChords(variant, state.mode, state.chordType, state.minorType);
    const tonic = chords[0];
    return {
      symbol: tonic.symbol,
      root: tonic.root,
      qualityKey: normalizeChordQuality(tonic, state.chordType === 'seventh'),
      midis: notesToAscendingMidi(tonic.tones, 60),
      roman: tonic.roman,
      source: 'tonic-default'
    };
  }

  function renderGuitarFretboard() {
    const wrap = document.getElementById('guitarFretboardWrap');
    const badge = document.getElementById('guitarChordBadge');
    const sub = document.getElementById('guitarFretboardSub');
    const pal = getActivePalette();

    document.querySelectorAll('#fretboardModeSwitch .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.fbMode === state.fretboardMode);
    });

    if (state.fretboardMode === 'scale') {
      const variant = getActiveVariant();
      const modalScale = state.activeModalScale;
      const scaleNotes = modalScale ? modalScale.notes : getScaleNotes(variant, state.mode, state.minorType);
      const keyLabel = modalScale
        ? `${modalScale.keyRoot} ${modalScale.title}`
        : (state.mode === 'major' ? `${variant.majorLabel} Major` : variant.minorLabel);

      badge.textContent = keyLabel;
      sub.textContent = modalScale
        ? `${scaleNotes.join(' ')} · 음표 클릭 재생`
        : '선택 키 스케일 구성음 · 음표 클릭 시 기타 단음 재생';

      wrap.innerHTML = buildScaleFretboardSVG({
        rootNote: scaleNotes[0],
        scaleNotes,
        accentColor: pal.accent
      });

      wrap.querySelectorAll('.fret-scale-dot').forEach((dot) => {
        const playDot = () => {
          const midi = Number(dot.dataset.midi);
          if (JazzAudio) {
            JazzAudio.playNote(midi, { duration: 1.0, gain: 0.9 });
          }
        };
        dot.addEventListener('click', playDot);
        dot.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            playDot();
          }
        });
      });
      return;
    }

    const effective = getEffectiveGuitarChord();
    const { symbol, root, qualityKey } = effective;
    const rootPositions = getRootPositions(root);
    const activeRootKey = state.activeVoicingPopup
      ? `${state.activeVoicingPopup.rootString}:${state.activeVoicingPopup.rootFret}`
      : null;

    badge.textContent = symbol;
    sub.textContent = `6·5·4번줄 근음(${root}) 클릭: 보이싱 확인`;

    wrap.innerHTML = buildFullFretboardSVG({
      rootNote: root,
      rootPositions,
      activeRootKey,
      accentColor: pal.accent
    });

    wrap.querySelectorAll('.fret-root-dot').forEach((dot) => {
      const openPopup = (e) => {
        if (e) e.stopPropagation();
        const rootString = Number(dot.dataset.string);
        const rootFret = Number(dot.dataset.fret);
        const isSameRoot =
          state.activeVoicingPopup &&
          state.activeVoicingPopup.rootString === rootString &&
          state.activeVoicingPopup.rootFret === rootFret;

        if (isSameRoot) {
          state.activeVoicingPopup = null;
          state.activeModalScale = null;
          renderGuitarFretboard();
          renderVoicingPopup();
          renderMiniPiano();
          return;
        }

        const anchorRect = dot.getBoundingClientRect();
        state.activeModalScale = null;
        state.activeVoicingPopup = {
          rootString,
          rootFret,
          formIndex: 0,
          anchorRect
        };

        const voicings = getVoicingsForRoot(root, qualityKey, rootString, rootFret);
        if (voicings[0]) {
          playMidiList(voicings[0].midis, 2.0, 0.030);
        }

        renderGuitarFretboard();
        renderVoicingPopup();
        renderMiniPiano();
      };

      dot.addEventListener('click', openPopup);
      dot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPopup(e);
        }
      });
    });
  }

  function renderMiniPiano() {
    const wrap = document.getElementById('miniPianoWrap');
    const status = document.getElementById('miniPianoStatus');
    if (!wrap || !status) return;

    const pal = getActivePalette();
    const variant = getActiveVariant();
    const scaleNotes = getScaleNotes(variant, state.mode, state.minorType);
    const keyLabel = state.mode === 'major' ? `${variant.majorLabel} Major` : variant.minorLabel;

    let highlightedPcs = scaleNotes.map((n) => noteToPitchClass(n));
    let rootPc = noteToPitchClass(scaleNotes[0]);
    let exactMidis = [];
    const pcLabels = {};
    scaleNotes.forEach((n) => {
      pcLabels[noteToPitchClass(n)] = n;
    });

    const effective = getEffectiveGuitarChord();
    if (state.activeModalScale) {
      const modalNotes = state.activeModalScale.notes;
      highlightedPcs = modalNotes.map((n) => noteToPitchClass(n));
      rootPc = noteToPitchClass(modalNotes[0]);
      exactMidis = [];
      Object.keys(pcLabels).forEach((k) => delete pcLabels[k]);
      modalNotes.forEach((n) => {
        pcLabels[noteToPitchClass(n)] = n;
      });
      const badgeText = `${state.activeModalScale.keyRoot} ${state.activeModalScale.title} · ${modalNotes.join(' ')}`;
      status.textContent = badgeText;
      status.title = badgeText;
    } else if (state.activeVoicingPopup && state.fretboardMode === 'root') {
      const voicings = getVoicingsForRoot(
        effective.root,
        effective.qualityKey,
        state.activeVoicingPopup.rootString,
        state.activeVoicingPopup.rootFret
      );
      const activeV = voicings[state.activeVoicingPopup.formIndex] || voicings[0];
      if (activeV) {
        exactMidis = activeV.midis;
        rootPc = noteToPitchClass(effective.root);
        status.textContent = `${effective.symbol} 보이싱 (${activeV.rootString}번줄)`;
        status.title = status.textContent;
      }
    } else if (state.activeGuitarChord) {
      exactMidis = state.activeGuitarChord.midis || [];
      rootPc = noteToPitchClass(state.activeGuitarChord.root);
      highlightedPcs = exactMidis.map((m) => ((m % 12) + 12) % 12);
      status.textContent = `${state.activeGuitarChord.symbol} 코드 구성음`;
      status.title = status.textContent;
    } else {
      status.textContent = `${keyLabel} 스케일`;
      status.title = status.textContent;
    }

    wrap.innerHTML = buildMiniPianoSVG({
      highlightedPcs,
      rootPc,
      exactMidis,
      accentColor: pal.accent,
      accentSoft: pal.accentSoft,
      accentText: pal.text,
      pcLabels
    });

    wrap.querySelectorAll('.piano-key').forEach((keyEl) => {
      const playKey = () => {
        const midi = Number(keyEl.dataset.midi);
        if (JazzAudio) {
          JazzAudio.playNote(midi, { duration: 0.95, gain: 0.88 });
        }
      };
      keyEl.addEventListener('click', playKey);
      keyEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          playKey();
        }
      });
    });
  }

  function positionVoicingPopup(popup, anchorRect) {
    if (!anchorRect) return;
    const margin = 12;
    const pw = popup.offsetWidth || 344;
    const ph = popup.offsetHeight || 280;

    let left = anchorRect.left + anchorRect.width / 2 - pw / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - pw - margin));

    // Prefer opening above the clicked root dot; fall back below if insufficient headroom
    let top = anchorRect.top - ph - 12;
    if (top < margin) {
      top = anchorRect.bottom + 12;
    }
    top = Math.max(margin, Math.min(top, window.innerHeight - ph - margin));

    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(top)}px`;
  }

  function renderVoicingPopup() {
    const popup = document.getElementById('voicingPopup');

    if (state.fretboardMode !== 'root' || !state.activeVoicingPopup) {
      popup.classList.add('hidden');
      popup.innerHTML = '';
      return;
    }

    const { symbol, root, qualityKey } = getEffectiveGuitarChord();
    const { rootString, rootFret, anchorRect } = state.activeVoicingPopup;
    const voicings = getVoicingsForRoot(root, qualityKey, rootString, rootFret);

    if (!voicings.length) {
      popup.classList.add('hidden');
      popup.innerHTML = '';
      return;
    }

    const formIndex = Math.max(0, Math.min(state.activeVoicingPopup.formIndex, voicings.length - 1));
    state.activeVoicingPopup.formIndex = formIndex;
    const activeVoicing = voicings[formIndex];
    const pal = getActivePalette();

    const formTabsHtml = voicings.length > 1
      ? `<div class="voicing-form-tabs" role="tablist" aria-label="코드 폼 선택">` +
        voicings
          .map((v, idx) =>
            `<button type="button" class="voicing-form-btn ${idx === formIndex ? 'is-active' : ''}" data-form-idx="${idx}">폼 ${idx + 1}</button>`
          )
          .join('') +
        `</div>`
      : `<span class="voicing-popup-pos-pill">단일 폼</span>`;

    popup.innerHTML =
      `<div class="voicing-popup-header">` +
      `<div class="voicing-popup-title-row">` +
      `<span class="voicing-popup-symbol">${symbol}</span>` +
      `<span class="voicing-popup-pos-pill">${rootString}번줄 ${rootFret}프렛 루트</span>` +
      `</div>` +
      `<div class="voicing-popup-actions">` +
      `<button type="button" class="voicing-replay-btn" id="voicingReplayBtn" title="보이싱 사운드 다시 듣기">▶ 듣기</button>` +
      `<button type="button" class="guitar-close-btn" id="voicingCloseBtn" title="팝업 닫기" aria-label="팝업 닫기">✕</button>` +
      `</div>` +
      `</div>` +
      `<div class="voicing-form-bar">` +
      `${formTabsHtml}` +
      `<span class="voicing-form-desc">${activeVoicing.label}</span>` +
      `</div>` +
      `<div class="voicing-diagram-wrap">` +
      `${buildVoicingDiagramSVG({ voicing: activeVoicing, accentColor: pal.accent })}` +
      `</div>` +
      `<div class="voicing-notes-footer">` +
      `<span>구성음 (저음 → 고음)</span>` +
      `<span class="voicing-notes-list">${activeVoicing.notesLowToHigh.join(' · ')}</span>` +
      `</div>`;

    popup.classList.remove('hidden');
    positionVoicingPopup(popup, anchorRect);

    popup.querySelectorAll('.voicing-form-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextIdx = Number(btn.dataset.formIdx);
        state.activeVoicingPopup.formIndex = nextIdx;
        const nextVoicing = voicings[nextIdx];
        if (nextVoicing) {
          playMidiList(nextVoicing.midis, 2.0, 0.030);
        }
        renderVoicingPopup();
        renderMiniPiano();
      });
    });

    const replayBtn = document.getElementById('voicingReplayBtn');
    if (replayBtn) {
      replayBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playMidiList(activeVoicing.midis, 2.0, 0.030);
      });
    }

    const closeBtn = document.getElementById('voicingCloseBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.activeVoicingPopup = null;
        renderGuitarFretboard();
        renderVoicingPopup();
        renderMiniPiano();
      });
    }
  }

  // =========================================================================
  // Tab 3: Editorial 3-Tier Chord Builder & Progression Pad
  // =========================================================================
  const BUILDER_PC_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const BUILDER_PC_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  const BUILDER_WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
  const BUILDER_BLACK_KEYS = [
    { pc: 1, seam: 1, dualLabel: 'C♯/D♭' },
    { pc: 3, seam: 2, dualLabel: 'D♯/E♭' },
    { pc: 6, seam: 4, dualLabel: 'F♯/G♭' },
    { pc: 8, seam: 5, dualLabel: 'G♯/A♭' },
    { pc: 10, seam: 6, dualLabel: 'A♯/B♭' }
  ];
  let progressionTimer = null;

  function getBuilderNoteLabel(pc) {
    const cleanPc = ((pc % 12) + 12) % 12;
    const acc = getActiveTonicInfo().accidentalType;
    if (acc === 'sharp') return BUILDER_PC_SHARP[cleanPc];
    if (acc === 'flat') return BUILDER_PC_FLAT[cleanPc];
    return ROOT_OPTIONS[cleanPc] ? ROOT_OPTIONS[cleanPc].label : 'C';
  }

  function getActiveDiatonicPcSet() {
    const variant = getActiveVariant();
    const scaleType = state.mode === 'minor' ? state.minorType : 'natural';
    const notes = getScaleNotes(variant, state.mode, scaleType) || [];
    return new Set(notes.map((n) => noteToPitchClass(n)));
  }

  function renderBuilderRootPiano() {
    const container = document.getElementById('builderRootPiano');
    if (!container) return;

    const info = getActiveTonicInfo();
    const diatonicPcs = getActiveDiatonicPcSet();
    const activePc = ROOT_OPTIONS[state.builder.rootIdx] ? ROOT_OPTIONS[state.builder.rootIdx].pc : 0;

    const legendEl = document.getElementById('builderRootDiatonicLegend');
    if (legendEl) {
      legendEl.innerHTML = `<i class="diatonic-dot"></i>현재 키 다이아토닉 (${info.keyBadge})`;
    }

    const whitesHtml = BUILDER_WHITE_PCS.map((pc) => {
      const rootIdx = ROOT_OPTIONS.findIndex((r) => r.pc === pc);
      const label = getBuilderNoteLabel(pc);
      const isActive = pc === activePc;
      const isDiatonic = diatonicPcs.has(pc);
      const dotHtml = isDiatonic ? '<i class="piano-diatonic-dot" aria-hidden="true"></i>' : '';
      return (
        `<button type="button" class="builder-piano-key is-white ${isActive ? 'is-active' : ''} ${isDiatonic ? 'is-diatonic' : ''}" ` +
        `data-root-idx="${rootIdx}" aria-pressed="${isActive}" title="${label}${isDiatonic ? ' (다이아토닉)' : ''}">` +
        `${dotHtml}<span>${label}</span>` +
        `</button>`
      );
    }).join('');

    const blacksHtml = BUILDER_BLACK_KEYS.map((bk) => {
      const rootIdx = ROOT_OPTIONS.findIndex((r) => r.pc === bk.pc);
      const label = getBuilderNoteLabel(bk.pc);
      const isActive = bk.pc === activePc;
      const isDiatonic = diatonicPcs.has(bk.pc);
      const dotHtml = isDiatonic ? '<i class="piano-diatonic-dot" aria-hidden="true"></i>' : '';
      const leftPct = ((bk.seam / 7) * 100).toFixed(4);
      return (
        `<button type="button" class="builder-piano-key is-black ${isActive ? 'is-active' : ''} ${isDiatonic ? 'is-diatonic' : ''}" ` +
        `data-root-idx="${rootIdx}" style="left: ${leftPct}%" aria-pressed="${isActive}" title="${label} (${bk.dualLabel})${isDiatonic ? ' · 다이아토닉' : ''}">` +
        `${dotHtml}<span>${label}</span>` +
        `</button>`
      );
    }).join('');

    container.innerHTML = `<div class="builder-piano-whites">${whitesHtml}</div>${blacksHtml}`;
  }

  function renderBuilderQualityPills() {
    const container = document.getElementById('builderQualityGroups');
    if (!container) return;

    const activeQuality = QUALITY_OPTIONS[state.builder.qualityIdx];
    const activeId = activeQuality ? activeQuality.id : 'maj7';

    container.innerHTML = QUALITY_CATEGORIES.map((cat) => {
      const pillsHtml = cat.items
        .map((item) => {
          const qIdx = QUALITY_OPTIONS.findIndex((q) => q.id === item.id);
          const isActive = item.id === activeId;
          const qMeta = qIdx >= 0 ? QUALITY_OPTIONS[qIdx] : null;
          return (
            `<button type="button" class="builder-quality-pill ${isActive ? 'is-active' : ''}" ` +
            `data-quality-idx="${qIdx}" aria-pressed="${isActive}" title="${qMeta ? qMeta.nameKo : item.label}">` +
            `${item.label}` +
            `</button>`
          );
        })
        .join('');
      return (
        `<div class="builder-quality-row">` +
        `<span class="builder-quality-cat">${cat.label}</span>` +
        `<div class="builder-quality-pills">${pillsHtml}</div>` +
        `</div>`
      );
    }).join('');
  }

  function renderBuilderBassDrawer(built) {
    const toggleBtn = document.getElementById('builderBassToggleBtn');
    const toggleLabel = document.getElementById('builderBassToggleLabel');
    const drawer = document.getElementById('builderBassDrawer');
    if (!toggleBtn || !toggleLabel || !drawer) return;

    const hasCustomBass = state.builder.bassIdx > 0 && BASS_OPTIONS[state.builder.bassIdx];
    if (hasCustomBass) {
      const bassNote = getBuilderNoteLabel(BASS_OPTIONS[state.builder.bassIdx].pc);
      toggleLabel.textContent = `/Bass (/${bassNote})`;
    } else {
      toggleLabel.textContent = '/Bass (기본 Root)';
    }

    toggleBtn.setAttribute('aria-expanded', String(state.builder.isBassOpen));
    toggleBtn.classList.toggle('is-open', state.builder.isBassOpen);
    toggleBtn.classList.toggle('is-has-bass', Boolean(hasCustomBass));
    drawer.classList.toggle('hidden', !state.builder.isBassOpen);

    if (!state.builder.isBassOpen) return;

    const rootObj = ROOT_OPTIONS[state.builder.rootIdx] || ROOT_OPTIONS[0];
    const qualityObj = QUALITY_OPTIONS[state.builder.qualityIdx] || QUALITY_OPTIONS[9];

    const invDefs = [];
    const seenInvPcs = new Set();
    const addInversionBtn = (semiList, invLabel) => {
      const match = qualityObj.intervals.find((iv) => semiList.includes(iv.semi));
      if (!match) return;
      const targetPc = (rootObj.pc + match.semi) % 12;
      if (targetPc === rootObj.pc || seenInvPcs.has(targetPc)) return;
      seenInvPcs.add(targetPc);
      const bIdx = BASS_OPTIONS.findIndex((b) => b.pc === targetPc);
      if (bIdx > 0) {
        invDefs.push({ label: invLabel, note: getBuilderNoteLabel(targetPc), bassIdx: bIdx });
      }
    };

    addInversionBtn([3, 4], '3음');
    addInversionBtn([6, 7, 8], '5음');
    const isSixthChord = qualityObj.id === '6' || qualityObj.id === 'm6';
    addInversionBtn([9, 10, 11], isSixthChord ? '6음' : '7음');

    const rootBtnHtml =
      `<button type="button" class="builder-bass-chip ${state.builder.bassIdx === 0 ? 'is-active' : ''}" ` +
      `data-bass-idx="0" aria-pressed="${state.builder.bassIdx === 0}">기본(Root)</button>`;

    const invBtnsHtml = invDefs
      .map((inv) => {
        const isActive = state.builder.bassIdx === inv.bassIdx;
        return (
          `<button type="button" class="builder-bass-chip builder-bass-inv-btn ${isActive ? 'is-active' : ''}" ` +
          `data-bass-idx="${inv.bassIdx}" aria-pressed="${isActive}" title="${inv.label} 전위 (/${inv.note})">` +
          `${inv.label} (${inv.note})` +
          `</button>`
        );
      })
      .join('');

    const noteChipsHtml = ROOT_OPTIONS.map((rOpt) => {
      const bIdx = BASS_OPTIONS.findIndex((b) => b.pc === rOpt.pc);
      const isActive = state.builder.bassIdx === bIdx;
      const label = getBuilderNoteLabel(rOpt.pc);
      return (
        `<button type="button" class="builder-bass-chip ${isActive ? 'is-active' : ''}" ` +
        `data-bass-idx="${bIdx}" aria-pressed="${isActive}" title="/${label} 베이스">` +
        `/${label}` +
        `</button>`
      );
    }).join('');

    drawer.innerHTML =
      `<div class="builder-bass-strip">` +
      `${rootBtnHtml}` +
      `${invBtnsHtml}` +
      `<span class="builder-bass-divider" aria-hidden="true"></span>` +
      `${noteChipsHtml}` +
      `</div>`;
  }

  function initChordBuilderControls() {
    const pianoEl = document.getElementById('builderRootPiano');
    if (pianoEl) {
      pianoEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.builder-piano-key');
        if (!btn) return;
        const rIdx = Number(btn.dataset.rootIdx);
        if (Number.isNaN(rIdx)) return;
        const acc = getActiveTonicInfo().accidentalType;
        state.builder.rootIdx = rIdx;
        state.builder.preferSharp = acc === 'sharp';
        state.builder.preferAccidental = acc === 'sharp' || acc === 'flat' ? acc : null;
        onBuilderChanged(true);
      });
    }

    const qualityEl = document.getElementById('builderQualityGroups');
    if (qualityEl) {
      qualityEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.builder-quality-pill');
        if (!btn) return;
        const qIdx = Number(btn.dataset.qualityIdx);
        if (Number.isNaN(qIdx) || qIdx < 0) return;
        state.builder.qualityIdx = qIdx;
        onBuilderChanged(true);
      });
    }

    const bassToggleBtn = document.getElementById('builderBassToggleBtn');
    if (bassToggleBtn) {
      bassToggleBtn.addEventListener('click', () => {
        state.builder.isBassOpen = !state.builder.isBassOpen;
        renderBuilderBassDrawer(buildChord(state.builder));
      });
    }

    const bassDrawer = document.getElementById('builderBassDrawer');
    if (bassDrawer) {
      bassDrawer.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bass-idx]');
        if (!btn) return;
        const bIdx = Number(btn.dataset.bassIdx);
        if (Number.isNaN(bIdx)) return;
        state.builder.bassIdx = bIdx;
        onBuilderChanged(true);
      });
    }
  }

  let fretboardFlashTimer = null;
  function flashFretboardCard() {
    const card = document.getElementById('guitarFretboardCard');
    if (!card) return;
    card.classList.remove('is-flash');
    void card.offsetWidth;
    card.classList.add('is-flash');
    if (fretboardFlashTimer) clearTimeout(fretboardFlashTimer);
    fretboardFlashTimer = setTimeout(() => {
      card.classList.remove('is-flash');
    }, 360);
  }

  function syncGuitarFretboardFromBuilt(built, sourceTag) {
    state.activeModalScale = null;
    state.fretboardMode = 'root';
    state.activeVoicingPopup = null;
    if (built.guitarQuality && !built.hasSlashBass) {
      state.activeGuitarChord = {
        symbol: built.symbol,
        root: built.rootNote,
        qualityKey: built.guitarQuality,
        midis: built.midis,
        roman: null,
        source: sourceTag
      };
    } else {
      state.activeGuitarChord = {
        symbol: built.symbol,
        root: built.rootNote,
        qualityKey: 'maj7',
        midis: built.midis,
        roman: null,
        source: sourceTag
      };
    }
    renderGuitarFretboard();
    renderVoicingPopup();
    renderMiniPiano();
    flashFretboardCard();
  }

  function syncBuilderGuitarFretboard(built) {
    if (state.activeTab !== 'builder') return;
    syncGuitarFretboardFromBuilt(built, 'builder');
  }

  function syncReharmonyGuitarFretboard(spec) {
    if (state.activeTab !== 'reharmony' || !spec) return;
    const built = buildChord(spec);
    syncGuitarFretboardFromBuilt(built, 'reharmony');
  }

  function resetReharmonyState() {
    state.reharmony.originals = {};
    state.reharmony.previewSpec = null;
    state.reharmony.previewSymbol = null;
    const maxIdx = Math.max(0, state.progression.items.length - 1);
    if (state.reharmony.selectedIdx > maxIdx) {
      state.reharmony.selectedIdx = maxIdx;
    }
  }

  function ensureReharmonyProgression() {
    if (state.progression.items.length > 0) return;
    applyPresetSelection('05-major-ii-v-i', { skipGuitarSync: true });
  }

  function populatePresetSelect() {
    const select = document.getElementById('progPresetSelect');
    if (!select) return;
    const customOpt = `<option value="">직접 편집 (프리셋 미선택)</option>`;
    const opts = PROGRESSION_PRESET_LIST
      .map((p) => `<option value="${p.id}">${p.name}</option>`)
      .join('');
    select.innerHTML = customOpt + opts;
    select.value = state.progression.activePresetId || '';
  }

  function retransposeActivePresetForKey() {
    const presetId = state.progression.activePresetId;
    if (!presetId) return;
    const preset = PROGRESSION_PRESETS[presetId];
    if (!preset) return;
    const { tonicPc, accidentalType } = getActiveTonicInfo();
    const basePc = typeof preset.basePc === 'number' ? preset.basePc : 0;
    const shift = ((tonicPc - basePc) % 12 + 12) % 12;
    state.progression.items = preset.items.map((item) =>
      transposeBuilderSpec(item, shift, accidentalType)
    );
    if (state.progression.selectedSlotIdx >= state.progression.items.length) {
      state.progression.selectedSlotIdx = state.progression.items.length - 1;
    }
    if (state.progression.selectedSlotIdx >= 0) {
      const selSpec = state.progression.items[state.progression.selectedSlotIdx];
      state.builder.rootIdx = selSpec.rootIdx;
      state.builder.qualityIdx = selSpec.qualityIdx;
      state.builder.tensions = cloneBuilderSpec(selSpec).tensions;
      state.builder.bassIdx = selSpec.bassIdx || 0;
      state.builder.preferSharp = !!selSpec.preferSharp;
      state.builder.preferAccidental = selSpec.preferAccidental || (selSpec.preferSharp ? 'sharp' : null);
    }
    resetReharmonyState();
  }

  function applyPresetSelection(presetId, options) {
    const selectEl = document.getElementById('progPresetSelect');
    const preset = presetId ? PROGRESSION_PRESETS[presetId] : null;
    if (!preset) {
      state.progression.activePresetId = null;
      if (selectEl) selectEl.value = '';
      renderProgressionPad();
      renderReharmonyPanel();
      return;
    }

    stopProgressionPlayback(true);
    state.progression.activePresetId = preset.id;
    if (selectEl) {
      selectEl.value = preset.id;
    }
    if (!(options && options.preserveSelection)) {
      state.progression.selectedSlotIdx = -1;
      state.reharmony.selectedIdx = 0;
    }

    retransposeActivePresetForKey();
    renderChordBuilder();
    renderProgressionPad();
    renderReharmonyPanel();

    if (!(options && options.skipGuitarSync) && state.activeTab === 'reharmony') {
      const targetSpec = state.progression.items[state.reharmony.selectedIdx] || state.progression.items[0];
      if (targetSpec) syncReharmonyGuitarFretboard(targetSpec);
    }
  }

  function getReharmonyKeyContext() {
    const info = getActiveTonicInfo();
    return {
      keyRootName: info.tonicNote,
      mode: state.mode,
      keyBadge: info.keyBadge,
      accidentalType: info.accidentalType
    };
  }

  function onBuilderChanged(shouldAutoPlay) {
    const selIdx = state.progression.selectedSlotIdx;
    if (selIdx >= 0 && selIdx < state.progression.items.length) {
      const editedSpec = cloneBuilderSpec(state.builder);
      editedSpec.roman = null;
      state.progression.items[selIdx] = editedSpec;
      state.progression.activePresetId = null;
      if (state.reharmony.originals[selIdx]) {
        delete state.reharmony.originals[selIdx];
      }
      state.reharmony.previewSpec = null;
      state.reharmony.previewSymbol = null;
      renderProgressionPad();
      renderReharmonyPanel();
    }
    const built = buildChord(state.builder);
    renderChordBuilder();
    syncBuilderGuitarFretboard(built);
    if (shouldAutoPlay && state.builder.autoPlay && state.soundEnabled) {
      playMidiList(built.midis, 1.95, 0.030);
    }
  }

  function renderChordBuilder() {
    const built = buildChord(state.builder);

    // Update Root Piano, Quality Pills, and Slash Bass Drawer
    renderBuilderRootPiano();
    renderBuilderQualityPills();
    renderBuilderBassDrawer(built);

    // Preview Bar
    document.getElementById('builderChordSymbol').textContent = built.symbol;
    document.getElementById('builderChordQualityKo').textContent = built.qualityNameKo;

    const autoBtn = document.getElementById('builderAutoPlayToggle');
    autoBtn.classList.toggle('is-active', state.builder.autoPlay);
    autoBtn.setAttribute('aria-pressed', String(state.builder.autoPlay));

    // Tension Multi-Select Groups
    const availSet = new Set(built.availableTensions || []);
    const tensionsWrap = document.getElementById('builderTensionGroups');
    tensionsWrap.innerHTML = TENSION_GROUPS.map((grp) => {
      const selectedId = state.builder.tensions[grp.key];
      const chipsHtml = grp.options
        .map((opt) => {
          const isActive = selectedId === opt.id;
          const isAvail = availSet.has(opt.id);
          const cls = ['tension-chip', isAvail ? 'is-available' : '', isActive ? 'is-active' : '']
            .filter(Boolean)
            .join(' ');
          return (
            `<button type="button" class="${cls}" data-tension-group="${grp.key}" data-tension-id="${opt.id}" ` +
            `aria-pressed="${isActive}" title="${opt.label}${isAvail ? ' (추천 텐션)' : ''}">` +
            `${opt.label}` +
            `</button>`
          );
        })
        .join('');

      return (
        `<div class="tension-group">` +
        `<span class="tension-group-label">${grp.title}</span>` +
        `<div class="tension-chips-row">${chipsHtml}</div>` +
        `</div>`
      );
    }).join('');

    tensionsWrap.querySelectorAll('.tension-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const grp = chip.dataset.tensionGroup;
        const id = chip.dataset.tensionId;
        state.builder.tensions[grp] = state.builder.tensions[grp] === id ? null : id;
        onBuilderChanged(true);
      });
    });

    // Live Chord Tones Strip (clickable single notes!)
    const tonesEl = document.getElementById('builderChordTones');
    tonesEl.innerHTML = built.tones
      .map((t, idx) =>
        `<button type="button" class="builder-tone-chip ${t.isTension ? 'is-tension' : ''}" data-tone-idx="${idx}" title="${t.noteName} (${t.degree}) 듣기">` +
        `<span>${t.noteName}</span>` +
        `<span class="builder-tone-deg">${t.degree}</span>` +
        `</button>`
      )
      .join('');

    const formulaEl = document.getElementById('builderChordFormula');
    if (formulaEl) {
      formulaEl.textContent = built.formula || '';
    }

    tonesEl.querySelectorAll('.builder-tone-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const idx = Number(chip.dataset.toneIdx);
        const midi = built.midis[Math.min(idx, built.midis.length - 1)];
        if (midi !== undefined && JazzAudio) {
          JazzAudio.playNote(midi, { duration: 1.0, gain: 0.9 });
        }
      });
    });
  }

  function stopProgressionPlayback(skipRender) {
    if (progressionTimer) {
      clearTimeout(progressionTimer);
      progressionTimer = null;
    }
    const wasPlaying = state.progression.isPlaying || state.progression.activeStepIdx >= 0;
    state.progression.isPlaying = false;
    state.progression.activeStepIdx = -1;
    if (wasPlaying && !skipRender) {
      renderProgressionPad();
      renderReharmonySeqGrid();
    }
  }

  function startProgressionPlayback() {
    if (!state.progression.items.length) return;
    stopScheduledScale();
    if (!state.soundEnabled) {
      state.soundEnabled = true;
      const soundBtn = document.getElementById('soundToggle');
      const soundLabel = document.getElementById('soundToggleLabel');
      soundBtn.classList.add('is-active');
      soundBtn.setAttribute('aria-pressed', 'true');
      soundLabel.textContent = '사운드 켜짐';
      if (JazzAudio) JazzAudio.setEnabled(true);
    }

    state.progression.isPlaying = true;
    let step = 0;

    const triggerStep = () => {
      if (!state.progression.isPlaying || !state.progression.items.length) return;
      if (step >= state.progression.items.length) {
        if (state.progression.loop) {
          step = 0;
        } else {
          stopProgressionPlayback();
          return;
        }
      }

      state.progression.activeStepIdx = step;
      renderProgressionPad();
      renderReharmonySeqGrid();

      const spec = state.progression.items[step];
      const built = buildChord(spec);
      const stepMs = Math.round((60000 / state.progression.bpm) * state.progression.beatsPerChord);
      const durSec = Math.min(2.6, Math.max(0.75, (stepMs / 1000) * 1.15));

      playMidiList(built.midis, durSec, 0.030);
      step += 1;

      progressionTimer = setTimeout(triggerStep, stepMs);
    };

    triggerStep();
  }

  function getActiveTonicInfo() {
    const variant = getActiveVariant();
    const tonicNote = state.mode === 'major'
      ? variant.majorLabel
      : variant.minorLabel.replace(/m$/, '');
    return {
      tonicNote,
      tonicPc: noteToPitchClass(tonicNote),
      accidentalType: variant.accidentalType || 'none',
      keyBadge: state.mode === 'major' ? variant.majorLabel : variant.minorLabel
    };
  }

  function transposeBuilderSpec(spec, semitones, keyAccidentalType) {
    const shift = ((semitones % 12) + 12) % 12;
    const baseRootPc = ROOT_OPTIONS[spec.rootIdx] ? ROOT_OPTIONS[spec.rootIdx].pc : 0;
    const nextRootPc = (baseRootPc + shift) % 12;
    const nextRootIdx = ROOT_OPTIONS.findIndex((r) => r.pc === nextRootPc);
    let nextBassIdx = 0;
    if (spec.bassIdx > 0 && BASS_OPTIONS[spec.bassIdx]) {
      const nextBassPc = (BASS_OPTIONS[spec.bassIdx].pc + shift) % 12;
      const foundBass = BASS_OPTIONS.findIndex((b) => b.pc === nextBassPc);
      nextBassIdx = foundBass > 0 ? foundBass : 0;
    }

    const romanStr = spec.roman || '';
    let preferAccidental = null;
    if (romanStr.startsWith('#') || romanStr.startsWith('♯')) {
      preferAccidental = 'sharp';
    } else if (romanStr.startsWith('♭') || romanStr.startsWith('b')) {
      preferAccidental = 'flat';
    } else if (keyAccidentalType === 'sharp' || keyAccidentalType === 'flat') {
      preferAccidental = keyAccidentalType;
    } else if (spec.preferAccidental || spec.preferSharp) {
      preferAccidental = spec.preferAccidental || 'sharp';
    }

    return {
      rootIdx: nextRootIdx >= 0 ? nextRootIdx : 0,
      qualityIdx: spec.qualityIdx,
      tensions: {
        ninth: spec.tensions ? spec.tensions.ninth : null,
        eleventh: spec.tensions ? spec.tensions.eleventh : null,
        thirteenth: spec.tensions ? spec.tensions.thirteenth : null
      },
      bassIdx: nextBassIdx,
      roman: spec.roman || null,
      preferSharp: preferAccidental === 'sharp',
      preferAccidental
    };
  }

  function renderProgressionPad() {
    const items = state.progression.items;
    document.getElementById('progCountBadge').textContent = `${items.length} / 16`;
    const presetLabel = document.getElementById('progPresetLabel');
    if (presetLabel) {
      presetLabel.textContent = `프리셋 (${getActiveTonicInfo().keyBadge})`;
    }

    const presetSelect = document.getElementById('progPresetSelect');
    const activePreset = state.progression.activePresetId
      ? PROGRESSION_PRESETS[state.progression.activePresetId]
      : null;
    if (presetSelect) {
      presetSelect.value = activePreset ? activePreset.id : '';
    }

    const bannerEl = document.getElementById('progPresetInfoBanner');
    const formulaEl = document.getElementById('progBannerFormula');
    const descEl = document.getElementById('progBannerDesc');
    if (bannerEl && formulaEl && descEl) {
      if (activePreset) {
        formulaEl.textContent = formatRomanDisplay(activePreset.formula);
        descEl.textContent = activePreset.description;
        bannerEl.classList.remove('hidden');
      } else {
        bannerEl.classList.add('hidden');
      }
    }

    const playBtn = document.getElementById('progPlayBtn');
    const playLabel = document.getElementById('progPlayLabel');
    playBtn.classList.toggle('is-playing', state.progression.isPlaying);
    playLabel.textContent = state.progression.isPlaying ? '정지' : '진행 재생';

    const loopBtn = document.getElementById('progLoopBtn');
    loopBtn.classList.toggle('is-active', state.progression.loop);
    loopBtn.setAttribute('aria-pressed', String(state.progression.loop));

    document.querySelectorAll('#progBeatsSwitch .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.beats) === state.progression.beatsPerChord);
    });

    const bpmRange = document.getElementById('progBpmRange');
    bpmRange.value = String(state.progression.bpm);
    document.getElementById('progBpmLabel').textContent = String(state.progression.bpm);

    const keyCtx = getReharmonyKeyContext();
    const grid = document.getElementById('progressionGrid');
    const slotsHtml = items
      .map((spec, idx) => {
        const built = buildChord(spec);
        const romanLabel = formatRomanDisplay(spec.roman || analyzeChordInKey(spec, items[idx + 1] || null, keyCtx).roman);
        const isSelected = state.progression.selectedSlotIdx === idx;
        const isPlaying = state.progression.isPlaying && state.progression.activeStepIdx === idx;
        return (
          `<div class="prog-slot-card ${isSelected ? 'is-selected' : ''} ${isPlaying ? 'is-playing' : ''}" data-prog-idx="${idx}" tabindex="0" role="button" aria-pressed="${isSelected}" title="${built.symbol} (${romanLabel}) 선택 및 불러오기">` +
          `<span class="prog-slot-num">${idx + 1}</span>` +
          `<span class="prog-slot-roman">${romanLabel}</span>` +
          `<button type="button" class="prog-slot-remove" data-remove-idx="${idx}" title="삭제" aria-label="${built.symbol} 삭제">✕</button>` +
          `<span class="prog-slot-symbol">${built.symbol}</span>` +
          `<span class="prog-slot-sub">${built.tones.map((t) => t.noteName).slice(0, 4).join('·')}</span>` +
          `</div>`
        );
      })
      .join('');

    const addSlotHtml = items.length < 16
      ? `<button type="button" class="prog-add-slot" id="progInlineAddBtn" title="현재 코드로 새 슬롯 추가 후 편집">` +
        `<span>+ 추가</span>` +
        `</button>`
      : '';

    grid.innerHTML = slotsHtml + addSlotHtml;

    grid.querySelectorAll('.prog-slot-card').forEach((card) => {
      const selectSlot = () => {
        const idx = Number(card.dataset.progIdx);
        const spec = state.progression.items[idx];
        if (!spec) return;
        stopProgressionPlayback();
        state.progression.selectedSlotIdx = idx;
        state.builder.rootIdx = spec.rootIdx;
        state.builder.qualityIdx = spec.qualityIdx;
        state.builder.tensions = cloneBuilderSpec(spec).tensions;
        state.builder.bassIdx = spec.bassIdx || 0;
        state.builder.preferSharp = !!spec.preferSharp;
        state.builder.preferAccidental = spec.preferAccidental || (spec.preferSharp ? 'sharp' : null);
        const built = buildChord(state.builder);
        renderChordBuilder();
        renderProgressionPad();
        syncBuilderGuitarFretboard(built);
        playMidiList(built.midis, 1.95, 0.030);
      };

      card.addEventListener('click', (e) => {
        if (e.target.closest('.prog-slot-remove')) return;
        selectSlot();
      });

      card.addEventListener('keydown', (e) => {
        if (e.target.closest('.prog-slot-remove')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectSlot();
        }
      });
    });

    grid.querySelectorAll('.prog-slot-remove').forEach((rmBtn) => {
      const stopBubble = (e) => e.stopPropagation();
      rmBtn.addEventListener('pointerdown', stopBubble);
      rmBtn.addEventListener('mousedown', stopBubble);
      rmBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
        }
      });
      rmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const idx = Number(rmBtn.dataset.removeIdx);
        stopProgressionPlayback(true);
        state.progression.activePresetId = null;
        state.progression.items.splice(idx, 1);
        if (state.progression.selectedSlotIdx === idx) {
          state.progression.selectedSlotIdx = -1;
        } else if (state.progression.selectedSlotIdx > idx) {
          state.progression.selectedSlotIdx -= 1;
        }
        resetReharmonyState();
        renderProgressionPad();
        renderReharmonyPanel();
      });
    });

    const inlineAdd = document.getElementById('progInlineAddBtn');
    if (inlineAdd) {
      inlineAdd.addEventListener('click', () => {
        addCurrentBuilderToProgression();
      });
    }
  }

  function addCurrentBuilderToProgression() {
    if (state.progression.items.length >= 16) return;
    stopProgressionPlayback(true);
    state.progression.activePresetId = null;
    const newSpec = cloneBuilderSpec(state.builder);
    newSpec.roman = null;
    state.progression.items.push(newSpec);
    state.progression.selectedSlotIdx = state.progression.items.length - 1;
    state.reharmony.previewSpec = null;
    state.reharmony.previewSymbol = null;
    renderProgressionPad();
    renderReharmonyPanel();
    const built = buildChord(state.builder);
    playMidiList(built.midis, 1.95, 0.030);
  }

  function renderReharmonySeqGrid() {
    const seqGrid = document.getElementById('reharmSeqGrid');
    const keyBadge = document.getElementById('reharmKeyBadge');
    const playBtn = document.getElementById('reharmPlayBtn');
    const resetAllBtn = document.getElementById('reharmResetAllBtn');
    if (!seqGrid) return;

    const keyCtx = getReharmonyKeyContext();
    keyBadge.textContent = `${keyCtx.keyBadge} ${keyCtx.mode === 'major' ? 'Major' : 'Minor'} 기준`;

    if (playBtn) {
      playBtn.classList.toggle('is-playing', state.progression.isPlaying);
      playBtn.textContent = state.progression.isPlaying ? '■ 정지' : '▶ 진행 재생';
      playBtn.disabled = state.progression.items.length === 0;
    }

    const origCount = Object.keys(state.reharmony.originals).length;
    if (resetAllBtn) {
      resetAllBtn.disabled = origCount === 0;
    }

    const items = state.progression.items;
    if (!items.length) {
      seqGrid.innerHTML = `<p class="card-sub">진행 패드가 비어 있습니다.</p>`;
      return;
    }

    seqGrid.innerHTML = items
      .map((spec, idx) => {
        const built = buildChord(spec);
        const nextSpec = items[idx + 1] || null;
        const analysis = analyzeChordInKey(spec, nextSpec, keyCtx);
        const isSelected = state.reharmony.selectedIdx === idx;
        const isPlaying = state.progression.isPlaying && state.progression.activeStepIdx === idx;
        const origSpec = state.reharmony.originals[idx];
        const origBuilt = origSpec ? buildChord(origSpec) : null;

        const origHtml = origBuilt
          ? `<div class="reharm-seq-orig-row">` +
            `<span class="reharm-seq-orig-badge">기존: ${origBuilt.symbol}</span>` +
            `<button type="button" class="reharm-seq-revert-mini" data-reharm-revert="${idx}" title="원래 코드(${origBuilt.symbol})로 복구">원복</button>` +
            `</div>`
          : '';

        return (
          `<div class="reharm-seq-card-btn ${isSelected ? 'is-selected' : ''} ${isPlaying ? 'is-playing' : ''}" ` +
          `data-reharm-slot="${idx}" tabindex="0" role="button" aria-pressed="${isSelected}">` +
          `<div class="reharm-seq-top">` +
          `<span class="reharm-seq-num">#${idx + 1}</span>` +
          `<span class="reharm-seq-roman">${formatRomanDisplay(analysis.roman)}</span>` +
          `</div>` +
          `<span class="reharm-seq-symbol">${built.symbol}</span>` +
          origHtml +
          `</div>`
        );
      })
      .join('');

    seqGrid.querySelectorAll('.reharm-seq-card-btn').forEach((card) => {
      const selectSlot = () => {
        const idx = Number(card.dataset.reharmSlot);
        const spec = state.progression.items[idx];
        if (!spec) return;
        state.reharmony.selectedIdx = idx;
        state.reharmony.previewSpec = null;
        state.reharmony.previewSymbol = null;
        renderReharmonyPanel();
        syncReharmonyGuitarFretboard(spec);
        const built = buildChord(spec);
        playMidiList(built.midis, 1.95, 0.030);
      };

      card.addEventListener('click', (e) => {
        if (e.target.closest('.reharm-seq-revert-mini')) return;
        selectSlot();
      });

      card.addEventListener('keydown', (e) => {
        if (e.target.closest('.reharm-seq-revert-mini')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectSlot();
        }
      });
    });

    seqGrid.querySelectorAll('.reharm-seq-revert-mini').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.reharmRevert);
        const origSpec = state.reharmony.originals[idx];
        if (!origSpec) return;
        stopProgressionPlayback(true);
        state.progression.items[idx] = cloneBuilderSpec(origSpec);
        delete state.reharmony.originals[idx];
        state.reharmony.selectedIdx = idx;
        state.reharmony.previewSpec = null;
        state.reharmony.previewSymbol = null;
        if (state.progression.selectedSlotIdx === idx) {
          state.builder.rootIdx = origSpec.rootIdx;
          state.builder.qualityIdx = origSpec.qualityIdx;
          state.builder.tensions = cloneBuilderSpec(origSpec).tensions;
          state.builder.bassIdx = origSpec.bassIdx || 0;
          renderChordBuilder();
        }
        renderProgressionPad();
        renderReharmonyPanel();
        syncReharmonyGuitarFretboard(origSpec);
        playMidiList(buildChord(origSpec).midis, 1.95, 0.030);
      });
    });
  }

  function renderReharmonyExplanation(cand) {
    const card = document.getElementById('reharmExplainCard');
    if (!card) return;
    if (!cand) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    document.getElementById('reharmExplainSymbol').textContent = cand.symbol;
    document.getElementById('reharmExplainRoman').textContent = formatRomanDisplay(cand.roman);
    const tagEl = document.getElementById('reharmExplainTag');
    tagEl.textContent = cand.tag;
    tagEl.className = `reharm-sub-tag ${cand.tagClass || 'tag-diatonic'}`;
    document.getElementById('reharmExplainTones').textContent = cand.tonesText;
    document.getElementById('reharmExplainText').textContent = cand.explanation;
  }

  function renderReharmonyPanel() {
    const seqGrid = document.getElementById('reharmSeqGrid');
    const analysisCard = document.getElementById('reharmAnalysisCard');
    const candGrid = document.getElementById('reharmCandidatesGrid');
    if (!seqGrid || !analysisCard || !candGrid) return;

    if (state.activeTab === 'reharmony' && state.progression.items.length === 0) {
      ensureReharmonyProgression();
    }

    const items = state.progression.items;
    if (items.length > 0 && (state.reharmony.selectedIdx < 0 || state.reharmony.selectedIdx >= items.length)) {
      state.reharmony.selectedIdx = Math.min(Math.max(0, state.reharmony.selectedIdx), items.length - 1);
    }

    renderReharmonySeqGrid();

    if (!items.length) {
      document.getElementById('reharmSlotLabel').textContent = '분석 대상 없음';
      document.getElementById('reharmTargetSymbol').textContent = '—';
      document.getElementById('reharmRomanBadge').textContent = '—';
      document.getElementById('reharmFuncBadge').textContent = '—';
      document.getElementById('reharmOriginBadge').textContent = '—';
      document.getElementById('reharmTonesText').textContent = '—';
      document.getElementById('reharmFuncDesc').textContent = '코드 진행 패드에 코드를 추가하면 화성 분석이 표시됩니다.';
      document.getElementById('reharmCountBadge').textContent = '0개';
      candGrid.innerHTML = '';
      renderReharmonyExplanation(null);
      return;
    }

    const selIdx = state.reharmony.selectedIdx;
    const spec = items[selIdx];
    const nextSpec = items[selIdx + 1] || null;
    const keyCtx = getReharmonyKeyContext();
    const result = getSubstitutions(spec, nextSpec, keyCtx);
    const { analysis, candidates } = result;

    document.getElementById('reharmSlotLabel').textContent = `#${selIdx + 1} 분석 대상${analysis.resolutionHint ? ' · ' + analysis.resolutionHint : ''}`;
    document.getElementById('reharmTargetSymbol').textContent = analysis.symbol;
    document.getElementById('reharmRomanBadge').textContent = formatRomanDisplay(analysis.roman);

    const funcBadge = document.getElementById('reharmFuncBadge');
    funcBadge.textContent = analysis.funcBadge;
    funcBadge.className = `reharm-func-pill ${analysis.funcCssClass}`;

    const unifiedFuncTag = document.getElementById('reharmUnifiedFuncTag');
    if (unifiedFuncTag) {
      unifiedFuncTag.textContent = analysis.funcBadge;
    }
    const countBadge = document.getElementById('reharmCountBadge');
    if (countBadge) {
      countBadge.textContent = `${candidates.length}개`;
    }

    document.getElementById('reharmOriginBadge').textContent = analysis.origin;
    document.getElementById('reharmTonesText').textContent = analysis.tonesText;
    document.getElementById('reharmFuncDesc').textContent = `${analysis.funcKo} — ${analysis.summary}`;

    const activeCand = candidates.find((c) => c.symbol === state.reharmony.previewSymbol) || candidates[0] || null;
    if (activeCand) {
      state.reharmony.previewSpec = activeCand.spec;
      state.reharmony.previewSymbol = activeCand.symbol;
    } else {
      state.reharmony.previewSpec = null;
      state.reharmony.previewSymbol = null;
    }

    const candidateMap = new Map();
    candGrid.innerHTML = candidates
      .map((cand) => {
        const key = formatSpecKey(cand.spec);
        candidateMap.set(key, cand);
        const isPreview = activeCand && activeCand.symbol === cand.symbol;
        const isApplied = cand.symbol === result.currentSymbol;
        return (
          `<div class="reharm-sub-card ${isPreview ? 'is-previewing' : ''} ${isApplied ? 'is-applied' : ''}" ` +
          `data-cand-key="${key}" tabindex="0" role="button" aria-pressed="${isPreview}" title="${cand.symbol} (${formatRomanDisplay(cand.roman)}) 미리듣기 · 지판 확인">` +
          `<div class="reharm-sub-top">` +
          `<strong class="reharm-sub-symbol">${cand.symbol}</strong>` +
          `<span class="reharm-sub-roman">${formatRomanDisplay(cand.roman)}</span>` +
          `</div>` +
          `<span class="reharm-sub-tag ${cand.tagClass || 'tag-diatonic'}">${cand.tag}</span>` +
          `<button type="button" class="reharm-apply-btn ${isApplied ? 'is-applied' : ''}" data-apply-key="${key}">` +
          `${isApplied ? '적용됨 ✓' : '패드에 적용'}` +
          `</button>` +
          `</div>`
        );
      })
      .join('');

    renderReharmonyExplanation(activeCand);

    candGrid.querySelectorAll('.reharm-sub-card').forEach((card) => {
      const previewCandidate = () => {
        const cand = candidateMap.get(card.dataset.candKey);
        if (!cand) return;
        state.reharmony.previewSpec = cand.spec;
        state.reharmony.previewSymbol = cand.symbol;
        candGrid.querySelectorAll('.reharm-sub-card').forEach((c) => {
          const matched = c === card;
          c.classList.toggle('is-previewing', matched);
          c.setAttribute('aria-pressed', String(matched));
        });
        renderReharmonyExplanation(cand);
        syncReharmonyGuitarFretboard(cand.spec);
        const built = buildChord(cand.spec);
        playMidiList(built.midis, 1.95, 0.030);
      };

      card.addEventListener('click', (e) => {
        if (e.target.closest('.reharm-apply-btn')) return;
        previewCandidate();
      });

      card.addEventListener('keydown', (e) => {
        if (e.target.closest('.reharm-apply-btn')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          previewCandidate();
        }
      });
    });

    candGrid.querySelectorAll('.reharm-apply-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cand = candidateMap.get(btn.dataset.applyKey);
        if (!cand) return;
        const targetIdx = state.reharmony.selectedIdx;
        if (targetIdx < 0 || targetIdx >= state.progression.items.length) return;

        stopProgressionPlayback(true);
        state.progression.activePresetId = null;
        if (!state.reharmony.originals[targetIdx]) {
          state.reharmony.originals[targetIdx] = cloneBuilderSpec(state.progression.items[targetIdx]);
        }
        const replacedSpec = cloneBuilderSpec(cand.spec);
        replacedSpec.roman = cand.roman || null;
        state.progression.items[targetIdx] = replacedSpec;
        state.reharmony.previewSpec = null;
        state.reharmony.previewSymbol = null;

        if (state.progression.selectedSlotIdx === targetIdx) {
          state.builder.rootIdx = cand.spec.rootIdx;
          state.builder.qualityIdx = cand.spec.qualityIdx;
          state.builder.tensions = cloneBuilderSpec(cand.spec).tensions;
          state.builder.bassIdx = cand.spec.bassIdx || 0;
          renderChordBuilder();
        }

        renderProgressionPad();
        renderReharmonyPanel();
        syncReharmonyGuitarFretboard(cand.spec);
        const built = buildChord(cand.spec);
        playMidiList(built.midis, 1.95, 0.030);
      });
    });
  }

  function setActiveTab(tabName) {
    const next = ['diatonic', 'modal', 'builder', 'reharmony'].includes(tabName) ? tabName : 'diatonic';
    if (state.activeTab === 'modal' && next !== 'modal' && state.activeModalScale) {
      state.activeModalScale = null;
      renderMiniPiano();
    }
    if ((state.activeTab === 'builder' || state.activeTab === 'reharmony') && next !== 'builder' && next !== 'reharmony') {
      stopProgressionPlayback();
      if (state.activeGuitarChord && (state.activeGuitarChord.source === 'builder' || state.activeGuitarChord.source === 'reharmony')) {
        state.activeGuitarChord = null;
        state.activeVoicingPopup = null;
        renderGuitarFretboard();
        renderVoicingPopup();
        renderMiniPiano();
      }
    }
    state.activeTab = next;
    try {
      sessionStorage.setItem('cof_active_tab', state.activeTab);
    } catch (_) {
      // ignore storage errors
    }
    if (next === 'reharmony') {
      ensureReharmonyProgression();
      state.reharmony.previewSpec = null;
      state.reharmony.previewSymbol = null;
      renderReharmonyPanel();
    }
    renderTabState();
    if (next === 'builder') {
      const built = buildChord(state.builder);
      syncBuilderGuitarFretboard(built);
    } else if (next === 'reharmony') {
      const targetSpec = state.progression.items[state.reharmony.selectedIdx] || state.progression.items[0];
      if (targetSpec) syncReharmonyGuitarFretboard(targetSpec);
    }
  }

  // =========================================================================
  // Actions & Event Wiring
  // =========================================================================
  function selectKey(posIndex, mode, shouldPlayTonicChord) {
    stopScheduledScale();
    const nextPos = mod12(posIndex);
    const nextMode = mode === 'minor' ? 'minor' : 'major';

    state.positionIndex = nextPos;
    state.mode = nextMode;
    state.fretboardMode = 'root';
    state.selectedChordDegree = null;
    state.selectedModalCellKey = null;
    state.activeModalScale = null;
    state.activeSecondaryKey = null;
    state.activeGuitarChord = null;
    state.activeVoicingPopup = null;
    state.reharmony.previewSpec = null;
    state.reharmony.previewSymbol = null;

    // Update Modal Diatonic Chords key ONLY when a Major (장조) key is selected
    if (nextMode === 'major') {
      state.modalMajorPosIndex = nextPos;
    }

    retransposeActivePresetForKey();
    renderAll();
    flashFretboardCard();

    if (shouldPlayTonicChord) {
      const variant = getActiveVariant();
      const chords = getDiatonicChords(variant, state.mode, state.chordType, state.minorType);
      if (chords[0]) {
        playChordNotes(chords[0].tones);
      }
    }
  }

  function toggleEnharmonicAt(posIndex, explicitVariantIdx) {
    const pos = CIRCLE_POSITIONS[posIndex];
    if (!pos || pos.variants.length < 2) return;

    if (explicitVariantIdx !== undefined) {
      state.variantByPos[posIndex] = explicitVariantIdx;
    } else {
      state.variantByPos[posIndex] = state.variantByPos[posIndex] === 0 ? 1 : 0;
    }

    state.activeModalScale = null;

    if (state.positionIndex !== posIndex) {
      state.positionIndex = posIndex;
      state.selectedChordDegree = null;
      state.selectedModalCellKey = null;
      state.activeSecondaryKey = null;
      state.activeGuitarChord = null;
      state.activeVoicingPopup = null;
    }

    if (state.mode === 'major') {
      state.modalMajorPosIndex = state.positionIndex;
    }

    retransposeActivePresetForKey();
    renderAll();
  }

  function renderAll() {
    applyActiveTheme();
    renderTabState();
    renderWheel();
    renderInspector();
    renderModalDiatonicPanel();
    renderChordBuilder();
    renderProgressionPad();
    renderReharmonyPanel();
    renderGuitarFretboard();
    renderVoicingPopup();
    renderMiniPiano();
    updateEnharmonicChips();
  }

  function bindGlobalControls() {
    // Enlarged Circle of Fifths Modal
    const wheelMaxBtn = document.getElementById('wheelMaximizeBtn');
    const wheelModal = document.getElementById('wheelModal');
    const wheelModalCloseBtn = document.getElementById('wheelModalCloseBtn');
    if (wheelMaxBtn) {
      wheelMaxBtn.addEventListener('click', openWheelModal);
    }
    if (wheelModalCloseBtn) {
      wheelModalCloseBtn.addEventListener('click', closeWheelModal);
    }
    if (wheelModal) {
      wheelModal.addEventListener('click', (e) => {
        if (e.target === wheelModal) {
          closeWheelModal();
        }
      });
    }

    // Enlarged Modal Diatonic Chords Modal
    const modalChordsMaxBtn = document.getElementById('modalChordsMaxBtn');
    const modalChordsExpandModal = document.getElementById('modalChordsExpandModal');
    const modalChordsExpandCloseBtn = document.getElementById('modalChordsExpandCloseBtn');
    if (modalChordsMaxBtn) {
      modalChordsMaxBtn.addEventListener('click', openModalChordsExpand);
    }
    if (modalChordsExpandCloseBtn) {
      modalChordsExpandCloseBtn.addEventListener('click', closeModalChordsExpand);
    }
    if (modalChordsExpandModal) {
      modalChordsExpandModal.addEventListener('click', (e) => {
        if (e.target === modalChordsExpandModal) {
          closeModalChordsExpand();
        }
      });
    }

    // Sound Toggle
    const soundBtn = document.getElementById('soundToggle');
    const soundLabel = document.getElementById('soundToggleLabel');
    soundBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      soundBtn.classList.toggle('is-active', state.soundEnabled);
      soundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
      soundLabel.textContent = state.soundEnabled ? '사운드 켜짐' : '사운드 꺼짐';
      if (JazzAudio) {
        JazzAudio.setEnabled(state.soundEnabled);
      }
      if (!state.soundEnabled) stopScheduledScale();
    });

    // Top Header Modal Diatonic Chords & Chord Builder Toggles
    document.getElementById('headerModalToggle').addEventListener('click', () => {
      const nextTab = state.activeTab === 'modal' ? 'diatonic' : 'modal';
      setActiveTab(nextTab);
    });

    document.getElementById('headerBuilderToggle').addEventListener('click', () => {
      const nextTab = state.activeTab === 'builder' ? 'diatonic' : 'builder';
      setActiveTab(nextTab);
    });

    const setCoreMiEnabled = (enabled) => {
      state.showCoreMI = Boolean(enabled);
      const isMajorActive = state.mode === 'major';
      const inlineToggle = document.getElementById('modalCoreMiToggle');
      const expandToggle = document.getElementById('modalExpandCoreMiToggle');
      if (inlineToggle) inlineToggle.checked = state.showCoreMI;
      if (expandToggle) expandToggle.checked = state.showCoreMI;
      const inlineWrap = document.getElementById('modalTableWrap');
      const expandWrap = document.getElementById('modalExpandTableWrap');
      if (inlineWrap) inlineWrap.classList.toggle('show-core-mi', isMajorActive && state.showCoreMI);
      if (expandWrap) expandWrap.classList.toggle('show-core-mi', isMajorActive && state.showCoreMI);
    };

    const miToggle = document.getElementById('modalCoreMiToggle');
    const expandMiToggle = document.getElementById('modalExpandCoreMiToggle');
    if (miToggle) {
      miToggle.checked = state.showCoreMI;
      miToggle.addEventListener('change', () => setCoreMiEnabled(miToggle.checked));
    }
    if (expandMiToggle) {
      expandMiToggle.checked = state.showCoreMI;
      expandMiToggle.addEventListener('change', () => setCoreMiEnabled(expandMiToggle.checked));
    }

    // Chord Builder Controls
    document.getElementById('builderAutoPlayToggle').addEventListener('click', () => {
      state.builder.autoPlay = !state.builder.autoPlay;
      renderChordBuilder();
    });

    document.getElementById('builderResetBtn').addEventListener('click', () => {
      state.builder.rootIdx = 0;
      state.builder.qualityIdx = 9; // Δ7
      state.builder.tensions = { ninth: null, eleventh: null, thirteenth: null };
      state.builder.bassIdx = 0;
      state.builder.preferSharp = false;
      state.builder.preferAccidental = null;
      onBuilderChanged(true);
    });

    document.getElementById('builderPlayBtn').addEventListener('click', () => {
      const built = buildChord(state.builder);
      playMidiList(built.midis, 1.95, 0.030);
    });

    // Progression Pad Controls
    const presetSelect = document.getElementById('progPresetSelect');
    if (presetSelect) {
      presetSelect.addEventListener('change', (e) => {
        applyPresetSelection(e.target.value);
      });
    }

    const cyclePreset = (delta) => {
      if (!PROGRESSION_PRESET_LIST.length) return;
      const activeId = state.progression.activePresetId || (presetSelect ? presetSelect.value : '');
      const curIdx = PROGRESSION_PRESET_LIST.findIndex((p) => p.id === activeId);
      const total = PROGRESSION_PRESET_LIST.length;
      const nextIdx = curIdx < 0
        ? (delta >= 0 ? 0 : total - 1)
        : (curIdx + delta + total) % total;
      const nextId = PROGRESSION_PRESET_LIST[nextIdx].id;
      if (presetSelect) {
        presetSelect.value = nextId;
      }
      applyPresetSelection(nextId);
    };

    const prevPresetBtn = document.getElementById('progPresetPrevBtn');
    const nextPresetBtn = document.getElementById('progPresetNextBtn');
    if (prevPresetBtn) {
      prevPresetBtn.addEventListener('click', () => cyclePreset(-1));
    }
    if (nextPresetBtn) {
      nextPresetBtn.addEventListener('click', () => cyclePreset(1));
    }

    document.getElementById('progClearBtn').addEventListener('click', () => {
      stopProgressionPlayback(true);
      state.progression.activePresetId = null;
      state.progression.selectedSlotIdx = -1;
      state.progression.items = [];
      state.reharmony.selectedIdx = 0;
      resetReharmonyState();
      renderChordBuilder();
      renderProgressionPad();
      renderReharmonyPanel();
    });

    const reharmPlayBtn = document.getElementById('reharmPlayBtn');
    if (reharmPlayBtn) {
      reharmPlayBtn.addEventListener('click', () => {
        if (state.progression.isPlaying) {
          stopProgressionPlayback();
        } else {
          startProgressionPlayback();
        }
      });
    }

    const reharmResetAllBtn = document.getElementById('reharmResetAllBtn');
    if (reharmResetAllBtn) {
      reharmResetAllBtn.addEventListener('click', () => {
        const origEntries = Object.entries(state.reharmony.originals);
        if (!origEntries.length) return;
        stopProgressionPlayback(true);
        origEntries.forEach(([idxStr, origSpec]) => {
          const idx = Number(idxStr);
          if (idx >= 0 && idx < state.progression.items.length) {
            state.progression.items[idx] = cloneBuilderSpec(origSpec);
            if (state.progression.selectedSlotIdx === idx) {
              state.builder.rootIdx = origSpec.rootIdx;
              state.builder.qualityIdx = origSpec.qualityIdx;
              state.builder.tensions = cloneBuilderSpec(origSpec).tensions;
              state.builder.bassIdx = origSpec.bassIdx || 0;
            }
          }
        });
        resetReharmonyState();
        renderChordBuilder();
        renderProgressionPad();
        renderReharmonyPanel();
        const targetSpec = state.progression.items[state.reharmony.selectedIdx];
        if (targetSpec) {
          syncReharmonyGuitarFretboard(targetSpec);
          playMidiList(buildChord(targetSpec).midis, 1.95, 0.030);
        }
      });
    }

    document.getElementById('progPlayBtn').addEventListener('click', () => {
      if (state.progression.isPlaying) {
        stopProgressionPlayback();
      } else {
        startProgressionPlayback();
      }
    });

    document.getElementById('progLoopBtn').addEventListener('click', () => {
      state.progression.loop = !state.progression.loop;
      renderProgressionPad();
    });

    document.getElementById('progBeatsSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.beats) return;
      state.progression.beatsPerChord = Number(btn.dataset.beats);
      renderProgressionPad();
    });

    document.getElementById('progBpmRange').addEventListener('input', (e) => {
      state.progression.bpm = Number(e.target.value);
      document.getElementById('progBpmLabel').textContent = String(state.progression.bpm);
    });

    // Right Panel Switcher Tabs
    document.querySelectorAll('.panel-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        setActiveTab(tabBtn.dataset.panelTab);
      });
    });

    // Fixed-position Major / Relative Minor toggles
    document.getElementById('modeBtnMajor').addEventListener('click', () => {
      if (state.mode !== 'major') {
        selectKey(state.positionIndex, 'major', true);
      }
    });

    document.getElementById('modeBtnMinor').addEventListener('click', () => {
      if (state.mode !== 'minor') {
        selectKey(state.positionIndex, 'minor', true);
      }
    });

    // Play Scale button
    document.getElementById('playScaleBtn').addEventListener('click', () => {
      playCurrentScale();
    });

    // Enharmonic switch inside Hero card
    document.getElementById('enhOpt0').addEventListener('click', () => {
      toggleEnharmonicAt(state.positionIndex, 0);
    });
    document.getElementById('enhOpt1').addEventListener('click', () => {
      toggleEnharmonicAt(state.positionIndex, 1);
    });

    // Footer enharmonic quick chips (5, 6, 7 o'clock)
    document.querySelectorAll('.enh-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const pos = Number(chip.dataset.pos);
        toggleEnharmonicAt(pos);
      });
    });

    // Minor scale type switch (Natural / Harmonic)
    document.getElementById('minorTypeSwitchWrap').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.minorType) return;
      state.minorType = btn.dataset.minorType;
      state.selectedChordDegree = null;
      state.activeModalScale = null;
      state.activeSecondaryKey = null;
      state.activeGuitarChord = null;
      state.activeVoicingPopup = null;
      renderAll();
    });

    // Triad / 7th Chord toggle
    document.getElementById('chordTypeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.chordType) return;
      state.chordType = btn.dataset.chordType;
      state.activeModalScale = null;
      state.activeSecondaryKey = null;
      state.activeGuitarChord = null;
      state.activeVoicingPopup = null;
      document.querySelectorAll('#chordTypeSwitch .seg-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.chordType === state.chordType);
      });
      renderAll();
    });

    // Dual-Mode Guitar Fretboard Toggle ('root' | 'scale')
    document.getElementById('fretboardModeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.fbMode) return;
      state.fretboardMode = btn.dataset.fbMode;
      state.activeModalScale = null;
      if (state.fretboardMode === 'scale') {
        state.activeVoicingPopup = null;
      }
      renderGuitarFretboard();
      renderVoicingPopup();
      renderMiniPiano();
    });

    // Dismiss voicing popup on outside click, Escape key, or viewport resize
    document.addEventListener('click', (e) => {
      if (!state.activeVoicingPopup) return;
      const popup = document.getElementById('voicingPopup');
      if (popup.contains(e.target) || e.target.closest('.fret-root-dot')) return;
      state.activeVoicingPopup = null;
      renderGuitarFretboard();
      renderVoicingPopup();
      renderMiniPiano();
    });

    window.addEventListener('resize', () => {
      if (!state.activeVoicingPopup) return;
      state.activeVoicingPopup = null;
      renderGuitarFretboard();
      renderVoicingPopup();
      renderMiniPiano();
    });

    // Keyboard shortcuts: Left/Right arrows rotate around the Circle of Fifths, Up/Down toggle Major/Minor
    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      if (e.key === 'Escape' && state.isModalChordsExpandOpen) {
        closeModalChordsExpand();
        return;
      }
      if (e.key === 'Escape' && state.isWheelModalOpen) {
        closeWheelModal();
        return;
      }
      if (e.key === 'Escape' && state.activeVoicingPopup) {
        state.activeVoicingPopup = null;
        renderGuitarFretboard();
        renderVoicingPopup();
        renderMiniPiano();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectKey(state.positionIndex + 1, state.mode, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectKey(state.positionIndex - 1, state.mode, true);
      } else if (e.key === 'ArrowDown' && state.mode === 'major') {
        e.preventDefault();
        selectKey(state.positionIndex, 'minor', true);
      } else if (e.key === 'ArrowUp' && state.mode === 'minor') {
        e.preventDefault();
        selectKey(state.positionIndex, 'major', true);
      }
    });
  }

  // =========================================================================
  // Init
  // =========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    populatePresetSelect();
    retransposeActivePresetForKey();
    initChordBuilderControls();
    bindGlobalControls();
    renderAll();
    if (state.activeTab === 'reharmony') {
      const targetSpec = state.progression.items[state.reharmony.selectedIdx] || state.progression.items[0];
      if (targetSpec) syncReharmonyGuitarFretboard(targetSpec);
    } else if (state.activeTab === 'builder') {
      syncBuilderGuitarFretboard(buildChord(state.builder));
    }
  });
})();
