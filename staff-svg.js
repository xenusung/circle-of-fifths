/**
 * High-Precision Vector SVG Staff & Key Signature Engraving
 * Draws crisp, bold Treble Clef (G-clef), 5 staff lines, and exact Sharp/Flat positions
 * for both miniature staves on the Circle of Fifths and the detailed inspector staff.
 */

(function (global) {
  'use strict';

  // Standard Treble Clef accidental diatonic positions
  // pos = 0 is top line (F5), step = 1 is one diatonic half-space downward
  // Lines: 0 (F5), 2 (D5), 4 (B4), 6 (G4), 8 (E4)
  // Spaces: -1 (G5), 1 (E5), 3 (C5), 5 (A4), 7 (F4)
  const TREBLE_SHARP_POS = [0, 3, -1, 2, 5, 1, 4]; // F#, C#, G#, D#, A#, E#, B#
  const TREBLE_FLAT_POS  = [4, 1, 5, 2, 6, 3, 7];  // Bb, Eb, Ab, Db, Gb, Cb, Fb

  /**
   * Authentic Bravura (SMuFL standard) vector glyph paths extracted from Steinberg
   * bravura-1.276/redist/svg/Bravura.svg (SIL Open Font License 1.1).
   * Font metrics: units-per-em = 1000, 1 staff space = 250 units, Y-up.
   * For gClef (U+E050), y = 0 sits squarely at the center of the G4 spiral (2nd line).
   * For accidentals (U+E260..U+E263), y = 0 aligns precisely to the target line/space.
   */
  const BRAVURA_GLYPHS = {
    // gClef (U+E050, horiz-adv-x: 671)
    gClef: {
      cx: 335.5,
      d: 'M470 943c-61 0 -133 -96 -133 -252c0 -32 2 -66 6 -92c2 -13 6 -14 13 -8c23 20 47 43 63 59c78 78 111 142 111 211c0 55 -27 82 -60 82zM430 103l49 -285c2 -12 4 -12 16 -6c56 28 94 79 94 142c0 88 -67 156 -148 163c-12 1 -13 -2 -11 -14zM361 262l-21 128 c-2 11 -4 12 -14 4c-47 -38 -93 -75 -153 -142c-83 -94 -93 -173 -93 -232c0 -139 113 -236 288 -236c20 0 40 2 56 5c15 3 16 3 14 14l-50 298c-2 11 -4 12 -20 8c-61 -17 -100 -60 -100 -117c0 -46 30 -89 72 -107c7 -3 15 -6 15 -13c0 -6 -4 -11 -12 -11 c-7 0 -19 3 -27 6c-68 23 -115 87 -115 177c0 85 57 164 145 194c18 6 18 5 15 24zM376 415l25 -145c3 -18 3 -18 29 -18c147 0 241 -113 241 -241c0 -113 -67 -198 -168 -238c-14 -6 -15 -5 -13 -17c11 -62 29 -157 29 -214c0 -170 -130 -200 -197 -200 c-151 0 -190 98 -190 163c0 62 40 115 107 115c61 0 96 -47 96 -102c0 -58 -36 -85 -67 -94c-23 -7 -32 -10 -32 -17c0 -13 26 -29 80 -29c59 0 159 18 159 166c0 47 -15 134 -27 201c-2 12 -4 11 -15 9c-20 -4 -46 -6 -69 -6c-245 0 -364 165 -364 339 c0 107 43 200 112 286c52 64 121 125 185 178c12 10 11 12 9 24c-7 41 -14 106 -14 164c0 104 24 229 98 311c20 22 51 48 65 48c11 0 37 -28 52 -50c41 -60 65 -146 65 -233c0 -113 -50 -232 -134 -324c-19 -21 -40 -42 -56 -57c-6 -6 -8 -7 -6 -19z'
    },
    // accidentalSharp (U+E262, horiz-adv-x: 249)
    accidentalSharp: {
      cx: 124.5,
      d: 'M168 -45c2 9 4 37 4 64s-2 52 -4 57c-2 4 -8 6 -15 6c-25 0 -71 -21 -73 -38c-2 -8 -3 -43 -3 -74c0 -24 1 -46 3 -50c1 -3 6 -5 12 -5c23 0 70 20 76 40zM237 118l-26 -10c-8 -3 -13 -22 -13 -29v-93c0 -12 7 -18 13 -18l26 10c2 1 3 1 5 1c4 0 7 -3 7 -8v-71 c0 -6 -5 -14 -12 -17c0 0 -21 -8 -28 -11s-11 -15 -11 -23v-142c0 -6 -6 -11 -17 -11c-7 0 -13 5 -13 11v125c0 6 -5 18 -13 18c-1 0 -3 -1 -4 -1l-61 -25c-5 -2 -10 -9 -10 -22v-139c0 -6 -7 -11 -17 -11c-7 0 -13 5 -13 11v123c0 5 -5 16 -12 16c-1 0 -2 0 -3 -1 c-9 -3 -23 -9 -23 -9c-1 0 -3 -1 -4 -1c-5 0 -8 3 -8 9v71c0 6 5 14 12 16c0 0 21 9 27 11c6 3 11 12 11 23v99c0 8 -6 18 -13 18c-1 0 -2 -1 -3 -1c-7 -4 -22 -10 -22 -10c-1 0 -3 -1 -4 -1c-5 0 -8 3 -8 9v71c0 6 5 14 12 16c0 0 20 8 26 11s12 13 12 27v135 c0 6 6 11 16 11c7 0 14 -5 14 -11v-120c0 -8 3 -20 12 -20c17 4 51 18 63 25c9 6 12 19 13 29v130c0 6 6 11 16 11c8 0 14 -5 14 -11v-122c0 -8 7 -13 14 -13c5 1 25 9 25 9c2 1 3 1 5 1c4 0 7 -3 7 -8v-71c0 -6 -5 -14 -12 -17z'
    },
    // accidentalFlat (U+E260, horiz-adv-x: 226)
    accidentalFlat: {
      cx: 113,
      d: 'M47 -81c0 -5 2 -15 11 -15c3 0 6 1 10 3c30 19 59 51 72 75c12 21 17 42 17 60c0 19 -6 36 -16 47c-6 7 -15 11 -25 11c-8 0 -17 -2 -26 -7c-14 -8 -40 -30 -44 -42c-1 -4 -2 -16 -2 -32c0 -40 3 -100 3 -100zM12 -170c-8 10 -12 581 -12 581c1 18 17 28 31 28 c10 0 19 -6 19 -17c0 -20 -6 -260 -7 -282c0 -7 4 -14 11 -17c2 -1 3 -1 5 -1c5 0 16 9 22 14c11 7 23 11 34 14c7 2 14 3 21 3c46 -3 90 -39 90 -96c0 -46 -31 -107 -120 -169c-25 -17 -49 -44 -79 -61c0 0 -3 -2 -6 -2s-6 1 -9 5z'
    },
    // accidentalNatural (U+E261, horiz-adv-x: 168)
    accidentalNatural: {
      cx: 84,
      d: 'M37 39v-103c0 -4 5 -6 12 -6c25 0 82 23 82 41v103c0 4 -3 5 -9 5c-24 0 -85 -26 -85 -40zM141 181l15 5c1 1 3 1 4 1c4 0 8 -3 8 -8v-502c0 -7 -6 -12 -12 -12h-13c-7 0 -12 5 -12 12v149c0 8 -7 11 -17 11c-29 0 -85 -24 -99 -30c-1 -1 -3 -1 -3 -1c-1 0 -3 -1 -4 -1 c-5 0 -8 3 -8 9v515c0 7 5 12 12 12h13c6 0 12 -5 12 -12v-167c0 -4 4 -5 10 -5c26 0 90 23 90 23c1 0 2 1 4 1z'
    },
    // accidentalDoubleSharp (U+E263, horiz-adv-x: 250)
    accidentalDoubleSharp: {
      cx: 125,
      d: 'M190 -32h10c17 0 35 -2 40 -7c4 -5 7 -23 7 -40c0 -16 -2 -31 -7 -36c-7 -7 -22 -10 -38 -10c-17 0 -33 4 -40 10c-4 3 -5 20 -5 38c-4 14 -21 46 -34 46s-25 -28 -31 -42c-1 -1 -2 -3 -2 -4c0 -16 -2 -33 -8 -38c-6 -7 -22 -10 -37 -10c-17 0 -33 4 -40 10 c-3 2 -5 20 -5 38s2 35 5 38c6 5 25 7 43 7h10c14 5 46 21 46 34c0 7 -36 27 -47 33c-3 0 -6 -1 -10 -1c-17 0 -35 4 -42 10c-3 3 -5 21 -5 39s2 35 5 37c6 5 24 7 41 7c16 0 32 -2 36 -7c5 -4 8 -22 8 -39c4 -14 20 -47 34 -47c12 0 28 36 33 47c0 18 1 36 5 39 c5 5 23 7 41 7c17 0 33 -2 37 -7s7 -23 7 -40c0 -16 -2 -31 -7 -36c-7 -6 -22 -10 -38 -10c-4 0 -8 1 -12 1c-14 -5 -47 -20 -47 -34c0 -7 36 -27 47 -33z'
    }
  };

  /**
   * Transform a Y-up Bravura SMuFL glyph into SVG space (Y-down), horizontally
   * centered at cx and vertically anchored at refY.
   */
  function renderBravuraGlyph(glyph, cx, refY, d, color, scaleMult) {
    const s = (d / 250) * (scaleMult || 1);
    const tx = cx - glyph.cx * s;
    return `<path d="${glyph.d}" fill="${color}" fill-rule="nonzero" transform="translate(${tx.toFixed(2)},${refY.toFixed(2)}) scale(${s.toFixed(5)},${(-s).toFixed(5)})"/>`;
  }

  function renderSharp(cx, cy, d, color) {
    return renderBravuraGlyph(BRAVURA_GLYPHS.accidentalSharp, cx, cy, d, color, 1.0);
  }

  function renderFlat(cx, cy, d, color) {
    return renderBravuraGlyph(BRAVURA_GLYPHS.accidentalFlat, cx, cy, d, color, 1.0);
  }

  function renderNatural(cx, cy, d, color) {
    return renderBravuraGlyph(BRAVURA_GLYPHS.accidentalNatural, cx, cy, d, color, 1.0);
  }

  function renderDoubleSharp(cx, cy, d, color) {
    return renderBravuraGlyph(BRAVURA_GLYPHS.accidentalDoubleSharp, cx, cy, d, color, 1.0);
  }

  /**
   * Render Bravura Treble Clef (gClef, U+E050) anchored so its lower spiral center
   * sits dead-center on the G4 line (2nd line from bottom: y = topY + 3 * d).
   */
  function renderTrebleClef(cx, g4Y, d, color) {
    return renderBravuraGlyph(BRAVURA_GLYPHS.gClef, cx, g4Y, d, color, 1.0);
  }

  /**
   * Render a large, super-legible miniature staff SVG group centered at (0, 0)
   * for placement inside each outer wedge of the Circle of Fifths wheel.
   */
  function buildMiniStaffGroup(opts) {
    const {
      accidentalType,
      accidentalCount,
      inkColor = '#181A22',
      lineColor = '#565C6E',
      accentColor = '#14161D'
    } = opts;

    // Generous dimensions inside the expanded outer staff ring (r = 256..406)
    const width = 104;
    const d = 6.3; // 4 spaces = 25.2px tall staff — large and unmistakable!
    const halfW = width / 2;
    const topY = -2 * d; // 3rd line (B4) at y = 0
    const g4Y = topY + 3 * d;

    let svg = '<g class="mini-staff">';

    // 5 crisp staff lines
    for (let i = 0; i < 5; i++) {
      const y = (topY + i * d).toFixed(2);
      svg += `<line x1="${(-halfW).toFixed(1)}" y1="${y}" x2="${halfW.toFixed(1)}" y2="${y}" stroke="${lineColor}" stroke-width="1.15"/>`;
    }

    // Crisp start barline
    svg += `<line x1="${(-halfW).toFixed(1)}" y1="${topY.toFixed(2)}" x2="${(-halfW).toFixed(1)}" y2="${(topY + 4 * d).toFixed(2)}" stroke="${lineColor}" stroke-width="1.45"/>`;

    // End barline
    svg += `<line x1="${halfW.toFixed(1)}" y1="${topY.toFixed(2)}" x2="${halfW.toFixed(1)}" y2="${(topY + 4 * d).toFixed(2)}" stroke="${lineColor}" stroke-width="1.35"/>`;

    // Treble Clef
    const clefX = -halfW + 12.2;
    svg += renderTrebleClef(clefX, g4Y, d, inkColor);

    // Key signature accidentals
    if (accidentalType !== 'none' && accidentalCount > 0) {
      const positions = accidentalType === 'sharp' ? TREBLE_SHARP_POS : TREBLE_FLAT_POS;
      const spacing = accidentalCount >= 7 ? 10.2 : (accidentalCount === 6 ? 11.2 : 11.8);
      const startX = clefX + 15.8;

      for (let i = 0; i < accidentalCount; i++) {
        const pos = positions[i];
        const x = startX + i * spacing;
        const y = topY + pos * (d / 2);
        svg += accidentalType === 'sharp'
          ? renderSharp(x, y, d, accentColor)
          : renderFlat(x, y, d, accentColor);
      }
    } else {
      // Double barline on C Major / A Minor (no accidentals)
      svg += `<line x1="${(halfW - 3.6).toFixed(1)}" y1="${topY.toFixed(2)}" x2="${(halfW - 3.6).toFixed(1)}" y2="${(topY + 4 * d).toFixed(2)}" stroke="${lineColor}" stroke-width="1.1"/>`;
      svg += `<line x1="${halfW.toFixed(1)}" y1="${topY.toFixed(2)}" x2="${halfW.toFixed(1)}" y2="${(topY + 4 * d).toFixed(2)}" stroke="${lineColor}" stroke-width="2.1"/>`;
    }

    svg += '</g>';
    return svg;
  }

  /**
   * Render a large, crystal-clear Key Signature + Scale preview SVG for the right detail panel.
   */
  function buildDetailStaffSVG(opts) {
    const {
      accidentalType,
      accidentalCount,
      scaleNotes = [],
      highlightedNoteIndices = [],
      accentColor = '#5882B8',
      inkColor = '#16181F'
    } = opts;

    const width = 440;
    const height = 128;
    const d = 12.8; // Larger, super-clear spacing
    const topY = 34;
    const g4Y = topY + 3 * d;
    const leftX = 14;
    const rightX = width - 14;
    const lineColor = '#555B6D';

    let inner = '';

    // 5 crisp staff lines
    for (let i = 0; i < 5; i++) {
      const y = (topY + i * d).toFixed(2);
      inner += `<line x1="${leftX}" y1="${y}" x2="${rightX}" y2="${y}" stroke="${lineColor}" stroke-width="1.45"/>`;
    }

    // Left barline & right double barline
    inner += `<line x1="${leftX}" y1="${topY}" x2="${leftX}" y2="${topY + 4 * d}" stroke="${lineColor}" stroke-width="2.0"/>`;
    inner += `<line x1="${rightX - 5.2}" y1="${topY}" x2="${rightX - 5.2}" y2="${topY + 4 * d}" stroke="${lineColor}" stroke-width="1.4"/>`;
    inner += `<line x1="${rightX}" y1="${topY}" x2="${rightX}" y2="${topY + 4 * d}" stroke="${lineColor}" stroke-width="3.2"/>`;

    // Treble Clef
    const clefX = leftX + 24;
    inner += renderTrebleClef(clefX, g4Y, d, inkColor);

    // Key Signature
    let sigEndX = clefX + 24;
    if (accidentalType !== 'none' && accidentalCount > 0) {
      const positions = accidentalType === 'sharp' ? TREBLE_SHARP_POS : TREBLE_FLAT_POS;
      const spacing = accidentalCount >= 6 ? 15.5 : 17;
      const startX = clefX + 28;

      for (let i = 0; i < accidentalCount; i++) {
        const pos = positions[i];
        const x = startX + i * spacing;
        const y = topY + pos * (d / 2);
        inner += accidentalType === 'sharp'
          ? renderSharp(x, y, d, inkColor)
          : renderFlat(x, y, d, inkColor);
        sigEndX = x + 13;
      }
    }

    // Ascending scale notes
    if (scaleNotes.length === 7) {
      const notesStartX = Math.max(sigEndX + 22, 152);
      const notesEndX = rightX - 20;
      const noteStepX = (notesEndX - notesStartX) / 7;

      const letterIndex = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
      const firstLetter = scaleNotes[0][0];
      const startStep = firstLetter === 'B' ? -1 : letterIndex[firstLetter];

      const fullScale = [...scaleNotes, scaleNotes[0]];
      const hlSet = new Set(highlightedNoteIndices);

      fullScale.forEach((note, i) => {
        const diatonicStep = startStep + i;
        const pos = 10 - diatonicStep;
        const cx = notesStartX + i * noteStepX;
        const cy = topY + pos * (d / 2);
        const scaleIdx = i % 7;
        const isHighlighted = hlSet.size > 0 && hlSet.has(scaleIdx);
        const isTonic = i === 0 || i === 7;

        // Ledger lines if needed
        if (pos >= 10) {
          for (let lp = 10; lp <= pos; lp += 2) {
            const ly = (topY + lp * (d / 2)).toFixed(2);
            inner += `<line x1="${(cx - 10).toFixed(1)}" y1="${ly}" x2="${(cx + 10).toFixed(1)}" y2="${ly}" stroke="${lineColor}" stroke-width="1.45"/>`;
          }
        }
        if (pos <= -2) {
          for (let lp = -2; lp >= pos; lp -= 2) {
            const ly = (topY + lp * (d / 2)).toFixed(2);
            inner += `<line x1="${(cx - 10).toFixed(1)}" y1="${ly}" x2="${(cx + 10).toFixed(1)}" y2="${ly}" stroke="${lineColor}" stroke-width="1.45"/>`;
          }
        }

        const fill = isHighlighted
          ? accentColor
          : (hlSet.size > 0 ? 'rgba(26, 29, 38, 0.34)' : (isTonic ? accentColor : '#252834'));

        if (isHighlighted) {
          inner += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="10.8" fill="${accentColor}" opacity="0.22"/>`;
        }

        inner += `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="6.2" ry="4.5" transform="rotate(-18 ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${fill}" class="staff-note" data-scale-index="${scaleIdx}"/>`;

        // Courtesy accidental for Harmonic Minor raised 7th
        if (opts.raisedSeventh && i === 6) {
          const acc = note.slice(1);
          if (acc === '♯') {
            inner += renderSharp(cx - 12.6, cy, d * 0.86, accentColor);
          } else if (acc === '') {
            inner += renderNatural(cx - 12.2, cy, d * 0.86, accentColor);
          } else if (acc === '𝄪') {
            inner += renderDoubleSharp(cx - 12.6, cy, d * 0.86, accentColor);
          }
        }
      });
    }

    return `<svg class="detail-staff-svg" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="조표 악보">${inner}</svg>`;
  }

  global.StaffSVG = {
    buildMiniStaffGroup,
    buildDetailStaffSVG
  };
})(window);
