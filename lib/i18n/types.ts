export type Locale = "zh" | "en"

export interface Messages {
  // 通用
  common: {
    loading: string
    noData: string
    more: string
    back: string
    refresh: string
    copy: string
    copied: string
    confirm: string
    cancel: string
    submit: string
    search: string
    login: string
    logout: string
    register: string
    prev: string
    next: string
    total: string
    page: string
  }
  // 导航
  nav: {
    categories: string
    rankings: string
    stacks: string
    home: string
    dashboard: string
    mine: string
    searchPlaceholder: string
  }
  // 首页
  home: {
    featured: string
    featuredEmpty: string
    hotCategories: string
    categoriesEmpty: string
    hotDownloads: string
    hotEmpty: string
    recommendedStacks: string
    stackSkillCount: string
  }
  // 终端 Hero
  hero: {
    search: string
    searching: string
    found: string
    install: string
    installed: string
  }
  // 安装说明
  installGuide: {
    title: string
    subtitle: string
    copyHint: string
  }
  // 认证
  auth: {
    emailLabel: string
    passwordLabel: string
    nameLabel: string
    emailOrPasswordError: string
    loginFailed: string
    registerFailed: string
    registerError: string
    githubLogin: string
    noAccount: string
    hasAccount: string
    namePlaceholder: string
    passwordPlaceholder: string
  }
  // 搜索
  search: {
    enterKeyword: string
    results: string
    resultCount: string
    noResults: string
    tryCategories: string
  }
  // 分类
  category: {
    sort: string
    downloads: string
    newest: string
    totalSkills: string
    empty: string
    prevPage: string
    nextPage: string
  }
  // 排行榜
  rankings: {
    featured: string
    hot: string
    allDownloads: string
    newest: string
    empty: string
    loadedAll: string
  }
  // Dashboard
  dashboard: {
    whoami: string
    role: string
    roleUser: string
    roleDeveloper: string
    roleAdmin: string
    adminFeatures: string
    scrapeManage: string
    scrapeManageDesc: string
    overview: string
    favorites: string
    published: string
    installHistory: string
    recentFavorites: string
    viewAll: string
    noFavorites: string
    goDiscover: string
    noSubscriptions: string
    // Sidebar
    sidebarOverview: string
    sidebarFavorites: string
    sidebarSubscriptions: string
    sidebarSkills: string
    sidebarScrape: string
    sidebarProfile: string
  }
  // 收藏
  favorite: {
    title: string
    remove: string
    empty: string
  }
  // 订阅
  subscription: {
    title: string
    unsubscribe: string
    unsubscribing: string
    skill: string
    category: string
    backToDashboard: string
  }
  // 发布
  publish: {
    title: string
    publishedCount: string
    newSkill: string
    noSkills: string
    firstSkill: string
    isPublished: string
    draft: string
    edit: string
    submitVersion: string
    submitting: string
    versionHistory: string
    noVersions: string
    current: string
    rollback: string
    rollbackConfirm: string
    validationFailed: string
    publishSuccess: string
    pasteSkillMd: string
    publishing: string
    publishSkill: string
    needDeveloper: string
    contactAdmin: string
    changelog: string
  }
  // 编辑器
  editor: {
    title: string
    editorLabel: string
    preview: string
    validate: string
    publish: string
    publishing: string
    lines: string
    basicTemplate: string
    fullTemplate: string
    minimalTemplate: string
    validationPassed: string
    issuesFound: string
    fixFirst: string
    serverValidationFailed: string
    publishSuccess: string
  }
  // Skill 详情
  skillDetail: {
    featured: string
    hot: string
    updatedAt: string
    installCmd: string
    installDefault: string
    category: string
    stats: string
    downloadCount: string
    platformStars: string
    latestVersion: string
    author: string
    updated: string
    githubDesc: string
    tags: string
    security: string
    securityDetail: string
    securityCollapse: string
    securityDesc: string
    fileStructure: string
    oneClickInstall: string
    selectAgent: string
    installCommand: string
    selectAgentHint: string
    noDescription: string
  }
  // Stacks
  stacks: {
    title: string
    empty: string
    emptyWaiting: string
    noDescription: string
    backToList: string
    includedSkills: string
    collaborationNote: string
  }
  // Pro
  pro: {
    title: string
    proMember: string
    expiresAt: string
    free: string
    perMonth: string
    upgrade: string
    loginFirst: string
    aiReport: string
    semanticSearch: string
    skillPublish: string
    favAndSub: string
    prioritySupport: string
    advancedAnalytics: string
  }
  // 企业版
  enterprise: {
    title: string
    subtitle: string
    contactUs: string
    contactSales: string
    privateRepo: string
    privateRepoDesc: string
    teamManage: string
    teamManageDesc: string
    usageStats: string
    usageStatsDesc: string
    securityCompliance: string
    securityComplianceDesc: string
  }
  // 爬取管理
  scrape: {
    title: string
    dataSourceScrape: string
    fullScrape: string
    incrementalSync: string
    submitting: string
    githubSync: string
    synced: string
    totalCount: string
    remaining: string
    progress: string
    syncCount: string
    syncing: string
    syncGithub: string
    taskList: string
    noTasks: string
    pending: string
    running: string
    completed: string
    failed: string
    scrapeType: string
    githubSyncType: string
    processed: string
    success: string
    skipped: string
    merged: string
    stop: string
    stopping: string
  }
  // 404
  notFound: {
    message: string
    suggestion: string
  }
  // 错误
  error: {
    unknown: string
  }
  // Skill Card
  skillCard: {
    copied: string
  }
  // 排行列表
  rankingList: {
    empty: string
  }
  // 分类名称 (slug → 翻译)
  categoryNames: Record<string, string>
}
