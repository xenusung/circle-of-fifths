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
    noteToKorean,
    getAccidentalList,
    getScaleNotes,
    getDiatonicChords,
    getModalDiatonicTable,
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
    buildVoicingDiagramSVG
  } = window.GuitarVoicings;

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

  const state = {
    positionIndex: 0, // 0..11 (0 = 12 o'clock C / Am)
    mode: 'major', // 'major' | 'minor'
    activeTab: savedTab === 'diatonic' ? 'diatonic' : 'modal', // 'diatonic' | 'modal'
    modalMajorPosIndex: 0, // Updated ONLY when a Major key is selected
    selectedModalCellKey: null, // e.g. 'dorian:2'
    chordType: 'triad', // 'triad' | 'seventh'
    minorType: 'natural', // 'natural' | 'harmonic'
    selectedChordDegree: null, // 1..7 or null
    activeGuitarChord: null, // { symbol, root, qualityKey, roman, source }
    activeVoicingPopup: null, // { rootString, rootFret, formIndex, anchorRect }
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
    document.querySelectorAll('.note-pill.is-playing, .modal-chord-card.is-playing').forEach((el) => {
      el.classList.remove('is-playing');
    });
  }

  function playCurrentScale() {
    stopScheduledScale();
    if (!state.soundEnabled || !JazzAudio) return;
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
    svg += `<g class="center-play-btn" id="centerPlayBtn" tabindex="0" role="button" aria-label="스케일 재생">`;
    svg += `<rect x="${CX - 43}" y="${CY + 36}" width="86" height="27" rx="13.5"/>`;
    svg += `<text x="${CX}" y="${CY + 50}" text-anchor="middle" dominant-baseline="central">▶ 스케일</text>`;
    svg += `</g>`;
    svg += `</g>`;

    svg += '</svg>';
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

    const centerPlayBtn = document.getElementById('centerPlayBtn');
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
      const btn = document.getElementById(`enhBtn${posIdx}`);
      if (!btn) return;
      const pos = CIRCLE_POSITIONS[posIdx];
      const activeVarIdx = state.variantByPos[posIdx];
      const v0 = pos.variants[0];
      const v1 = pos.variants[1];
      btn.innerHTML = activeVarIdx === 0
        ? `<strong>${v0.majorLabel}</strong> / ${v1.majorLabel}`
        : `${v0.majorLabel} / <strong>${v1.majorLabel}</strong>`;
      btn.classList.toggle('is-alt', activeVarIdx === 1);
    });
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
    document.getElementById('modeBadge').textContent = isMajor ? '장조 · Major' : '단조 · Minor';
    document.getElementById('keyTitle').textContent = isMajor
      ? `${variant.majorLabel} Major`
      : `${variant.minorLabel} (${variant.minorLabel.replace('m', '')} Minor)`;
    document.getElementById('keyKo').textContent = isMajor ? variant.majorKo : variant.minorKo;

    const relBtn = document.getElementById('relativeJumpBtn');
    relBtn.textContent = isMajor
      ? `나란한단조 ${variant.minorLabel} ↗`
      : `나란한장조 ${variant.majorLabel} ↗`;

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
        state.activeVoicingPopup = null;

        if (isTurningOn) {
          state.activeGuitarChord = {
            symbol: chordObj.symbol,
            root: chordObj.root,
            qualityKey: normalizeChordQuality(chordObj, state.chordType === 'seventh'),
            roman: chordObj.roman,
            source: 'diatonic'
          };
        } else {
          state.activeGuitarChord = null;
        }

        playChordNotes(chordObj.tones);
        renderAll();
      });
    });
  }

  // =========================================================================
  // Modal Diatonic Chords Panel Renderer (Major Key Exclusive)
  // =========================================================================
  function renderTabState() {
    const isModalTab = state.activeTab === 'modal';
    document.getElementById('appShell').classList.toggle('is-modal-mode', isModalTab);
    document.getElementById('workspaceGrid').classList.toggle('is-modal-mode', isModalTab);

    document.getElementById('diatonicTabView').classList.toggle('hidden', isModalTab);
    document.getElementById('modalTabView').classList.toggle('hidden', !isModalTab);

    const btnDiatonic = document.getElementById('tabBtnDiatonic');
    const btnModal = document.getElementById('tabBtnModal');
    const headerShortcut = document.getElementById('headerModalToggle');

    btnDiatonic.classList.toggle('is-active', !isModalTab);
    btnDiatonic.setAttribute('aria-selected', String(!isModalTab));

    btnModal.classList.toggle('is-active', isModalTab);
    btnModal.setAttribute('aria-selected', String(isModalTab));

    headerShortcut.classList.toggle('is-active', isModalTab);
  }

  function playModalRowSequence(rowObj) {
    if (state.mode !== 'major') return;
    stopScheduledScale();
    const stepMs = 480;

    rowObj.cells.forEach((cell, i) => {
      const cellKey = `${rowObj.id}:${cell.colIdx}`;
      const timer = setTimeout(() => {
        playMidiList(cell.midis, i === rowObj.cells.length - 1 ? 1.9 : 0.72, 0.030);
        document.querySelectorAll('.modal-chord-card.is-playing').forEach((el) => el.classList.remove('is-playing'));
        const btn = document.querySelector(`.modal-chord-card[data-cell-key="${cellKey}"]`);
        if (btn) btn.classList.add('is-playing');

        if (i === rowObj.cells.length - 1) {
          const clearTimer = setTimeout(() => {
            if (btn) btn.classList.remove('is-playing');
          }, 520);
          scaleTimers.push(clearTimer);
        }
      }, i * stepMs);
      scaleTimers.push(timer);
    });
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
        const modeTitleHtml = row.sub
          ? `${row.title}<span class="mode-sub">${row.sub}</span>`
          : `${row.title}`;

        const chordCardsHtml = row.cells
          .map((c) => {
            const cellKey = `${row.id}:${c.colIdx}`;
            const isSel = isMajorActive && state.selectedModalCellKey === cellKey;
            return (
              `<button type="button" class="modal-chord-card ${isSel ? 'is-selected' : ''}" ` +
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
          `<button type="button" class="modal-mode-label" data-row-id="${row.id}" ${!isMajorActive ? 'disabled tabindex="-1"' : ''} title="${row.title} 7화음 연속 듣기">${modeTitleHtml}</button>` +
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
          state.selectedChordDegree = null;
          state.activeVoicingPopup = null;

          if (isTurningOn) {
            state.activeGuitarChord = {
              symbol: cellObj.symbol,
              root: cellObj.root,
              qualityKey: normalizeChordQuality(cellObj.suffix, true),
              roman: cellObj.roman,
              source: 'modal'
            };
          } else {
            state.activeGuitarChord = null;
          }

          playMidiList(cellObj.midis, 1.95, 0.030);
          renderAll();
        });
      });

      modesList.querySelectorAll('.modal-mode-label').forEach((th) => {
        th.addEventListener('click', () => {
          const rowObj = rows.find((r) => r.id === th.dataset.rowId);
          if (rowObj) playModalRowSequence(rowObj);
        });
      });
    }
  }

  // =========================================================================
  // Guitar Root-Explorer Fretboard (Stage 1) & Voicing Popup (Stage 2)
  // =========================================================================
  function renderGuitarFretboard() {
    const card = document.getElementById('guitarFretboardCard');
    const wrap = document.getElementById('guitarFretboardWrap');
    const badge = document.getElementById('guitarChordBadge');
    const sub = document.getElementById('guitarFretboardSub');

    if (!state.activeGuitarChord) {
      card.classList.add('hidden');
      wrap.innerHTML = '';
      return;
    }

    const { symbol, root, qualityKey } = state.activeGuitarChord;
    const pal = getActivePalette();
    const rootPositions = getRootPositions(root);
    const activeRootKey = state.activeVoicingPopup
      ? `${state.activeVoicingPopup.rootString}:${state.activeVoicingPopup.rootFret}`
      : null;

    card.classList.remove('hidden');
    badge.textContent = symbol;
    sub.textContent = `${QUALITY_LABEL_KO[qualityKey] || qualityKey} · 6·5·4번줄 근음(${root})을 클릭해 보이싱 확인`;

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
          renderGuitarFretboard();
          renderVoicingPopup();
          return;
        }

        const anchorRect = dot.getBoundingClientRect();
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

    if (!state.activeGuitarChord || !state.activeVoicingPopup) {
      popup.classList.add('hidden');
      popup.innerHTML = '';
      return;
    }

    const { symbol, root, qualityKey } = state.activeGuitarChord;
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
      });
    }
  }

  function setActiveTab(tabName) {
    state.activeTab = tabName === 'modal' ? 'modal' : 'diatonic';
    try {
      sessionStorage.setItem('cof_active_tab', state.activeTab);
    } catch (_) {
      // ignore storage errors
    }
    renderTabState();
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
    state.selectedChordDegree = null;
    state.selectedModalCellKey = null;
    state.activeGuitarChord = null;
    state.activeVoicingPopup = null;

    // Update Modal Diatonic Chords key ONLY when a Major (장조) key is selected
    if (nextMode === 'major') {
      state.modalMajorPosIndex = nextPos;
    }

    renderAll();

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

    if (state.positionIndex !== posIndex) {
      state.positionIndex = posIndex;
      state.selectedChordDegree = null;
      state.selectedModalCellKey = null;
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
    renderGuitarFretboard();
    renderVoicingPopup();
    updateEnharmonicChips();
  }

  function bindGlobalControls() {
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

    // Top Header Modal Diatonic Chords Toggle
    document.getElementById('headerModalToggle').addEventListener('click', () => {
      const nextTab = state.activeTab === 'modal' ? 'diatonic' : 'modal';
      setActiveTab(nextTab);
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

    // Relative Major/Minor jump
    document.getElementById('relativeJumpBtn').addEventListener('click', () => {
      const nextMode = state.mode === 'major' ? 'minor' : 'major';
      selectKey(state.positionIndex, nextMode, true);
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
      state.activeGuitarChord = null;
      state.activeVoicingPopup = null;
      renderAll();
    });

    // Triad / 7th Chord toggle
    document.getElementById('chordTypeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.chordType) return;
      state.chordType = btn.dataset.chordType;
      state.activeGuitarChord = null;
      state.activeVoicingPopup = null;
      document.querySelectorAll('#chordTypeSwitch .seg-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.chordType === state.chordType);
      });
      renderAll();
    });

    // Close Fretboard Explorer card
    document.getElementById('closeFretboardBtn').addEventListener('click', () => {
      state.activeGuitarChord = null;
      state.activeVoicingPopup = null;
      state.selectedChordDegree = null;
      state.selectedModalCellKey = null;
      renderAll();
    });

    // Dismiss voicing popup on outside click, Escape key, or viewport resize
    document.addEventListener('click', (e) => {
      if (!state.activeVoicingPopup) return;
      const popup = document.getElementById('voicingPopup');
      if (popup.contains(e.target) || e.target.closest('.fret-root-dot')) return;
      state.activeVoicingPopup = null;
      renderGuitarFretboard();
      renderVoicingPopup();
    });

    window.addEventListener('resize', () => {
      if (!state.activeVoicingPopup) return;
      state.activeVoicingPopup = null;
      renderGuitarFretboard();
      renderVoicingPopup();
    });

    // Keyboard shortcuts: Left/Right arrows rotate around the Circle of Fifths, Up/Down toggle Major/Minor
    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape' && state.activeVoicingPopup) {
        state.activeVoicingPopup = null;
        renderGuitarFretboard();
        renderVoicingPopup();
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
    bindGlobalControls();
    renderAll();
  });
})();
