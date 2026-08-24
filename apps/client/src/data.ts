export type AssetType = '视频' | '音频' | '图片' | '文档';
export type AssetStatus = '已分析' | '待分析' | '离线';
export type MediaAnalysisStatus =
  | 'PENDING'
  | 'READY'
  | 'FAILED'
  | 'NOT_APPLICABLE';

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  duration: number;
  size: string;
  resolution: string;
  bins: string[];
  ng: number;
  people: string[];
  source: string;
  updated: string;
  status: AssetStatus;
  mediaStatus?: MediaAnalysisStatus;
  mediaErrorCode?: string | null;
  thumbnailAvailable?: boolean;
  media?: string;
}

export interface Evidence {
  id: string;
  title: string;
  detail: string;
  lane: 'quality' | 'person' | 'transcript' | 'review';
  tone: 'warn' | 'info' | 'accent' | 'success';
  start: number;
  end: number;
  confidence: number;
}

export interface BinNode {
  id: string;
  label: string;
  assetIds: string[];
}

const MEDIA_ROOT = `${import.meta.env.BASE_URL}media`;

export const ASSETS: Asset[] = [
  {
    id: 'a1',
    name: 'A001_C001_采访开场.mp4',
    type: '视频',
    duration: 752,
    size: '2.4 GB',
    resolution: '3840x2160',
    bins: ['all', 'interview', 'favorites'],
    ng: 2,
    people: ['人1'],
    source: '人工导入',
    updated: '今天 10:24',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-main.webp`,
  },
  {
    id: 'a2',
    name: 'A001_C002_侧面采访.mp4',
    type: '视频',
    duration: 1201,
    size: '684 MB',
    resolution: '3840x2160',
    bins: ['all', 'interview'],
    ng: 3,
    people: ['人1'],
    source: '人工导入',
    updated: '今天 10:24',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-side.webp`,
  },
  {
    id: 'a3',
    name: 'A001_C003_采访补充.mp4',
    type: '视频',
    duration: 638,
    size: '351 MB',
    resolution: '1920x1080',
    bins: ['all', 'interview'],
    ng: 1,
    people: ['人1'],
    source: '人工导入',
    updated: '今天 10:25',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-desk.webp`,
  },
  {
    id: 'a4',
    name: 'B001_C010_街景.mp4',
    type: '视频',
    duration: 421,
    size: '227 MB',
    resolution: '3840x2160',
    bins: ['all', 'broll'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '昨天 17:02',
    status: '已分析',
    media: `${MEDIA_ROOT}/street-car.webp`,
  },
  {
    id: 'a5',
    name: 'B001_C020_城市日落.mp4',
    type: '视频',
    duration: 355,
    size: '190 MB',
    resolution: '3840x2160',
    bins: ['all', 'broll', 'favorites'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '昨天 17:03',
    status: '已分析',
    media: `${MEDIA_ROOT}/sunset-city.webp`,
  },
  {
    id: 'a6',
    name: 'A002_C003_导演访谈.mp4',
    type: '视频',
    duration: 1876,
    size: '1.1 GB',
    resolution: '1920x1080',
    bins: ['all', 'interview', 'favorites'],
    ng: 2,
    people: ['人2'],
    source: '人工导入',
    updated: '昨天 15:40',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-dark.webp`,
  },
  {
    id: 'a7',
    name: '城市环境声_01.wav',
    type: '音频',
    duration: 2301,
    size: '218 MB',
    resolution: '48 kHz / 24 bit',
    bins: ['all', 'audio'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '周一 13:12',
    status: '已分析',
  },
  {
    id: 'a8',
    name: '采访领夹麦_人1.wav',
    type: '音频',
    duration: 1838,
    size: '172 MB',
    resolution: '48 kHz / 24 bit',
    bins: ['all', 'audio', 'interview'],
    ng: 4,
    people: ['人1'],
    source: '人工导入',
    updated: '周一 13:14',
    status: '已分析',
  },
  {
    id: 'a9',
    name: 'C001_照片_01.jpg',
    type: '图片',
    duration: 0,
    size: '8.2 MB',
    resolution: '3000x2000',
    bins: ['all', 'images'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '周一 11:20',
    status: '已分析',
    media: `${MEDIA_ROOT}/street-architecture.webp`,
  },
  {
    id: 'a10',
    name: '采访提纲_v3.pdf',
    type: '文档',
    duration: 0,
    size: '1.4 MB',
    resolution: '18 页',
    bins: ['all', 'documents'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '上周五 18:40',
    status: '待分析',
  },
  {
    id: 'a11',
    name: 'B001_C011_过街人群.mp4',
    type: '视频',
    duration: 562,
    size: '319 MB',
    resolution: '3840x2160',
    bins: ['all', 'broll'],
    ng: 0,
    people: ['人3'],
    source: '人工导入',
    updated: '昨天 17:04',
    status: '已分析',
    media: `${MEDIA_ROOT}/street-car.webp`,
  },
  {
    id: 'a12',
    name: 'B001_C012_建筑推镜.mp4',
    type: '视频',
    duration: 488,
    size: '284 MB',
    resolution: '3840x2160',
    bins: ['all', 'broll'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '昨天 17:05',
    status: '已分析',
    media: `${MEDIA_ROOT}/street-architecture.webp`,
  },
  {
    id: 'a13',
    name: 'B001_C015_咖啡厅.mp4',
    type: '视频',
    duration: 240,
    size: '131 MB',
    resolution: '1920x1080',
    bins: ['all', 'broll', 'offline'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '6 天前',
    status: '离线',
    media: `${MEDIA_ROOT}/cafe-wide.webp`,
  },
  {
    id: 'a14',
    name: 'A001_C004_采访反打.mp4',
    type: '视频',
    duration: 884,
    size: '506 MB',
    resolution: '3840x2160',
    bins: ['all', 'interview'],
    ng: 1,
    people: ['人1'],
    source: '人工导入',
    updated: '今天 10:26',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-desk.webp`,
  },
  {
    id: 'a15',
    name: 'A001_C005_采访手部特写.mp4',
    type: '视频',
    duration: 392,
    size: '228 MB',
    resolution: '3840x2160',
    bins: ['all', 'interview'],
    ng: 0,
    people: ['人1'],
    source: '人工导入',
    updated: '今天 10:27',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-side.webp`,
  },
  {
    id: 'a16',
    name: 'A002_C004_导演访谈补充.mp4',
    type: '视频',
    duration: 1042,
    size: '612 MB',
    resolution: '1920x1080',
    bins: ['all', 'interview'],
    ng: 2,
    people: ['人2'],
    source: '人工导入',
    updated: '昨天 15:44',
    status: '已分析',
    media: `${MEDIA_ROOT}/interview-dark.webp`,
  },
  {
    id: 'a17',
    name: 'B001_C030_高架车流.mp4',
    type: '视频',
    duration: 508,
    size: '301 MB',
    resolution: '3840x2160',
    bins: ['all', 'broll'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '昨天 17:06',
    status: '已分析',
    media: `${MEDIA_ROOT}/street-car.webp`,
  },
  {
    id: 'a18',
    name: 'B001_C040_建筑空镜.mp4',
    type: '视频',
    duration: 466,
    size: '276 MB',
    resolution: '3840x2160',
    bins: ['all', 'broll'],
    ng: 0,
    people: [],
    source: '人工导入',
    updated: '昨天 17:09',
    status: '已分析',
    media: `${MEDIA_ROOT}/street-architecture.webp`,
  },
];

export const BINS: BinNode[] = [
  { id: 'interview', label: '采访', assetIds: ['a1', 'a2', 'a3', 'a6', 'a8', 'a14', 'a15', 'a16'] },
  { id: 'broll', label: '街拍与空镜', assetIds: ['a4', 'a5', 'a11', 'a12', 'a13', 'a17', 'a18'] },
  { id: 'audio', label: '同期声与环境声', assetIds: ['a7', 'a8'] },
  { id: 'images', label: '照片', assetIds: ['a9'] },
  { id: 'documents', label: '文档', assetIds: ['a10'] },
];

export const SMART_BINS: BinNode[] = [
  { id: 'smart-recent', label: '最近导入', assetIds: ['a1', 'a2', 'a3', 'a14', 'a15'] },
  {
    id: 'smart-people',
    label: '人物素材',
    assetIds: ASSETS.filter((asset) => asset.people.length > 0).map((asset) => asset.id),
  },
  {
    id: 'smart-ng',
    label: 'NG 候选',
    assetIds: ASSETS.filter((asset) => asset.ng > 0).map((asset) => asset.id),
  },
  {
    id: 'smart-offline',
    label: '离线素材',
    assetIds: ASSETS.filter((asset) => asset.status === '离线').map((asset) => asset.id),
  },
];

export const DEFAULT_USER_BINS: BinNode[] = [
  { id: 'user-selected-answers', label: '精选回答', assetIds: ['a1', 'a2', 'a6'] },
  { id: 'user-ending-broll', label: '片尾空镜', assetIds: ['a5', 'a12', 'a18'] },
  { id: 'user-follow-up', label: '待补录', assetIds: ['a13'] },
];

export const EVIDENCE: Record<string, Evidence[]> = {
  a1: [
    {
      id: 'e-a1-1',
      title: '口播停顿，建议复核',
      detail: 'NG 候选 · 口播词',
      lane: 'quality',
      tone: 'warn',
      start: 0.18,
      end: 0.25,
      confidence: 87,
    },
    {
      id: 'e-a1-2',
      title: '主讲人正面回答',
      detail: '人物 · 人1',
      lane: 'person',
      tone: 'info',
      start: 0.34,
      end: 0.47,
      confidence: 94,
    },
    {
      id: 'e-a1-3',
      title: '产品参数说明',
      detail: '转写 · 关键词',
      lane: 'transcript',
      tone: 'accent',
      start: 0.55,
      end: 0.72,
      confidence: 96,
    },
  ],
  a2: [
    {
      id: 'e-a2-1',
      title: '回答前的重复起句',
      detail: 'NG 候选 · 重复',
      lane: 'quality',
      tone: 'warn',
      start: 0.08,
      end: 0.15,
      confidence: 91,
    },
    {
      id: 'e-a2-2',
      title: '侧面采访有效回答',
      detail: '人物 · 人1',
      lane: 'person',
      tone: 'info',
      start: 0.5,
      end: 0.65,
      confidence: 94,
    },
    {
      id: 'e-a2-3',
      title: '人工标记：保留情绪停顿',
      detail: '人工批注',
      lane: 'review',
      tone: 'success',
      start: 0.71,
      end: 0.82,
      confidence: 100,
    },
  ],
};

export const CHAT_HISTORY = [
  '按人物和拍摄段落整理素材',
  '查找采访中的口播停顿',
  '为《城与人》准备粗剪计划',
  '复核离线素材和代理状态',
  '整理城市空镜候选',
];

export const INITIAL_POSITIONS: Record<string, { x: number; y: number; z: number }> = {
  a1: { x: 36, y: 34, z: 1 },
  a2: { x: 154, y: 66, z: 2 },
  a3: { x: 304, y: 30, z: 3 },
  a13: { x: 466, y: 60, z: 4 },
  a4: { x: 86, y: 210, z: 5 },
  a5: { x: 255, y: 202, z: 6 },
  a6: { x: 424, y: 190, z: 7 },
};
