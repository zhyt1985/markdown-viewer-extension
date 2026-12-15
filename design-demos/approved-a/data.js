const body = document.body;
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const icon = {"search": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 4 4\"/></svg>", "folder": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3Z\"/></svg>", "clock": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7v5l3 2\"/></svg>", "save": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 3h13l4 4v14H3V3Zm3 0v6h9V3M7 21v-8h10v8\"/></svg>", "download": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5\"/></svg>", "panel": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M9 4v16\"/></svg>", "settings": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 3h6l1 3 3 2 2 3-2 3-1 4-3 1-1 3h-4l-1-3-3-1-2-4-2-3 2-3 3-2Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>", "sun": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5\"/></svg>", "keyboard": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M7 16h10\"/></svg>", "expand": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5\"/></svg>", "list": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1\"/></svg>", "close": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m6 6 12 12M6 18 18 6\"/></svg>", "more": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"5\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/></svg>", "file": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6\"/></svg>", "plus": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 5v14m-7-7h14\"/></svg>", "external": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M13 5h6v6m0-6-8 8M19 13v6H5V5h6\"/></svg>", "book": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3zM12 7v14\"/></svg>", "type": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 17l5-11 5 11M6 13h6M16 11h4m0 0v6m0 0h-4v-3h4\"/></svg>", "check": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 3 3 5-6\"/></svg>", "down": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m6 9 6 6 6-6\"/></svg>", "right": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 6 6 6-6 6\"/></svg>"};
const direction = body.dataset.dir;
const query = new URLSearchParams(location.search);
const platform = query.get('platform') === 'chrome' || query.get('scene')?.startsWith('popup') ? 'chrome' : 'desktop';
const osDark = matchMedia('(prefers-color-scheme: dark)');

const notes = {
  handbook: {
    file:'发布评审手册.md',
    title:'发布评审手册',
    intro:'从准备发布材料到归档，按检查项逐步确认每一次发布。适用于需要同时交付 Markdown 源文件和成品文档的项目。',
    sections:[
      ['发布前检查','核对文档内容与资源路径，并确认下列项目已进入评审。'],
      ['评审流程','从源文件到交付成品，保留评审意见对应的版本与章节。'],
      ['导出与归档','选择目标格式，核对正文主题、分页和表格宽度。将源文件与成品归入同一发布目录。'],
    ],
  },
  handover: {
    file:'交接清单.md',title:'交接清单',intro:'记录文档交接所需的文件、确认人和归档位置。',
    sections:[['交接材料','整理源文件、相关图片和最终成品。'],['交接确认','确认下一位维护者可打开文档和关联资源。'],['归档目录','保留提交版本，删除重复的交付副本。']],
  },
  history: {
    file:'发布记录.md',title:'发布记录',intro:'按发布日期记录交付内容和需要后续跟进的事项。',
    sections:[['本次发布','发布评审手册已进入评审流程。'],['后续事项','在确认输出格式后补充最终文件位置。']],
  },
  new: {file:'未命名.md',title:'未命名文档',intro:'新建的本地 Markdown 文档。',sections:[['开始编辑','通过源码入口查看文档结构。']]},
};

const themes = {
 "default": {
  "name": "标准文档",
  "en": "Standard",
  "group": "经典文档",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "FangSong",
  "dark": false
 },
 "official": {
  "name": "党政公文",
  "en": "Official Document",
  "group": "经典文档",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "FangSong",
  "dark": false
 },
 "academic": {
  "name": "学术论文",
  "en": "Academic",
  "group": "经典文档",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "SimSun",
  "dark": false
 },
 "business": {
  "name": "商务报告",
  "en": "Business",
  "group": "经典文档",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "Arial",
  "dark": false
 },
 "manuscript": {
  "name": "手稿风格",
  "en": "Manuscript",
  "group": "经典文档",
  "featured": false,
  "bg": "#f7f7f4",
  "ink": "#20242a",
  "line": "#3b6478",
  "font": "Palatino Linotype",
  "dark": false
 },
 "newspaper": {
  "name": "报纸风格",
  "en": "Newspaper",
  "group": "经典文档",
  "featured": false,
  "bg": "#fbf6ed",
  "ink": "#292524",
  "line": "#a16207",
  "font": "Times New Roman",
  "dark": false
 },
 "palatino": {
  "name": "书籍出版",
  "en": "Book Publishing",
  "group": "书籍阅读",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "Palatino",
  "dark": false
 },
 "garamond": {
  "name": "长文阅读",
  "en": "Long Reading",
  "group": "书籍阅读",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "Garamond",
  "dark": false
 },
 "typewriter": {
  "name": "复古打字",
  "en": "Typewriter",
  "group": "书籍阅读",
  "featured": true,
  "bg": "#fbf6ed",
  "ink": "#292524",
  "line": "#a16207",
  "font": "Courier New",
  "dark": false
 },
 "elegant": {
  "name": "优雅文艺",
  "en": "Elegant Literary",
  "group": "书籍阅读",
  "featured": true,
  "bg": "#fff9fb",
  "ink": "#2f2430",
  "line": "#c02664",
  "font": "Georgia",
  "dark": false
 },
 "technical": {
  "name": "技术文档",
  "en": "Technical",
  "group": "现代科技",
  "featured": true,
  "bg": "#f8fafc",
  "ink": "#111827",
  "line": "#2563eb",
  "font": "Arial",
  "dark": false
 },
 "swiss": {
  "name": "瑞士极简",
  "en": "Swiss Minimal",
  "group": "现代科技",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "Helvetica Neue",
  "dark": false
 },
 "minimal": {
  "name": "极简主义",
  "en": "Minimal",
  "group": "现代科技",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "system-ui",
  "dark": false
 },
 "vscode": {
  "name": "VSCode 浅色",
  "en": "VSCode Light",
  "group": "现代科技",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#3b3b3b",
  "line": "#005fb8",
  "font": "system-ui",
  "dark": false
 },
 "magazine": {
  "name": "杂志排版",
  "en": "Magazine",
  "group": "创意表达",
  "featured": true,
  "bg": "#f8fafc",
  "ink": "#111827",
  "line": "#2563eb",
  "font": "Georgia",
  "dark": false
 },
 "century": {
  "name": "演示文稿",
  "en": "Presentation",
  "group": "创意表达",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "Century Gothic",
  "dark": false
 },
 "handwritten": {
  "name": "手写风格",
  "en": "Handwritten",
  "group": "创意表达",
  "featured": true,
  "bg": "#fff9fb",
  "ink": "#2f2430",
  "line": "#c02664",
  "font": "Comic Sans MS",
  "dark": false
 },
 "verdana": {
  "name": "网页显示",
  "en": "Web Display",
  "group": "创意表达",
  "featured": true,
  "bg": "#f8fafc",
  "ink": "#111827",
  "line": "#2563eb",
  "font": "Verdana",
  "dark": false
 },
 "heiti": {
  "name": "现代黑体",
  "en": "Hei Style",
  "group": "中文排版",
  "featured": true,
  "bg": "#ffffff",
  "ink": "#171717",
  "line": "#0369a1",
  "font": "SimHei",
  "dark": false
 },
 "mixed": {
  "name": "中英混排",
  "en": "Mixed Languages",
  "group": "中文排版",
  "featured": false,
  "bg": "#fefcf9",
  "ink": "#1c1917",
  "line": "#b45309",
  "font": "SimSun",
  "dark": false
 },
 "water": {
  "name": "水墨诗意",
  "en": "Ink Poetry",
  "group": "中文排版",
  "featured": true,
  "bg": "#fbfbf8",
  "ink": "#1f2933",
  "line": "#3f6f73",
  "font": "FangSong",
  "dark": false
 },
 "rainbow": {
  "name": "彩虹缤纷",
  "en": "Rainbow",
  "group": "缤纷童趣",
  "featured": true,
  "bg": "#fdfcff",
  "ink": "#1e1b4b",
  "line": "#7c3aed",
  "font": "Arial",
  "dark": false
 },
 "candy": {
  "name": "糖果甜心",
  "en": "Candy",
  "group": "缤纷童趣",
  "featured": true,
  "bg": "#fff8f6",
  "ink": "#3b2630",
  "line": "#b91c4a",
  "font": "Trebuchet MS",
  "dark": false
 },
 "forest": {
  "name": "森林自然",
  "en": "Forest Natural",
  "group": "自然色彩",
  "featured": true,
  "bg": "#f6fbf5",
  "ink": "#14532d",
  "line": "#15803d",
  "font": "Verdana",
  "dark": false
 },
 "ocean": {
  "name": "海洋清新",
  "en": "Ocean Fresh",
  "group": "自然色彩",
  "featured": true,
  "bg": "#f4fbfb",
  "ink": "#15343b",
  "line": "#0f7c8c",
  "font": "Trebuchet MS",
  "dark": false
 },
 "midnight": {
  "name": "深夜蓝",
  "en": "Midnight",
  "group": "深色夜间",
  "featured": true,
  "bg": "#0b0f19",
  "ink": "#e5e7eb",
  "line": "#60a5fa",
  "font": "Helvetica Neue",
  "dark": true
 },
 "slate": {
  "name": "石板",
  "en": "Slate",
  "group": "深色夜间",
  "featured": true,
  "bg": "#0f172a",
  "ink": "#e2e8f0",
  "line": "#38bdf8",
  "font": "Helvetica Neue",
  "dark": true
 },
 "dracula": {
  "name": "吸血鬼",
  "en": "Dracula",
  "group": "深色夜间",
  "featured": true,
  "bg": "#282a36",
  "ink": "#f8f8f2",
  "line": "#8be9fd",
  "font": "Lucida Grande",
  "dark": true
 },
 "nord": {
  "name": "北欧",
  "en": "Nord",
  "group": "深色夜间",
  "featured": true,
  "bg": "#2e3440",
  "ink": "#d8dee9",
  "line": "#88c0d0",
  "font": "Helvetica Neue",
  "dark": true
 },
 "solarized-dark": {
  "name": "日晒暗",
  "en": "Solarized Dark",
  "group": "深色夜间",
  "featured": false,
  "bg": "#002b36",
  "ink": "#eee8d5",
  "line": "#2aa198",
  "font": "Garamond",
  "dark": true
 },
 "gruvbox": {
  "name": "复古暖暗",
  "en": "Gruvbox",
  "group": "深色夜间",
  "featured": false,
  "bg": "#282828",
  "ink": "#ebdbb2",
  "line": "#fabd2f",
  "font": "Lucida Grande",
  "dark": true
 },
 "carbon": {
  "name": "碳黑",
  "en": "Carbon",
  "group": "深色夜间",
  "featured": true,
  "bg": "#161616",
  "ink": "#f4f4f4",
  "line": "#78a9ff",
  "font": "Helvetica Neue",
  "dark": true
 },
 "obsidian": {
  "name": "曜石",
  "en": "Obsidian",
  "group": "深色夜间",
  "featured": false,
  "bg": "#1e1e2e",
  "ink": "#cdd6f4",
  "line": "#89b4fa",
  "font": "Helvetica Neue",
  "dark": true
 },
 "vscode-dark": {
  "name": "VSCode 深色",
  "en": "VSCode Dark",
  "group": "深色夜间",
  "featured": true,
  "bg": "#1f1f1f",
  "ink": "#cccccc",
  "line": "#4daafc",
  "font": "system-ui",
  "dark": true
 }
};
