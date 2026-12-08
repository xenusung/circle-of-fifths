/**
 * Harmonic Function Analyzer & Reharmonization Engine
 * Analyzes progression chords relative to the active Circle of Fifths key
 * and suggests Diatonic, Dominant/Tritone, and Modal Interchange substitutions.
 */

(function (global) {
  'use strict';

  const MAJOR_FAMILIES = new Set(['maj', 'maj7', '6']);
  const MINOR_FAMILIES = new Set(['min', 'm7', 'm6', 'mMaj7']);
  const DOM_FAMILIES = new Set(['7', '7sus4', '7#5', '7b5']);
  const HALF_DIM_FAMILIES = new Set(['m7b5']);
  const DIM_FAMILIES = new Set(['dim', 'dim7']);

  const FUNCTION_LABELS = {
    Tonic: {
      badge: 'Tonic (T)',
      ko: '토닉 · 안정/해결 기능',
      cssClass: 'func-tonic'
    },
    Subdominant: {
      badge: 'Subdominant (SD)',
      ko: '서브도미넌트 · 진행 전개/준비 기능',
      cssClass: 'func-subdominant'
    },
    Dominant: {
      badge: 'Dominant (D)',
      ko: '도미넌트 · 긴장 및 해결 추진력',
      cssClass: 'func-dominant'
    },
    'Secondary Dominant': {
      badge: 'Secondary Dominant',
      ko: '세컨더리 도미넌트 · 다음 코드 강세 해결',
      cssClass: 'func-secondary'
    }
  };

  function mod12(n) {
    return ((n % 12) + 12) % 12;
  }

  function getChordBuilder() {
    return global.ChordBuilder;
  }

  function getMusicTheory() {
    return global.MusicTheory;
  }

  function qualityIndexById(id) {
    const CB = getChordBuilder();
    const idx = CB.QUALITY_OPTIONS.findIndex((q) => q.id === id);
    return idx >= 0 ? idx : 9;
  }

  const SHARP_MAJOR_KEYS = new Set(['G', 'D', 'A', 'E', 'B', 'F♯', 'C♯']);
  const FLAT_MAJOR_KEYS = new Set(['F', 'B♭', 'E♭', 'A♭', 'D♭', 'G♭', 'C♭']);
  const SHARP_MINOR_KEYS = new Set(['E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯']);
  const FLAT_MINOR_KEYS = new Set(['D', 'G', 'C', 'F', 'B♭', 'E♭', 'A♭']);

  function getKeyAccidentalPref(keyContext) {
    if (!keyContext) return null;
    if (keyContext.accidentalType === 'sharp' || keyContext.accidentalType === 'flat') {
      return keyContext.accidentalType;
    }
    const rootName = keyContext.keyRootName || 'C';
    if (keyContext.mode === 'minor') {
      if (SHARP_MINOR_KEYS.has(rootName)) return 'sharp';
      if (FLAT_MINOR_KEYS.has(rootName)) return 'flat';
      return null;
    }
    if (SHARP_MAJOR_KEYS.has(rootName)) return 'sharp';
    if (FLAT_MAJOR_KEYS.has(rootName)) return 'flat';
    return null;
  }

  function resolveAccidentalForRoman(roman, keyContext) {
    const r = String(roman || '').trim();
    if (r.startsWith('#') || r.startsWith('♯')) return 'sharp';
    if (r.startsWith('b') || r.startsWith('♭') || r.startsWith('subV')) return 'flat';
    if (keyContext && keyContext.mode === 'minor' && (r.startsWith('VII') || r.startsWith('vii'))) {
      return 'sharp';
    }
    return getKeyAccidentalPref(keyContext);
  }

  function makeSpec(pc, qualityId, preferAccidental) {
    const CB = getChordBuilder();
    const cleanPc = mod12(pc);
    const rootIdx = CB.ROOT_OPTIONS.findIndex((r) => r.pc === cleanPc);
    const prefAcc = preferAccidental === 'sharp' || preferAccidental === 'flat' ? preferAccidental : null;
    return {
      rootIdx: rootIdx >= 0 ? rootIdx : 0,
      qualityIdx: qualityIndexById(qualityId),
      tensions: {
        ninth: null,
        eleventh: null,
        thirteenth: null
      },
      bassIdx: 0,
      preferSharp: prefAcc === 'sharp',
      preferAccidental: prefAcc
    };
  }

  function getFamily(qId) {
    if (MAJOR_FAMILIES.has(qId)) return 'maj';
    if (MINOR_FAMILIES.has(qId)) return 'min';
    if (DOM_FAMILIES.has(qId)) return 'dom';
    if (HALF_DIM_FAMILIES.has(qId)) return 'halfdim';
    if (DIM_FAMILIES.has(qId)) return 'dim';
    return 'other';
  }

  const PC_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const PC_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

  function getDegreeNoteName(pc, keyContext, preferAcc) {
    const cleanPc = mod12(pc);
    const acc = preferAcc || getKeyAccidentalPref(keyContext);
    if (acc === 'sharp') return PC_SHARP[cleanPc];
    if (acc === 'flat') return PC_FLAT[cleanPc];
    const CB = getChordBuilder();
    const opt = CB.ROOT_OPTIONS[cleanPc];
    return opt ? opt.label : 'C';
  }

  function formatSpecKey(spec) {
    const t = (spec && spec.tensions) || {};
    return [
      spec.rootIdx,
      spec.qualityIdx,
      t.ninth || '',
      t.eleventh || '',
      t.thirteenth || '',
      spec.bassIdx || 0
    ].join(':');
  }

  function romanForMajorRel(rel, fam, qId) {
    const majSuffix = qId === 'maj' ? '' : qId === '6' ? '6' : 'Δ7';
    const minSuffix = qId === 'min' ? 'm' : qId === 'm6' ? 'm6' : qId === 'mMaj7' ? 'mΔ7' : 'm7';

    switch (rel) {
      case 0:
        if (fam === 'maj') return { roman: 'I' + majSuffix, func: 'Tonic', origin: '다이어토닉 I도', summary: '조성의 중심이 되는 가장 안정적인 토닉 으뜸화음입니다.' };
        if (fam === 'min') return { roman: 'I' + minSuffix, func: 'Tonic', origin: '모달 인터체인지 (Aeolian)', summary: '동주단조에서 차용한 마이너 토닉으로 극적인 색채를 줍니다.' };
        if (fam === 'dom') return { roman: 'V7/IV', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '서브도미넌트(IV도)로 강하게 5도 하행 해결하는 세컨더리 도미넌트입니다.' };
        break;
      case 1:
        if (fam === 'maj') return { roman: 'bII' + majSuffix, func: 'Subdominant', origin: '모달 인터체인지 (Phrygian)', summary: '프리지안 모드에서 차용한 나폴리탄 메이저7 코드입니다.' };
        if (fam === 'dom') return { roman: 'subV7/I', func: 'Dominant', origin: '트라이톤 대리 (subV7/I)', summary: 'V7과 3음·7음을 공유하며 I도로 반음 하행 해결하는 트라이톤 대리입니다.' };
        if (fam === 'dim') return { roman: '#I°7', func: 'Dominant', origin: '패싱 디미니쉬', summary: 'I과 II 사이를 반음계 베이스로 매끄럽게 연결하는 어프로치 디미니쉬입니다.' };
        break;
      case 2:
        if (fam === 'min') return { roman: 'II' + minSuffix, func: 'Subdominant', origin: '다이어토닉 II도', summary: 'V7으로 이어지는 재즈·팝 II–V–I 진행의 핵심 서브도미넌트입니다.' };
        if (fam === 'halfdim') return { roman: 'IIm7(b5)', func: 'Subdominant', origin: '모달 인터체인지 (Aeolian SDM)', summary: '애올리안 2도 반감7화음으로 단조 특유의 깊은 서브도미넌트 마이너 긴장감을 줍니다.' };
        if (fam === 'dom') return { roman: 'V7/V', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '도미넌트 V7을 향해 5도 하행해 추진력을 높이는 도블 도미넌트입니다.' };
        break;
      case 3:
        if (fam === 'maj') return { roman: 'bIII' + majSuffix, func: 'Tonic', origin: '모달 인터체인지 (Aeolian)', summary: '내추럴 마이너에서 차용한 ♭III 메이저 화음입니다.' };
        if (fam === 'dom') return { roman: 'subV7/ii', func: 'Dominant', origin: '트라이톤 대리 (subV7/ii)', summary: 'IIm7 반음 위에서 미끄러지듯 진입하는 트라이톤 대리 도미넌트입니다.' };
        if (fam === 'dim') return { roman: '#II°7', func: 'Dominant', origin: '패싱 디미니쉬', summary: 'IIm7과 IIIm7 사이를 반음 상행/하행으로 잇는 경과 디미니쉬입니다.' };
        break;
      case 4:
        if (fam === 'min') return { roman: 'III' + minSuffix, func: 'Tonic', origin: '다이어토닉 III도', summary: 'I도의 3·5·7음을 공유해 토닉을 부드럽게 대신하는 미디언트 대리입니다.' };
        if (fam === 'dom') return { roman: 'V7/vi', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '나란한 단조 VI도(VIm7)로 5도 하행 해결하는 세컨더리 도미넌트입니다.' };
        break;
      case 5:
        if (fam === 'maj') return { roman: 'IV' + majSuffix, func: 'Subdominant', origin: '다이어토닉 IV도', summary: '진행을 넓게 열어주는 대표적인 서브도미넌트 화음입니다.' };
        if (fam === 'min') return { roman: 'IV' + minSuffix, func: 'Subdominant', origin: '모달 인터체인지 (SDM)', summary: '♭6음이 5음으로 반음 하행 해결하려는 애절한 서브도미넌트 마이너(SDM)입니다.' };
        if (fam === 'dom') return { roman: 'IV7', func: 'Subdominant', origin: '모달 인터체인지 (Dorian)', summary: '도리안 모드에서 차용한 블루지한 IV7 (또는 subV7/iii) 코드입니다.' };
        break;
      case 6:
        if (fam === 'halfdim') return { roman: '#IVm7(b5)', func: 'Subdominant', origin: '리디안 · 상행 대리', summary: 'IV와 V 사이에서 반음계 상행 베이스를 만드는 하프 디미니쉬입니다.' };
        if (fam === 'dim') return { roman: '#IV°7', func: 'Dominant', origin: '어프로치 디미니쉬', summary: 'V7 직전에 ♯4음으로 반음 상행해 긴장감을 더하는 패싱 디미니쉬입니다.' };
        if (fam === 'dom') return { roman: 'subV7/IV', func: 'Dominant', origin: '트라이톤 대리 (subV7/IV)', summary: 'IV도로 반음 하행해 진입하는 트라이톤 대리입니다.' };
        break;
      case 7:
        if (fam === 'dom') return { roman: 'V7', func: 'Dominant', origin: '다이어토닉 V도', summary: '토닉(I도)으로 해결하려는 강한 트라이톤 긴장감을 가진 1차 도미넌트입니다.' };
        if (fam === 'min') return { roman: 'V' + minSuffix, func: 'Dominant', origin: '모달 인터체인지 (Aeolian/Mixolydian)', summary: '이끔음 긴장을 줄여 모달하고 차분한 종지를 만드는 Vm7입니다.' };
        if (fam === 'maj') return { roman: 'V' + majSuffix, func: 'Dominant', origin: '리디안 5도 · 논다이어토닉', summary: '세련된 모달 사운드를 만드는 5도 메이저 코드입니다.' };
        break;
      case 8:
        if (fam === 'maj') return { roman: 'bVI' + majSuffix, func: 'Subdominant', origin: '모달 인터체인지 (Aeolian SDM)', summary: '내추럴 마이너에서 차용한 웅장한 서브도미넌트 마이너 계열 화음입니다.' };
        if (fam === 'dom') return { roman: 'subV7/V', func: 'Dominant', origin: '트라이톤 대리 (subV7/V)', summary: 'V7 반음 위에서 내려와 V7을 강조하는 트라이톤 대리(어그멘티드 식스 성질)입니다.' };
        if (fam === 'dim') return { roman: '#V°7', func: 'Dominant', origin: '패싱 디미니쉬', summary: 'V에서 VI으로 상행할 때 쓰이는 반음계 패싱 디미니쉬입니다.' };
        break;
      case 9:
        if (fam === 'min') return { roman: 'VI' + minSuffix, func: 'Tonic', origin: '다이어토닉 VI도', summary: 'I도의 나란한 단조로 토닉 기능을 공유하는 대표적인 토닉 대리입니다.' };
        if (fam === 'halfdim') return { roman: 'VIm7(b5)', func: 'Tonic', origin: '모달 인터체인지 (Melodic Minor)', summary: '멜로딕 마이너 6도에서 온 세련된 반감7 토닉/경과 화음입니다.' };
        if (fam === 'dom') return { roman: 'V7/ii', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '서브도미넌트 IIm7으로 5도 하행해 턴어라운드를 여는 세컨더리 도미넌트입니다.' };
        break;
      case 10:
        if (fam === 'dom') return { roman: 'bVII7', func: 'Dominant', origin: '모달 인터체인지 (Backdoor)', summary: '내추럴 마이너에서 차용한 백도어 도미넌트(♭VII7)로 토닉 I도로 온음 상행 해결합니다.' };
        if (fam === 'maj') return { roman: 'bVII' + majSuffix, func: 'Subdominant', origin: '모달 인터체인지 (Dorian/Mixolydian)', summary: '도리안·믹소리디안에서 차용한 록/팝 모달 서브도미넌트입니다.' };
        if (fam === 'dim') return { roman: 'bVII°7', func: 'Dominant', origin: '어프로치 디미니쉬', summary: '토닉이나 VI도로 이어지는 어프로치 디미니쉬입니다.' };
        break;
      case 11:
        if (fam === 'halfdim') return { roman: 'VIIm7(b5)', func: 'Dominant', origin: '다이어토닉 VII도', summary: 'V7의 3·5·7음을 공유하는 7도 반감7화음으로 도미넌트 기능을 대신합니다.' };
        if (fam === 'dim') return { roman: 'VII°7', func: 'Dominant', origin: '하모닉 메이저/마이너 VII°7', summary: 'I도로 반음 상행 해결하는 강한 이끔음 도미넌트 디미니쉬입니다.' };
        if (fam === 'dom') return { roman: 'V7/iii', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: 'IIIm7으로 5도 하행해 연결하는 세컨더리 도미넌트입니다.' };
        break;
      default:
        break;
    }

    const fallbackRoman = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'][rel];
    return {
      roman: fallbackRoman + (qId === 'maj7' ? 'Δ7' : qId),
      func: fam === 'dom' ? 'Secondary Dominant' : fam === 'min' ? 'Subdominant' : 'Tonic',
      origin: '논다이어토닉 · 확장 화성',
      summary: '현재 조성 밖의 색채를 더한 리하모니제이션 코드입니다.'
    };
  }

  function romanForMinorRel(rel, fam, qId) {
    const majSuffix = qId === 'maj' ? '' : qId === '6' ? '6' : 'Δ7';
    const minSuffix = qId === 'min' ? 'm' : qId === 'm6' ? 'm6' : qId === 'mMaj7' ? 'mΔ7' : 'm7';

    switch (rel) {
      case 0:
        if (fam === 'min') return { roman: 'I' + minSuffix, func: 'Tonic', origin: '다이어토닉 마이너 I도', summary: '단조의 중심을 이루는 마이너 토닉 으뜸화음입니다.' };
        if (fam === 'maj') return { roman: 'I' + majSuffix, func: 'Tonic', origin: '피카르디 3도 / 패럴렐 메이저', summary: '단조 진행을 밝게 해결하는 메이저 토닉 변화입니다.' };
        if (fam === 'dom') return { roman: 'V7/iv', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: 'IVm7으로 5도 하행 해결하는 세컨더리 도미넌트입니다.' };
        break;
      case 1:
        if (fam === 'maj') return { roman: 'bII' + majSuffix, func: 'Subdominant', origin: '프리지안 나폴리탄', summary: '프리지안 색채로 V7이나 Im7 앞에 강렬한 어프로치를 만듭니다.' };
        if (fam === 'dom') return { roman: 'subV7/i', func: 'Dominant', origin: '트라이톤 대리 (subV7/i)', summary: 'Im7으로 반음 하행 해결하는 단조 트라이톤 대리입니다.' };
        break;
      case 2:
        if (fam === 'halfdim') return { roman: 'IIm7(b5)', func: 'Subdominant', origin: '다이어토닉 마이너 II도', summary: '마이너 II–V–i 진행의 출발점이 되는 반감7 서브도미넌트입니다.' };
        if (fam === 'min') return { roman: 'II' + minSuffix, func: 'Subdominant', origin: '도리안 차용 (IIm7)', summary: '도리안 6음을 포함해 부드러운 마이너 서브도미넌트를 만듭니다.' };
        if (fam === 'dom') return { roman: 'V7/v', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '도미넌트 V7으로 강하게 진입하는 도블 도미넌트입니다.' };
        break;
      case 3:
        if (fam === 'maj') return { roman: 'bIII' + majSuffix, func: 'Tonic', origin: '다이어토닉 ♭III도', summary: '단조의 나란한 장조로 토닉을 대신하는 밝은 대리 화음입니다.' };
        if (fam === 'dom') return { roman: 'V7/bVI', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '♭VIΔ7으로 5도 하행 해결하는 세컨더리 도미넌트입니다.' };
        break;
      case 5:
        if (fam === 'min') return { roman: 'IV' + minSuffix, func: 'Subdominant', origin: '다이어토닉 마이너 IV도', summary: '내추럴 마이너의 정통 서브도미넌트 마이너 화음입니다.' };
        if (fam === 'dom') return { roman: 'IV7', func: 'Subdominant', origin: '도리안 · 멜로딕 마이너 IV7', summary: '상행 선율 단음계에서 온 세련된 IV7 서브도미넌트입니다.' };
        break;
      case 7:
        if (fam === 'dom') return { roman: 'V7', func: 'Dominant', origin: '하모닉 마이너 V7', summary: '이끔음으로 마이너 토닉(Im)에 강하게 해결하는 도미넌트입니다.' };
        if (fam === 'min') return { roman: 'V' + minSuffix, func: 'Dominant', origin: '내추럴 마이너 Vm7', summary: '이끔음 없이 부드럽게 연결되는 모달 도미넌트입니다.' };
        break;
      case 8:
        if (fam === 'maj') return { roman: 'bVI' + majSuffix, func: 'Subdominant', origin: '다이어토닉 ♭VI도', summary: 'IVm7과 공통음이 많고 V7으로 반음 하행하는 서브도미넌트입니다.' };
        if (fam === 'dom') return { roman: 'subV7/V', func: 'Dominant', origin: '트라이톤 대리 (subV7/V)', summary: 'V7 반음 위에서 내려오는 트라이톤 대리입니다.' };
        break;
      case 9:
        if (fam === 'halfdim') return { roman: 'VIm7(b5)', func: 'Subdominant', origin: '멜로딕 마이너 VI도', summary: '도리안/멜로딕 마이너 선율이 낳는 재즈 마이너 경과 화음입니다.' };
        if (fam === 'dom') return { roman: 'V7/ii', func: 'Secondary Dominant', origin: '세컨더리 도미넌트', summary: '2도 화음으로 해결하는 세컨더리 도미넌트입니다.' };
        break;
      case 10:
        if (fam === 'dom') return { roman: 'bVII7', func: 'Dominant', origin: '내추럴 마이너 ♭VII7', summary: '단조에서 토닉이나 ♭III로 이어지는 백도어/서브도미넌트 도미넌트입니다.' };
        if (fam === 'maj') return { roman: 'bVII' + majSuffix, func: 'Subdominant', origin: '모달 ♭VIIΔ7', summary: '서브도미넌트 색채를 확장하는 ♭VII 메이저7입니다.' };
        break;
      case 11:
        if (fam === 'dim') return { roman: 'VII°7', func: 'Dominant', origin: '하모닉 마이너 VII°7', summary: '이끔음에서 쌓은 감7화음으로 Im7에 반음 상행 해결합니다.' };
        break;
      default:
        break;
    }

    return romanForMajorRel(rel, fam, qId);
  }

  /**
   * Analyze a single chord specification within the active Circle of Fifths key.
   */
  function analyzeChordInKey(spec, nextSpec, keyContext) {
    const CB = getChordBuilder();
    const MT = getMusicTheory();
    const built = CB.buildChord(spec);
    const keyRootName = (keyContext && keyContext.keyRootName) || 'C';
    const mode = (keyContext && keyContext.mode) === 'minor' ? 'minor' : 'major';
    const keyPc = MT.noteToPitchClass(keyRootName);
    const rootPc = CB.ROOT_OPTIONS[spec.rootIdx].pc;
    const rel = mod12(rootPc - keyPc);
    const fam = getFamily(built.qualityId);

    const baseInfo = mode === 'minor'
      ? romanForMinorRel(rel, fam, built.qualityId)
      : romanForMajorRel(rel, fam, built.qualityId);

    const funcMeta = FUNCTION_LABELS[baseInfo.func] || FUNCTION_LABELS.Tonic;
    let summary = baseInfo.summary;
    let resolutionHint = null;

    if (nextSpec) {
      const nextBuilt = CB.buildChord(nextSpec);
      const nextPc = CB.ROOT_OPTIONS[nextSpec.rootIdx].pc;
      const distDownFifth = mod12(rootPc - nextPc) === 7;
      const distHalfStepDown = mod12(rootPc - nextPc) === 1;
      const distWholeStepUp = mod12(nextPc - rootPc) === 2;
      if (fam === 'dom' && distDownFifth) {
        resolutionHint = `→ ${nextBuilt.symbol} (5도 하행 정격 해결)`;
        summary = `다음 코드 ${nextBuilt.symbol}로 5도 하행하며 강하게 해결합니다.`;
      } else if (fam === 'dom' && distHalfStepDown) {
        resolutionHint = `→ ${nextBuilt.symbol} (반음 하행 해결)`;
        summary = `다음 코드 ${nextBuilt.symbol} 반음 위에서 매끄럽게 하행 해결하는 트라이톤 라인입니다.`;
      } else if (fam === 'dom' && distWholeStepUp) {
        resolutionHint = `→ ${nextBuilt.symbol} (백도어 온음 상행 해결)`;
        summary = `다음 코드 ${nextBuilt.symbol}로 온음 상행(♭VII7 → I) 해결하는 재즈 백도어 도미넌트입니다.`;
      } else if (fam === 'dim' && mod12(nextPc - rootPc) === 1) {
        resolutionHint = `→ ${nextBuilt.symbol} (반음 상행 해결)`;
      }
    }

    return {
      symbol: built.symbol,
      rootPc,
      rel,
      fam,
      qualityId: built.qualityId,
      keyPc,
      keyRootName,
      mode,
      roman: baseInfo.roman,
      func: baseInfo.func,
      funcBadge: funcMeta.badge,
      funcKo: funcMeta.ko,
      funcCssClass: funcMeta.cssClass,
      origin: baseInfo.origin,
      summary,
      resolutionHint,
      tonesText: built.tones.map((t) => t.noteName).join(' · ')
    };
  }

  function buildCandidate(spec, roman, tag, tagClass, explanation, seenSymbols) {
    const CB = getChordBuilder();
    const built = CB.buildChord(spec);
    if (!built || seenSymbols.has(built.symbol)) return null;
    seenSymbols.add(built.symbol);
    return {
      spec: built.spec,
      symbol: built.symbol,
      tonesText: built.tones.map((t) => t.noteName).join(' · '),
      roman,
      tag,
      tagClass: tagClass || 'tag-diatonic',
      explanation
    };
  }

  function resolveDominantTargetPc(analysis, nextSpec) {
    const CB = getChordBuilder();
    if (nextSpec) {
      const nextPc = CB.ROOT_OPTIONS[nextSpec.rootIdx].pc;
      const diffDown5 = mod12(analysis.rootPc - nextPc);
      const diffHalfDown = mod12(analysis.rootPc - nextPc);
      const diffHalfUp = mod12(nextPc - analysis.rootPc);
      const diffWholeUp = mod12(nextPc - analysis.rootPc);
      if (diffDown5 === 7 || diffHalfDown === 1 || diffHalfUp === 1 || (analysis.rel === 10 && analysis.fam === 'dom' && diffWholeUp === 2)) {
        return nextPc;
      }
    }
    if (analysis.rel === 7 || (analysis.rel === 10 && analysis.fam === 'dom')) return analysis.keyPc;
    if (analysis.roman.startsWith('subV7')) return mod12(analysis.rootPc - 1);
    if (analysis.fam === 'dom') return mod12(analysis.rootPc + 5);
    if (analysis.fam === 'dim' || analysis.fam === 'halfdim') return mod12(analysis.rootPc + 1);
    return analysis.keyPc;
  }

  /**
   * Compute strictly context-filtered, valid substitution candidates for the selected chord.
   */
  function getSubstitutions(spec, nextSpec, keyContext) {
    const CB = getChordBuilder();
    const currentBuilt = CB.buildChord(spec);
    const analysis = analyzeChordInKey(spec, nextSpec, keyContext);
    const seenSymbols = new Set([currentBuilt.symbol]);
    const keyPc = analysis.keyPc;
    const isMinorKey = analysis.mode === 'minor';

    const candidates = [];
    const nextBuilt = nextSpec ? CB.buildChord(nextSpec) : null;
    const nextPc = nextSpec ? CB.ROOT_OPTIONS[nextSpec.rootIdx].pc : null;
    const nextLabel = nextBuilt ? nextBuilt.symbol : '';

    const tonicName = getDegreeNoteName(keyPc, keyContext);
    const thirdName = getDegreeNoteName(keyPc + (isMinorKey ? 3 : 4), keyContext);
    const fifthName = getDegreeNoteName(keyPc + 7, keyContext);
    const seventhName = getDegreeNoteName(keyPc + (isMinorKey ? 10 : 11), keyContext);
    const flat3Name = getDegreeNoteName(keyPc + 3, keyContext, 'flat');
    const flat6Name = getDegreeNoteName(keyPc + 8, keyContext, 'flat');
    const fiveDomLabel = `${getDegreeNoteName(keyPc + 7, keyContext)}7`;

    const addCand = (pc, qualityId, roman, tag, tagClass, explanation) => {
      const prefAcc = resolveAccidentalForRoman(roman, keyContext);
      const cand = buildCandidate(
        makeSpec(pc, qualityId, prefAcc),
        roman,
        tag,
        tagClass,
        explanation,
        seenSymbols
      );
      if (cand) candidates.push(cand);
    };

    if (analysis.func === 'Tonic') {
      if (isMinorKey) {
        addCand(
          keyPc,
          'm7',
          'Im7',
          '다이어토닉',
          'tag-diatonic',
          `${tonicName}m7 본래의 마이너 토닉으로 복귀해 조성 중심을 안정적으로 확립합니다.`
        );
        addCand(
          keyPc + 3,
          'maj7',
          'bIIIΔ7',
          '다이어토닉',
          'tag-diatonic',
          `${tonicName}m7과 3개 구성음(${flat3Name}·${fifthName}·${seventhName})을 공유하는 나란한 장조 토닉 대리입니다.`
        );
        addCand(
          keyPc,
          'mMaj7',
          'ImΔ7',
          '모달 인터체인지',
          'tag-modal',
          '멜로딕 마이너의 장7음 이끔음을 더해 미스터리하고 세련된 마이너 토닉 색채를 줍니다.'
        );
        addCand(
          keyPc,
          'm6',
          'Im6',
          '모달 인터체인지',
          'tag-modal',
          '도리안/멜로딕 마이너의 장6음을 얹어 모던 재즈 마이너 종지에 자주 쓰이는 토닉 대리입니다.'
        );
        addCand(
          keyPc + 8,
          'maj7',
          'bVIΔ7',
          '다이어토닉',
          'tag-diatonic',
          `${tonicName}m7의 ♭3·5·♭7음(${flat3Name}·${fifthName}·${seventhName})을 모두 포함하며 베이스를 ♭6도로 옮기는 기만 종지형 대리입니다.`
        );
        addCand(
          keyPc,
          'maj7',
          'IΔ7',
          '모달 인터체인지',
          'tag-modal',
          '피카르디 3도/패럴렐 메이저 차용으로 단조 토닉을 밝고 희망찬 메이저7으로 전환합니다.'
        );
      } else {
        addCand(
          keyPc,
          'maj7',
          'IΔ7',
          '다이어토닉',
          'tag-diatonic',
          `원래 토닉 으뜸화음(${tonicName}Δ7)으로 복귀해 가장 분명한 안정감으로 해결합니다.`
        );
        addCand(
          keyPc + 9,
          'm7',
          'VIm7',
          '다이어토닉',
          'tag-diatonic',
          `${tonicName}Δ7과 3·5·7음(${thirdName}·${fifthName}·${seventhName})을 공유하는 나란한 단조 토닉 대리입니다.`
        );
        addCand(
          keyPc + 4,
          'm7',
          'IIIm7',
          '다이어토닉',
          'tag-diatonic',
          `${tonicName}Δ7의 3·5·7음(${thirdName}·${fifthName}·${seventhName})을 공유하며 3도 베이스로 부드럽게 이어지는 미디언트 대리입니다.`
        );
        addCand(
          keyPc,
          '6',
          'I6',
          '다이어토닉',
          'tag-diatonic',
          '장7도(7th) 대신 6음을 사용해 멜로디와 부딪힘 없이 클래식하고 담백한 토닉 여운을 남깁니다.'
        );
        addCand(
          keyPc,
          'mMaj7',
          'ImΔ7',
          '모달 인터체인지',
          'tag-modal',
          '동주단조 멜로딕 마이너에서 ♭3음만 차용해 몽환적인 마이너 메이저 색채로 전환합니다.'
        );
        addCand(
          keyPc,
          'm6',
          'Im6',
          '모달 인터체인지',
          'tag-modal',
          '동주단조 도리안/멜로딕 마이너에서 차용한 Im6로 서정적이고 깊이 있는 토닉 변형을 만듭니다.'
        );
        addCand(
          keyPc + 8,
          'maj7',
          'bVIΔ7',
          '모달 인터체인지',
          'tag-modal',
          '애올리안 ♭VIΔ7을 차용해 1도 종지 대신 극적인 반전(기만 종지)을 만드는 토닉 대리입니다.'
        );
        addCand(
          keyPc + 3,
          'maj7',
          'bIIIΔ7',
          '모달 인터체인지',
          'tag-modal',
          `애올리안에서 차용한 ♭III 메이저7으로 ${tonicName}와 ${flat3Name}의 선명한 색채 대비(크로매틱 미디언트)를 만듭니다.`
        );
      }

      // Strictly only include V7/next & subV7/next when a next chord exists
      if (nextSpec && nextPc !== null && mod12(nextPc - keyPc) !== 0) {
        const secDomPc = mod12(nextPc + 7);
        const tritonePc = mod12(nextPc + 1);
        const guide3 = getDegreeNoteName(nextPc + 11, keyContext);
        const guide7 = getDegreeNoteName(nextPc + 5, keyContext);

        addCand(
          secDomPc,
          '7',
          'V7/next',
          '세컨더리',
          'tag-secondary',
          `다음 코드 ${nextLabel}로 5도 하행 정격 해결하도록 이끄는 세컨더리 도미넌트입니다.`
        );
        addCand(
          tritonePc,
          '7',
          'subV7/next',
          '트라이톤 대리',
          'tag-tritone',
          `가이드 톤(${guide3}·${guide7})을 공유하면서 베이스가 ${nextLabel}로 반음 하행 진입하는 트라이톤 대리입니다.`
        );
      }
    } else if (analysis.func === 'Subdominant') {
      if (isMinorKey) {
        if (analysis.rel === 5) {
          addCand(
            keyPc + 2,
            'm7b5',
            'IIm7(b5)',
            '다이어토닉',
            'tag-diatonic',
            '마이너 서브도미넌트 IVm7과 3음을 공유하며 다음 V7으로 5도 하행 II–V를 여는 핵심 대리입니다.'
          );
          addCand(
            keyPc + 5,
            'm7',
            'IVm7',
            '다이어토닉',
            'tag-diatonic',
            '내추럴 마이너 본래의 IVm7 서브도미넌트 화음입니다.'
          );
        } else {
          addCand(
            keyPc + 5,
            'm7',
            'IVm7',
            '다이어토닉',
            'tag-diatonic',
            'IIm7(♭5)의 3·5·7음이 IVm7의 R·♭3·5음과 일치해 가장 자연스럽게 맞바꿔 쓸 수 있는 마이너 서브도미넌트입니다.'
          );
          addCand(
            keyPc + 2,
            'm7b5',
            'IIm7(b5)',
            '다이어토닉',
            'tag-diatonic',
            '단조 본래의 반감7 서브도미넌트로 V7 진행을 준비합니다.'
          );
        }
        addCand(
          keyPc + 5,
          'm6',
          'IVm6',
          '다이어토닉',
          'tag-diatonic',
          'IIm7(♭5)과 구성음이 완전히 동일(자리바꿈)하면서 베이스를 4도로 두는 담백한 대리입니다.'
        );
        addCand(
          keyPc + 8,
          'maj7',
          'bVIΔ7',
          '다이어토닉',
          'tag-diatonic',
          'IVm7과 3개 음을 공유하며 ♭6→5 하행 베이스로 V7에 강하게 연결되는 대리입니다.'
        );
        addCand(
          keyPc + 2,
          'm7',
          'IIm7',
          '모달 인터체인지',
          'tag-modal',
          '도리안 모드에서 장6음을 차용해 어두운 반감7 대신 부드러운 마이너 서브도미넌트를 만듭니다.'
        );
        addCand(
          keyPc + 5,
          '7',
          'IV7',
          '모달 인터체인지',
          'tag-modal',
          '도리안·멜로딕 마이너의 IV7을 차용해 블루지하고 모던한 서브도미넌트 색채를 더합니다.'
        );
        addCand(
          keyPc + 1,
          'maj7',
          'bIIΔ7',
          '모달 인터체인지',
          'tag-modal',
          '프리지안 나폴리탄 ♭IIΔ7 차용 — 다음 도미넌트나 토닉으로 반음 하행하는 몽환적인 어프로치입니다.'
        );
        addCand(
          keyPc + 2,
          '7',
          'V7/v',
          '세컨더리',
          'tag-secondary',
          `서브도미넌트를 도미넌트 7화음으로 바꿔 다음 V7(${fiveDomLabel})으로 강하게 밀어줍니다.`
        );
        addCand(
          keyPc + 8,
          '7',
          'subV7/V',
          '트라이톤 대리',
          'tag-tritone',
          `V7 반음 위에서 내려와 ${fiveDomLabel}로 반음 하행 연결하는 어그멘티드 식스 성질의 트라이톤 대리입니다.`
        );
        addCand(
          keyPc + 6,
          'dim7',
          '#IVdim7',
          '패싱 디미니쉬',
          'tag-dim',
          'IV와 V 사이를 ♯4음 반음 상행 베이스로 촘촘하게 연결하는 패싱 디미니쉬입니다.'
        );
      } else {
        if (analysis.rel === 2) {
          addCand(
            keyPc + 5,
            'maj7',
            'IVΔ7',
            '다이어토닉',
            'tag-diatonic',
            'IIm7의 3·5·7음이 IVΔ7의 R·3·5음과 완전히 일치해 가장 정석적으로 맞바꿔 쓰는 서브도미넌트 대리입니다.'
          );
          addCand(
            keyPc + 2,
            'm7',
            'IIm7',
            '다이어토닉',
            'tag-diatonic',
            'V7으로 5도 하행해 II–V–I 구조를 만드는 정통 2도 서브도미넌트입니다.'
          );
        } else {
          addCand(
            keyPc + 2,
            'm7',
            'IIm7',
            '다이어토닉',
            'tag-diatonic',
            'IVΔ7의 근음·3·5음을 공유하면서 베이스를 2도로 내려 V7과의 II–V 연결을 강화합니다.'
          );
          addCand(
            keyPc + 5,
            'maj7',
            'IVΔ7',
            '다이어토닉',
            'tag-diatonic',
            '4도 베이스의 안정적이고 개방적인 정통 서브도미넌트 화음입니다.'
          );
        }
        addCand(
          keyPc + 5,
          '6',
          'IV6',
          '다이어토닉',
          'tag-diatonic',
          'IIm7과 구성음이 완전히 동일(자리바꿈)하면서 베이스를 4도로 두는 담백한 서브도미넌트 대리입니다.'
        );
        addCand(
          keyPc + 5,
          'm7',
          'IVm7',
          '모달 인터체인지',
          'tag-modal',
          `동주단조 애올리안에서 차용한 IVm7으로 ♭6음(${flat6Name})이 5음(${fifthName})으로 내려가는 애절한 SDM 색채를 줍니다.`
        );
        addCand(
          keyPc + 5,
          'm6',
          'IVm6',
          '모달 인터체인지',
          'tag-modal',
          `동주단조 애올리안에서 차용한 IVm6로 애절한 서브도미넌트 마이너 색채를 부여합니다.`
        );
        addCand(
          keyPc + 2,
          'm7b5',
          'IIm7(b5)',
          '모달 인터체인지',
          'tag-modal',
          '애올리안 2도 반감7화음을 차용해 II–V 진행에 단조 특유의 깊은 긴장감을 불어넣습니다.'
        );
        addCand(
          keyPc + 1,
          'maj7',
          'bIIΔ7',
          '모달 인터체인지',
          'tag-modal',
          `프리지안 나폴리탄 ♭IIΔ7 차용 — 다음 V7이나 토닉(${tonicName})으로 반음 하행하는 신비로운 리하모니입니다.`
        );
        addCand(
          keyPc + 2,
          '7',
          'V7/V',
          '세컨더리',
          'tag-secondary',
          `서브도미넌트를 도미넌트 7화음으로 변환해 다음 V7(${fiveDomLabel})으로 추진력 있게 밀어주는 도블 도미넌트입니다.`
        );
        addCand(
          keyPc + 8,
          '7',
          'subV7/V',
          '트라이톤 대리',
          'tag-tritone',
          `V7 반음 위에서 내려앉아 ${fiveDomLabel}로 반음 하행 베이스 라인을 만드는 트라이톤 대리입니다.`
        );
        addCand(
          keyPc + 6,
          'dim7',
          '#IVdim7',
          '패싱 디미니쉬',
          'tag-dim',
          'IV와 V 사이를 ♯4음 반음 상행 베이스로 촘촘하게 연결하는 패싱 디미니쉬입니다.'
        );
      }
    } else {
      // Dominant or Secondary Dominant (strictly Dominant substitutes only)
      const targetPc = resolveDominantTargetPc(analysis, nextSpec);
      const targetName = nextBuilt ? nextLabel : getDegreeNoteName(targetPc, keyContext);
      const fifthDomPc = mod12(targetPc + 7);
      const tritonePc = mod12(targetPc + 1);
      const leadingPc = mod12(targetPc + 11);
      const backdoorPc = mod12(targetPc + 10);
      const sdmFourPc = mod12(targetPc + 5);
      const isPrimaryTarget = mod12(targetPc - keyPc) === 0;

      const guide3 = getDegreeNoteName(targetPc + 11, keyContext); // 3rd of V7 = leading tone of target
      const guide7 = getDegreeNoteName(targetPc + 5, keyContext);  // 7th of V7 = 4th of target

      addCand(
        fifthDomPc,
        '7',
        isPrimaryTarget ? 'V7' : 'V7/x',
        '다이어토닉',
        'tag-diatonic',
        `${targetName}로 5도 하행 정격 해결하는 정통 도미넌트 7화음입니다.`
      );
      addCand(
        tritonePc,
        '7',
        isPrimaryTarget ? 'subV7/I' : 'subV7/x',
        '트라이톤 대리',
        'tag-tritone',
        `3음·7음 트라이톤(${guide3}–${guide7})을 공유하면서 베이스만 반음 하행해 V7을 대체하고 ${targetName}로 매끄럽게 해결합니다.`
      );
      addCand(
        leadingPc,
        'dim7',
        isPrimaryTarget ? 'VII°7' : 'vii°7/x',
        '도미넌트 대리',
        'tag-dim',
        `이끔음에서 쌓은 감7화음으로 4음 모두 반음 간격으로 ${targetName}를 향해 수렴하는 도미넌트 대리 디미니쉬입니다.`
      );
      addCand(
        leadingPc,
        'm7b5',
        isPrimaryTarget ? 'VIIm7(b5)' : 'viim7(b5)/x',
        '다이어토닉',
        'tag-diatonic',
        `도미넌트의 근음 없이 3·5·7음을 포함해 핵심 가이드 톤(${guide3}–${guide7})을 유지하는 루트리스 대리입니다.`
      );
      addCand(
        fifthDomPc,
        '7sus4',
        isPrimaryTarget ? 'V7sus4' : 'V7sus4/x',
        '서스펜디드',
        'tag-diatonic',
        '3음을 4음으로 보류해 강한 트라이톤 긴장을 완화하고 모던한 팝·재즈 도미넌트 울림을 만듭니다.'
      );
      addCand(
        backdoorPc,
        '7',
        isPrimaryTarget ? 'bVII7' : 'bVII7/x',
        '백도어 도미넌트',
        'tag-modal',
        `내추럴 마이너에서 차용해 ${targetName}로 온음 상행(♭VII7 → I) 해결하는 재즈 백도어 도미넌트입니다.`
      );
      addCand(
        fifthDomPc,
        'm7',
        isPrimaryTarget ? 'Vm7' : 'vm7/x',
        '모달 인터체인지',
        'tag-modal',
        '애올리안/믹소리디안에서 차용한 Vm7으로 이끔음 긴장을 덜어낸 담백한 마이너 도미넌트입니다.'
      );
      addCand(
        sdmFourPc,
        'm6',
        isPrimaryTarget ? 'IVm6' : 'ivm6/x',
        '모달 인터체인지',
        'tag-modal',
        '강한 도미넌트 대신 서브도미넌트 마이너(IVm6) 플라갈 케이던스로 애절한 여운을 남기며 종지합니다.'
      );
    }

    return {
      analysis,
      currentSymbol: currentBuilt.symbol,
      currentKey: formatSpecKey(spec),
      candidates
    };
  }

  global.ReharmonyEngine = {
    analyzeChordInKey,
    getSubstitutions,
    formatSpecKey
  };
})(typeof window !== 'undefined' ? window : globalThis);
