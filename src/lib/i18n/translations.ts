import type { Locale, RegionId } from "@/types/castle";

export const LOCALES: { id: Locale; short: string; native: string }[] = [
  { id: "zh-TW", short: "繁", native: "繁體中文" },
  { id: "zh-CN", short: "简", native: "简体中文" },
  { id: "ja", short: "日", native: "日本語" },
  { id: "ko", short: "한", native: "한국어" },
  { id: "en", short: "EN", native: "English" },
];

export const REGION_NAMES: Record<Locale, Record<RegionId, string>> = {
  "zh-TW": {
    hokkaido: "北海道",
    tohoku: "東北",
    kanto: "關東",
    chubu: "中部",
    kinki: "近畿",
    chugoku: "中國",
    shikoku: "四國",
    kyushu: "九州・沖繩",
  },
  "zh-CN": {
    hokkaido: "北海道",
    tohoku: "东北",
    kanto: "关东",
    chubu: "中部",
    kinki: "近畿",
    chugoku: "中国",
    shikoku: "四国",
    kyushu: "九州・冲绳",
  },
  ja: {
    hokkaido: "北海道",
    tohoku: "東北",
    kanto: "関東",
    chubu: "中部",
    kinki: "近畿",
    chugoku: "中国",
    shikoku: "四国",
    kyushu: "九州・沖縄",
  },
  ko: {
    hokkaido: "홋카이도",
    tohoku: "도호쿠",
    kanto: "간토",
    chubu: "주부",
    kinki: "긴키",
    chugoku: "주고쿠",
    shikoku: "시코쿠",
    kyushu: "규슈·오키나와",
  },
  en: {
    hokkaido: "Hokkaido",
    tohoku: "Tohoku",
    kanto: "Kanto",
    chubu: "Chubu",
    kinki: "Kinki",
    chugoku: "Chugoku",
    shikoku: "Shikoku",
    kyushu: "Kyushu & Okinawa",
  },
};

export interface UiCopy {
  brandName: string;
  brandSubtitle: string;
  docTitle: string;
  // Nav & Top Bar
  navMap: string;
  navStampBook: string;
  navConquest: string;
  navAccount: string;
  navLogin: string;
  googleLoginBtn: string;
  jstLabel: string;
  stampedShort: string;
  // Theme & Map
  darkMode: string;
  lightMode: string;
  mapWashi: string;
  mapTopo: string;
  locateMe: string;
  resetJapan: string;
  allJapan: string;
  legend100: string;
  legendZoku: string;
  legendStamped: string;
  legendStampSpot: string;
  // Filters & Search
  searchPlaceholder: string;
  searchPlaceholderMobile: string;
  filterAll200: string;
  filter100: string;
  filterZoku: string;
  filterStatusAll: string;
  filterUnstamped: string;
  filterStamped: string;
  filterWishlist: string;
  filterTagAll: string;
  filterExisting12: string;
  filterNational5: string;
  filterWorldHeritage: string;
  filterOffsite: string;
  showingCount: (n: number) => string;
  sortByDist: string;
  sortByNo: string;
  resetFilters: string;
  emptyFilterTitle: string;
  showAll200Btn: string;
  // List & Mobile Sheet
  stampLabelPrefix: string;
  offsiteBadge: string;
  exploreCount: (n: number) => string;
  expandSheet: string;
  collapseSheet: string;
  tapExpandHint: string;
  quickStampBtn: string;
  // Detail Card
  backToList: string;
  addWishlist: string;
  wishlisted: string;
  series100Label: string;
  seriesZokuLabel: string;
  aliasPrefix: string;
  oldProvincePrefix: string;
  stampedTitle: string;
  editJournalBtn: string;
  gpsVerifiedBadge: string;
  photosCount: (n: number) => string;
  stampCtaBtn: string;
  stampRadarTitle: string;
  compareDualPinBtn: string;
  primaryStampTab: string;
  backupStampTab: (idx: number) => string;
  offsiteAlertTitle: string;
  offsiteAlertBody: (dist: string) => string;
  hours24h: string;
  hoursRef: (open: string, close: string) => string;
  admissionPaid: string;
  admissionFree: string;
  navToStampBtn: string;
  navToCastleBtn: string;
  myJournalTitle: string;
  manageAlbumBtn: string;
  archiveTitle: string;
  specStructure: string;
  specDifficulty: string;
  specBuiltYear: string;
  specLords: string;
  specRemains: string;
  wikiLink: string;
  nearbyTitle: string;
  difficultyLabels: Record<1 | 2 | 3, { label: string; desc: string }>;
  // Check-in Modal
  checkInEditTitle: (name: string) => string;
  checkInNewTitle: (name: string) => string;
  stampRitualDone: string;
  visitDateLabel: string;
  gpsVerifyBtn: string;
  gpsVerifiedBtn: string;
  gpsDetecting: string;
  gpsSuccess: (dist: string) => string;
  gpsFar: (dist: string) => string;
  gpsDenied: string;
  gpsUnsupported: string;
  actualStampSpotLabel: string;
  photoUploadLabel: string;
  coverTag: string;
  uploadPhotoBtn: string;
  processingPhoto: string;
  weatherLabel: string;
  weatherOptions: Record<
    "sunny" | "cloudy" | "rainy" | "sakura" | "autumn" | "snow",
    string
  >;
  ratingLabel: string;
  noteLabel: string;
  notePlaceholder: string;
  revokeStampBtn: string;
  updateJournalBtn: string;
  saveStampBtn: string;
  // Stampbook View
  stampbookEyebrow: string;
  stampbookTitle: string;
  stampbookDesc: string;
  stampbookSearchPlaceholder: string;
  stampbookEmptyTitle: string;
  stampbookEmptyDesc: string;
  cardMapBtn: string;
  cardStampBtn: string;
  cardNoteBtn: string;
  // Conquest Dashboard
  conquestEyebrow: string;
  conquestTitle: string;
  conquestDesc: string;
  loadDemoBtn: string;
  exportCardBtn: string;
  exportingCardBtn: string;
  currentRankLabel: string;
  conquestRate: (pct: string) => string;
  prefecturesVisited: (n: number) => string;
  prefecturesFull: (n: number) => string;
  cardSignatureLabel: string;
  cardSignaturePlaceholder: string;
  metric100: string;
  metricZoku: string;
  metricExisting12: string;
  metricNational5: string;
  metricWorldHeritage: string;
  metricPhotos: string;
  metricPhotosSub: string;
  regionSectionTitle: string;
  regionSectionHint: string;
  regionRate: (pct: number) => string;
  prefSectionTitle: string;
  prefLegendNone: string;
  prefLegendPartial: string;
  prefLegendFull: string;
  recentSectionTitle: string;
  // Account Modal (100% consumer-friendly, zero engineer jargon!)
  accountEyebrow: string;
  accountTitleSignedIn: string;
  accountTitleGuest: string;
  accountSignedInBadge: string;
  accountSummary: (castles: number, photos: number) => string;
  logoutBtn: string;
  accountGuestDesc: string;
  continueWithGoogleBtn: string;
  cloudReadyNotice: string;
  cloudSyncCardTitle: string;
  cloudSyncCardActive: string;
  cloudSyncCardReady: string;
  offlineCardTitle: string;
  offlineCardDesc: string;
  backupSectionTitle: string;
  exportBackupBtn: string;
  importBackupBtn: string;
  demoBtnFull: string;
  backupExportedMsg: string;
  backupImportedMsg: string;
  backupInvalidMsg: string;
  demoLoadedMsg: string;
  syncingCloudLabel: string;
  // Toasts
  toastSignedIn: string;
  toastSignedOut: string;
  toastSaved: (code: string, name: string) => string;
  toastRevoked: string;
  toastWishAdded: string;
  toastWishRemoved: string;
  toastLocated: string;
  toastLocateDenied: string;
  toastLocateUnsupported: string;
  // Share Card PNG
  shareCardTitle: string;
  shareCardDefaultHandle: string;
  shareCardRankPrefix: string;
  shareCardTotalLabel: string;
  shareCardRegionTitle: string;
  shareCardRecentTitle: string;
  shareCardRecentEmpty: string;
  shareCardFooter: (prefs: number, photos: number) => string;
  // Ranks
  ranks: {
    r200: { title: string; subtitle: string };
    r150: { title: string; subtitle: string };
    r100: { title: string; subtitle: string };
    r60: { title: string; subtitle: string };
    r30: { title: string; subtitle: string };
    r10: { title: string; subtitle: string };
    r1: { title: string; subtitle: string };
    r0: { title: string; subtitle: string };
  };
}

export const UI_COPY: Record<Locale, UiCopy> = {
  "zh-TW": {
    brandName: "名城手帖",
    brandSubtitle: "日本100名城・續100名城",
    docTitle: "名城手帖｜日本100名城・續100名城地圖",
    navMap: "地圖",
    navStampBook: "印章簿",
    navConquest: "統計",
    navAccount: "帳號",
    navLogin: "登入",
    googleLoginBtn: "登入",
    jstLabel: "日本時間",
    stampedShort: "已打卡",
    darkMode: "深色",
    lightMode: "淺色",
    mapWashi: "淡色地圖",
    mapTopo: "地形圖",
    locateMe: "定位",
    resetJapan: "全日本",
    allJapan: "全日本",
    legend100: "100名城",
    legendZoku: "續100名城",
    legendStamped: "已打卡",
    legendStampSpot: "印章處",
    searchPlaceholder: "搜尋城名、編號、都道府縣…",
    searchPlaceholderMobile: "搜尋日本 200 名城…",
    filterAll200: "全200",
    filter100: "100名城",
    filterZoku: "續100",
    filterStatusAll: "全部",
    filterUnstamped: "未訪問",
    filterStamped: "已打卡",
    filterWishlist: "收藏",
    filterTagAll: "全部",
    filterExisting12: "現存12天守",
    filterNational5: "國寶5城",
    filterWorldHeritage: "世界遺產",
    filterOffsite: "城外印章",
    showingCount: (n) => `${n} 座`,
    sortByDist: "依距離",
    sortByNo: "依編號",
    resetFilters: "清除",
    emptyFilterTitle: "沒有符合條件的名城",
    showAll200Btn: "顯示全部",
    stampLabelPrefix: "印章：",
    offsiteBadge: "城外印章",
    exploreCount: (n) => `${n} 座名城`,
    expandSheet: "展開",
    collapseSheet: "收合",
    tapExpandHint: "展開詳情與印章位置",
    quickStampBtn: "打卡",
    backToList: "返回",
    addWishlist: "收藏",
    wishlisted: "已收藏",
    series100Label: "100名城",
    seriesZokuLabel: "續100名城",
    aliasPrefix: "別名",
    oldProvincePrefix: "",
    stampedTitle: "已登城",
    editJournalBtn: "編輯",
    gpsVerifiedBadge: "GPS 認證",
    photosCount: (n) => `${n} 張照片`,
    stampCtaBtn: "登城打卡",
    stampRadarTitle: "印章位置",
    compareDualPinBtn: "地圖查看",
    primaryStampTab: "主要地點",
    backupStampTab: (i) => `替代點 ${i}`,
    offsiteAlertTitle: "城外設置：",
    offsiteAlertBody: (d) => `距城跡約 ${d}`,
    hours24h: "24 小時開放",
    hoursRef: (o, c) => `${o} – ${c}`,
    admissionPaid: "可能需門票",
    admissionFree: "免費區域",
    navToStampBtn: "印章處導航",
    navToCastleBtn: "城跡導航",
    myJournalTitle: "我的紀錄",
    manageAlbumBtn: "編輯",
    archiveTitle: "簡介",
    specStructure: "構造",
    specDifficulty: "步行難度",
    specBuiltYear: "築城",
    specLords: "城主",
    specRemains: "遺構",
    wikiLink: "Wikipedia（日文）",
    nearbyTitle: "附近名城",
    difficultyLabels: {
      1: { label: "輕鬆平地", desc: "平城／公園步道" },
      2: { label: "微坡散策", desc: "階梯或丘陵坂道" },
      3: { label: "本格山城", desc: "建議防滑健行鞋" },
    },
    checkInEditTitle: (n) => `${n}｜編輯紀錄`,
    checkInNewTitle: (n) => `${n}｜登城打卡`,
    stampRitualDone: "已記錄",
    visitDateLabel: "造訪日期",
    gpsVerifyBtn: "GPS 位置驗證",
    gpsVerifiedBtn: "已通過 GPS 驗證",
    gpsDetecting: "定位中…",
    gpsSuccess: (d) => `現場驗證完成（距離約 ${d}）`,
    gpsFar: (d) => `目前距離約 ${d}，仍可手動紀錄。`,
    gpsDenied: "無法取得位置，仍可直接手動儲存。",
    gpsUnsupported: "此裝置不支援定位。",
    actualStampSpotLabel: "蓋章地點",
    photoUploadLabel: "旅拍照片（最多 6 張）",
    coverTag: "封面",
    uploadPhotoBtn: "新增照片",
    processingPhoto: "處理中…",
    weatherLabel: "天候",
    weatherOptions: {
      sunny: "晴",
      cloudy: "陰",
      rainy: "雨",
      sakura: "櫻",
      autumn: "楓",
      snow: "雪",
    },
    ratingLabel: "評分",
    noteLabel: "備忘",
    notePlaceholder: "寫下筆記、交通或心得…",
    revokeStampBtn: "刪除紀錄",
    updateJournalBtn: "儲存變更",
    saveStampBtn: "儲存紀錄",
    stampbookEyebrow: "",
    stampbookTitle: "印章簿",
    stampbookDesc: "",
    stampbookSearchPlaceholder: "搜尋編號、城名或縣市…",
    stampbookEmptyTitle: "沒有符合條件的名城",
    stampbookEmptyDesc: "請調整篩選條件。",
    cardMapBtn: "地圖",
    cardStampBtn: "打卡",
    cardNoteBtn: "編輯",
    conquestEyebrow: "",
    conquestTitle: "登城統計",
    conquestDesc: "",
    loadDemoBtn: "載入範例",
    exportCardBtn: "匯出紀錄圖",
    exportingCardBtn: "匯出中…",
    currentRankLabel: "稱號",
    conquestRate: (p) => `${p}%`,
    prefecturesVisited: (n) => `已訪 ${n} / 47 都道府縣`,
    prefecturesFull: (n) => `全縣完成 ${n}`,
    cardSignatureLabel: "圖片署名",
    cardSignaturePlaceholder: "輸入暱稱…",
    metric100: "日本100名城",
    metricZoku: "續100名城",
    metricExisting12: "現存12天守",
    metricNational5: "國寶5城",
    metricWorldHeritage: "世界遺產",
    metricPhotos: "旅拍照片",
    metricPhotosSub: "本機與雲端保存",
    regionSectionTitle: "各區域進度",
    regionSectionHint: "點擊跳至地圖",
    regionRate: (p) => `${p}%`,
    prefSectionTitle: "47 都道府縣",
    prefLegendNone: "未訪",
    prefLegendPartial: "部分",
    prefLegendFull: "完成",
    recentSectionTitle: "最近打卡",
    accountEyebrow: "",
    accountTitleSignedIn: "帳號",
    accountTitleGuest: "登入",
    accountSignedInBadge: "已連線 Google 雲端同步",
    accountSummary: (c, p) => `已打卡 ${c} 城 · ${p} 張照片`,
    logoutBtn: "登出",
    accountGuestDesc: "登入 Google 帳號即可跨手機與電腦同步打卡紀錄與照片。",
    continueWithGoogleBtn: "使用 Google 帳號登入",
    cloudReadyNotice: "雲端登入準備中，目前所有紀錄皆保存於本機。",
    cloudSyncCardTitle: "雲端同步",
    cloudSyncCardActive: "已開啟",
    cloudSyncCardReady: "登入後開啟",
    offlineCardTitle: "離線使用",
    offlineCardDesc: "無網路亦可瀏覽",
    backupSectionTitle: "資料備份",
    exportBackupBtn: "匯出備份",
    importBackupBtn: "匯入還原",
    demoBtnFull: "載入 6 城示範紀錄",
    backupExportedMsg: "已下載個人攻城手帖備份檔。",
    backupImportedMsg: "已成功還原攻城手帖紀錄！",
    backupInvalidMsg: "檔案格式不符，請選擇名城手帖匯出的備份檔。",
    demoLoadedMsg: "已載入 6 座代表名城示範紀錄！",
    syncingCloudLabel: "雲端同步中…",
    toastSignedIn: "已使用 Google 帳號登入，雲端同步已啟動",
    toastSignedOut: "已登出帳號，切換為本機手帖模式",
    toastSaved: (code, name) => `已收入手帖：NO.${code} ${name}`,
    toastRevoked: "已撤銷該座名城之朱印紀錄",
    toastWishAdded: "已加入攻城想去清單",
    toastWishRemoved: "已從想去清單移除",
    toastLocated: "已定位完成，名城列表已依距離排序",
    toastLocateDenied: "未授予位置權限，請於瀏覽器設定開啟定位",
    toastLocateUnsupported: "此裝置不支援定位功能",
    shareCardTitle: "名城手帖・攻城戰績錄",
    shareCardDefaultHandle: "巡城旅人",
    shareCardRankPrefix: "稱號：",
    shareCardTotalLabel: "總制霸城數",
    shareCardRegionTitle: "八大地方攻略進度",
    shareCardRecentTitle: "最近押印名城",
    shareCardRecentEmpty: "尚未押印名城 — 即將踏上日本百名城巡禮",
    shareCardFooter: (prefs, photos) =>
      `踏破 ${prefs}/47 都道府縣 · 累計旅拍 ${photos} 張`,
    ranks: {
      r200: { title: "二百名城完全制霸", subtitle: "踏遍日本列島城郭史詩" },
      r150: { title: "天下布武", subtitle: "名城版圖已逾四分之三" },
      r100: { title: "百城制霸者", subtitle: "跨越百城門檻的資深攻城家" },
      r60: { title: "一國一城之主", subtitle: "足跡遍及日本諸國要衝" },
      r30: { title: "侍大將", subtitle: "深諳平城與山城攻略之道" },
      r10: { title: "諸國巡禮者", subtitle: "正式踏上列島名城之旅" },
      r1: { title: "城郭見習", subtitle: "已蓋下珍貴的第一枚朱印" },
      r0: { title: "初陣旅人", subtitle: "從地圖挑一座心儀名城啟程吧" },
    },
  },

  "zh-CN": {
    brandName: "名城手帖",
    brandSubtitle: "日本100名城・续100名城巡礼地图",
    docTitle: "名城手帖｜日本100名城・续100名城 巡礼地图与朱印手帖",
    navMap: "地图探索",
    navStampBook: "朱印手帖",
    navConquest: "制霸战绩",
    navAccount: "账号",
    navLogin: "登录",
    googleLoginBtn: "Google 登录",
    jstLabel: "日本时间",
    stampedShort: "已集章",
    darkMode: "墨染夜城",
    lightMode: "和纸日间",
    mapWashi: "和纸淡色图",
    mapTopo: "山城地形图",
    locateMe: "当前位置",
    resetJapan: "全日本",
    allJapan: "全日本",
    legend100: "100名城",
    legendZoku: "续100名城",
    legendStamped: "已集章",
    legendStampSpot: "印章处",
    searchPlaceholder: "搜索城名、编号 #059、都道府县、印章处…",
    searchPlaceholderMobile: "搜索日本 200 名城或印章点…",
    filterAll200: "全200",
    filter100: "100名城",
    filterZoku: "续100",
    filterStatusAll: "全部",
    filterUnstamped: "未攻克",
    filterStamped: "已集章",
    filterWishlist: "想去",
    filterTagAll: "不限特色",
    filterExisting12: "现存12天守",
    filterNational5: "国宝5城",
    filterWorldHeritage: "世界遗产",
    filterOffsite: "离城印章警戒",
    showingCount: (n) => `显示 ${n} 座名城`,
    sortByDist: "按距离排序",
    sortByNo: "按编号排序",
    resetFilters: "重置筛选",
    emptyFilterTitle: "找不到符合条件的名城",
    showAll200Btn: "显示全部 200 座名城",
    stampLabelPrefix: "印章：",
    offsiteBadge: "离城印章",
    exploreCount: (n) => `探索 ${n} 座日本名城`,
    expandSheet: "展开",
    collapseSheet: "收起",
    tapExpandHint: "点击上方展开完整介绍与双坐标导航",
    quickStampBtn: "盖章打卡",
    backToList: "返回名城列表",
    addWishlist: "加入想去",
    wishlisted: "已收藏想去",
    series100Label: "100名城",
    seriesZokuLabel: "续100名城",
    aliasPrefix: "别称",
    oldProvincePrefix: "古",
    stampedTitle: "已登城集章",
    editJournalBtn: "编辑／加照片",
    gpsVerifiedBadge: "GPS 现场认证",
    photosCount: (n) => `旅拍 ${n} 张`,
    stampCtaBtn: "登城打卡",
    stampRadarTitle: "印章位置",
    compareDualPinBtn: "地图查看",
    primaryStampTab: "主要地点",
    backupStampTab: (i) => `替代点 ${i}`,
    offsiteAlertTitle: "城外设置：",
    offsiteAlertBody: (d) => `距城迹约 ${d}`,
    hours24h: "24 小时开放",
    hoursRef: (o, c) => `${o} – ${c}`,
    admissionPaid: "可能需门票",
    admissionFree: "免费区域",
    navToStampBtn: "印章处导航",
    navToCastleBtn: "城迹导航",
    myJournalTitle: "我的记录",
    manageAlbumBtn: "编辑",
    archiveTitle: "简介",
    specStructure: "构造",
    specDifficulty: "步行难度",
    specBuiltYear: "筑城",
    specLords: "城主",
    specRemains: "遗构",
    wikiLink: "Wikipedia（日文）",
    nearbyTitle: "附近名城",
    difficultyLabels: {
      1: { label: "轻松平地", desc: "平城／公园步道" },
      2: { label: "微坡散策", desc: "阶梯或丘陵坂道" },
      3: { label: "硬核山城", desc: "建议防滑徒步鞋" },
    },
    checkInEditTitle: (n) => `编辑 ${n} 登城手帖`,
    checkInNewTitle: (n) => `${n}・盖下登城朱印`,
    stampRitualDone: "登城朱印・押印完了",
    visitDateLabel: "登城集章日期",
    gpsVerifyBtn: "现场 GPS 距离认证（选填）",
    gpsVerifiedBtn: "已通过现场 GPS 认证",
    gpsDetecting: "正在检测您与城迹／印章点的距离…",
    gpsSuccess: (d) => `现场 GPS 认证成功（距现场约 ${d}）`,
    gpsFar: (d) => `当前距离约 ${d}，仍可使用「旅程补登」方式盖下朱印。`,
    gpsDenied: "无法获取定位权限，您仍可直接完成手动盖章记录。",
    gpsUnsupported: "此浏览器不支持 GPS 定位功能。",
    actualStampSpotLabel: "实际盖章地点",
    photoUploadLabel: "旅拍照片上传（最多 6 张・首张将成为封面）",
    coverTag: "封面",
    uploadPhotoBtn: "上传照片",
    processingPhoto: "处理中…",
    weatherLabel: "当日天候・季节",
    weatherOptions: {
      sunny: "晴朗",
      cloudy: "阴云",
      rainy: "雨访",
      sakura: "樱季",
      autumn: "红叶",
      snow: "雪景",
    },
    ratingLabel: "个人喜爱评分",
    noteLabel: "登城手记・攻略备忘",
    notePlaceholder: "记录天守风光、石垣细节、印章台动线或城下町美食…",
    revokeStampBtn: "撤销印章",
    updateJournalBtn: "更新登城手帖",
    saveStampBtn: "押印完成・收入手帖",
    stampbookEyebrow: "OFFICIAL STAMP ARCHIVE · NO.001 — NO.200",
    stampbookTitle: "登城朱印手帖",
    stampbookDesc:
      "收录日本100名城与续日本100名城共 200 座城郭专属朱印。点击任一城格即可押印打卡，或切换回地图查看印章位置。",
    stampbookSearchPlaceholder: "搜索编号、城名或都道府县…",
    stampbookEmptyTitle: "此筛选条件下暂无符合的名城",
    stampbookEmptyDesc: "试着清除关键字或切换地区与集章状态。",
    cardMapBtn: "地图",
    cardStampBtn: "盖章",
    cardNoteBtn: "手记",
    conquestEyebrow: "CONQUEST ARCHIVE & PREFECTURE ATLAS",
    conquestTitle: "制霸图鉴与攻城战绩",
    conquestDesc:
      "追踪全日本八大地方、四十七都道府县与现存十二天守的攻略版图，并一键导出高清社交分享战绩卡。",
    loadDemoBtn: "载入 6 城体验示例",
    exportCardBtn: "导出高清战绩卡 (PNG)",
    exportingCardBtn: "生成中…",
    currentRankLabel: "当前称号",
    conquestRate: (p) => `${p}% 制霸`,
    prefecturesVisited: (n) => `已踏破 ${n} / 47 都道府县`,
    prefecturesFull: (n) => `全县制霸 ${n} 县`,
    cardSignatureLabel: "战绩卡署名（导出 PNG 时印于海报抬头）",
    cardSignaturePlaceholder: "输入您的旅人称号或昵称…",
    metric100: "日本100名城",
    metricZoku: "续日本100名城",
    metricExisting12: "现存12天守",
    metricNational5: "国宝5城",
    metricWorldHeritage: "世界遗产城郭",
    metricPhotos: "累计旅拍照片",
    metricPhotosSub: "清晰保存于个人手帖",
    regionSectionTitle: "八大地方制霸进度",
    regionSectionHint: "点击地区直接在地图查看",
    regionRate: (p) => `制霸率 ${p}%`,
    prefSectionTitle: "四十七都道府县制霸图谱",
    prefLegendNone: "未踏足",
    prefLegendPartial: "攻略中",
    prefLegendFull: "全制霸",
    recentSectionTitle: "近期登城记录",
    accountEyebrow: "TRAVELER PROFILE & CLOUD SYNC",
    accountTitleSignedIn: "我的攻城账号",
    accountTitleGuest: "登录名城手帖",
    accountSignedInBadge: "Google 账号已安全连接・云端同步中",
    accountSummary: (c, p) => `已集章 ${c} 城 · 旅拍 ${p} 张`,
    logoutBtn: "退出登录",
    accountGuestDesc:
      "使用 Google 账号登录，即可将您的百名城朱印、旅拍照片与想去清单跨手机与电脑自动同步；未登录前所有记录也会安心保存在当前设备中。",
    continueWithGoogleBtn: "使用 Google 账号登录",
    cloudReadyNotice:
      "云端 Google 登录服务即将正式开放！目前您的所有朱印与照片均已安全保存于本机，也可随时导出备份档随身携带。",
    cloudSyncCardTitle: "跨设备云端同步",
    cloudSyncCardActive: "已启用・朱印与旅拍实时同步至您的个人云端",
    cloudSyncCardReady: "登录 Google 账号后即可跨手机与电脑自动备份",
    offlineCardTitle: "山城离线保存",
    offlineCardDesc: "即使在深山城迹无信号处也能随时查看与打卡",
    backupSectionTitle: "个人手帖备份与迁移",
    exportBackupBtn: "下载记录备份档",
    importBackupBtn: "导入备份档还原",
    demoBtnFull: "载入 6 城体验示例（快速预览集章地图与战绩卡）",
    backupExportedMsg: "已下载个人攻城手帖备份档。",
    backupImportedMsg: "已成功还原攻城手帖记录！",
    backupInvalidMsg: "文件格式不符，请选择名城手帖导出的备份档。",
    demoLoadedMsg: "已载入 6 座代表名城示范记录！",
    syncingCloudLabel: "云端同步中…",
    toastSignedIn: "已使用 Google 账号登录，云端同步已启动",
    toastSignedOut: "已退出登录，切换为本机手帖模式",
    toastSaved: (code, name) => `已收入手帖：NO.${code} ${name}`,
    toastRevoked: "已撤销该座名城的朱印记录",
    toastWishAdded: "已加入攻城想去清单",
    toastWishRemoved: "已从想去清单移除",
    toastLocated: "定位完成，名城列表已按距离排序",
    toastLocateDenied: "未授予位置权限，请在浏览器设置开启定位",
    toastLocateUnsupported: "当前设备不支持定位功能",
    shareCardTitle: "名城手帖・攻城战绩录",
    shareCardDefaultHandle: "巡城旅人",
    shareCardRankPrefix: "称号：",
    shareCardTotalLabel: "总制霸城数",
    shareCardRegionTitle: "八大地方攻略进度",
    shareCardRecentTitle: "最近押印名城",
    shareCardRecentEmpty: "尚未押印名城 — 即将踏上日本百名城巡礼",
    shareCardFooter: (prefs, photos) =>
      `踏破 ${prefs}/47 都道府县 · 累计旅拍 ${photos} 张`,
    ranks: {
      r200: { title: "二百名城完全制霸", subtitle: "踏遍日本列岛城郭史诗" },
      r150: { title: "天下布武", subtitle: "名城版图已逾四分之三" },
      r100: { title: "百城制霸者", subtitle: "跨越百城门槛的资深攻城家" },
      r60: { title: "一国一城之主", subtitle: "足迹遍及日本诸国要冲" },
      r30: { title: "侍大将", subtitle: "深谙平城与山城攻略之道" },
      r10: { title: "诸国巡礼者", subtitle: "正式踏上列岛名城之旅" },
      r1: { title: "城郭见习", subtitle: "已盖下珍贵的第一枚朱印" },
      r0: { title: "初阵旅人", subtitle: "从地图挑一座心仪名城启程吧" },
    },
  },

  ja: {
    brandName: "名城手帖",
    brandSubtitle: "日本100名城・続日本100名城 巡礼マップ",
    docTitle: "名城手帖｜日本100名城・続日本100名城 巡礼マップ＆スタンプ帳",
    navMap: "マップ探索",
    navStampBook: "スタンプ帳",
    navConquest: "制覇記録",
    navAccount: "アカウント",
    navLogin: "ログイン",
    googleLoginBtn: "Google ログイン",
    jstLabel: "日本時間",
    stampedShort: "登城済",
    darkMode: "墨染ナイト",
    lightMode: "和紙デイ",
    mapWashi: "和紙淡色図",
    mapTopo: "山城地形図",
    locateMe: "現在地",
    resetJapan: "全国表示",
    allJapan: "全国",
    legend100: "100名城",
    legendZoku: "続100名城",
    legendStamped: "登城済",
    legendStampSpot: "スタンプ場所",
    searchPlaceholder: "城名・番号 #059・都道府県・スタンプ設置場所で検索…",
    searchPlaceholderMobile: "日本200名城・スタンプ場所を検索…",
    filterAll200: "全200城",
    filter100: "100名城",
    filterZoku: "続100",
    filterStatusAll: "すべて",
    filterUnstamped: "未登城",
    filterStamped: "登城済",
    filterWishlist: "行きたい",
    filterTagAll: "指定なし",
    filterExisting12: "現存12天守",
    filterNational5: "国宝5城",
    filterWorldHeritage: "世界遺産",
    filterOffsite: "城外スタンプ注意",
    showingCount: (n) => `${n} 城を表示中`,
    sortByDist: "近い順",
    sortByNo: "番号順",
    resetFilters: "条件クリア",
    emptyFilterTitle: "該当する名城が見つかりません",
    showAll200Btn: "全200城を表示",
    stampLabelPrefix: "スタンプ：",
    offsiteBadge: "城外設置",
    exploreCount: (n) => `日本名城 ${n} 城を探索`,
    expandSheet: "開く",
    collapseSheet: "閉じる",
    tapExpandHint: "タップして城郭詳細とスタンプ設置場所を表示",
    quickStampBtn: "登城スタンプ",
    backToList: "名城一覧へ戻る",
    addWishlist: "行きたい登録",
    wishlisted: "行きたい済",
    series100Label: "100名城",
    seriesZokuLabel: "続100名城",
    aliasPrefix: "別名",
    oldProvincePrefix: "旧国名 ",
    stampedTitle: "登城・押印済",
    editJournalBtn: "編集・写真追加",
    gpsVerifiedBadge: "現地GPS認証",
    photosCount: (n) => `写真 ${n} 枚`,
    stampCtaBtn: "登城を記録",
    stampRadarTitle: "スタンプ設置場所",
    compareDualPinBtn: "地図で見る",
    primaryStampTab: "主な場所",
    backupStampTab: (i) => `代替 ${i}`,
    offsiteAlertTitle: "城外設置：",
    offsiteAlertBody: (d) => `城跡から約 ${d}`,
    hours24h: "24時間押印可",
    hoursRef: (o, c) => `${o} – ${c}`,
    admissionPaid: "入場料が必要な場合あり",
    admissionFree: "無料エリア",
    navToStampBtn: "スタンプ場所へ",
    navToCastleBtn: "城跡へ",
    myJournalTitle: "マイ記録",
    manageAlbumBtn: "編集",
    archiveTitle: "概要",
    specStructure: "構造",
    specDifficulty: "登城難易度",
    specBuiltYear: "築城",
    specLords: "主な城主",
    specRemains: "遺構",
    wikiLink: "Wikipedia",
    nearbyTitle: "周辺の名城",
    difficultyLabels: {
      1: { label: "散策向け", desc: "平城・公園整備済" },
      2: { label: "軽い登坂", desc: "石段・丘陵ルート" },
      3: { label: "本格山城", desc: "トレッキング靴推奨" },
    },
    checkInEditTitle: (n) => `${n} の登城記録を編集`,
    checkInNewTitle: (n) => `${n}・登城スタンプを押印`,
    stampRitualDone: "登城朱印・押印完了",
    visitDateLabel: "登城日",
    gpsVerifyBtn: "現地GPS距離チェック（任意）",
    gpsVerifiedBtn: "現地GPS認証済み",
    gpsDetecting: "城跡・スタンプ設置場所との距離を計測中…",
    gpsSuccess: (d) => `現地GPS認証に成功しました（現地から約 ${d}）`,
    gpsFar: (d) => `現在地から約 ${d} 離れていますが、手動記録として押印できます。`,
    gpsDenied: "位置情報の許可がありません。手動でそのまま登城記録を保存できます。",
    gpsUnsupported: "このブラウザはGPS位置情報に対応していません。",
    actualStampSpotLabel: "押印した設置場所",
    photoUploadLabel: "旅の写真を追加（最大6枚・1枚目が表紙になります）",
    coverTag: "表紙",
    uploadPhotoBtn: "写真を追加",
    processingPhoto: "処理中…",
    weatherLabel: "当日の天候・季節",
    weatherOptions: {
      sunny: "晴れ",
      cloudy: "くもり",
      rainy: "雨",
      sakura: "桜",
      autumn: "紅葉",
      snow: "雪景色",
    },
    ratingLabel: "お気に入り度",
    noteLabel: "登城メモ・見どころ記録",
    notePlaceholder: "天守や石垣の印象、スタンプ台の場所、城下町グルメなどを記録…",
    revokeStampBtn: "記録を削除",
    updateJournalBtn: "登城記録を更新",
    saveStampBtn: "押印して手帖に保存",
    stampbookEyebrow: "OFFICIAL STAMP ARCHIVE · NO.001 — NO.200",
    stampbookTitle: "登城スタンプ帳",
    stampbookDesc:
      "日本100名城・続日本100名城の全200城オリジナル朱印を収録。タップで押印記録、または地図へ移動できます。",
    stampbookSearchPlaceholder: "番号・城名・都道府県で検索…",
    stampbookEmptyTitle: "条件に一致する城がありません",
    stampbookEmptyDesc: "検索語やエリア・登城状況の絞り込みを見直してください。",
    cardMapBtn: "地図",
    cardStampBtn: "押印",
    cardNoteBtn: "記録",
    conquestEyebrow: "CONQUEST ARCHIVE & PREFECTURE ATLAS",
    conquestTitle: "制覇記録＆都道府県マップ",
    conquestDesc:
      "全国8地方・47都道府県・現存12天守の攻略状況を一望し、SNS共有用の高解像度ポスター画像を書き出せます。",
    loadDemoBtn: "6城のサンプル記録を試す",
    exportCardBtn: "戦績カード画像を書き出す (PNG)",
    exportingCardBtn: "書き出し中…",
    currentRankLabel: "現在の称号",
    conquestRate: (p) => `制覇率 ${p}%`,
    prefecturesVisited: (n) => `${n} / 47 都道府県を訪問`,
    prefecturesFull: (n) => `完全制覇 ${n} 県`,
    cardSignatureLabel: "カード署名（書き出し画像に表示する名前）",
    cardSignaturePlaceholder: "ニックネームや称号を入力…",
    metric100: "日本100名城",
    metricZoku: "続日本100名城",
    metricExisting12: "現存12天守",
    metricNational5: "国宝5城",
    metricWorldHeritage: "世界遺産城郭",
    metricPhotos: "保存した写真",
    metricPhotosSub: "手帖に高画質保存",
    regionSectionTitle: "8地方別 攻略進捗",
    regionSectionHint: "エリアをタップすると地図へ移動します",
    regionRate: (p) => `制覇率 ${p}%`,
    prefSectionTitle: "47都道府県 制覇タイル",
    prefLegendNone: "未訪問",
    prefLegendPartial: "攻略中",
    prefLegendFull: "全制覇",
    recentSectionTitle: "最近の登城記録",
    accountEyebrow: "TRAVELER PROFILE & CLOUD SYNC",
    accountTitleSignedIn: "マイアカウント",
    accountTitleGuest: "名城手帖にログイン",
    accountSignedInBadge: "Google アカウント連携中・クラウド同期有効",
    accountSummary: (c, p) => `登城済 ${c} 城 · 写真 ${p} 枚`,
    logoutBtn: "ログアウト",
    accountGuestDesc:
      "Google アカウントでログインすると、スマホとPCの間でスタンプ記録・写真・行きたいリストが自動同期されます。未ログイン時も端末内に安全に保存されます。",
    continueWithGoogleBtn: "Google アカウントでログイン",
    cloudReadyNotice:
      "Google クラウドログイン機能はまもなく公開予定です。現在のスタンプや写真はすべてこの端末に安全に保存されており、バックアップ書き出しも可能です。",
    cloudSyncCardTitle: "クラウド自動同期",
    cloudSyncCardActive: "有効・登城記録と写真がクラウドへ自動保存されます",
    cloudSyncCardReady: "Googleログインで複数端末のデータが自動で同期",
    offlineCardTitle: "山城オフライン対応",
    offlineCardDesc: "電波の届きにくい山城でも安心して記録を閲覧・保存",
    backupSectionTitle: "手帖データのバックアップ・復元",
    exportBackupBtn: "バックアップを保存",
    importBackupBtn: "バックアップから復元",
    demoBtnFull: "6城のサンプル記録を読み込む（制覇画面をお試し）",
    backupExportedMsg: "手帖バックアップファイルを保存しました。",
    backupImportedMsg: "バックアップから登城記録を復元しました！",
    backupInvalidMsg: "ファイル形式が正しくありません。名城手帖のバックアップを選択してください。",
    demoLoadedMsg: "代表的な6城のサンプル記録を読み込みました！",
    syncingCloudLabel: "クラウド同期中…",
    toastSignedIn: "Googleアカウントでログインしました",
    toastSignedOut: "ログアウトしました（端末保存モード）",
    toastSaved: (code, name) => `手帖に記録しました：NO.${code} ${name}`,
    toastRevoked: "登城スタンプ記録を削除しました",
    toastWishAdded: "行きたいリストに追加しました",
    toastWishRemoved: "行きたいリストから削除しました",
    toastLocated: "現在地を取得し、近い順に並び替えました",
    toastLocateDenied: "位置情報の権限を許可してください",
    toastLocateUnsupported: "この端末では位置情報が利用できません",
    shareCardTitle: "名城手帖・登城制覇記録",
    shareCardDefaultHandle: "城巡り旅人",
    shareCardRankPrefix: "称号：",
    shareCardTotalLabel: "制覇城数",
    shareCardRegionTitle: "8地方別 攻略進捗",
    shareCardRecentTitle: "最近の押印名城",
    shareCardRecentEmpty: "まだ押印がありません — 名城巡りを始めましょう",
    shareCardFooter: (prefs, photos) =>
      `${prefs}/47 都道府県訪問 · 写真 ${photos} 枚`,
    ranks: {
      r200: { title: "200名城完全制覇", subtitle: "日本列島の全名城を踏破" },
      r150: { title: "天下布武", subtitle: "4分の3以上の名城を制覇" },
      r100: { title: "百城制覇者", subtitle: "百城を超えた熟練の城郭旅人" },
      r60: { title: "一国一城の主", subtitle: "全国の名城を巡る達人" },
      r30: { title: "侍大将", subtitle: "平城も山城も自在に攻略" },
      r10: { title: "諸国巡礼者", subtitle: "本格的な城巡り旅が進行中" },
      r1: { title: "城郭見習い", subtitle: "記念すべき初スタンプを獲得" },
      r0: { title: "初陣の旅人", subtitle: "地図から最初の名城を選びましょう" },
    },
  },

  ko: {
    brandName: "명성수첩",
    brandSubtitle: "일본 100명성·속 100명성 순례 지도",
    docTitle: "명성수첩｜일본 100명성·속 100명성 지도 & 스탬프북",
    navMap: "지도 탐색",
    navStampBook: "스탬프북",
    navConquest: "제패 기록",
    navAccount: "계정",
    navLogin: "로그인",
    googleLoginBtn: "Google 로그인",
    jstLabel: "일본 시간",
    stampedShort: "스탬프",
    darkMode: "먹빛 야간",
    lightMode: "화지 주간",
    mapWashi: "화지 담색 지도",
    mapTopo: "산성 지형도",
    locateMe: "내 위치",
    resetJapan: "일본 전체",
    allJapan: "일본 전체",
    legend100: "100명성",
    legendZoku: "속 100명성",
    legendStamped: "방문 완료",
    legendStampSpot: "스탬프 위치",
    searchPlaceholder: "성 이름, 번호 #059, 도도부현, 스탬프 장소 검색…",
    searchPlaceholderMobile: "일본 200명성·스탬프 위치 검색…",
    filterAll200: "전 200성",
    filter100: "100명성",
    filterZoku: "속 100",
    filterStatusAll: "전체",
    filterUnstamped: "미방문",
    filterStamped: "방문 완료",
    filterWishlist: "가고 싶은 성",
    filterTagAll: "전체 특징",
    filterExisting12: "현존 12천수",
    filterNational5: "국보 5성",
    filterWorldHeritage: "세계유산",
    filterOffsite: "성 외곽 스탬프 주의",
    showingCount: (n) => `${n}개 명성 표시 중`,
    sortByDist: "가까운 순",
    sortByNo: "번호 순",
    resetFilters: "필터 초기화",
    emptyFilterTitle: "조건에 맞는 명성이 없습니다",
    showAll200Btn: "전체 200명성 보기",
    stampLabelPrefix: "스탬프: ",
    offsiteBadge: "성 외곽 스탬프",
    exploreCount: (n) => `일본 명성 ${n}곳 탐색`,
    expandSheet: "펼치기",
    collapseSheet: "접기",
    tapExpandHint: "위로 펼쳐 상세 소개와 스탬프 이중 좌표를 확인하세요",
    quickStampBtn: "스탬프 찍기",
    backToList: "목록으로 돌아가기",
    addWishlist: "찜하기",
    wishlisted: "찜 완료",
    series100Label: "100명성",
    seriesZokuLabel: "속 100명성",
    aliasPrefix: "별칭",
    oldProvincePrefix: "옛 영지 ",
    stampedTitle: "등성 스탬프 완료",
    editJournalBtn: "수정 / 사진 추가",
    gpsVerifiedBadge: "현지 GPS 인증",
    photosCount: (n) => `여행 사진 ${n}장`,
    stampCtaBtn: "등성 기록",
    stampRadarTitle: "스탬프 위치",
    compareDualPinBtn: "지도 보기",
    primaryStampTab: "주요 장소",
    backupStampTab: (i) => `대체 ${i}`,
    offsiteAlertTitle: "성 외곽: ",
    offsiteAlertBody: (d) => `성터에서 약 ${d}`,
    hours24h: "24시간 개방",
    hoursRef: (o, c) => `${o} – ${c}`,
    admissionPaid: "입장료 필요 가능",
    admissionFree: "무료 구역",
    navToStampBtn: "스탬프 길안내",
    navToCastleBtn: "성터 길안내",
    myJournalTitle: "내 기록",
    manageAlbumBtn: "수정",
    archiveTitle: "개요",
    specStructure: "구조",
    specDifficulty: "난이도",
    specBuiltYear: "축성",
    specLords: "주요 성주",
    specRemains: "유구",
    wikiLink: "Wikipedia (일본어)",
    nearbyTitle: "주변 명성",
    difficultyLabels: {
      1: { label: "가벼운 산책", desc: "평성 / 공원 산책로" },
      2: { label: "완만한 오르막", desc: "계단 또는 언덕길" },
      3: { label: "본격 산성", desc: "등산화 착용 권장" },
    },
    checkInEditTitle: (n) => `${n} 등성 수첩 수정`,
    checkInNewTitle: (n) => `${n} · 등성 스탬프 찍기`,
    stampRitualDone: "등성 주인 · 날인 완료",
    visitDateLabel: "방문 날짜",
    gpsVerifyBtn: "현지 GPS 거리 인증 (선택)",
    gpsVerifiedBtn: "현지 GPS 인증 완료",
    gpsDetecting: "성터 및 스탬프 위치와의 거리를 측정하는 중…",
    gpsSuccess: (d) => `현지 GPS 인증 완료 (현장까지 약 ${d})`,
    gpsFar: (d) => `현재 약 ${d} 떨어져 있으나 수동 기록으로 날인할 수 있습니다.`,
    gpsDenied: "위치 권한이 없어 수동 기록으로 저장할 수 있습니다.",
    gpsUnsupported: "이 브라우저는 GPS 위치 기능을 지원하지 않습니다.",
    actualStampSpotLabel: "실제 날인 장소",
    photoUploadLabel: "여행 사진 업로드 (최대 6장 · 첫 사진이 표지가 됩니다)",
    coverTag: "표지",
    uploadPhotoBtn: "사진 추가",
    processingPhoto: "처리 중…",
    weatherLabel: "방문 날씨 · 계절",
    weatherOptions: {
      sunny: "맑음",
      cloudy: "흐림",
      rainy: "비",
      sakura: "벚꽃",
      autumn: "단풍",
      snow: "설경",
    },
    ratingLabel: "만족도 평점",
    noteLabel: "등성 메모 · 공략 팁",
    notePlaceholder: "천수각 풍경, 석축 디테일, 스탬프 동선이나 주변 맛집을 기록하세요…",
    revokeStampBtn: "스탬프 취소",
    updateJournalBtn: "수첩 업데이트",
    saveStampBtn: "스탬프 날인 & 저장",
    stampbookEyebrow: "OFFICIAL STAMP ARCHIVE · NO.001 — NO.200",
    stampbookTitle: "등성 스탬프북",
    stampbookDesc:
      "일본 100명성과 속 100명성 200곳의 고유 주인을 담았습니다. 각 성을 눌러 바로 스탬프를 찍거나 지도로 이동할 수 있습니다.",
    stampbookSearchPlaceholder: "번호, 성 이름 또는 도도부현 검색…",
    stampbookEmptyTitle: "조건에 맞는 명성이 없습니다",
    stampbookEmptyDesc: "검색어나 지역·방문 상태 필터를 변경해 보세요.",
    cardMapBtn: "지도",
    cardStampBtn: "날인",
    cardNoteBtn: "메모",
    conquestEyebrow: "CONQUEST ARCHIVE & PREFECTURE ATLAS",
    conquestTitle: "제패 도감 & 공략 전적",
    conquestDesc:
      "일본 8대 지방, 47개 도도부현과 현존 12천수 공략 현황을 한눈에 보고 고화질 SNS 공유 카드로 저장하세요.",
    loadDemoBtn: "6곳 샘플 기록 체험",
    exportCardBtn: "고화질 전적 카드 저장 (PNG)",
    exportingCardBtn: "생성 중…",
    currentRankLabel: "현재 칭호",
    conquestRate: (p) => `${p}% 제패`,
    prefecturesVisited: (n) => `${n} / 47 도도부현 방문`,
    prefecturesFull: (n) => `완전 제패 ${n}곳`,
    cardSignatureLabel: "전적 카드 서명 (PNG 포스터에 표기)",
    cardSignaturePlaceholder: "여행자 닉네임을 입력하세요…",
    metric100: "일본 100명성",
    metricZoku: "속 일본 100명성",
    metricExisting12: "현존 12천수",
    metricNational5: "국보 5성",
    metricWorldHeritage: "세계유산 성곽",
    metricPhotos: "누적 여행 사진",
    metricPhotosSub: "내 수첩에 선명하게 보관",
    regionSectionTitle: "8대 지방별 제패 현황",
    regionSectionHint: "지역을 클릭하면 지도로 바로 이동합니다",
    regionRate: (p) => `제패율 ${p}%`,
    prefSectionTitle: "47 도도부현 제패 타일",
    prefLegendNone: "미방문",
    prefLegendPartial: "공략 중",
    prefLegendFull: "완전 제패",
    recentSectionTitle: "최근 등성 기록",
    accountEyebrow: "TRAVELER PROFILE & CLOUD SYNC",
    accountTitleSignedIn: "내 계정",
    accountTitleGuest: "명성수첩 로그인",
    accountSignedInBadge: "Google 계정 연결됨 · 클라우드 자동 동기화 중",
    accountSummary: (c, p) => `스탬프 ${c}곳 · 사진 ${p}장`,
    logoutBtn: "로그아웃",
    accountGuestDesc:
      "Google 계정으로 로그인하면 스마트폰과 PC 간에 스탬프, 여행 사진, 찜 목록이 자동으로 동기화됩니다. 로그인 전에도 이 기기에 안전하게 저장됩니다.",
    continueWithGoogleBtn: "Google 계정으로 계속하기",
    cloudReadyNotice:
      "Google 클라우드 로그인 기능이 곧 정식 오픈됩니다. 현재 기록과 사진은 이 기기에 안전하게 보관되며 언제든 백업 파일로 내보낼 수 있습니다.",
    cloudSyncCardTitle: "클라우드 자동 동기화",
    cloudSyncCardActive: "활성화됨 · 스탬프와 사진이 클라우드에 자동 동기화",
    cloudSyncCardReady: "Google 로그인 시 여러 기기에서 자동으로 동기화",
    offlineCardTitle: "산성 오프라인 보관",
    offlineCardDesc: "신호가 약한 산성에서도 기록 확인 및 체크인 가능",
    backupSectionTitle: "내 수첩 백업 및 복원",
    exportBackupBtn: "백업 파일 다운로드",
    importBackupBtn: "백업 파일 복원",
    demoBtnFull: "대표 6성 샘플 데이터 불러오기 (제패 지도 미리보기)",
    backupExportedMsg: "명성수첩 백업 파일이 저장되었습니다.",
    backupImportedMsg: "백업 파일에서 기록을 복원했습니다!",
    backupInvalidMsg: "올바른 명성수첩 백업 파일이 아닙니다.",
    demoLoadedMsg: "대표 6개 명성 샘플 기록을 불러왔습니다!",
    syncingCloudLabel: "클라우드 동기화 중…",
    toastSignedIn: "Google 계정으로 로그인되었습니다",
    toastSignedOut: "로그아웃되어 기기 저장 모드로 전환되었습니다",
    toastSaved: (code, name) => `수첩에 저장됨: NO.${code} ${name}`,
    toastRevoked: "해당 성의 스탬프 기록이 삭제되었습니다",
    toastWishAdded: "가고 싶은 성 목록에 추가했습니다",
    toastWishRemoved: "가고 싶은 성 목록에서 제거했습니다",
    toastLocated: "내 위치를 찾았습니다. 가까운 순으로 정렬됩니다",
    toastLocateDenied: "브라우저에서 위치 권한을 허용해 주세요",
    toastLocateUnsupported: "이 기기에서는 위치 기능을 지원하지 않습니다",
    shareCardTitle: "명성수첩 · 등성 제패 기록",
    shareCardDefaultHandle: "성곽 여행자",
    shareCardRankPrefix: "칭호: ",
    shareCardTotalLabel: "총 제패 성 수",
    shareCardRegionTitle: "8대 지방 공략 현황",
    shareCardRecentTitle: "최근 스탬프 명성",
    shareCardRecentEmpty: "아직 날인 기록이 없습니다 — 첫 명성 여행을 시작해 보세요",
    shareCardFooter: (prefs, photos) =>
      `${prefs}/47 도도부현 방문 · 여행 사진 ${photos}장`,
    ranks: {
      r200: { title: "200명성 완전 제패", subtitle: "일본 열도 전 명성 완주" },
      r150: { title: "천하포무", subtitle: "명성 판도의 4분의 3 이상 정복" },
      r100: { title: "백성 제패자", subtitle: "100성을 돌파한 베테랑 탐방가" },
      r60: { title: "일국일성의 주인", subtitle: "일본 전역의 요충지를 섭렵" },
      r30: { title: "사무라이 대장", subtitle: "평성과 산성을 넘나드는 공략가" },
      r10: { title: "제국 순례자", subtitle: "본격적인 일본 명성 순례 중" },
      r1: { title: "성곽 견습생", subtitle: "소중한 첫 스탬프를 획득했습니다" },
      r0: { title: "초진 여행자", subtitle: "지도에서 첫 번째 명성을 골라보세요" },
    },
  },

  en: {
    brandName: "Meijō Techō",
    brandSubtitle: "Japan 100 & Continued 100 Famous Castles Atlas",
    docTitle: "Meijō Techō | Japan 200 Famous Castles Map & Stamp Journal",
    navMap: "Map",
    navStampBook: "Stamp Book",
    navConquest: "Conquest",
    navAccount: "Account",
    navLogin: "Sign In",
    googleLoginBtn: "Google Sign In",
    jstLabel: "Japan Time",
    stampedShort: "Stamped",
    darkMode: "Sumi Night",
    lightMode: "Washi Day",
    mapWashi: "Washi Pale",
    mapTopo: "Mountain Topo",
    locateMe: "My Location",
    resetJapan: "All Japan",
    allJapan: "All Japan",
    legend100: "Top 100",
    legendZoku: "Cont. 100",
    legendStamped: "Stamped",
    legendStampSpot: "Stamp Desk",
    searchPlaceholder: "Search castle, #059, prefecture, stamp office…",
    searchPlaceholderMobile: "Search 200 Japan castles or stamps…",
    filterAll200: "All 200",
    filter100: "Top 100",
    filterZoku: "Cont. 100",
    filterStatusAll: "All",
    filterUnstamped: "Unvisited",
    filterStamped: "Stamped",
    filterWishlist: "Saved",
    filterTagAll: "All Highlights",
    filterExisting12: "12 Original Keeps",
    filterNational5: "5 National Treasures",
    filterWorldHeritage: "UNESCO",
    filterOffsite: "Off-Site Stamp Alert",
    showingCount: (n) => `Showing ${n} castles`,
    sortByDist: "Nearest first",
    sortByNo: "By number",
    resetFilters: "Reset",
    emptyFilterTitle: "No matching castles found",
    showAll200Btn: "Show all 200 castles",
    stampLabelPrefix: "Stamp: ",
    offsiteBadge: "Off-site stamp",
    exploreCount: (n) => `Explore ${n} Japanese Castles`,
    expandSheet: "Expand",
    collapseSheet: "Collapse",
    tapExpandHint: "Tap above for full guide & dual-pin navigation",
    quickStampBtn: "Stamp",
    backToList: "Back to list",
    addWishlist: "Save",
    wishlisted: "Saved",
    series100Label: "Top 100",
    seriesZokuLabel: "Cont. 100",
    aliasPrefix: "Also known as",
    oldProvincePrefix: "Province: ",
    stampedTitle: "Stamped",
    editJournalBtn: "Edit / Photos",
    gpsVerifiedBadge: "GPS Verified",
    photosCount: (n) => `${n} photo${n === 1 ? "" : "s"}`,
    stampCtaBtn: "Check In",
    stampRadarTitle: "Stamp Location",
    compareDualPinBtn: "Show on map",
    primaryStampTab: "Primary",
    backupStampTab: (i) => `Backup ${i}`,
    offsiteAlertTitle: "Off-site: ",
    offsiteAlertBody: (d) => `${d} from castle ruins`,
    hours24h: "Open 24h",
    hoursRef: (o, c) => `${o} – ${c}`,
    admissionPaid: "Ticket may apply",
    admissionFree: "Free access",
    navToStampBtn: "Directions",
    navToCastleBtn: "Castle Directions",
    myJournalTitle: "My Journal",
    manageAlbumBtn: "Edit",
    archiveTitle: "Overview",
    specStructure: "Type",
    specDifficulty: "Access",
    specBuiltYear: "Built",
    specLords: "Lords",
    specRemains: "Remains",
    wikiLink: "Wikipedia (JA)",
    nearbyTitle: "Nearby Castles",
    difficultyLabels: {
      1: { label: "Easy Walk", desc: "Flatland / park paths" },
      2: { label: "Moderate", desc: "Stairs or hilltop slope" },
      3: { label: "Mountain Hike", desc: "Hiking shoes recommended" },
    },
    checkInEditTitle: (n) => `Edit Journal · ${n}`,
    checkInNewTitle: (n) => `Stamp Seal · ${n}`,
    stampRitualDone: "CASTLE SEAL IMPRESSED",
    visitDateLabel: "Visit Date",
    gpsVerifyBtn: "Verify on-site GPS (optional)",
    gpsVerifiedBtn: "On-site GPS Verified",
    gpsDetecting: "Checking distance to castle / stamp desk…",
    gpsSuccess: (d) => `On-site GPS verified (${d} from site)`,
    gpsFar: (d) => `Currently ${d} away — you can still log this visit manually.`,
    gpsDenied: "Location unavailable — you can still record your stamp manually.",
    gpsUnsupported: "GPS geolocation is not supported on this browser.",
    actualStampSpotLabel: "Stamp Location",
    photoUploadLabel: "Travel Photos (up to 6 · first photo becomes cover)",
    coverTag: "Cover",
    uploadPhotoBtn: "Add Photos",
    processingPhoto: "Processing…",
    weatherLabel: "Weather & Season",
    weatherOptions: {
      sunny: "Sunny",
      cloudy: "Cloudy",
      rainy: "Rainy",
      sakura: "Sakura",
      autumn: "Autumn",
      snow: "Snow",
    },
    ratingLabel: "Personal Rating",
    noteLabel: "Field Notes & Travel Tips",
    notePlaceholder: "Capture views from the keep, stonework highlights, stamp desk access, or local food…",
    revokeStampBtn: "Remove",
    updateJournalBtn: "Update Entry",
    saveStampBtn: "Stamp & Save to Journal",
    stampbookEyebrow: "OFFICIAL STAMP ARCHIVE · NO.001 — NO.200",
    stampbookTitle: "Castle Stamp Book",
    stampbookDesc:
      "Bespoke vermilion seals for all 200 Japan Top 100 & Continued 100 Famous Castles. Tap any seal to log your visit or locate it on the map.",
    stampbookSearchPlaceholder: "Search number, castle, or prefecture…",
    stampbookEmptyTitle: "No castles match these filters",
    stampbookEmptyDesc: "Try clearing your search or changing region/status.",
    cardMapBtn: "Map",
    cardStampBtn: "Stamp",
    cardNoteBtn: "Journal",
    conquestEyebrow: "CONQUEST ARCHIVE & PREFECTURE ATLAS",
    conquestTitle: "Conquest Progress & Share Poster",
    conquestDesc:
      "Track your journey across Japan's 8 regions, 47 prefectures, and 12 Original Keeps, then export a high-res editorial travel poster.",
    loadDemoBtn: "Load 6 Sample Castles",
    exportCardBtn: "Export Poster (PNG)",
    exportingCardBtn: "Rendering…",
    currentRankLabel: "Current Rank",
    conquestRate: (p) => `${p}% Complete`,
    prefecturesVisited: (n) => `${n} / 47 Prefectures Visited`,
    prefecturesFull: (n) => `${n} Prefectures 100%`,
    cardSignatureLabel: "Traveler Signature (printed on exported poster)",
    cardSignaturePlaceholder: "Enter your traveler name or handle…",
    metric100: "Top 100 Castles",
    metricZoku: "Continued 100",
    metricExisting12: "12 Original Keeps",
    metricNational5: "5 National Treasures",
    metricWorldHeritage: "UNESCO Sites",
    metricPhotos: "Travel Photos",
    metricPhotosSub: "Stored in your journal",
    regionSectionTitle: "Progress by Region",
    regionSectionHint: "Click any region to explore on map",
    regionRate: (p) => `${p}% conquered`,
    prefSectionTitle: "47 Prefectures Mastery Grid",
    prefLegendNone: "Unvisited",
    prefLegendPartial: "In Progress",
    prefLegendFull: "Complete",
    recentSectionTitle: "Recent Stamped Castles",
    accountEyebrow: "TRAVELER PROFILE & CLOUD SYNC",
    accountTitleSignedIn: "My Traveler Profile",
    accountTitleGuest: "Sign in to Meijō Techō",
    accountSignedInBadge: "Signed in with Google · Cloud Sync Active",
    accountSummary: (c, p) => `${c} castles stamped · ${p} photos`,
    logoutBtn: "Sign Out",
    accountGuestDesc:
      "Sign in with Google to automatically sync your castle stamps, travel photos, and saved list across phone and desktop. Before signing in, everything stays safely saved on this device.",
    continueWithGoogleBtn: "Continue with Google",
    cloudReadyNotice:
      "Google Cloud Sync is launching shortly. All of your stamps and photos are safely saved on this device, and you can export a portable backup anytime.",
    cloudSyncCardTitle: "Cross-Device Cloud Sync",
    cloudSyncCardActive: "Active · Stamps and photos sync automatically across devices",
    cloudSyncCardReady: "Sign in with Google to sync seamlessly across phone & web",
    offlineCardTitle: "Mountain Offline Ready",
    offlineCardDesc: "View stamps and log visits even in remote mountain castle trails",
    backupSectionTitle: "Portable Journal Backup",
    exportBackupBtn: "Download Backup",
    importBackupBtn: "Restore Backup",
    demoBtnFull: "Load 6 Iconic Sample Castles (preview progress & poster)",
    backupExportedMsg: "Journal backup file downloaded.",
    backupImportedMsg: "Journal restored from backup!",
    backupInvalidMsg: "Invalid file format. Please choose a Meijō Techō backup file.",
    demoLoadedMsg: "Loaded 6 iconic castle sample entries!",
    syncingCloudLabel: "Syncing cloud…",
    toastSignedIn: "Signed in with Google — Cloud Sync enabled",
    toastSignedOut: "Signed out — switched to local journal mode",
    toastSaved: (code, name) => `Stamped: NO.${code} ${name}`,
    toastRevoked: "Stamp entry removed",
    toastWishAdded: "Added to saved castles",
    toastWishRemoved: "Removed from saved castles",
    toastLocated: "Located — sorting castles by nearest first",
    toastLocateDenied: "Location permission denied",
    toastLocateUnsupported: "Location is not supported on this device",
    shareCardTitle: "Meijō Techō · Castle Conquest Log",
    shareCardDefaultHandle: "Castle Traveler",
    shareCardRankPrefix: "Rank: ",
    shareCardTotalLabel: "TOTAL STAMPED",
    shareCardRegionTitle: "Regional Mastery",
    shareCardRecentTitle: "Recent Castles",
    shareCardRecentEmpty: "No castles stamped yet — begin your Japan journey",
    shareCardFooter: (prefs, photos) =>
      `${prefs}/47 Prefectures · ${photos} Travel Photos`,
    ranks: {
      r200: { title: "Grand Master of 200 Castles", subtitle: "Every famous castle across Japan conquered" },
      r150: { title: "Shogun of Castles", subtitle: "Over three-quarters of Japan explored" },
      r100: { title: "Centurion Conqueror", subtitle: "Surpassed the legendary 100-castle milestone" },
      r60: { title: "Provincial Daimyo", subtitle: "Footprints spanning Japan's historic provinces" },
      r30: { title: "Samurai Commander", subtitle: "Master of flatland keeps & mountain fortresses" },
      r10: { title: "Pilgrim of Provinces", subtitle: "Deep into the great Japanese castle trail" },
      r1: { title: "Castle Apprentice", subtitle: "Earned your very first vermilion seal" },
      r0: { title: "First-Time Traveler", subtitle: "Pick your first castle on the map to begin" },
    },
  },
};
