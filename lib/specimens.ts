export type SpecimenId = 'monolit' | 'gerbang' | 'menara';

export type MaterialFinishId = 'limestone' | 'slate' | 'brass' | 'cobalt';

export interface MaterialFinish {
  id: MaterialFinishId;
  label: string;
  swatch: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  primaryRoughness: number;
  primaryMetalness: number;
  accentRoughness: number;
  accentMetalness: number;
}

export interface SpecimenCallout {
  id: string;
  index: string;
  title: string;
  description: string;
  /** Exact structural anchor point in the specimen block's local coordinate space (meters) */
  localAnchor: [number, number, number];
  /** Preferred side of the 3D model when projected on wide desktop viewports */
  preferredSide: 'left' | 'right';
}

export interface SpecimenSpec {
  id: SpecimenId;
  indexLabel: string;
  title: string;
  subtitle: string;
  description: string;
  dimensionsLabel: string;
  materialNote: string;
  /** Block physical footprint & height in world units (meters) */
  blockWidth: number;
  blockDepth: number;
  blockHeight: number;
  /** Outer width & height of the reference board spec (meters) */
  boardWidth: number;
  boardHeight: number;
  boardThickness: number;
  holeWidth: number;
  holeDepth: number;
  holeCenterFromHinge: number;
  blockCenterZ: number;
  /** Initial subtle orbit angle for spinning the 3D model inside the hole */
  defaultYaw: number;
  defaultFinish: MaterialFinishId;
  boardTagline: string;
  boardDetails: [string, string];
  /** 4 meaningful structural callouts displayed as sharp billboard speech bubbles in 3D mode */
  callouts: SpecimenCallout[];
}

export const MATERIAL_FINISHES: Record<MaterialFinishId, MaterialFinish> = {
  limestone: {
    id: 'limestone',
    label: 'Batu Kapur',
    swatch: '#EAE8E1',
    primaryColor: 0xeae8e1,
    secondaryColor: 0x334155,
    accentColor: 0x1d4ed8,
    primaryRoughness: 0.72,
    primaryMetalness: 0.06,
    accentRoughness: 0.28,
    accentMetalness: 0.85,
  },
  slate: {
    id: 'slate',
    label: 'Grafit Anodis',
    swatch: '#374151',
    primaryColor: 0x374151,
    secondaryColor: 0x9ca3af,
    accentColor: 0x2563eb,
    primaryRoughness: 0.4,
    primaryMetalness: 0.65,
    accentRoughness: 0.22,
    accentMetalness: 0.9,
  },
  brass: {
    id: 'brass',
    label: 'Kuningan Sikat',
    swatch: '#B89758',
    primaryColor: 0xb89758,
    secondaryColor: 0x27272a,
    accentColor: 0xe5e7eb,
    primaryRoughness: 0.3,
    primaryMetalness: 0.88,
    accentRoughness: 0.25,
    accentMetalness: 0.92,
  },
  cobalt: {
    id: 'cobalt',
    label: 'Keramik Kobalt',
    swatch: '#1E40AF',
    primaryColor: 0x1e40af,
    secondaryColor: 0x334155,
    accentColor: 0x94a3b8,
    primaryRoughness: 0.26,
    primaryMetalness: 0.14,
    accentRoughness: 0.22,
    accentMetalness: 0.88,
  },
};

export const FINISH_LIST: MaterialFinish[] = [
  MATERIAL_FINISHES.limestone,
  MATERIAL_FINISHES.slate,
  MATERIAL_FINISHES.brass,
  MATERIAL_FINISHES.cobalt,
];

export const SPECIMENS: SpecimenSpec[] = [
  {
    id: 'monolit',
    indexLabel: '01',
    title: 'Roket Orbital',
    subtitle: 'Peluncur antariksa tiga tingkat & sirip delta',
    description:
      'Model potongan roket bertingkat berdiri bebas di jendela kartu dan dapat diputar 360°. Tekan Perbesar agar seluruh halaman 2D ini rebah ke belakang berengsel di tepi bawah, menampilkan setiap struktur roket lengkap dengan label penunjuk.',
    dimensionsLabel: '1,32 × 2,16 × 0,92 m',
    materialNote: 'Bodi komposit · Nozel baja',
    blockWidth: 1.32,
    blockDepth: 0.92,
    blockHeight: 2.16,
    boardWidth: 5.2,
    boardHeight: 4.55,
    boardThickness: 0.18,
    holeWidth: 1.76,
    holeDepth: 2.52,
    holeCenterFromHinge: 2.2,
    blockCenterZ: -2.2,
    defaultYaw: 0.48,
    defaultFinish: 'limestone',
    boardTagline: 'Antariksa · 4 Struktur Kunci',
    boardDetails: ['Poros bawah halaman', 'Label mengikuti sudut pandang'],
    callouts: [
      {
        id: 'nose',
        index: '01',
        title: 'Moncong & Muatan',
        description:
          'Kerucut aerodinamis pelindung satelit dari tekanan udara dan panas saat menembus atmosfer.',
        localAnchor: [-0.08, 1.94, 0.14],
        preferredSide: 'left',
      },
      {
        id: 'interstage',
        index: '02',
        title: 'Cincin Pemisah Tingkat',
        description:
          'Rangka pengunci antar-tahap yang melepaskan pendorong utama setelah bahan bakar tingkat pertama habis.',
        localAnchor: [0.27, 1.2, 0.08],
        preferredSide: 'right',
      },
      {
        id: 'fin',
        index: '03',
        title: 'Sirip Stabilisator',
        description:
          'Empat sayap delta di pangkal bodi menjaga lintasan luncur tetap tegak dan seimbang.',
        localAnchor: [-0.46, 0.54, 0.14],
        preferredSide: 'left',
      },
      {
        id: 'nozzle',
        index: '04',
        title: 'Nozel Pendorong',
        description:
          'Corong lonceng logam pemampat gas hasil pembakaran untuk menghasilkan daya dorong vertikal.',
        localAnchor: [0.22, 0.28, 0.16],
        preferredSide: 'right',
      },
    ],
  },
  {
    id: 'gerbang',
    indexLabel: '02',
    title: 'Mercusuar Pesisir',
    subtitle: 'Menara pemandu laut dengan lensa Fresnel',
    description:
      'Struktur mercusuar berlapis lengkap dengan balkon pengawas, ruang kaca lampu bercahaya, dan kubah penangkal petir. Perbesar untuk merebahkan halaman web ini dan menelusuri tiap bagian menara dari berbagai arah.',
    dimensionsLabel: '1,36 × 2,14 × 0,94 m',
    materialNote: 'Batu cetak · Kaca Fresnel',
    blockWidth: 1.36,
    blockDepth: 0.94,
    blockHeight: 2.14,
    boardWidth: 5.4,
    boardHeight: 4.55,
    boardThickness: 0.18,
    holeWidth: 1.82,
    holeDepth: 2.52,
    holeCenterFromHinge: 2.2,
    blockCenterZ: -2.2,
    defaultYaw: -0.44,
    defaultFinish: 'slate',
    boardTagline: 'Maritim · 4 Struktur Kunci',
    boardDetails: ['Poros bawah halaman', 'Label mengikuti sudut pandang'],
    callouts: [
      {
        id: 'cupola',
        index: '01',
        title: 'Kubah & Penangkal Petir',
        description:
          'Atap kedap badai yang dilengkapi jarum logam penyalur petir menuju pondasi laut.',
        localAnchor: [0.08, 2.02, 0.1],
        preferredSide: 'right',
      },
      {
        id: 'lens',
        index: '02',
        title: 'Lensa Fresnel',
        description:
          'Susunan cincin prisma kaca memfokuskan cahaya suar agar terlihat jelas hingga puluhan mil.',
        localAnchor: [-0.21, 1.74, 0.12],
        preferredSide: 'left',
      },
      {
        id: 'balcony',
        index: '03',
        title: 'Balkon Pengawas',
        description:
          'Pelataran melingkar berpagar baja untuk perawatan kaca lampu dan pemantauan arah angin.',
        localAnchor: [0.35, 1.5, 0.1],
        preferredSide: 'right',
      },
      {
        id: 'tower',
        index: '04',
        title: 'Menara & Fondasi',
        description:
          'Dinding meruncing kokoh penahan hempasan ombak dilengkapi pintu akses di permukaan dasar.',
        localAnchor: [-0.26, 0.68, 0.22],
        preferredSide: 'left',
      },
    ],
  },
  {
    id: 'menara',
    indexLabel: '03',
    title: 'Mesin Silinder',
    subtitle: 'Potongan piston, katup & roda gila',
    description:
      'Model potongan mesin bakar tunggal yang memperlihatkan piston di dalam silinder bersirip, kepala katup, busi pemantik, hingga roda gila berjari. Putar di mode 2D atau perbesar untuk membaca penjelasan tiap komponen.',
    dimensionsLabel: '1,42 × 2,02 × 0,92 m',
    materialNote: 'Baja tuang · Keramik busi',
    blockWidth: 1.42,
    blockDepth: 0.92,
    blockHeight: 2.02,
    boardWidth: 5.3,
    boardHeight: 4.55,
    boardThickness: 0.18,
    holeWidth: 1.88,
    holeDepth: 2.52,
    holeCenterFromHinge: 2.2,
    blockCenterZ: -2.2,
    defaultYaw: 0.38,
    defaultFinish: 'brass',
    boardTagline: 'Mekanika · 4 Struktur Kunci',
    boardDetails: ['Poros bawah halaman', 'Label mengikuti sudut pandang'],
    callouts: [
      {
        id: 'spark',
        index: '01',
        title: 'Busi Pemantik',
        description:
          'Memercikkan bunga api listrik di puncak silinder untuk memicu pembakaran bahan bakar.',
        localAnchor: [0.06, 1.9, 0.06],
        preferredSide: 'right',
      },
      {
        id: 'head',
        index: '02',
        title: 'Kepala Silinder & Katup',
        description:
          'Mengatur aliran udara masuk serta pembuangan gas sisa dari ruang bakar bertekanan.',
        localAnchor: [-0.34, 1.54, 0.12],
        preferredSide: 'left',
      },
      {
        id: 'piston',
        index: '03',
        title: 'Piston & Sirip Pendingin',
        description:
          'Torak logam bergerak naik-turun di dalam blok bersirip untuk menyalurkan energi pembakaran.',
        localAnchor: [-0.04, 1.0, 0.25],
        preferredSide: 'left',
      },
      {
        id: 'flywheel',
        index: '04',
        title: 'Roda Gila (Flywheel)',
        description:
          'Cakram berat berjari penyimpan momentum agar putaran poros engkol tetap halus dan stabil.',
        localAnchor: [0.54, 0.44, 0.14],
        preferredSide: 'right',
      },
    ],
  },
];

export function getSpecimenById(id: SpecimenId): SpecimenSpec {
  const found = SPECIMENS.find((s) => s.id === id);
  return found ?? SPECIMENS[0];
}
