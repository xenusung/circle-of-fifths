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
   * Classic smooth Treble Clef SVG path designed in a coordinate box where:
   * - G4 (2nd line from bottom, pos = 6) sits at y = 0
   * - Staff line spacing d = 10 units (so F5 = -30, D5 = -20, B4 = -10, G4 = 0, E4 = +10)
   */
  const TREBLE_CLEF_PATH = [
    'M 1.4 13.8',
    'C -4.6 13.8 -8.2 9.4 -8.2 4.6',
    'C -8.2 -1.2 -3.4 -5.8 2.4 -11.4',
    'C 6.0 -14.8 8.2 -19.0 8.2 -24.2',
    'C 8.2 -29.8 5.2 -34.8 1.6 -36.8',
    'C -0.8 -32.6 -2.2 -26.2 -1.8 -18.8',
    'L 2.2 18.8',
    'C 2.7 23.8 -0.2 27.6 -4.6 27.6',
    'C -8.0 27.6 -10.4 25.0 -10.4 21.8',
    'C -10.4 19.2 -8.4 17.2 -5.8 17.2',
    'C -3.4 17.2 -1.8 19.0 -1.8 21.2',
    'C -1.8 23.0 -3.0 24.4 -4.6 24.8',
    'C -2.0 25.4 0.6 22.8 0.2 18.6',
    'L -3.6 -18.2',
    'C -4.6 -27.4 -2.2 -35.8 2.4 -41.2',
    'C 7.6 -37.2 10.6 -30.6 10.6 -23.6',
    'C 10.6 -16.8 7.6 -11.4 2.8 -6.8',
    'C -2.0 -2.2 -5.6 1.2 -5.6 5.4',
    'C -5.6 9.4 -2.6 12.2 1.8 12.2',
    'C 6.0 12.2 8.8 9.2 8.8 5.2',
    'C 8.8 1.6 6.2 -1.2 2.6 -1.2',
    'C -0.4 -1.2 -2.6 0.8 -2.6 3.6',
    'C -2.6 5.4 -1.4 7.0 0.2 7.6',
    'C -2.6 7.4 -4.6 5.2 -4.6 2.4',
    'C -4.6 -1.4 -1.4 -4.0 3.0 -4.0',
    'C 7.8 -4.0 11.4 -0.2 11.4 4.8',
    'C 11.4 10.2 7.0 13.8 1.4 13.8 Z'
  ].join(' ');

  /**
   * Build crisp, bold SVG markup for a Sharp (♯) centered precisely at (cx, cy).
   */
  function renderSharp(cx, cy, d, color) {
    const s = d / 10;
    const dx = 2.0 * s;
    const stemTop = -10.8 * s;
    const stemBot = 10.8 * s;
    const barW = 4.9 * s;
    const barY = 3.0 * s;
    const slant = 1.35 * s;
    const stemW = Math.max(1.15, 1.45 * s);
    const barStroke = Math.max(1.8, 2.45 * s);

    return (
      `<g transform="translate(${cx.toFixed(2)},${cy.toFixed(2)})">` +
      `<line x1="${(-dx).toFixed(2)}" y1="${(stemTop + 0.8 * s).toFixed(2)}" x2="${(-dx).toFixed(2)}" y2="${(stemBot + 0.8 * s).toFixed(2)}" stroke="${color}" stroke-width="${stemW.toFixed(2)}" stroke-linecap="round"/>` +
      `<line x1="${dx.toFixed(2)}" y1="${(stemTop - 0.8 * s).toFixed(2)}" x2="${dx.toFixed(2)}" y2="${(stemBot - 0.8 * s).toFixed(2)}" stroke="${color}" stroke-width="${stemW.toFixed(2)}" stroke-linecap="round"/>` +
      `<line x1="${(-barW).toFixed(2)}" y1="${(-barY + slant).toFixed(2)}" x2="${barW.toFixed(2)}" y2="${(-barY - slant).toFixed(2)}" stroke="${color}" stroke-width="${barStroke.toFixed(2)}" stroke-linecap="butt"/>` +
      `<line x1="${(-barW).toFixed(2)}" y1="${(barY + slant).toFixed(2)}" x2="${barW.toFixed(2)}" y2="${(barY - slant).toFixed(2)}" stroke="${color}" stroke-width="${barStroke.toFixed(2)}" stroke-linecap="butt"/>` +
      `</g>`
    );
  }

  /**
   * Build crisp, bold SVG markup for a Flat (♭) whose belly is centered precisely at (cx, cy).
   */
  function renderFlat(cx, cy, d, color) {
    const s = d / 10;
    const stemX = -2.3 * s;
    const stemTop = -15.4 * s;
    const stemBot = 5.0 * s;
    const stemW = Math.max(1.3, 1.7 * s);
    const bellyStroke = Math.max(1.45, 2.05 * s);

    const path = [
      `M ${stemX.toFixed(2)} ${(-1.6 * s).toFixed(2)}`,
      `C ${(0.8 * s).toFixed(2)} ${(-5.6 * s).toFixed(2)} ${(5.0 * s).toFixed(2)} ${(-3.8 * s).toFixed(2)} ${(4.8 * s).toFixed(2)} ${(-0.3 * s).toFixed(2)}`,
      `C ${(4.6 * s).toFixed(2)} ${(2.7 * s).toFixed(2)} ${(1.3 * s).toFixed(2)} ${(4.5 * s).toFixed(2)} ${stemX.toFixed(2)} ${(5.1 * s).toFixed(2)}`
    ].join(' ');

    return (
      `<g transform="translate(${cx.toFixed(2)},${cy.toFixed(2)})">` +
      `<path d="${path}" fill="none" stroke="${color}" stroke-width="${bellyStroke.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<line x1="${stemX.toFixed(2)}" y1="${stemTop.toFixed(2)}" x2="${stemX.toFixed(2)}" y2="${stemBot.toFixed(2)}" stroke="${color}" stroke-width="${stemW.toFixed(2)}" stroke-linecap="round"/>` +
      `</g>`
    );
  }

  /**
   * Render a Treble Clef anchored to G4 (2nd line from bottom: y = topY + 3 * d).
   */
  function renderTrebleClef(cx, g4Y, d, color) {
    const scale = (d / 10) * 1.04;
    return `<path d="${TREBLE_CLEF_PATH}" fill="${color}" stroke="${color}" stroke-width="0.45" stroke-linejoin="round" transform="translate(${cx.toFixed(2)},${g4Y.toFixed(2)}) scale(${scale.toFixed(3)})"/>`;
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
    const clefX = -halfW + 12.6;
    svg += renderTrebleClef(clefX, g4Y, d, inkColor);

    // Key signature accidentals
    if (accidentalType !== 'none' && accidentalCount > 0) {
      const positions = accidentalType === 'sharp' ? TREBLE_SHARP_POS : TREBLE_FLAT_POS;
      const spacing = accidentalCount >= 7 ? 10.2 : (accidentalCount === 6 ? 11.4 : 12.2);
      const startX = clefX + 16.5;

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
    const clefX = leftX + 22;
    inner += renderTrebleClef(clefX, g4Y, d, inkColor);

    // Key Signature
    let sigEndX = clefX + 24;
    if (accidentalType !== 'none' && accidentalCount > 0) {
      const positions = accidentalType === 'sharp' ? TREBLE_SHARP_POS : TREBLE_FLAT_POS;
      const spacing = accidentalCount >= 6 ? 15.5 : 17;
      const startX = clefX + 27;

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
            inner += renderSharp(cx - 12.2, cy, d * 0.78, accentColor);
          } else if (acc === '') {
            inner += `<text x="${(cx - 14.5).toFixed(1)}" y="${(cy + 4.5).toFixed(1)}" font-size="16" font-weight="700" fill="${accentColor}" font-family="serif">♮</text>`;
          } else if (acc === '𝄪') {
            inner += `<text x="${(cx - 15).toFixed(1)}" y="${(cy + 4.5).toFixed(1)}" font-size="13" font-weight="700" fill="${accentColor}" font-family="serif">𝄪</text>`;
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
