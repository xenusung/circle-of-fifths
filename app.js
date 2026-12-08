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
    noteToPitchClass,
    noteToKorean,
    getAccidentalList,
    getScaleNotes,
    getDiatonicChords,
    getModalDiatonicTable,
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
    TENSION_GROUPS,
    BASS_OPTIONS,
    PROGRESSION_PRESETS,
    buildChord
  } = window.ChordBuilder;

  function cloneBuilderSpec(spec) {
    return {
      rootIdx: spec.rootIdx,
      qualityIdx: spec.qualityIdx,
      tensions: {
        ninth: spec.tensions ? spec.tensions.ninth : null,
        eleventh: spec.tensions ? spec.tensions.eleventh : null,
        thirteenth: spec.tensions ? spec.tensions.thirteenth : null
      },
      bassIdx: spec.bassIdx || 0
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

  const initialPreset = PROGRESSION_PRESETS['ii-v-i'].items.map(cloneBuilderSpec);

  const state = {
    positionIndex: 0, // 0..11 (0 = 12 o'clock C / Am)
    mode: 'major', // 'major' | 'minor'
    activeTab: ['diatonic', 'modal', 'builder'].includes(savedTab) ? savedTab : 'modal',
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
    builder: {
      rootIdx: 0, // C
      qualityIdx: 9, // Δ7 (Maj7)
      tensions: { ninth: null, eleventh: null, thirteenth: null },
      bassIdx: 0, // Root
      autoPlay: true
    },
    progression: {
      items: initialPreset,
      isPlaying: false,
      loop: true,
      bpm: 96,
      beatsPerChord: 2,
      activeStepIdx: -1,
      selectedSlotIdx: -1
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
    document.body.style.overflow = '';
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
          `<span class="sec-dom-roman">${item.roman}</span>` +
          `<span class="sec-dom-dest">→ ${item.targetLabel}</span>` +
          `</div>` +
          `${primaryHtml}` +
          `<button type="button" class="sec-dom-btn ${isSubActive ? 'is-active' : ''}" data-sec-key="${subKey}" title="${item.targetLabel} 트라이톤 대리코드 (${item.subSymbol} (${item.subDegreeRoman})) 재생">${item.subSymbol} (${item.subDegreeRoman})</button>` +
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
    const isDiatonicTab = state.activeTab === 'diatonic';

    document.getElementById('diatonicTabView').classList.toggle('hidden', !isDiatonicTab);
    document.getElementById('modalTabView').classList.toggle('hidden', !isModalTab);
    document.getElementById('builderTabView').classList.toggle('hidden', !isBuilderTab);

    const btnDiatonic = document.getElementById('tabBtnDiatonic');
    const btnModal = document.getElementById('tabBtnModal');
    const btnBuilder = document.getElementById('tabBtnBuilder');
    const headerModal = document.getElementById('headerModalToggle');
    const headerBuilder = document.getElementById('headerBuilderToggle');

    btnDiatonic.classList.toggle('is-active', isDiatonicTab);
    btnDiatonic.setAttribute('aria-selected', String(isDiatonicTab));

    btnModal.classList.toggle('is-active', isModalTab);
    btnModal.setAttribute('aria-selected', String(isModalTab));

    btnBuilder.classList.toggle('is-active', isBuilderTab);
    btnBuilder.setAttribute('aria-selected', String(isBuilderTab));

    headerModal.classList.toggle('is-active', isModalTab);
    headerBuilder.classList.toggle('is-active', isBuilderTab);
  }

  function renderModalDiatonicPanel() {
    const isMajorActive = state.mode === 'major';
    const majorVariant = getVariantForPos(state.modalMajorPosIndex);
    const currentVariant = getActiveVariant();
    const rows = getModalDiatonicTable(majorVariant);

    const keyBadge = document.getElementById('modalKeyBadge');
    const banner = document.getElementById('modalDisabledBanner');
    const disabledMsg = document.getElementById('modalDisabledMsg');
    const switchMajorBtn = document.getElementById('modalSwitchToMajorBtn');
    const tableWrap = document.getElementById('modalTableWrap');
    const modesList = document.getElementById('modalModesList');
    const miToggle = document.getElementById('modalCoreMiToggle');

    tableWrap.classList.toggle('show-core-mi', state.showCoreMI);
    if (miToggle) {
      miToggle.checked = state.showCoreMI;
    }

    if (isMajorActive) {
      keyBadge.textContent = `1도(I) 기준: ${majorVariant.majorLabel} Major (${majorVariant.majorKo})`;
      keyBadge.classList.remove('is-disabled-badge');
      banner.classList.add('hidden');
      tableWrap.classList.remove('is-disabled');
    } else {
      keyBadge.textContent = `비활성화됨 · 이전 장조: ${majorVariant.majorLabel} Major`;
      keyBadge.classList.add('is-disabled-badge');
      banner.classList.remove('hidden');
      disabledMsg.textContent = `현재 안쪽 단조(${currentVariant.minorLabel})가 선택되어 모달 다이아토닉 표가 작동하지 않습니다. 바깥쪽 장조(Major) 키를 클릭해 주세요.`;
      switchMajorBtn.textContent = `나란한장조 ${currentVariant.majorLabel} Major 선택 →`;
      tableWrap.classList.add('is-disabled');
    }

    modesList.innerHTML = rows
      .map((row) => {
        const isModeSel =
          isMajorActive &&
          state.activeModalScale &&
          state.activeModalScale.modeId === row.id;
        const modeTitleHtml = row.sub
          ? `<span class="modal-mode-title">${row.title} <span class="mode-sub">${row.sub}</span></span>`
          : `<span class="modal-mode-title">${row.title}</span>`;
        const modeNotesHtml = `<span class="modal-mode-notes">${row.scaleNotes.join(' ')}</span>`;

        const chordCardsHtml = row.cells
          .map((c) => {
            const cellKey = `${row.id}:${c.colIdx}`;
            const isCoreMI = CORE_MI_CELL_KEYS.has(cellKey);
            const isSel = isMajorActive && state.selectedModalCellKey === cellKey;
            return (
              `<button type="button" class="modal-chord-card ${isCoreMI ? 'is-core-mi' : ''} ${isSel ? 'is-selected' : ''}" ` +
              `data-row-id="${row.id}" data-col-idx="${c.colIdx}" data-cell-key="${cellKey}" ` +
              `${!isMajorActive ? 'disabled tabindex="-1"' : ''} ` +
              `title="${row.title} · ${c.roman} → ${c.symbol} 듣기">` +
              `<span class="modal-card-roman">${c.roman}</span>` +
              `<span class="modal-card-symbol">${c.symbol}</span>` +
              `</button>`
            );
          })
          .join('');

        return (
          `<div class="modal-mode-row">` +
          `<button type="button" class="modal-mode-label ${isModeSel ? 'is-selected' : ''}" data-row-id="${row.id}" ${!isMajorActive ? 'disabled tabindex="-1"' : ''} title="${row.title} 스케일 피아노 건반 표시">${modeTitleHtml}${modeNotesHtml}</button>` +
          `<div class="modal-chords-grid">${chordCardsHtml}</div>` +
          `</div>`
        );
      })
      .join('');

    if (isMajorActive) {
      modesList.querySelectorAll('.modal-chord-card').forEach((btn) => {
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

      modesList.querySelectorAll('.modal-mode-label').forEach((th) => {
        th.addEventListener('click', () => {
          const rowObj = rows.find((r) => r.id === th.dataset.rowId);
          if (!rowObj) return;
          state.activeModalScale = {
            modeId: rowObj.id,
            title: rowObj.title,
            keyRoot: majorVariant.majorLabel,
            notes: rowObj.scaleNotes.slice()
          };
          modesList.querySelectorAll('.modal-mode-label').forEach((el) => {
            el.classList.toggle('is-selected', el.dataset.rowId === rowObj.id);
          });
          renderMiniPiano();
        });
      });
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
      const scaleNotes = getScaleNotes(variant, state.mode, state.minorType);
      const keyLabel = state.mode === 'major' ? `${variant.majorLabel} Major` : variant.minorLabel;

      badge.textContent = keyLabel;
      sub.textContent = '선택 키 스케일 구성음 · 음표 클릭 시 기타 단음 재생';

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
  // Tab 3: Wheel-Picker Chord Builder & Progression Pad
  // =========================================================================
  const WHEEL_ITEM_HEIGHT = 34;
  let progressionTimer = null;

  function populateWheelTrack(trackId, options, kind) {
    const track = document.getElementById(trackId);
    if (!track) return;
    track.innerHTML = options
      .map((opt, idx) =>
        `<button type="button" class="wheel-item" tabindex="-1" data-wheel-kind="${kind}" data-wheel-idx="${idx}">${opt.label}</button>`
      )
      .join('');
  }

  function updateWheelColumn(trackId, selectedIdx) {
    const track = document.getElementById(trackId);
    if (!track) return;
    if (track.parentElement) {
      track.parentElement.scrollTop = 0;
    }
    const offsetY = (2 - selectedIdx) * WHEEL_ITEM_HEIGHT;
    track.style.transform = `translateY(${offsetY}px)`;

    track.querySelectorAll('.wheel-item').forEach((el, idx) => {
      const delta = idx - selectedIdx;
      const absDelta = Math.abs(delta);
      el.classList.toggle('is-selected', absDelta === 0);
      el.classList.toggle('is-near', absDelta === 1);
      el.classList.toggle('is-far', absDelta === 2);
      el.classList.toggle('is-hidden-drum', absDelta >= 3);

      if (absDelta === 0) {
        el.style.transform = 'rotateX(0deg) scale(1.06)';
        el.style.opacity = '1';
      } else if (absDelta === 1) {
        const angle = delta < 0 ? 26 : -26;
        const nudgeY = delta < 0 ? 3 : -3;
        el.style.transform = `translateY(${nudgeY}px) rotateX(${angle}deg) scale(0.90)`;
        el.style.opacity = '0.68';
      } else if (absDelta === 2) {
        const angle = delta < 0 ? 50 : -50;
        const nudgeY = delta < 0 ? 10 : -10;
        el.style.transform = `translateY(${nudgeY}px) rotateX(${angle}deg) scale(0.76)`;
        el.style.opacity = '0.34';
      } else {
        const angle = delta < 0 ? 68 : -68;
        const nudgeY = delta < 0 ? 14 : -14;
        el.style.transform = `translateY(${nudgeY}px) rotateX(${angle}deg) scale(0.64)`;
        el.style.opacity = '0';
      }
    });
  }

  function initWheelPickers() {
    populateWheelTrack('wheelTrackRoot', ROOT_OPTIONS, 'root');
    populateWheelTrack('wheelTrackQuality', QUALITY_OPTIONS, 'quality');
    populateWheelTrack('wheelTrackBass', BASS_OPTIONS, 'bass');

    let suppressClickUntil = 0;

    const getIndex = (kind) => {
      if (kind === 'root') return state.builder.rootIdx;
      if (kind === 'quality') return state.builder.qualityIdx;
      return state.builder.bassIdx;
    };

    const setIndex = (kind, nextIdx) => {
      if (kind === 'root') {
        const len = ROOT_OPTIONS.length;
        state.builder.rootIdx = ((nextIdx % len) + len) % len;
      } else if (kind === 'quality') {
        state.builder.qualityIdx = Math.max(0, Math.min(QUALITY_OPTIONS.length - 1, nextIdx));
      } else {
        state.builder.bassIdx = Math.max(0, Math.min(BASS_OPTIONS.length - 1, nextIdx));
      }
      onBuilderChanged(true);
    };

    // Click any item inside a wheel track to snap to it
    ['wheelTrackRoot', 'wheelTrackQuality', 'wheelTrackBass'].forEach((trackId) => {
      const track = document.getElementById(trackId);
      if (!track) return;
      track.addEventListener('click', (e) => {
        if (Date.now() < suppressClickUntil) return;
        const btn = e.target.closest('.wheel-item');
        if (!btn) return;
        setIndex(btn.dataset.wheelKind, Number(btn.dataset.wheelIdx));
      });
    });

    // ▲ / ▼ step buttons
    document.querySelectorAll('.wheel-step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [kind, deltaStr] = btn.dataset.wheelStep.split(':');
        const delta = Number(deltaStr);
        setIndex(kind, getIndex(kind) + delta);
      });
    });

    // Mouse-wheel drum scrolling, touch/pointer drag, and keyboard arrows on viewport
    document.querySelectorAll('.wheel-viewport').forEach((vp) => {
      let lastStepAt = 0;
      vp.addEventListener('wheel', (e) => {
        e.preventDefault();
        const now = Date.now();
        if (now - lastStepAt < 55) return;
        if (Math.abs(e.deltaY) < 4) return;
        lastStepAt = now;
        const kind = vp.dataset.wheelKind;
        const dir = e.deltaY > 0 ? 1 : -1;
        setIndex(kind, getIndex(kind) + dir);
      }, { passive: false });

      let dragPointerId = null;
      let dragStartY = 0;
      let dragStartIdx = 0;
      let lastAppliedIdx = 0;
      let didDrag = false;
      let hasCaptured = false;

      vp.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        dragPointerId = e.pointerId;
        dragStartY = e.clientY;
        const kind = vp.dataset.wheelKind;
        dragStartIdx = getIndex(kind);
        lastAppliedIdx = dragStartIdx;
        didDrag = false;
        hasCaptured = false;
        vp.classList.add('is-dragging');
      });

      vp.addEventListener('pointermove', (e) => {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        const dy = dragStartY - e.clientY;
        if (!didDrag && Math.abs(dy) >= 6) {
          didDrag = true;
          if (!hasCaptured && vp.setPointerCapture) {
            try {
              vp.setPointerCapture(e.pointerId);
              hasCaptured = true;
            } catch (_) {
              // ignore pointer capture errors
            }
          }
        }
        if (!didDrag) return;
        const kind = vp.dataset.wheelKind;
        const targetRawIdx = dragStartIdx + Math.round(dy / 28);
        if (targetRawIdx !== lastAppliedIdx) {
          lastAppliedIdx = targetRawIdx;
          setIndex(kind, targetRawIdx);
        }
      });

      const endDrag = (e) => {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        if (didDrag) {
          suppressClickUntil = Date.now() + 260;
        }
        if (hasCaptured && vp.releasePointerCapture) {
          try {
            vp.releasePointerCapture(e.pointerId);
          } catch (_) {
            // ignore release errors
          }
        }
        dragPointerId = null;
        didDrag = false;
        hasCaptured = false;
        vp.classList.remove('is-dragging');
      };

      vp.addEventListener('pointerup', endDrag);
      vp.addEventListener('pointercancel', endDrag);

      vp.addEventListener('keydown', (e) => {
        const kind = vp.dataset.wheelKind;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          setIndex(kind, getIndex(kind) + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          setIndex(kind, getIndex(kind) - 1);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const built = buildChord(state.builder);
          playMidiList(built.midis, 1.95, 0.030);
        }
      });
    });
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

  function syncBuilderGuitarFretboard(built) {
    if (state.activeTab !== 'builder') return;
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
        source: 'builder'
      };
    } else {
      state.activeGuitarChord = {
        symbol: built.symbol,
        root: built.rootNote,
        qualityKey: 'maj7',
        midis: built.midis,
        roman: null,
        source: 'builder'
      };
    }
    renderGuitarFretboard();
    renderVoicingPopup();
    renderMiniPiano();
    flashFretboardCard();
  }

  function onBuilderChanged(shouldAutoPlay) {
    const selIdx = state.progression.selectedSlotIdx;
    if (selIdx >= 0 && selIdx < state.progression.items.length) {
      state.progression.items[selIdx] = cloneBuilderSpec(state.builder);
      renderProgressionPad();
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

    // Update wheel positions
    updateWheelColumn('wheelTrackRoot', state.builder.rootIdx);
    updateWheelColumn('wheelTrackQuality', state.builder.qualityIdx);
    updateWheelColumn('wheelTrackBass', state.builder.bassIdx);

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
      keyBadge: state.mode === 'major' ? variant.majorLabel : variant.minorLabel
    };
  }

  function transposeBuilderSpec(spec, semitones) {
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
    return {
      rootIdx: nextRootIdx >= 0 ? nextRootIdx : 0,
      qualityIdx: spec.qualityIdx,
      tensions: {
        ninth: spec.tensions ? spec.tensions.ninth : null,
        eleventh: spec.tensions ? spec.tensions.eleventh : null,
        thirteenth: spec.tensions ? spec.tensions.thirteenth : null
      },
      bassIdx: nextBassIdx
    };
  }

  function renderProgressionPad() {
    const items = state.progression.items;
    document.getElementById('progCountBadge').textContent = `${items.length} / 16`;
    const presetLabel = document.getElementById('progPresetLabel');
    if (presetLabel) {
      presetLabel.textContent = `프리셋 (${getActiveTonicInfo().keyBadge})`;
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

    const grid = document.getElementById('progressionGrid');
    const slotsHtml = items
      .map((spec, idx) => {
        const built = buildChord(spec);
        const isSelected = state.progression.selectedSlotIdx === idx;
        const isPlaying = state.progression.isPlaying && state.progression.activeStepIdx === idx;
        return (
          `<div class="prog-slot-card ${isSelected ? 'is-selected' : ''} ${isPlaying ? 'is-playing' : ''}" data-prog-idx="${idx}" tabindex="0" role="button" aria-pressed="${isSelected}" title="${built.symbol} 선택 및 불러오기">` +
          `<span class="prog-slot-num">${idx + 1}</span>` +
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
        state.progression.items.splice(idx, 1);
        if (state.progression.selectedSlotIdx === idx) {
          state.progression.selectedSlotIdx = -1;
        } else if (state.progression.selectedSlotIdx > idx) {
          state.progression.selectedSlotIdx -= 1;
        }
        renderProgressionPad();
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
    state.progression.items.push(cloneBuilderSpec(state.builder));
    state.progression.selectedSlotIdx = state.progression.items.length - 1;
    renderProgressionPad();
    const built = buildChord(state.builder);
    playMidiList(built.midis, 1.95, 0.030);
  }

  function setActiveTab(tabName) {
    const next = ['diatonic', 'modal', 'builder'].includes(tabName) ? tabName : 'diatonic';
    if (state.activeTab === 'modal' && next !== 'modal' && state.activeModalScale) {
      state.activeModalScale = null;
      renderMiniPiano();
    }
    if (state.activeTab === 'builder' && next !== 'builder') {
      stopProgressionPlayback();
      if (state.activeGuitarChord && state.activeGuitarChord.source === 'builder') {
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
    renderTabState();
    if (next === 'builder') {
      const built = buildChord(state.builder);
      syncBuilderGuitarFretboard(built);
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

    // Update Modal Diatonic Chords key ONLY when a Major (장조) key is selected
    if (nextMode === 'major') {
      state.modalMajorPosIndex = nextPos;
    }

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

    const miToggle = document.getElementById('modalCoreMiToggle');
    if (miToggle) {
      miToggle.checked = state.showCoreMI;
      miToggle.addEventListener('change', () => {
        state.showCoreMI = miToggle.checked;
        const tableWrap = document.getElementById('modalTableWrap');
        if (tableWrap) {
          tableWrap.classList.toggle('show-core-mi', state.showCoreMI);
        }
      });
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
      onBuilderChanged(true);
    });

    document.getElementById('builderPlayBtn').addEventListener('click', () => {
      const built = buildChord(state.builder);
      playMidiList(built.midis, 1.95, 0.030);
    });

    // Progression Pad Controls
    document.querySelectorAll('.prog-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PROGRESSION_PRESETS[btn.dataset.preset];
        if (!preset) return;
        stopProgressionPlayback(true);
        const { tonicPc } = getActiveTonicInfo();
        const basePc = typeof preset.basePc === 'number' ? preset.basePc : 0;
        const shift = ((tonicPc - basePc) % 12 + 12) % 12;
        state.progression.selectedSlotIdx = -1;
        state.progression.items = preset.items.map((item) => transposeBuilderSpec(item, shift));
        renderChordBuilder();
        renderProgressionPad();
      });
    });

    document.getElementById('progClearBtn').addEventListener('click', () => {
      stopProgressionPlayback(true);
      state.progression.selectedSlotIdx = -1;
      state.progression.items = [];
      renderChordBuilder();
      renderProgressionPad();
    });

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

    // Quick switch to relative Major inside the Minor-disabled banner
    document.getElementById('modalSwitchToMajorBtn').addEventListener('click', () => {
      selectKey(state.positionIndex, 'major', true);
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
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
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
    initWheelPickers();
    bindGlobalControls();
    renderAll();
  });
})();
