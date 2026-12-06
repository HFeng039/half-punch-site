Game Site Astro Template V1 — v0.3 纯建站最终规格书（纯净进仓版）

文档状态：V1.0.1 正式冻结版（配合六项缺陷修复范围 BUG-001 至 BUG-006 与六项冻结补充条款执行）。
独立边界：不参考、不兼容、不依赖任何历史建站工具或旧 AI Skills；不含任何广告变现系统或空壳接口（未来变现作为独立后置包按需增量接入）。尚未经锁版环境实机验证的技术项均显式标注 [待实机验证]。

01. 母版定位、职责与硬边界

⚬ 核心定位：基于原生产基线仓库已验证的 Astro 静态生产架构，物理隔离抽离一套面向 Roblox + Steam/PC 通用游戏攻略站 的纯建站 GitHub Template，服务「一站一仓」快速起盘、独立部署与持续内容运营。
⚬ 核心架构：纯静态 Astro + JSON 数据驱动 + 业务层（配置、页面清单、内容、UI、素材）100% 收口于 game/ + 通用渲染引擎 web/ 零业务耦合 + 静态与浏览器双层验收门禁。
⚬ 明确不做：
  ⚬ 任何广告系统、广告位空壳组件、广告配置字段、ads.txt、广告 CMP 与变现分期逻辑。
  ⚬ 数据库、后台 CMS、用户系统、站内联系表单、URL 自动迁移系统。
  ⚬ 数据采集脚本、AI 内容生成、联网事实核验、搜索量判断。
  ⚬ 任意 JSON 页面拖拽拼装、多站共享运行时、自动向已上线站点推送母版升级。
  ⚬ 构建期联网推送 IndexNow 或调用外部 API。

02. 物理隔离与生产源码继承

1. 原生产基线仓库零触碰可证明证据（M0 必须留存）

检查项	验收要求
原生产仓 HEAD	开发前后 commit hash 完全一致
原生产仓工作区	开发前后 git status 完全一致
原生产仓关键文件哈希	开发前后校验和完全一致
新母版路径与 Git 历史	独立物理目录，全新 git init，不继承任何原生产仓历史
Git Remote	严禁指向原生产基线仓库
生产部署	对线上仓、Cloudflare Pages、DNS 零操作

2. 源码继承与彻底剥离

⚬ 继承并通用化：Astro 静态构建与 Sitemap 体系、Tailwind 响应式样式体系、BaseLayout、Header/Footer、GuideLayout、通用图片组件、Canonical 与末尾斜杠逻辑、robots.txt.ts、Cloudflare _headers 预览域防索引规则、verify-build.mjs 核心思路、锁定 web/.node-version 与依赖。
⚬ 彻底剥离与污染检测：在 M0 阶段从原生产基线仓库真实源码提取旧站专属特征（旧域名、旧品牌名、旧素材路径、旧 consent storage/event key、旧 window 全局标记、旧复制按钮无障碍文案、旧站专属 Tailwind 样式类名、旧 GA4 ID、旧 IndexNow Key），仅留存于本地 .local/m0-audit/ 用于母版抽离验收，严禁进入正式母版 Git 历史与公开网页产物。

03. 最终目录结构

game-site-astro-template/
├── game/                              # 站点业务层（100% 自包含）
│   ├── site.json                      # 站点身份、联系信息、GA4、IndexNow、默认 SEO
│   ├── pages.json                     # 唯一页面发布清单、导航、页面 SEO、页面时间
│   ├── data/                          # 真实游戏内容 JSON（母版默认空）
│   ├── ui/                            # 独立视觉设计层（支持明暗主题与自定义风格）
│   │   ├── theme.json                 # 色板、字体、字号、圆角、间距、容器宽度
│   │   ├── home.json                  # Hero 变体、背景图、遮罩透明度、首页栏目顺序
│   │   └── pages/                     # 可选单页白名单 UI 覆盖
│   └── public/                        # 游戏专属公开素材（images / fonts / favicon*）
├── web/                               # 通用 Astro 引擎（正常建站无需改动）
│   ├── config/
│   │   └── _headers                   # 引擎级 Cloudflare 响应头规则
│   ├── integrations/
│   │   └── release-files.mjs          # build:done 钩子：写入 _headers、<key>.txt、build-meta.json
│   ├── src/
│   │   ├── config/site.ts             # 类型安全站点配置层
│   │   ├── lib/
│   │   │   ├── game-loader.mjs        # 零依赖 ESM：路径解析、安全读 JSON、基础配置校验
│   │   │   ├── routes.mjs             # 共享 ESM：URL 规范校验、冲突检测、预期路由集计算
│   │   │   ├── content-schema.mjs     # 共享 ESM：机器可执行内容与 UI 字段校验器
│   │   │   ├── inline-markdown.mjs    # 共享 ESM：受限行内 Markdown 解析、过滤与内链提取
│   │   │   ├── seo.ts                 # Canonical、Meta、OG、基础结构化数据
│   │   │   └── custom-registry.ts     # Astro/Vite 侧 import.meta.glob 自动注册自定义组件
│   │   ├── components/
│   │   │   ├── Header.astro
│   │   │   ├── Footer.astro
│   │   │   ├── InlineText.astro
│   │   │   ├── ContentBlock.astro
│   │   │   ├── ConsentBanner.astro    # 纯 GA4 轻量同意条
│   │   │   └── DevSetupStatus.astro   # 仅 dev 模式空站就绪检查面板
│   │   ├── layouts/BaseLayout.astro
│   │   ├── templates/                 # Home / Article / Catalog / CatalogDetail / Codes / Updates / Legal
│   │   ├── custom/                    # L3 专属工具页扩展区（母版默认空）
│   │   ├── pages/
│   │   │   ├── index.astro
│   │   │   ├── [...route].astro
│   │   │   ├── robots.txt.ts
│   │   │   └── 404.astro
│   │   └── styles/
│   │       ├── tokens.css
│   │       └── global.css
│   ├── scripts/
│   │   ├── preflight.mjs              # 构建前全量校验 + 安全清场
│   │   ├── verify-build.mjs           # 构建产物验收 + 确定性 buildId 与 contentHash 报告
│   │   └── check-template-clean.mjs   # 通用污染与模板占位符扫描
│   ├── tests/browser/                 # Playwright 三视口烟雾测试
│   ├── astro.config.mjs
│   ├── tailwind.config.mjs
│   ├── package.json
│   ├── package-lock.json
│   └── .node-version
├── scripts/                           # 仓库级零第三方依赖运维脚本
│   ├── init-site.mjs
│   └── push-indexnow.mjs
├── examples/                          # 物理隔离的双平台最小测试夹具
│   ├── roblox/                        # 含独立 site/pages/data/ui/public
│   └── steam/                         # 含独立 site/pages/data/ui/public
├── docs/
│   ├── SPECIFICATION.md               # 本冻结规格书
│   ├── CONTENT_CONTRACT.md            # 与 content-schema.mjs 严格一致的数据契约文档
│   └── DEPLOY_CHECKLIST.md            # 上线 SOP
├── .github/workflows/ci.yml
├── .gitignore                         # 首行忽略 .local/，同时忽略 .cache/、dist/、临时测试产物
└── README.md


说明：相近职责的小模块可在实际开发时合并，不要求为形式拆分过多文件；但必须保证构建校验脚本与 Astro 渲染层共享同一套路由、Schema 与行内 Markdown 实现。

04. game/site.json 配置契约

仅负责四件事：站点身份、联系信息、GA4、IndexNow 及全站默认 SEO。不含任何页面清单、正文、视觉色板或广告字段。

{
  "templateVersion": "1.0.1",
  "initialized": false,
  "name": "",
  "shortName": "",
  "slug": "",
  "platform": "",
  "siteUrl": "",
  "locale": "en",
  "officialUrl": "",
  "contact": {
    "email": null,
    "operatorName": null
  },
  "seo": {
    "defaultOgImage": "/images/og-default.webp",
    "twitterCard": "summary_large_image"
  },
  "analytics": {
    "gaMeasurementId": null
  },
  "indexNow": {
    "enabled": true,
    "key": null
  }
}


⚬ 站点状态：仅保留 initialized: false | true 二态；能否发布完全由 npm run validate 实时裁决。
⚬ 大小写分离：name 与 shortName 严格保留原始品牌大小写；slug 仅允许小写 ASCII 字母、数字与连字符，用于内部标识与本地存储前缀。
⚬ 客户端序列化禁令：严禁将完整 site.json、页面清单或内部配置直接序列化到公开 HTML/JS，前端仅接收当前页面所需的最小字段。

05. game/pages.json 页面契约

全站所有内容页（含首页与合规三页）的唯一权威发布清单、导航来源、页面级 SEO 真值与页面时间真值。

{
  "pages": [
    {
      "id": "home",
      "route": "/",
      "type": "home",
      "status": "published",
      "dataFile": "home.json",
      "publishedAt": "2026-12-03",
      "updatedAt": "2026-12-03",
      "seo": {
        "title": "Example Game Guide: Wiki, Codes & Database",
        "description": "Verified guide, item database, and update notes for Example Game.",
        "ogImage": "/images/og-home.webp"
      }
    },
    {
      "id": "iron-sword",
      "route": "/items/iron-sword/",
      "type": "catalog-detail",
      "status": "published",
      "dataFile": "items.json",
      "itemId": "iron-sword",
      "publishedAt": "2026-12-03",
      "updatedAt": "2026-12-03",
      "seo": {
        "title": "Iron Sword Stats & How to Get",
        "description": "Stats, rarity, and unlock conditions for Iron Sword."
      }
    }
  ]
}


1. 页面类型、状态与合规基线

⚬ 合法 type：home、article、catalog、catalog-detail、codes、updates、about、contact、privacy、custom。
⚬ 合法 status：published、draft（draft 严禁进入构建产物、导航与 Sitemap）。
⚬ 合规基线：init-site.mjs 预登记 /、/about/、/contact/、/privacy/ 为 draft；正式站通过 validate 时四页必须均为 published（contact 与 privacy 允许省略 dataFile）。
⚬ 图鉴详情：坚持逐页登记 + 稳定 itemId 绑定；图鉴汇总页的详情链接必须反查 pages.json 已发布条目，绝不按物品 slug 盲拼 URL。
⚬ 导航：可选数组 navigation: [{ placement, label, order }]，V1 固定三个位置：header、header-guides、footer。header-guides 无已发布页面时整个下拉入口自动隐藏。

2. 正式 URL 规范与保留路径禁令

⚬ 合法路径：/ 或以 / 开头且以 / 结尾的分段路径，每段仅允许 小写 ASCII 字母（a-z）、数字（0-9）与连字符（-）（如 /codes/、/beginner-guide/、/guides/leveling/、/items/iron-sword/）。
⚬ 强制阻断：含大写字母、连续斜杠、.. 相对跳转、? 或 #、文件扩展名，或与保留工程路径冲突（/robots.txt/、/404.html/、/build-meta.json/、/sitemap-index.xml/、/sitemap-0.xml/、IndexNow Key 路径）。
⚬ 正式上线后原则上保持 URL 稳定；确需变更已收录 URL 时另行配置 301 重定向。

06. 游戏内容 JSON 契约

开发阶段同步交付 机器可执行的 content-schema.mjs 与 docs/CONTENT_CONTRACT.md，坚持「母版能渲染页面，不代表页面具备发布资格」。

1. 全局字段校验原则

情形	构建器处理行为
published 页面必填字段缺失或含无效占位词	阻断构建
可选字段缺失	采用明确定义的默认行为
未知游戏属性	省略或显式渲染为 Unknown，绝不自动补 0
字段类型不匹配或枚举值非法	阻断构建
Schema 未定义的额外字段	默认拒绝并阻断构建（防拼写错误静默失效）
draft 页面内容不完整	允许存在，严禁进入构建产物、导航与 Sitemap

2. 通用资料来源结构（sources）

{
  "label": "Official Patch Notes",
  "url": "https://example.org/patch-1-2",
  "verifiedAt": "2026-12-03"
}


⚬ label、url（仅允许 https:// 或 http://）必填，verifiedAt 可选。母版仅校验格式与协议安全，不联网核真。

3. 各内容类型最小 Schema

⚬ Home (game/data/home.json)：{ heading, summary, featuredPageIds: [], sections: [] }。featuredPageIds 引用的页面必须已发布；正文严禁写入 ui/home.json。
⚬ Article (game/data/guides/*.json)：{ heading, summary, sections: [{ id, heading, blocks: [...] }] }。
  ⚬ 合法 7 种语义块：paragraph、list、steps、table、image、callout、faq（禁原始 HTML、CSS 类名、JS、布局指令）。
  ⚬ 受限行内 Markdown 仅允许 4 种：加粗、斜体、行内代码、[链接](url)，由共享 inline-markdown.mjs（基于成熟轻量解析器）统一完成白名单过滤、安全协议校验、内链审计与安全渲染 [待实机验证]。FAQ 仅作可读排版，不作为核心 SEO 富媒体依赖。
⚬ Catalog (game/data/<catalog>.json)：{ heading, intro, fields: [{ key, label, type, unit, sortable, filterable, showInList }], items: [{ id, name, description, image, attributes, obtaining, sources, relatedPageIds }] }。showInList: false 仅隐藏汇总页列，不影响详情页展示；relatedPageIds 必须指向已发布页面。
⚬ Codes (game/data/codes.json)：{ heading, intro, codes: [{ code, reward, status, verifiedAt, expiresAt, sources }], redeemSteps: [], faq: [] }。
  ⚬ status 仅允许 active、expired、unknown。允许真实空状态（codes: [] 配合非空 intro 与 redeemSteps 说明当前暂无已知有效码），但禁止缺乏真实内容的空白页。
⚬ Updates (game/data/updates.json)：{ heading, intro, entries: [{ id, title, type, releasedAt, summary, changes, sources }] }。type 仅允许 update、event。
⚬ 合规三页：
  ⚬ about.json（必填轻量文件）：{ introduction, contentScope: [], editorialPolicy }，引擎补齐页面框架、联系入口与非官方/商标免责声明。
  ⚬ contact：默认零 JSON，直接读取 site.json 的 contact.email 与 contact.operatorName 生成联系、纠错与版权投诉指引。
  ⚬ privacy：默认零 JSON，按静态托管基础数据处理（服务器日志、主动邮件联系）+ 是否启用 GA4 动态拼装；支持可选 game/data/privacy.json 追加站点专属补充条款。

4. 时间字段归属

⚬ publishedAt、updatedAt（页面发布与实质更新时间）归 pages.json；
⚬ verifiedAt、releasedAt、expiresAt（事实核验、版本发布、码/活动到期时间）归对应业务 JSON。构建绝不自动刷新 updatedAt。

07. 独立 UI 与零拷贝素材契约

1. 独立视觉层（game/ui/）

母版内置中性默认主题，但绝不将站点限定为中性暗色风格，必须支持各游戏站自由定制明暗主题与独立视觉识别：

⚬ theme.json：自定义明暗语义色板（Hex 输入，构建期转空格分隔 RGB 注入 :root，Tailwind 以 rgb(var(--theme-xxx) / <alpha-value>) 保留透明度语法）、本地字体、字号、圆角、容器宽度与间距。
⚬ home.json：控制 Hero 布局变体（split / banner / compact）、游戏背景图、遮罩透明度与预设栏目顺序。
⚬ pages/{pageId}.json（可选）：严格白名单预设——图鉴支持 view: "cards" | "table"、cardSize、filterPosition；攻略支持 showToc、contentWidth。
⚬ 严格校验：未提供可选 UI 文件时使用引擎默认值；提供非法字段名或非法枚举值时直接阻断构建，禁止静默回退。

2. 零拷贝素材方案（game/public/）

⚬ astro.config.mjs 将 publicDir 直接指向当前 GAME_DIR/public [待实机验证 dev 热更新]。
⚬ 公开资源红线：仅允许可公开发布的静态素材（images/、fonts/、favicon*）进入 game/public/；严禁混入研究资料、未脱敏原图、授权记录、.env 或与引擎发布文件冲突的文件名（_headers、robots.txt、build-meta.json、sitemap*.xml、IndexNow Key 文件）。
⚬ preflight.mjs 校验所有业务 JSON 与 Favicon 引用的资源真实存在，且解析路径与符号链接未越界。

08. Astro 渲染、共享模块与发布文件

1. Node 与 Astro 共享实现

⚬ game-loader.mjs、routes.mjs、content-schema.mjs、inline-markdown.mjs 以原生 Node 与 Astro 可共同加载的 ESM 实现，确保 Preflight、Astro 正式渲染、Verify 验收使用同一套规则 [待实机验证]。
⚬ 依赖 Vite import.meta.glob() 的 custom-registry.ts 留在 Astro 构建侧。
⚬ 正式 npm run validate 强制锁死 GAME_DIR 为仓库 game/，禁止外部环境变量覆盖。

2. 三层路由与工程发布文件

⚬ L1 工程路由与发布文件：
  ⚬ 页面端点：index.astro、robots.txt.ts、404.astro；Astro Sitemap 生成 sitemap-index.xml 及对应子 Sitemap。
  ⚬ web/integrations/release-files.mjs 在 astro:build:done 钩子中使用 Astro 返回的实际 outDir 仅写出 3 类文件（禁止硬编码 web/dist、禁止无条件覆盖、未启用时不得残留空文件） [待实机验证]：
    1. _headers：从 web/config/_headers 复制（含 *.pages.dev x-robots-tag: noindex 与 /build-meta.json Cache-Control: no-store）。
    2. <indexnowKey>.txt：仅在 indexNow.enabled 且 Key 合法时写出。
    3. build-meta.json：仅输出 { "buildId": "sha256:..." }，不进 Sitemap。
⚬ L2 通用数据路由：单一 [...route].astro 读取 pages.json 中已发布非首页条目，按 type 分发至对应标准模板。
⚬ L3 专属自定义页面：放入 web/src/custom/*.astro，由 custom-registry.ts 通过 import.meta.glob('../custom/*.astro', { eager: true }) 自动注册 [待实机验证]；仅允许合法文件名标识、禁止 JSON 传任意路径、共享引擎 SEO Layout 与导航、仅接受明确 props、禁止依赖 SSR；注意 eager: true 约束，未发布自定义组件仍需语法合法。
⚬ 空站本地开发预览：仅当 import.meta.env.DEV 且无已发布首页时，index.astro 渲染轻量 DevSetupStatus.astro 提示缺项；正式构建由 preflight 阻断，绝不进入生产产物。

09. 完整页面 SEO、GA4 与轻量 Consent

1. 页面 SEO 全量验收基准

检查项	验收标准
Title	非空，全站不重复、无占位词
Meta Description	非空、与页面内容相关、无占位词；长度提供质量警告（不机械强制填充无价值文字）
H1	每页有且仅有一个主要 H1
Canonical	由 siteUrl + route 自动生成，强制末尾斜杠 /，全站唯一
OG 标签	og:title、og:description、og:image（文件真实存在）、og:url 正确
Favicon	图标文件真实存在且引用有效
站内内链	正文、首页卡片、图鉴关联链接全部指向已发布页面（零指向草稿或不存在路径）
图片 Alt	信息性图片具备合理描述，不留空占位
404	生成 404.html，不进 Sitemap，线上返回真实 HTTP 404
Sitemap & Lastmod	与 pages.json 已发布页面集合严格一致，lastmod 仅反映实质 updatedAt [待实机验证]

2. 纯 GA4 与不可绕过的轻量 Consent

⚬ 本地存储结构（localStorage key 带 slug 前缀）：
  {
    "version": 1,
    "analytics": "unset",
    "updatedAt": null
  }
  
  合法三态：unset（未选，不加载）、denied（拒绝，不加载）、granted（同意，允许加载）。
⚬ 严格运行规则（不可绕过） [待实机验证]：
  ⚬ 未配置 gaMeasurementId：HTML 零 GA4 脚本、零同意条、不显示隐私设置入口。
  ⚬ 非正式域名（localhost、*.pages.dev、镜像域）：零同意条、零统计请求。
  ⚬ 仅在 window.location.hostname === productionHostname 且 analytics === "granted" 时加载 GA4。
  ⚬ 用户撤回同意后立即更新状态并阻止后续统计采集；本地存储损坏或不可读时默认按未同意处理（不加载）。
  ⚬ Footer 的「Privacy Settings」重开入口仅在配置了 GA4 且处于正式域时显示。

10. 初始化脚本、确定性指纹与 IndexNow 运维脚本

仓库级脚本位于 scripts/，严格保持零第三方依赖。

1. scripts/init-site.mjs（原子初始化与防覆盖）

⚬ 4 项必填参数：--name（保留原始大小写）、--platform（roblox|steam|pc|multi）、--domain、--email；可选 --short-name（默认同 name）、--slug（默认由 name 派生）、--operator、--ga4。
⚬ 原子写入与防覆盖保护：
  ⚬ 先完成全部参数与目标目录校验，在隔离位置准备完整初始化结果后安全替换，失败则恢复原状；不提供 --force 强制覆盖选项。
  ⚬ 若 initialized: true，或即使 initialized: false 但已存在真实页面配置、游戏内容或素材，均直接阻断覆盖。
⚬ 产出：game/site.json（含随机 32 位 Hex IndexNow Key）、预登记 4 个 draft 基础页的 game/pages.json、中性默认 game/ui/theme.json 与 home.json，以及空目录 game/data/、game/public/。

2. 确定性 buildId 与页面级 contentHash

⚬ 确定性 buildId：覆盖完整构建输入（web/src/、web/config/、web/integrations/、web/scripts/、web/package.json、web/package-lock.json、web/.node-version、Astro/Tailwind/TypeScript 等有效构建配置，以及 game/ 下有效配置、内容 JSON、UI 配置与公开素材），按规范化相对路径稳定排序计算 SHA-256。严禁使用 UUID、时间戳、单独 Git commit 或直接哈希 dist/。
⚬ 轻量页面类型映射 contentHash：按页面 type 显式映射其实际依赖计算 SHA-256（含页面 SEO、对应内容 JSON、页面实际引用图片的内容哈希、动态合规条款输入；catalog-detail 仅计算该 itemId 及其自身依赖，避免图鉴增删误触发全量详情页变更），排除全站 CSS 与 GA4 变动。
⚬ 过期报告失效与原子写入：每次正式 validate 启动时立即使旧 .cache/build-manifest.json 失效；仅在四阶段全部通过后原子写入新报告。示例夹具测试输出至独立临时目录，严禁触碰正式站 .cache/。

3. scripts/push-indexnow.mjs（子 Sitemap 解析、部分更新缓存与线上核验）

⚬ 三种模式（全部默认 --dry-run，仅显式 --submit 才发网络请求）：
  ⚬ 默认全量（首次上线，从 sitemap-index.xml 解析全部同域子 Sitemap）
  ⚬ --changed：对比 .cache/build-manifest.json 与 .cache/indexnow-state.json，识别新增、实质变更与已删除 URL。
  ⚬ --routes /codes/,/updates-events/：定向推送。
⚬ 提交前组合核验 [待实机验证]：
  1. 校验 .cache/build-manifest.json 存在且 buildId 与当前仓库构建输入匹配。
  2. 请求正式域 https://<domain>/build-meta.json 确认线上已部署匹配 buildId。
  3. 同步校验线上 sitemap-index.xml、IndexNow Key 文件及目标抽样页；针对已删除页面，确认线上返回真实 HTTP 404 或 410 后才提交旧 URL；URL 变更须核验旧 URL 重定向后通知新旧 URL。
⚬ 部分更新缓存与响应处理：单批最多 10,000 URL；提交 payload 必须包含同源 host、Key、完整 HTTPS keyLocation 与 urlList，dry-run 输出与正式 POST payload 一致。支持部分成功更新缓存（按实际返回 HTTP 200 的批次/定向子集增量更新 .cache/indexnow-state.json；202 记录为 ACCEPTED_PENDING，不写最终成功状态；400/403/422 记录为 FAILED 且不污染已成功记录；429 记录为 RATE_LIMITED 并立即停止后续批次；--routes 定向提交仅更新本次提交的 URL 条目，不覆盖其他页面记录）。

11. 静态门禁、浏览器验收与三重母版演练

1. 四大标准命令与验收分层

命令	运行环境	职责
npm run dev	本地	开发预览（含空站 DevSetupStatus）
npm run template-check	本地 + CI	运行 examples/roblox 与 examples/steam 双夹具完整构建与校验（独立临时输出目录）
npm run validate	本地 + CI + Cloudflare Pages	正式站四阶段门禁：旧报告失效 → Preflight → 安全清场 + Build → Verify → Clean Check → 原子写入报告
npm run test:browser	本地 + CI（不进 Pages 构建）	Playwright 三视口（390x844、768x1024、1440x900）交互、排版与网络门禁验收（拦截真实 GA4 请求）

⚬ 安全清场与防绕过：所有受支持的正式生产构建入口必须执行 Preflight（禁止通过 npm run build 绕过发布校验）；仅在 Preflight 通过后清理白名单输出目录（正式站仅限当前仓库 web/dist/；测试仅限独立临时目录），核验真实路径与符号链接，严禁清理仓库根目录或 game/。
⚬ 浏览器测试聚焦纯建站功能：响应式导航与无横向溢出、兑换码复制、图鉴筛选与排序、文章 TOC、图片正常加载、GA4 域名门禁与同意/拒绝/撤回行为（拦截真实统计请求）、Console/页面零未捕获报错。

2. 母版发布前必过三重演练 + 破坏性负向测试

1. 测试一（Roblox 夹具）：覆盖 Codes、Guides、Catalog、Catalog Detail、Updates 与全套 SEO/GA4 验收。
2. 测试二（Steam 夹具）：无 Codes、自由 URL、差异化明/亮色或定制主题、表格型图鉴。
3. 测试三（空白母版独立初始化演练）：从未经初始化的母版运行 init-site.mjs，填入最小真实数据与素材，不修改 web/ 下任何文件，独立跑通 npm run validate 与 npm run test:browser。
4. 破坏性负向测试：重复 init-site 或存在真实业务文件时被阻断、未初始化跑 validate 失败、模板占位词泄漏失败、非法 URL 或保留路径失败、Schema 未定义额外字段失败、非法 UI 枚举失败、正文内链指向 draft 页失败、构建失败后旧 .cache/build-manifest.json 失效阻断 IndexNow 推送、未同意或非正式域下 GA4 零请求。

12. 开发阶段、部署 SOP 与待实机验证清单

1. Codex 五阶段开发与分阶段授权红线

阶段	执行环境	核心交付与验收门禁
M0	本地只读 + 隔离目录	原生产基线仓库只读审计、留存原仓零改动证据、提取旧站特征清单（仅本地留证）、初始化独立母版仓库
M1	本地隔离	site.json / pages.json / content-schema.mjs / routes.mjs / inline-markdown.mjs、单一动态路由与全部标准模板
M2	本地隔离	独立 UI 层（含明暗主题与本地字体）、零拷贝 game/public/、release-files.mjs、全套 SEO、纯 GA4 轻量 Consent、合规三页
M3	本地隔离	init-site.mjs、push-indexnow.mjs、确定性指纹与四阶段静态门禁、Playwright 浏览器测试、三重演练与负向测试全绿
M4	必须经用户明确授权后执行	创建私有 GitHub Template 仓库、推送代码、基于模板起一个独立新站完成 Cloudflare Pages 实机部署与线上验收

授权红线：M0–M3 严格限定在本地隔离目录完成；未获明确指令前，严禁自动创建远端仓库、执行 git push 或操作 Cloudflare/DNS。

2. GitHub Template 与 Cloudflare Pages 上线 SOP（docs/DEPLOY_CHECKLIST.md）

1. 建仓与本地验收：从 GitHub Template 新建 Private 仓库 → 运行 init-site.mjs → 准备 game/ 内容、UI、素材与 about.json → 跑通 npm run validate 与 npm run test:browser。
2. Cloudflare Pages 绑定（M4 实机核对后台入口，避开新版默认 Workers 入口）：锁定 Production branch: main、Root directory: web、Build command: npm run validate、Build output directory: dist、Node version 继承并验证 web/.node-version。
3. 域名、DNS 与 WWW 301：绑定裸域与 www → 仅清理冲突的默认停放页 A/AAAA 记录（不动 MX/TXT 等记录）→ 配置 WWW 到裸域的 Dynamic Redirect Rule（保留路径与 Query String，先 302 实测后切 301）。
4. 线上实测验收：
  ⚬ *.pages.dev 返回 x-robots-tag: noindex；正式域不带 noindex。
  ⚬ https://www.<domain>/guides/?q=test 正确 301 跳裸域且保留路径与参数。
  ⚬ 随机不存在路径返回 真实 HTTP 404（非软 200 首页）。
  ⚬ /robots.txt、/sitemap-index.xml、子 Sitemap、/<indexnowKey>.txt、/build-meta.json（含 Cache-Control: no-store）可正常访问且内容正确。
5. 收录与版本追踪：GSC 绑定 Domain Property → 提交 sitemap-index.xml → 核心页手动请求索引 → 确认线上已生效后执行 push-indexnow.mjs（先 --dry-run 再 --submit）。通过 templateVersion 追踪来源版本，后续母版更新由各站按需独立升级。

3. M1–M4 待实机验证总表

编号	待实机验证项	验证阶段
V1	外部 publicDir（../game/public）在 astro dev 与 astro build 下的行为	M2
V2	Node 构建脚本与 Astro 共用 game-loader.mjs / routes.mjs / content-schema.mjs / inline-markdown.mjs	M1
V3	单一 [...route].astro + import.meta.glob 自定义组件注册与构建期防冲突	M1
V4	release-files.mjs 在 astro:build:done 写入 _headers / <indexnowKey>.txt / build-meta.json	M2
V5	Sitemap 路由集合与实质 lastmod 映射	M2
V6	GA4 运行时域名门禁、三态 Consent 同意/拒绝/撤回与异常存储降级	M2–M3
V7	确定性 buildId、轻量页面类型 contentHash、过期报告失效与 IndexNow 部分更新/线上核验	M3
V8	Cloudflare Pages 实际部署演练（后台入口、Node 版本、WWW 301、真实 HTTP 404）	M4

## 附录：V1.0.1 六项缺陷修复与正式冻结补充条款

V1.0.1 的正式缺陷修复范围是六项缺陷：BUG-001 initialized-site CI fixture 缺失、BUG-002 实站浏览器覆盖缺失、BUG-003 长 URL 溢出、BUG-004 Callout 明暗对比缺陷、BUG-005 Accent 按钮文字对比缺陷、BUG-006 IndexNow 提交协议与路径兼容性。

以下条款与 v0.3 正文共同构成唯一冻结规格。存在冲突时，以本附录为准。

### 条款一：完整确定性 buildId

buildId 采用确定性的 SHA-256，覆盖：

- `web/src/`
- `web/config/`
- `web/integrations/`
- `web/scripts/`
- `web/package.json`
- `web/package-lock.json`
- `web/.node-version`
- Astro、Tailwind、TypeScript 等有效构建配置。
- `game/` 下有效业务配置、JSON、UI 与公开素材。

正式构建排除 examples、依赖、缓存、构建产物、Git 历史及本地审计证据。

按规范化相对路径稳定排序计算。构建开始时统一计算，发布文件与最终验收报告使用同一 buildId。

若构建期间输入发生变化，本次验收失败。

### 条款二：初始化原子性与防覆盖

不能仅凭 initialized 判断是否允许初始化。

即使 initialized 为 false，只要存在真实页面配置、游戏内容或素材，也必须阻断覆盖。

先校验全部参数与目标文件，再在隔离位置准备完整初始化结果。成功后安全替换，失败则恢复原状。

最终确认 initialized 为 true。

不提供 --force 强制覆盖选项。

### 条款三：IndexNow 子 Sitemap 与提交状态

从 sitemap-index.xml 解析实际同域子 Sitemap，不硬编码仅存在 sitemap-0.xml。

保留全量、--changed、--routes 三种模式。

默认 dry-run，不发送提交请求、不修改提交状态；仅显式 --submit 才允许提交。

IndexNow 禁用时阻断提交。

提交前验证当前构建输入、成功报告、线上 buildId、Sitemap、Key 文件及目标页面状态。

删除页面须核验线上真实 404/410；URL 变更须核验旧 URL 重定向后通知新旧 URL。

仅更新实际成功提交的 URL 缓存，保留此前成功批次；HTTP 202 单独记录待核验状态。
HTTP 200 输出 SUCCESS；HTTP 202 输出 ACCEPTED_PENDING，只证明请求被接受，不证明已收录。HTTP 400/403/422 输出 FAILED；HTTP 429 输出 RATE_LIMITED 并停止后续批次。IndexNow keyLocation 必须是由 siteUrl 构造的完整 HTTPS 绝对 URL。

### 条款四：统一发布文件开发阶段

M2 实现 release-files.mjs，生成：

- \_headers
- IndexNow Key TXT
- build-meta.json

M3 完善确定性指纹、正式验收报告、IndexNow 运维脚本及全链路回归测试。

### 条款五：预览、构建与发布安全边界

所有受支持的正式生产构建入口必须执行 Preflight，禁止通过 npm run build 绕过发布校验。

GA4 浏览器测试必须拦截真实统计请求。

旧站污染检测不得误伤合法游戏名称或业务内容。

生产仓保护证据在 M0 开始时采集，并在 M0–M3 完成后再次完整核对。

M4 必须获得用户明确授权，才允许创建远程仓库、推送及部署。

独立广告变现包不属于本次开发任务，不允许提前设计或实现。

### 条款六：V1.0.1 回归边界

IndexNow 新增回归必须全部使用本地模拟，禁止向真实 IndexNow API 提交。覆盖 dry-run payload 与正式 payload 一致、dry-run 不写状态、HTTP 200/202/400/403/422/429 状态语义、失败与限流不污染状态、旧构建/错误域名/错误 Key 阻断、中英文/空格/混合路径、从根目录与其他目录执行，以及模块导入无提交副作用。initialized-site CI 必须构建夹具后执行独立 `test:site` 命令；该命令串联正式 validate 门禁与浏览器回归，并保持真实 GA4 请求拦截边界。
