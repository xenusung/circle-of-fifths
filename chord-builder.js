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
    },
    {
      id: 'add9',
      label: 'add9',
      symbol: 'add9',
      nameKo: '애드 나인',
      intervals: [
        { semi: 0, degree: 'R' },
        { semi: 4, degree: '3' },
        { semi: 7, degree: '5' },
        { semi: 14, degree: '9' }
      ],
      availableTensions: ['#11', '13'],
      hasSeventh: false,
      guitarQuality: null
    }
  ];

  const QUALITY_CATEGORIES = [
    {
      id: 'basic',
      label: '기본 · 6화음',
      items: [
        { id: 'maj', label: 'Maj' },
        { id: 'min', label: 'm' },
        { id: 'dim', label: 'dim' },
        { id: 'aug', label: 'aug' },
        { id: 'sus2', label: 'sus2' },
        { id: 'sus4', label: 'sus4' },
        { id: '6', label: '6' },
        { id: 'm6', label: 'm6' }
      ]
    },
    {
      id: 'seventh',
      label: '7화음',
      items: [
        { id: 'maj7', label: 'Δ7' },
        { id: 'm7', label: 'm7' },
        { id: '7', label: '7' },
        { id: 'm7b5', label: 'm7(♭5)' },
        { id: 'dim7', label: 'dim7' },
        { id: 'mMaj7', label: 'mΔ7' },
        { id: '7sus4', label: '7sus4' }
      ]
    },
    {
      id: 'altered',
      label: '변형 · 확장',
      items: [
        { id: 'maj7#5', label: 'Δ7(♯5)' },
        { id: '7b5', label: '7(♭5)' },
        { id: '7#5', label: '7(♯5)' },
        { id: 'add9', label: 'add9' }
      ]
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
    const clean = String(label || '').trim();
    let idx = ROOT_OPTIONS.findIndex((r) => r.label === clean);
    if (idx >= 0) return idx;
    const sharpIdx = PC_SHARP.indexOf(clean.replace('#', '♯'));
    if (sharpIdx >= 0) return sharpIdx;
    const flatIdx = PC_FLAT.indexOf(clean.replace('b', '♭'));
    return flatIdx >= 0 ? flatIdx : 0;
  }

  function chordItem(rootLabel, qualityId, roman, tensions, preferSharp) {
    const t = tensions || {};
    return {
      rootIdx: rootIndexByLabel(rootLabel),
      qualityIdx: qualityIndexById(qualityId),
      tensions: {
        ninth: t.ninth || null,
        eleventh: t.eleventh || null,
        thirteenth: t.thirteenth || null
      },
      bassIdx: 0,
      roman: roman || null,
      preferSharp: !!preferSharp,
      preferAccidental: preferSharp ? 'sharp' : null
    };
  }

  const PROGRESSION_PRESET_LIST = [
    {
      id: '01-basic-turnaround',
      name: '01. 기본 턴어라운드',
      formula: 'I△7 → VIm7 → IIm7 → V7',
      description: 'I - V7을 분할해 6도를 거쳐 II-V로 연결하는 가장 정석적인 순환 진행 (Blue Moon, Fly Me to the Moon)',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('A', 'm7', 'VIm7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7')
      ]
    },
    {
      id: '02-asc-dim-turnaround',
      name: '02. 상행 디미니쉬 턴어라운드',
      formula: 'I△7 → #Idim7 → IIm7 → V7',
      description: 'VIm7 대신 #Idim7을 써서 베이스가 반음 상행(C → C# → D)하며 IIm7으로 연결되는 진행',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('C♯', 'dim7', '#Idim7', null, true),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7')
      ]
    },
    {
      id: '03-desc-dim-turnaround',
      name: '03. 하행 디미니쉬 턴어라운드',
      formula: 'I△7 → bIIIdim7 → IIm7 → V7',
      description: 'VIm7 대신 bIIIdim7을 써서 베이스가 반음 하행(E♭ → D)하며 세련되게 IIm7으로 연결되는 진행',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('E♭', 'dim7', 'bIIIdim7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7')
      ]
    },
    {
      id: '04-subdominant-minor',
      name: '04. 서브도미넌트 마이너 진행',
      formula: 'I△7 → I7 → IV△7 → IVm7',
      description: '세컨더리 도미넌트(I7)로 4도(IV)에 진입한 뒤 모달 인터체인지(IVm7)로 애절한 여운을 남기는 진행',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('C', '7', 'I7'),
        chordItem('F', 'maj7', 'IV△7'),
        chordItem('F', 'm7', 'IVm7')
      ]
    },
    {
      id: '05-major-ii-v-i',
      name: '05. 메이저 II–V–I',
      formula: 'IIm7 → V7 → I△7',
      description: '재즈 화성학의 가장 기본이 되는 표준 3코드 종지 진행',
      basePc: 0,
      items: [
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7'),
        chordItem('C', 'maj7', 'I△7')
      ]
    },
    {
      id: '06-minor-ii-v-i',
      name: '06. 마이너 II–V–i',
      formula: 'IIm7(b5) → V7 → Im(△7)',
      description: '하모닉·멜로딕 마이너 사운드가 결합된 단조 핵심 종지 진행',
      basePc: 0,
      items: [
        chordItem('D', 'm7b5', 'IIm7(b5)'),
        chordItem('G', '7', 'V7'),
        chordItem('C', 'mMaj7', 'Im(△7)')
      ]
    },
    {
      id: '07-tritone-turnaround',
      name: '07. 트라이톤 대리 턴어라운드',
      formula: 'I△7 → VI7 → IIm7 → bII7',
      description: 'V7을 증4도 대리(bII7)로 바꿔 베이스가 반음씩 하행하는 세련된 순환 진행',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('A', '7', 'VI7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('D♭', '7', 'bII7')
      ]
    },
    {
      id: '08-backdoor',
      name: '08. 백도어 진행 (Backdoor)',
      formula: 'IV△7 → IVm7 → bVII7 → I△7',
      description: '정문(V7) 대신 서브도미넌트 마이너 계통의 bVII7으로 뒷문 해결하는 현대적 진행 (There Will Never Be Another You)',
      basePc: 0,
      items: [
        chordItem('F', 'maj7', 'IV△7'),
        chordItem('F', 'm7', 'IVm7'),
        chordItem('B♭', '7', 'bVII7'),
        chordItem('C', 'maj7', 'I△7')
      ]
    },
    {
      id: '09-take-the-a-train',
      name: '09. 테이크 더 에이 트레인 진행',
      formula: 'I△7 → II7 → IIm7 → V7',
      description: '2도 도미넌트(II7, 리디안 도미넌트)를 경유해 경쾌하게 뻗어 나가는 스윙 진행 (Take the "A" Train, Girl from Ipanema)',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('D', '7', 'II7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7')
      ]
    },
    {
      id: '10-rhythm-changes-a',
      name: '10. 리듬 체인지 A파트',
      formula: 'I△7 → VI7 → IIm7 → V7 → IIIm7 → VI7 → IIm7 → V7',
      description: '비밥 재즈의 교과서. I 대신 III으로 토닉 대리해 순환하는 8마디 구조 (I Got Rhythm, Oleo)',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('A', '7', 'VI7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7'),
        chordItem('E', 'm7', 'IIIm7'),
        chordItem('A', '7', 'VI7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7')
      ]
    },
    {
      id: '11-dim-ascending-passing',
      name: '11. 디미니쉬 상행 패싱 진행',
      formula: 'I△7 → #Idim7 → IIm7 → #IIdim7 → IIIm7',
      description: '베이스가 1 → #1 → 2 → #2 → 3으로 연속 반음 상행하며 3도까지 뻗어가는 경과 진행',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('C♯', 'dim7', '#Idim7', null, true),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('D♯', 'dim7', '#IIdim7', null, true),
        chordItem('E', 'm7', 'IIIm7')
      ]
    },
    {
      id: '12-autumn-leaves',
      name: '12. 어텀 리브즈 진행 (4도 순환)',
      formula: 'IIm7 → V7 → I△7 → IV△7 → VIIm7(b5) → III7 → VIm7',
      description: '메이저 II-V-I과 나란한단조의 마이너 II-V-i이 하나로 이어지는 스탠다드 표준 구조 (Autumn Leaves)',
      basePc: 0,
      items: [
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7'),
        chordItem('C', 'maj7', 'I△7'),
        chordItem('F', 'maj7', 'IV△7'),
        chordItem('B', 'm7b5', 'VIIm7(b5)'),
        chordItem('E', '7', 'III7'),
        chordItem('A', 'm7', 'VIm7')
      ]
    },
    {
      id: '13-coltrane-changes',
      name: '13. 콜트레인 체인지 (3도 순환)',
      formula: 'I△7 → bIII7 → bVI△7 → VII7 → III△7',
      description: '장3도 간격의 키 센터(C - A♭ - E)를 도미넌트로 돌파하는 모던 재즈 핵심 진행 (Giant Steps 1~4마디)',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('E♭', '7', 'bIII7'),
        chordItem('A♭', 'maj7', 'bVI△7'),
        chordItem('B', '7', 'VII7'),
        chordItem('E', 'maj7', 'III△7')
      ]
    },
    {
      id: '14-jazz-blues-12',
      name: '14. 재즈 블루스 (12마디 정석)',
      formula: 'I7 → IV7 → I7 → Vm7 → I7 → IV7 → #IVdim7 → I7 → VI7 → IIm7 → V7 → VI7',
      description: '3코드 블루스를 II-V와 디미니쉬 경과음, 턴어라운드로 확장한 12마디 표준 폼 (Billie\'s Bounce)',
      basePc: 0,
      items: [
        chordItem('C', '7', 'I7'),
        chordItem('F', '7', 'IV7'),
        chordItem('C', '7', 'I7'),
        chordItem('G', 'm7', 'Vm7'),
        chordItem('C', '7', 'I7'),
        chordItem('F', '7', 'IV7'),
        chordItem('F♯', 'dim7', '#IVdim7', null, true),
        chordItem('C', '7', 'I7'),
        chordItem('A', '7', 'VI7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7'),
        chordItem('A', '7', 'VI7')
      ]
    },
    {
      id: '15-bird-blues',
      name: '15. 버드 블루스 (Bird Blues)',
      formula: 'I△7 → VIIm7(b5) → III7 → VIm7(b5) → II7 → Vm7 → I7 → IV△7',
      description: '찰리 파커가 정립한 고난도 블루스. 4도로 향하기 위해 반음계적 마이너 II-V를 연속으로 밟는 8마디 진행 (Blues for Alice)',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('B', 'm7b5', 'VIIm7(b5)'),
        chordItem('E', '7', 'III7'),
        chordItem('A', 'm7b5', 'VIm7(b5)'),
        chordItem('D', '7', 'II7'),
        chordItem('G', 'm7', 'Vm7'),
        chordItem('C', '7', 'I7'),
        chordItem('F', 'maj7', 'IV△7')
      ]
    },
    {
      id: '16-minor-cliche',
      name: '16. 마이너 클리셰 (Line Cliché)',
      formula: 'Im → Im(△7) → Im7 → Im6',
      description: '근음은 고정한 채 내성(5음→7음→♭7음→6음)만 반음씩 하행하며 애절함을 극대화하는 진행 (My Funny Valentine)',
      basePc: 0,
      items: [
        chordItem('C', 'min', 'Im'),
        chordItem('C', 'mMaj7', 'Im(△7)'),
        chordItem('C', 'm7', 'Im7'),
        chordItem('C', 'm6', 'Im6')
      ]
    },
    {
      id: '17-tadd-dameron',
      name: '17. 테드 다메론 턴어라운드',
      formula: 'I△7 → bIII△7 → bVI△7 → bII△7',
      description: '모든 코드를 메이저 세븐스(△7)로 치환하고 단3도·완전4도 간격으로 도약하는 모던 턴어라운드 (Lady Bird 엔딩)',
      basePc: 0,
      items: [
        chordItem('C', 'maj7', 'I△7'),
        chordItem('E♭', 'maj7', 'bIII△7'),
        chordItem('A♭', 'maj7', 'bVI△7'),
        chordItem('D♭', 'maj7', 'bII△7')
      ]
    },
    {
      id: '18-all-the-things',
      name: '18. 올 더 씽즈 유 아 (4도 순환 전조)',
      formula: 'VIm7 → IIm7 → V7 → I△7 → IV△7 → VII7 → III△7',
      description: '4도 상행 순환을 타다가 도미넌트를 통해 먼 조성(III△7)으로 매끄럽게 전조하는 구조 (All the Things You Are)',
      basePc: 0,
      items: [
        chordItem('A', 'm7', 'VIm7'),
        chordItem('D', 'm7', 'IIm7'),
        chordItem('G', '7', 'V7'),
        chordItem('C', 'maj7', 'I△7'),
        chordItem('F', 'maj7', 'IV△7'),
        chordItem('B', '7', 'VII7'),
        chordItem('E', 'maj7', 'III△7')
      ]
    },
    {
      id: '19-modal-vamp',
      name: '19. 모달 뱀프 (Modal Vamp)',
      formula: 'Im7 → bIIm7 → Im7 → bIIm7',
      description: '기능 화성(도미넌트 해결)을 배제하고 같은 코드 폼을 반음 평행 이동하며 모드 색채에 집중하는 진행 (So What)',
      basePc: 0,
      items: [
        chordItem('D', 'm7', 'Im7'),
        chordItem('E♭', 'm7', 'bIIm7'),
        chordItem('D', 'm7', 'Im7'),
        chordItem('E♭', 'm7', 'bIIm7')
      ]
    }
  ];

  const PROGRESSION_PRESETS = PROGRESSION_PRESET_LIST.reduce((acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  }, {});

  /**
   * Format Real-Book-style chord symbol from root, quality, tensions, and optional slash bass.
   */
  function formatChordSymbol(rootObj, qualityObj, tensions, bassObj, preferAccidental) {
    const t9 = tensions ? tensions.ninth : null;
    const t11 = tensions ? tensions.eleventh : null;
    const t13 = tensions ? tensions.thirteenth : null;

    let base = (preferAccidental === 'sharp' || preferAccidental === true)
      ? PC_SHARP[rootObj.pc]
      : (preferAccidental === 'flat' ? PC_FLAT[rootObj.pc] : rootObj.label);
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
      // Triads / sus / power / add9 chords
      base += qualityObj.symbol;
      if (t9 === '9' && !t11 && !t13 && (qId === 'maj' || qId === 'min')) {
        base += qId === 'maj' ? 'add9' : '(add9)';
      } else {
        if (t9 && !(qId === 'add9' && t9 === '9')) parens.push(t9 === '#9' ? '♯9' : (t9 === 'b9' ? '♭9' : '9'));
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
      if (t11 === '#11') return '7#11';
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

  const BASS_DEGREE_FALLBACK = {
    0: '1',
    1: '♭2',
    2: '2',
    3: '♭3',
    4: '3',
    5: '4',
    6: '♯4',
    7: '5',
    8: '♭6',
    9: '6',
    10: '♭7',
    11: '7'
  };

  function mapFormulaDegree(deg) {
    if (deg === 'R') return '1';
    if (deg === '°7') return '♭♭7';
    return deg;
  }

  function formatChordFormula(qualityObj, activeTensions, rootObj, bassObj, hasSlashBass) {
    const parts = qualityObj.intervals.map((iv) => mapFormulaDegree(iv.degree));
    activeTensions.forEach((tOpt) => {
      parts.push(tOpt.label);
    });
    let text = parts.join(' - ');

    if (hasSlashBass && bassObj && bassObj.pc !== null) {
      const bassSemi = ((bassObj.pc - rootObj.pc) % 12 + 12) % 12;
      const coreMatch = qualityObj.intervals.find((iv) => (iv.semi % 12) === bassSemi);
      const tenMatch = activeTensions.find((t) => (t.semi % 12) === bassSemi);
      const bassDeg = coreMatch
        ? mapFormulaDegree(coreMatch.degree)
        : (tenMatch ? tenMatch.label : (BASS_DEGREE_FALLBACK[bassSemi] || ''));
      if (bassDeg) {
        text += ` / ${bassDeg}`;
      }
    }
    return text;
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
    const activeTensions = [t9Opt, t11Opt, t13Opt].filter(
      (tOpt) => tOpt && !(qualityObj.id === 'add9' && tOpt.id === '9')
    );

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
    const prefAcc = spec.preferAccidental || (spec.preferSharp ? 'sharp' : null);
    const preferFlatSpelling = prefAcc === 'sharp'
      ? false
      : (prefAcc === 'flat' ? true : rootObj.preferFlat);
    const rootDisplayName = prefAcc === 'sharp'
      ? PC_SHARP[rootObj.pc]
      : (prefAcc === 'flat' ? PC_FLAT[rootObj.pc] : rootObj.label);

    qualityObj.intervals.forEach((iv) => {
      if (shouldOmitFifth && iv.semi === 7) return;
      const pc = (rootObj.pc + iv.semi) % 12;
      tones.push({
        noteName: spellNote(pc, iv.degree, preferFlatSpelling),
        degree: iv.degree,
        isTension: false,
        isBass: false
      });
    });
    activeTensions.forEach((tOpt) => {
      const pc = (rootObj.pc + tOpt.semi) % 12;
      tones.push({
        noteName: spellNote(pc, tOpt.label, preferFlatSpelling),
        degree: tOpt.label,
        isTension: true,
        isBass: false
      });
    });

    const symbol = formatChordSymbol(rootObj, qualityObj, tensions, bassObj, prefAcc);
    const formula = formatChordFormula(qualityObj, activeTensions, rootObj, bassObj, hasSlashBass);
    const resolvedGuitarQuality = hasSlashBass
      ? null
      : resolveGuitarVoicingQuality(qualityObj, t9Opt, t11Opt, t13Opt);

    return {
      symbol,
      formula,
      rootNote: rootDisplayName,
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
          ninth: t9Opt && !(qualityObj.id === 'add9' && t9Opt.id === '9') ? t9Opt.id : null,
          eleventh: t11Opt ? t11Opt.id : null,
          thirteenth: t13Opt ? t13Opt.id : null
        },
        bassIdx,
        roman: spec.roman || null,
        preferSharp: prefAcc === 'sharp',
        preferAccidental: prefAcc
      }
    };
  }

  global.ChordBuilder = {
    ROOT_OPTIONS,
    QUALITY_OPTIONS,
    QUALITY_CATEGORIES,
    TENSION_GROUPS,
    BASS_OPTIONS,
    PROGRESSION_PRESET_LIST,
    PROGRESSION_PRESETS,
    buildChord
  };
})(window);
