import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sourceFile = "build-course-index.mjs";
const generatedFile = "index.html";

const isHtml = (name) => /\.html?$/i.test(name);
const isIgnoredFile = (name) => {
  const base = path.basename(name);
  return base === ".DS_Store" || base === generatedFile || base === sourceFile;
};

const decodeHtml = (value = "") =>
  value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

const normalize = (value = "") =>
  decodeHtml(value)
    .toLowerCase()
    .replace(/["'`]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const leadingNumber = (name) => {
  const match = path.basename(name).match(/^(\d+)/);
  return match ? Number(match[1]) : null;
};

const cleanTitle = (raw, fallback) => {
  let stripped = decodeHtml(raw || "").trim();
  const courseMarker = stripped.search(/\s+·\s+AI SEO Mastery Pro/i);
  if (courseMarker !== -1) {
    const beforeMarker = stripped.slice(0, courseMarker);
    const sectionMarker = beforeMarker.lastIndexOf(" - ");
    stripped = sectionMarker !== -1 ? beforeMarker.slice(0, sectionMarker) : beforeMarker;
  }
  return stripped.trim() || path.basename(fallback).replace(/\.html?$/i, "").replace(/^\d+\.\s*/, "");
};

const cleanSectionTitle = (name) => name.replace(/^\d+\.\s*/, "").replace(/^Al-Powered/i, "AI-Powered").trim();

const slug = (value = "") =>
  normalize(value)
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");

const walkFiles = (dir = "") => {
  const absolute = path.join(root, dir);
  const entries = fs.readdirSync(absolute, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === ".playwright-mcp") continue;
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walkFiles(relative));
    else if (!isIgnoredFile(relative)) found.push(relative);
  }
  return found.sort((a, b) => (leadingNumber(a) ?? 9999) - (leadingNumber(b) ?? 9999) || a.localeCompare(b));
};

const extractDivByClass = (source, className) => {
  const opening = new RegExp(`<div\\b[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, "i").exec(source);
  if (!opening) return "";

  const start = opening.index;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = start;
  let depth = 0;
  let tag;
  while ((tag = tagRegex.exec(source))) {
    depth += tag[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return source.slice(start, tagRegex.lastIndex);
  }
  return "";
};

const extractIframeSource = (source) => {
  const iframe =
    source.match(/<iframe\b[^>]*class="[^"]*IframePlayer[^"]*"[^>]*src="([^"]+)"/i) ||
    source.match(/<div\b[^>]*class="[^"]*VideoWrapper[^"]*"[\s\S]*?<iframe\b[^>]*src="([^"]+)"/i);
  return decodeHtml(iframe?.[1] || "");
};

const readLesson = (file) => {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const rawTitle = source.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
  return {
    number: leadingNumber(file),
    title: cleanTitle(rawTitle, file),
    file,
    description: decodeHtml(source.match(/<meta content="([^"]*)" name="description"/i)?.[1] || ""),
    image: decodeHtml(source.match(/<meta content="([^"]*)" property="og:image"/i)?.[1] || ""),
    videoSrc: extractIframeSource(source),
    contentHtml: extractDivByClass(source, "skool-editor2"),
  };
};

const lessonSort = (a, b) => (a.number ?? 9999) - (b.number ?? 9999) || a.title.localeCompare(b.title);

const createLessonEntry = (title, local, sectionTitle, preserveTitleId = false) => ({
  id: preserveTitleId ? slug(title) : slug(`${sectionTitle} ${local?.number ?? title} ${title}`),
  title,
  number: local?.number ?? null,
  file: local?.file ?? null,
  description: local?.description ?? "",
  image: local?.image ?? "",
  videoSrc: local?.videoSrc ?? "",
  contentHtml: local?.contentHtml ?? "",
  downloaded: Boolean(local?.file || local?.contentHtml),
  attachments: [],
});

const inferMissingLessonNumbers = () => {
  const entries = modules.flatMap((module) => module.lessons);
  for (let index = 0; index < entries.length; index += 1) {
    if (entries[index].number != null) continue;

    let runEnd = index;
    while (runEnd + 1 < entries.length && entries[runEnd + 1].number == null) runEnd += 1;

    const previous = index > 0 ? entries[index - 1].number : null;
    const next = runEnd + 1 < entries.length ? entries[runEnd + 1].number : null;
    const runLength = runEnd - index + 1;

    if (previous != null && next != null && next - previous === runLength + 1) {
      for (let offset = 0; offset < runLength; offset += 1) {
        entries[index + offset].number = previous + offset + 1;
      }
    } else if (previous != null && next == null) {
      for (let offset = 0; offset < runLength; offset += 1) {
        entries[index + offset].number = previous + offset + 1;
      }
    }

    index = runEnd;
  }
};

const rangeModule = (number) => {
  if (number == null) return "Course Files";
  if (number <= 3) return "Getting Started";
  if (number <= 8) return "SEO Foundation";
  if (number <= 12) return "Setting Up Your AI";
  if (number <= 32) return "How to Do Local AI SEO";
  if (number <= 45) return "The Google Business Profile";
  if (number <= 55) return "Creating AI Content";
  if (number <= 62) return "Starting Off-Site AI SEO";
  if (number <= 68) return "Optimizing for ChatGPT";
  if (number <= 74) return "Special Circumstances";
  return "Non-Local SEO";
};

const modulesFromHtmlFiles = ({
  htmlFiles,
  sectionTitle,
  preferredMenuFile = null,
  fallbackModule = "Lessons",
  preserveTitleIds = false,
  fallbackModuleForLesson = () => fallbackModule,
}) => {
  const downloadedLessons = htmlFiles.map(readLesson).sort(lessonSort);
  const lessonsByTitle = new Map();
  for (const lesson of downloadedLessons) {
    const key = normalize(lesson.title);
    const list = lessonsByTitle.get(key) || [];
    list.push(lesson);
    lessonsByTitle.set(key, list);
  }

  const modules = [];
  const usedFiles = new Set();
  const menuFile = preferredMenuFile && htmlFiles.includes(preferredMenuFile) ? preferredMenuFile : htmlFiles[0];
  const menuSource = menuFile ? fs.readFileSync(path.join(root, menuFile), "utf8") : "";
  const menuRegex = /<div class="styled__MenuItemTitle-sc-1wvgzj7-8 (ubFmc|jKdEiu)" title="([^"]+)">/g;
  let currentModule = null;
  let menuMatch;
  while ((menuMatch = menuRegex.exec(menuSource))) {
    const [, kind, rawTitle] = menuMatch;
    const title = decodeHtml(rawTitle);
    if (kind === "ubFmc") {
      currentModule = { title, lessons: [] };
      modules.push(currentModule);
    } else if (currentModule) {
      const candidates = lessonsByTitle.get(normalize(title)) || [];
      const local = candidates.find((item) => !usedFiles.has(item.file));
      if (local?.file) usedFiles.add(local.file);
      currentModule.lessons.push(createLessonEntry(title, local, sectionTitle, preserveTitleIds));
    }
  }

  for (const local of downloadedLessons) {
    if (usedFiles.has(local.file)) continue;
    const moduleTitle = fallbackModuleForLesson(local);
    let module = modules.find((item) => item.title === moduleTitle);
    if (!module) {
      module = { title: moduleTitle, lessons: [] };
      modules.push(module);
    }
    module.lessons.push(createLessonEntry(local.title, local, sectionTitle, preserveTitleIds));
  }

  const entries = modules.flatMap((module) => module.lessons);
  for (let index = 0; index < entries.length; index += 1) {
    if (entries[index].number != null) continue;

    let runEnd = index;
    while (runEnd + 1 < entries.length && entries[runEnd + 1].number == null) runEnd += 1;

    const previous = index > 0 ? entries[index - 1].number : null;
    const next = runEnd + 1 < entries.length ? entries[runEnd + 1].number : null;
    const runLength = runEnd - index + 1;

    if (previous != null && next != null && next - previous === runLength + 1) {
      for (let offset = 0; offset < runLength; offset += 1) entries[index + offset].number = previous + offset + 1;
    } else if (previous != null && next == null) {
      for (let offset = 0; offset < runLength; offset += 1) entries[index + offset].number = previous + offset + 1;
    }

    index = runEnd;
  }

  for (const module of modules) module.lessons.sort(lessonSort);
  return modules.filter((module) => module.lessons.length);
};

const createAttachment = (file) => {
  const base = path.basename(file);
  const item = {
    file,
    number: leadingNumber(file),
    name: base.replace(/\.[^.]+$/, ""),
    extension: path.extname(file).replace(".", "").toUpperCase() || "FILE",
  };
  return item;
};

const attachFilesToLessons = (modules, attachmentFiles) => {
  const lessonByNumber = new Map();
  for (const module of modules) {
    for (const lesson of module.lessons) {
      if (lesson.number != null && !lessonByNumber.has(lesson.number)) lessonByNumber.set(lesson.number, lesson);
    }
  }

  for (const file of attachmentFiles) {
    const number = leadingNumber(file);
    const lesson = lessonByNumber.get(number);
    if (lesson && number !== 0) lesson.attachments.push(createAttachment(file));
  }
};

const rootFiles = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isFile() && !isIgnoredFile(entry.name))
  .map((entry) => entry.name)
  .sort((a, b) => (leadingNumber(a) ?? 9999) - (leadingNumber(b) ?? 9999) || a.localeCompare(b));
const rootHtmlFiles = rootFiles.filter(isHtml);
const rootAttachmentFiles = rootFiles.filter((name) => !isHtml(name));

const mainModules = modulesFromHtmlFiles({
  htmlFiles: rootHtmlFiles,
  sectionTitle: "AI SEO Mastery Pro",
  preferredMenuFile: "2. 5-Minute Introduction_ AI SEO - AI SEO Mastery Pro · AI SEO Mastery Pro.html",
  preserveTitleIds: true,
  fallbackModuleForLesson: (lesson) => rangeModule(lesson.number),
});
attachFilesToLessons(mainModules, rootAttachmentFiles);

const resourceModulesFromFiles = (sectionTitle, files, sectionDir = "") => {
  const groups = new Map();
  for (const file of files) {
    const parent = path.dirname(path.relative(sectionDir, file));
    const title = parent === "." ? "Files" : parent;
    const list = groups.get(title) || [];
    list.push(createAttachment(file));
    groups.set(title, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([title, attachments], index) => ({
      title,
      lessons: [
        {
          id: slug(`${sectionTitle} ${title}`),
          title,
          number: index + 1,
          file: null,
          description: "",
          image: "",
          videoSrc: "",
          contentHtml: `<div class="empty">Resource collection for ${title}.</div>`,
          downloaded: true,
          attachments,
        },
      ],
    }));
};

const sectionDirectories = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name)
  .filter((name) => name !== ".playwright-mcp" && name !== "Images")
  .sort((a, b) => (leadingNumber(a) ?? 9999) - (leadingNumber(b) ?? 9999) || a.localeCompare(b));

const sections = [{ title: "AI SEO Mastery Pro", modules: mainModules }];
for (const dir of sectionDirectories) {
  const sectionTitle = cleanSectionTitle(dir);
  const sectionFiles = walkFiles(dir);
  const htmlFiles = sectionFiles.filter(isHtml);
  const attachmentFiles = sectionFiles.filter((file) => !isHtml(file));
  const modules = htmlFiles.length
    ? modulesFromHtmlFiles({ htmlFiles, sectionTitle, fallbackModule: "Lessons" })
    : resourceModulesFromFiles(sectionTitle, attachmentFiles, dir);
  if (htmlFiles.length) attachFilesToLessons(modules, attachmentFiles);
  if (modules.length) sections.push({ title: sectionTitle, modules });
}

const sectionCopy = new Map([
  ["AI SEO Mastery Pro", "Dominate local search with ChatGPT optimization and AI content that captures demand."],
  ["Weekly Zoom Huddle Recordings", "Stay in the loop with recorded coaching calls, strategy sessions, and Q&A."],
  ["AI-Powered Success on Upwork", "Land more gigs with AI-driven proposals, profile positioning, and pitch techniques."],
  ["Facebook Ads for Local Clients", "Run profitable Facebook ads for local businesses from setup to client delivery."],
  ["Advanced - Verifying a GBP", "Verify and protect your Google Business Profile with a practical step-by-step process."],
  ["SEO Bootcamp", "Sharpen your skills with real-world SEO challenges, assets, and feedback."],
  ["Build Your Virtual Team", "Scale up by creating a productive remote workforce with hiring and training systems."],
]);

const sectionFallbackImages = new Map([
  ["AI SEO Mastery Pro", "Images/Course Cards/ai-seo-mastery-pro.png"],
  ["Weekly Zoom Huddle Recordings", "Images/Course Cards/weekly-zoom-huddle-recordings.png"],
  ["AI-Powered Success on Upwork", "Images/Course Cards/ai-powered-success-on-upwork.png"],
  ["Facebook Ads for Local Clients", "Images/Course Cards/facebook-ads-for-local-clients.png"],
  ["Advanced - Verifying a GBP", "Images/Course Cards/advanced-verifying-a-gbp.png"],
  ["SEO Bootcamp", "Images/Course Cards/seo-bootcamp.png"],
  ["Build Your Virtual Team", "Images/Course Cards/build-your-virtual-team.png"],
]);

for (const section of sections) {
  const lessons = section.modules.flatMap((module) => module.lessons);
  const firstLesson = lessons.find((lesson) => lesson.image) || lessons[0];
  section.id = slug(section.title);
  section.description = sectionCopy.get(section.title) || firstLesson?.description || "";
  section.image = sectionFallbackImages.get(section.title) || firstLesson?.image || "";
  section.lessonCount = lessons.length;
  section.attachmentCount = lessons.reduce((count, lesson) => count + lesson.attachments.length, 0);
}

const allLessons = sections.flatMap((section, sectionIndex) =>
  section.modules.flatMap((module, moduleIndex) =>
    module.lessons.map((lesson, lessonIndex) => ({
      ...lesson,
      section: section.title,
      sectionIndex,
      module: module.title,
      moduleIndex,
      lessonIndex,
    })),
  ),
);

const downloadedCount = allLessons.filter((lesson) => lesson.downloaded).length;
const attachmentCount = sections.reduce(
  (count, section) =>
    count +
    section.modules.reduce((moduleCount, module) => moduleCount + module.lessons.reduce((sum, lesson) => sum + lesson.attachments.length, 0), 0),
  0,
);
const pdfCount = walkFiles().filter((file) => /\.pdf$/i.test(file)).length;

const data = {
  courseTitle: "AI SEO Mastery Pro",
  sections,
  stats: {
    sectionCount: sections.length,
    lessonCount: allLessons.length,
    downloadedCount,
    attachmentCount,
    pdfCount,
  },
};

const html = String.raw`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f7fb">
  <link rel="preconnect" href="https://www.loom.com">
  <link rel="preconnect" href="https://cdn.loom.com">
  <link rel="preconnect" href="https://assets.skool.com">
  <title>AI SEO Mastery Pro Course</title>
  <link rel="icon" href="data:,">
  <style>
    :root {
      color-scheme: light;
      --bg: #f5f7fb;
      --panel: #ffffff;
      --panel-soft: #fbfcfe;
      --ink: #151923;
      --muted: #667085;
      --line: #dde3ee;
      --blue: #1769ff;
      --blue-strong: #0b4fd8;
      --blue-soft: #e9f1ff;
      --green: #11824a;
      --green-soft: #e8f7ef;
      --amber: #a16207;
      --amber-soft: #fff7df;
      --shadow: 0 1px 2px rgba(16,24,40,.06), 0 18px 42px rgba(16,24,40,.08);
      --focus: 0 0 0 3px rgba(23,105,255,.22);
    }

    * { box-sizing: border-box; }
    html, body { height: 100%; }
    html { overflow-x: hidden; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: Inter, Roboto, Helvetica, Arial, sans-serif;
      letter-spacing: 0;
      overflow-x: hidden;
      -webkit-tap-highlight-color: rgba(23,105,255,.16);
    }

    a {
      color: var(--blue);
      text-underline-offset: 3px;
      text-decoration-thickness: 1px;
      touch-action: manipulation;
    }

    a:hover { color: var(--blue-strong); }
    button, input { font: inherit; }
    button, input, a { touch-action: manipulation; }
    button:focus-visible,
    input:focus-visible,
    a:focus-visible {
      outline: 0;
      box-shadow: var(--focus);
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .skip-link {
      position: fixed;
      left: 16px;
      top: 12px;
      z-index: 50;
      transform: translateY(-140%);
      padding: 10px 12px;
      border-radius: 8px;
      background: var(--ink);
      color: #fff;
      text-decoration: none;
      font-weight: 800;
      transition: transform .16s ease;
    }

    .skip-link:focus-visible {
      transform: translateY(0);
      box-shadow: var(--focus);
    }

    .app {
      min-height: 100vh;
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
    }

    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      background: rgba(255,255,255,.96);
      border-bottom: 1px solid #eceff3;
      backdrop-filter: blur(12px);
    }

    .topbar-inner {
      width: min(1180px, 100%);
      margin: 0 auto;
      display: grid;
      grid-template-columns: 250px minmax(260px, 1fr);
      align-items: center;
      gap: 16px;
      padding: 8px 18px 0;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      font-weight: 750;
    }

    .logo {
      width: 38px;
      height: 38px;
      border-radius: 7px;
      display: grid;
      place-items: center;
      background: linear-gradient(135deg, #14b86e, #1e7bff 55%, #ffb020);
      color: #fff;
      font-size: 11px;
      line-height: .95;
      font-weight: 900;
      flex: 0 0 auto;
    }

    .brand span {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .search {
      width: 100%;
      height: 48px;
      border: 0;
      border-radius: 8px;
      padding: 0 18px;
      background: #ededee;
      color: var(--ink);
    }

    .search:focus-visible {
      border-color: var(--blue);
      background: var(--panel);
      box-shadow: var(--focus);
    }

    .top-tabs {
      grid-column: 1 / -1;
      display: flex;
      gap: 28px;
      align-items: end;
      min-height: 48px;
      padding-left: 0;
    }

    .top-tab {
      height: 48px;
      display: inline-flex;
      align-items: center;
      border: 0;
      border-bottom: 4px solid transparent;
      background: transparent;
      color: #8a8a8a;
      cursor: pointer;
      font-size: 16px;
      font-weight: 500;
      text-decoration: none;
    }

    .top-tab.active {
      color: #22252a;
      border-bottom-color: #22252a;
    }

    .classroom-home {
      min-height: 0;
      overflow: auto;
      padding: 34px 18px 28px;
      background: #f7f7f5;
    }

    .classroom-inner {
      width: min(1180px, 100%);
      margin: 0 auto;
    }

    .section-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 32px 16px;
    }

    .section-card {
      display: grid;
      grid-template-rows: 205px minmax(0, 1fr);
      overflow: hidden;
      min-height: 334px;
      border: 1px solid #e1e2e4;
      border-radius: 8px;
      background: #fff;
      color: var(--ink);
      text-align: left;
      cursor: pointer;
      padding: 0;
      box-shadow: none;
      transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease;
    }

    .section-card:hover {
      transform: translateY(-1px);
      border-color: #d1d5db;
      box-shadow: 0 8px 24px rgba(16,24,40,.08);
    }

    .section-media {
      width: 100%;
      height: 205px;
      object-fit: cover;
      display: block;
      background: linear-gradient(135deg, #101828, #1769ff);
    }

    .section-info {
      display: grid;
      align-content: start;
      gap: 10px;
      padding: 14px 14px 16px;
    }

    .section-info h2 {
      margin: 0;
      color: #26272b;
      font-size: 22px;
      line-height: 1.18;
      letter-spacing: 0;
      text-wrap: balance;
    }

    .section-info p {
      min-height: 48px;
      margin: 0;
      color: #3e4249;
      font-size: 16px;
      line-height: 1.42;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .card-progress {
      height: 24px;
      display: grid;
      align-items: center;
      overflow: hidden;
      border-radius: 999px;
      background: #e3e3e3;
      font-size: 13px;
      font-weight: 800;
      color: #3b3d41;
      font-variant-numeric: tabular-nums;
    }

    .card-progress-fill {
      grid-area: 1 / 1;
      height: 100%;
      min-width: 0;
      border-radius: 999px;
      background: #00a66a;
    }

    .card-progress span {
      grid-area: 1 / 1;
      z-index: 1;
      padding-left: 16px;
    }

    .classroom-pager {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 34px;
      color: #8d9198;
      font-size: 14px;
    }

    .pager-left {
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .pager-current {
      width: 48px;
      height: 48px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: #ffe8a8;
      color: #22252a;
      font-weight: 800;
    }

    .shell {
      min-height: 0;
      width: min(1080px, 100%);
      margin: 0 auto;
      padding: 32px 18px 0;
      display: grid;
      grid-template-columns: 320px minmax(0, 724px);
      gap: 32px;
      align-items: start;
      background: #f7f7f5;
    }

    .sidebar {
      min-height: 0;
      overflow: visible;
      border-right: 0;
      background: transparent;
      padding: 0 0 28px;
      overscroll-behavior: contain;
    }

    .progress-card {
      background: transparent;
      border: 0;
      border-radius: 0;
      padding: 0 10px 22px;
      margin: 0;
      box-shadow: none;
    }

    .progress-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #202124;
      font-size: 16px;
      margin-bottom: 8px;
    }

    .progress-row strong {
      font-weight: 500;
      overflow-wrap: anywhere;
    }

    .progress-track {
      position: relative;
      height: 24px;
      overflow: hidden;
      border-radius: 999px;
      background: #e2e2e3;
    }

    .progress-track::after {
      content: attr(data-progress);
      position: absolute;
      inset: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      padding-left: 16px;
      color: #22252a;
      font-size: 13px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .progress-fill {
      height: 100%;
      width: 0;
      border-radius: 999px;
      background: #00a66a;
      transition: width .2s ease;
    }

    .module {
      margin: 18px 0 22px;
      content-visibility: auto;
      contain-intrinsic-size: auto 420px;
    }

    .module-title {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0 10px 12px;
      color: #202124;
      text-transform: none;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0;
    }

    .module-title::after {
      content: "⌄";
      color: #8b8e93;
      font-size: 20px;
      line-height: 1;
    }

    .lesson-button {
      width: 100%;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: center;
      gap: 0;
      min-height: 48px;
      padding: 0 24px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #202124;
      text-align: left;
      cursor: pointer;
      transition: background-color .16s ease, color .16s ease, box-shadow .16s ease;
    }

    .lesson-button:hover { background: #eeeeec; }
    .lesson-button.active {
      background: #ffe7a4;
      color: #202124;
    }

    .lesson-number,
    .badges { display: none; }

    .lesson-name {
      min-width: 0;
      font-size: 16px;
      font-weight: 400;
      line-height: 1.25;
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }

    .badges {
      display: none;
      gap: 5px;
      align-items: center;
    }

    .badge {
      min-width: 22px;
      height: 22px;
      display: inline-grid;
      place-items: center;
      border-radius: 999px;
      padding: 0 7px;
      background: var(--panel);
      border: 1px solid var(--line);
      color: var(--muted);
      font-size: 11px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .badge.missing {
      color: var(--amber);
      background: var(--amber-soft);
      border-color: #f3d28a;
    }

    .content {
      min-width: 0;
      min-height: 0;
      overflow: visible;
      padding: 0 0 32px;
      scroll-behavior: smooth;
    }

    .lesson-shell {
      max-width: 724px;
      margin: 0;
    }

    .lesson-header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 32px;
      gap: 16px;
      align-items: center;
      margin-bottom: 18px;
    }

    .eyebrow { display: none; }

    h1 {
      margin: 0;
      font-size: 24px;
      line-height: 1.2;
      letter-spacing: 0;
      text-wrap: balance;
      scroll-margin-top: 84px;
    }

    .header-actions {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      justify-content: end;
    }

    .header-actions .action:not(#completeLesson) {
      display: none;
    }

    .action {
      min-height: 38px;
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 0 12px;
      background: var(--panel);
      color: var(--ink);
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 750;
      transition: background-color .16s ease, border-color .16s ease, color .16s ease, box-shadow .16s ease;
    }

    .action:hover {
      border-color: #c5d2e7;
      background: var(--panel-soft);
      color: var(--blue-strong);
    }

    .action.primary {
      background: var(--blue);
      border-color: var(--blue);
      color: #fff;
    }

    .action.primary:hover {
      background: var(--blue-strong);
      border-color: var(--blue-strong);
      color: #fff;
    }

    #completeLesson {
      width: 24px;
      min-width: 24px;
      height: 24px;
      min-height: 24px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid #8d9198;
      background: transparent;
      color: transparent;
      overflow: hidden;
      position: relative;
    }

    #completeLesson::before {
      content: "✓";
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: #8d9198;
      font-size: 16px;
      font-weight: 900;
      line-height: 1;
    }

    #completeLesson.primary {
      background: transparent;
      border-color: #8d9198;
    }

    #completeLesson:not(.primary) {
      border-color: #00a66a;
      background: #00a66a;
    }

    #completeLesson:not(.primary)::before {
      color: #fff;
    }

    .action:disabled {
      cursor: not-allowed;
      opacity: .48;
      box-shadow: none;
    }

    .viewer {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      box-shadow: none;
      overflow: hidden;
      padding: 32px;
    }

    .video-wrap {
      background: #151923;
      aspect-ratio: 16 / 9;
      display: none;
      overflow: hidden;
      border-radius: 8px;
      margin-bottom: 24px;
    }

    .video-wrap iframe {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
    }

    .lesson-body {
      padding: 0;
      overflow-wrap: anywhere;
    }

    .lesson-body:empty::before {
      content: "Loading Lesson…";
      color: var(--muted);
    }

    .lesson-body .skool-editor2,
    .lesson-body {
      font-size: 16px;
      line-height: 1.62;
    }

    .lesson-body h1,
    .lesson-body h2,
    .lesson-body h3 {
      margin-top: 1.4em;
      margin-bottom: .45em;
      line-height: 1.25;
      letter-spacing: 0;
      text-wrap: balance;
      scroll-margin-top: 84px;
    }

    .lesson-body h1:first-child,
    .lesson-body h2:first-child,
    .lesson-body h3:first-child { margin-top: 0; }

    .lesson-body p { margin: 0 0 1em; }
    .lesson-body img {
      max-width: 100%;
      height: auto;
      border-radius: 8px;
    }

    .lesson-body blockquote {
      margin: 18px 0;
      padding: 14px 18px;
      border-left: 4px solid var(--blue);
      background: #f4f7ff;
      border-radius: 0 8px 8px 0;
    }

    .resources {
      margin-top: 16px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 16px;
      box-shadow: 0 1px 2px rgba(16,24,40,.04);
    }

    .resources h2 {
      margin: 0 0 12px;
      font-size: 16px;
      letter-spacing: 0;
    }

    .resource-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 10px;
    }

    .resource-link {
      display: grid;
      grid-template-columns: 42px minmax(0, 1fr);
      gap: 10px;
      align-items: center;
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      text-decoration: none;
      background: var(--panel-soft);
      color: var(--blue);
      transition: background-color .16s ease, border-color .16s ease, box-shadow .16s ease;
    }

    .resource-link:hover {
      border-color: #b7c6df;
      background: var(--panel);
      color: var(--blue-strong);
    }

    .file-type {
      height: 42px;
      border-radius: 8px;
      display: grid;
      place-items: center;
      background: #eef4ff;
      color: #334155;
      font-size: 11px;
      font-weight: 850;
    }

    .file-name {
      min-width: 0;
      font-size: 14px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .empty {
      padding: 24px;
      color: var(--muted);
      background: var(--panel-soft);
      border: 1px dashed #cfd8e8;
      border-radius: 8px;
    }

    .hidden { display: none !important; }

    @media (prefers-reduced-motion: reduce) {
      *,
      *::before,
      *::after {
        scroll-behavior: auto !important;
        transition-duration: .01ms !important;
        animation-duration: .01ms !important;
        animation-iteration-count: 1 !important;
      }
    }

    @media (max-width: 920px) {
      .topbar-inner {
        grid-template-columns: minmax(0, 1fr);
        height: auto;
        padding: 12px max(12px, env(safe-area-inset-right)) 12px max(12px, env(safe-area-inset-left));
      }

      .top-tabs {
        gap: 18px;
        overflow-x: auto;
        padding-bottom: 0;
      }

      .section-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 18px 12px;
      }

      .shell {
        grid-template-columns: 1fr;
        padding-top: 20px;
      }

      .sidebar {
        max-height: none;
        border-right: 0;
        border-bottom: 0;
      }

      .content { padding: 16px; }

      .lesson-header {
        grid-template-columns: 1fr;
      }

      .header-actions { justify-content: start; }
    }

    @media (max-width: 620px) {
      .section-grid { grid-template-columns: 1fr; }
      .section-card { grid-template-rows: 180px minmax(0, 1fr); }
      .section-media { height: 180px; }
      .top-tab { font-size: 14px; }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#lessonContent">Skip To Lesson</a>
  <div class="app">
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <div class="logo" aria-hidden="true">AI<br>SEO</div>
          <span translate="no">AI SEO Mastery Pro</span>
        </div>
        <label class="sr-only" for="search">Search Lessons & Files</label>
        <input id="search" class="search" name="course-search" type="search" placeholder="Search" autocomplete="off">
        <nav class="top-tabs" aria-label="Skool navigation">
          <button class="top-tab active" id="classroomTab" type="button">Classroom</button>
        </nav>
      </div>
    </header>
    <main class="classroom-home" id="classroomHome">
      <div class="classroom-inner">
        <div class="section-grid" id="sectionGrid"></div>
        <div class="classroom-pager">
          <div class="pager-left">
            <span>‹ Previous</span>
            <span class="pager-current">1</span>
            <span>Next ›</span>
          </div>
          <span id="sectionRange"></span>
        </div>
      </div>
    </main>
    <div class="shell hidden" id="lessonShell">
      <aside class="sidebar">
        <div class="progress-card">
          <div class="progress-row">
            <strong id="sectionProgressTitle">Course Progress</strong>
            <span id="progressText" class="sr-only" aria-live="polite">0%</span>
          </div>
          <div class="progress-track" id="progressTrack" data-progress="0%"><div id="progressFill" class="progress-fill"></div></div>
        </div>
        <nav id="courseNav" aria-label="Course lessons"></nav>
      </aside>
      <main class="content" id="lessonContent">
        <section class="lesson-shell">
          <div class="lesson-header">
            <div>
              <div class="eyebrow" id="lessonModule">Classroom</div>
              <h1 id="lessonTitle">AI SEO Mastery Pro</h1>
            </div>
            <div class="header-actions">
              <button class="action" id="backToClassroom" type="button">Classroom</button>
              <button class="action" id="prevLesson" type="button">Previous Lesson</button>
              <button class="action" id="nextLesson" type="button">Next Lesson</button>
              <a class="action" id="openOriginal" href="#" target="_blank" rel="noreferrer">Original</a>
              <button class="action primary" id="completeLesson" type="button">Mark Complete</button>
            </div>
          </div>
          <article class="viewer">
            <div class="video-wrap" id="videoWrap"></div>
            <div class="lesson-body" id="lessonBody"></div>
          </article>
          <section class="resources" id="resources">
            <h2>Resources</h2>
            <div class="resource-grid" id="resourceGrid"></div>
          </section>
        </section>
      </main>
    </div>
  </div>
  <script id="course-data" type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
  <script>
    const course = JSON.parse(document.getElementById("course-data").textContent);
    const sections = course.sections || [{ id: "ai-seo-mastery-pro", title: course.courseTitle, modules: course.modules || [] }];
    const lessons = sections.flatMap((section, sectionIndex) =>
      section.modules.flatMap((module, moduleIndex) =>
        module.lessons.map((lesson, lessonIndex) => ({
          ...lesson,
          section: section.title,
          sectionId: section.id,
          sectionIndex,
          module: module.title,
          moduleIndex,
          lessonIndex,
        }))
      )
    );
    const downloadedLessons = lessons.filter((lesson) => lesson.downloaded);
    const params = new URLSearchParams(location.search);
    const state = {
      activeId: params.get("lesson"),
      activeSectionId: params.get("section"),
      completed: new Set(JSON.parse(localStorage.getItem("aiSeoCourseCompleted") || "[]")),
      query: "",
    };

    const classroomHome = document.getElementById("classroomHome");
    const lessonShell = document.getElementById("lessonShell");
    const sectionGrid = document.getElementById("sectionGrid");
    const sectionRange = document.getElementById("sectionRange");
    const nav = document.getElementById("courseNav");
    const search = document.getElementById("search");
    const classroomTab = document.getElementById("classroomTab");
    const sectionProgressTitle = document.getElementById("sectionProgressTitle");
    const progressText = document.getElementById("progressText");
    const progressTrack = document.getElementById("progressTrack");
    const progressFill = document.getElementById("progressFill");
    const lessonModule = document.getElementById("lessonModule");
    const lessonTitle = document.getElementById("lessonTitle");
    const lessonBody = document.getElementById("lessonBody");
    const videoWrap = document.getElementById("videoWrap");
    const resources = document.getElementById("resources");
    const resourceGrid = document.getElementById("resourceGrid");
    const openOriginal = document.getElementById("openOriginal");
    const completeLesson = document.getElementById("completeLesson");
    const prevLesson = document.getElementById("prevLesson");
    const nextLesson = document.getElementById("nextLesson");
    const backToClassroom = document.getElementById("backToClassroom");

    const saveCompletion = () => {
      localStorage.setItem("aiSeoCourseCompleted", JSON.stringify([...state.completed]));
    };

    const escapeHtml = (value) =>
      String(value || "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]);

    const truncate = (value, length = 140) => {
      const text = String(value || "").replace(/\s+/g, " ").trim();
      return text.length > length ? text.slice(0, length - 1).trim() + "…" : text;
    };

    const sectionLessons = (sectionId) => lessons.filter((lesson) => lesson.sectionId === sectionId);

    const completionPercent = (items) => {
      const local = items.filter((lesson) => lesson.downloaded);
      if (!local.length) return 0;
      return Math.round((local.filter((lesson) => state.completed.has(lesson.id)).length / local.length) * 100);
    };

    const updateProgress = () => {
      const activeLesson = lessons.find((lesson) => lesson.id === state.activeId);
      const percent = activeLesson ? completionPercent(sectionLessons(activeLesson.sectionId)) : completionPercent(downloadedLessons);
      progressText.textContent = percent + "%";
      progressTrack.dataset.progress = percent + "%";
      progressFill.style.width = percent + "%";
      completeLesson.disabled = !activeLesson?.downloaded;
      completeLesson.textContent = !activeLesson?.downloaded ? "Missing File" : state.completed.has(state.activeId) ? "Completed" : "Mark Complete";
      completeLesson.classList.toggle("primary", Boolean(activeLesson?.downloaded) && !state.completed.has(state.activeId));
    };

    const fileType = (file) => (file.extension || file.file.split(".").pop() || "FILE").toUpperCase();

    const renderResource = (file) => {
      const a = document.createElement("a");
      a.className = "resource-link";
      a.href = encodeURI(file.file);
      a.target = "_blank";
      a.rel = "noreferrer";
      a.innerHTML = '<span class="file-type">' + fileType(file) + '</span><span class="file-name">' + (file.name || file.file) + '</span>';
      return a;
    };

    const renderHome = () => {
      lessonShell.classList.add("hidden");
      classroomHome.classList.remove("hidden");
      nav.replaceChildren();
      const q = state.query.trim().toLowerCase();
      const visibleSections = sections.filter((section) => {
        if (!q) return true;
        const haystack = (section.title + " " + (section.description || "") + " " + section.modules.map((module) => module.title).join(" ")).toLowerCase();
        return haystack.includes(q);
      });
      sectionGrid.replaceChildren();
      for (const section of visibleSections) {
        const percent = completionPercent(sectionLessons(section.id));
        const button = document.createElement("button");
        button.type = "button";
        button.className = "section-card";
        button.dataset.section = section.id;
        button.innerHTML =
          '<img class="section-media" src="' + encodeURI(section.image || "") + '" alt="" loading="lazy">' +
          '<span class="section-info">' +
            '<h2>' + escapeHtml(section.title) + '</h2>' +
            '<p>' + escapeHtml(truncate(section.description, 132)) + '</p>' +
            '<span class="card-progress" aria-label="' + percent + '% complete">' +
              '<span class="card-progress-fill" style="width:' + percent + '%"></span>' +
              '<span>' + percent + '%</span>' +
            '</span>' +
          '</span>';
        button.querySelector("img").addEventListener("error", (event) => {
          event.currentTarget.removeAttribute("src");
        });
        button.addEventListener("click", () => openSection(section.id));
        sectionGrid.appendChild(button);
      }
      sectionRange.textContent = visibleSections.length ? "1-" + visibleSections.length + " of " + sections.length : "0 of " + sections.length;
    };

    const renderResources = (lesson) => {
      resourceGrid.replaceChildren();
      const files = lesson.attachments || [];
      resources.classList.toggle("hidden", files.length === 0);
      for (const file of files) resourceGrid.appendChild(renderResource(file));
    };

    const renderNav = () => {
      nav.replaceChildren();
      const q = state.query.trim().toLowerCase();
      const activeSection = sections.find((section) => section.id === state.activeSectionId);
      if (!activeSection) return;
      sectionProgressTitle.textContent = activeSection.title;
      for (const module of activeSection.modules) {
        const visibleLessons = module.lessons.filter((lesson) => {
          if (!q) return true;
          const haystack = (lesson.title + " " + module.title + " " + (lesson.attachments || []).map((f) => f.file).join(" ")).toLowerCase();
          return haystack.includes(q);
        });
        if (!visibleLessons.length) continue;
        const group = document.createElement("section");
        group.className = "module";
        const heading = document.createElement("div");
        heading.className = "module-title";
        heading.textContent = module.title;
        group.appendChild(heading);
        for (const lesson of visibleLessons) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "lesson-button" + (lesson.id === state.activeId ? " active" : "");
          button.dataset.lesson = lesson.id;
          const status = state.completed.has(lesson.id) ? "Done" : lesson.downloaded ? "" : "Missing";
          const fileBadge = (lesson.attachments || []).length ? '<span class="badge">' + lesson.attachments.length + '</span>' : "";
          const statusBadge = status ? '<span class="badge ' + (lesson.downloaded ? "" : "missing") + '">' + status + '</span>' : "";
          button.innerHTML =
            '<span class="lesson-number">' + (lesson.number ?? "") + '</span>' +
            '<span class="lesson-name">' + lesson.title + '</span>' +
            '<span class="badges">' + fileBadge + statusBadge + '</span>';
          button.addEventListener("click", () => loadLesson(lesson.id));
          group.appendChild(button);
        }
        nav.appendChild(group);
      }
    };

    const setHistory = (id) => {
      const url = new URL(location.href);
      if (id) {
        const lesson = lessons.find((item) => item.id === id);
        url.searchParams.set("lesson", id);
        if (lesson?.sectionId) url.searchParams.set("section", lesson.sectionId);
      } else {
        url.searchParams.delete("lesson");
        url.searchParams.delete("section");
      }
      history.replaceState(null, "", url);
    };

    const cleanLessonHtml = () => {
      lessonBody.querySelectorAll("[contenteditable]").forEach((node) => node.removeAttribute("contenteditable"));
      lessonBody.querySelectorAll("[draggable]").forEach((node) => node.removeAttribute("draggable"));
      lessonBody.querySelectorAll("a").forEach((link) => {
        link.target = "_blank";
        link.rel = "noreferrer";
      });
      lessonBody.querySelectorAll("img").forEach((image) => {
        if (!image.hasAttribute("alt")) image.alt = "";
        if (!image.hasAttribute("width")) image.width = 1200;
        if (!image.hasAttribute("height")) image.height = 675;
        image.loading = "lazy";
      });
    };

    const showHome = () => {
      state.activeId = null;
      state.activeSectionId = null;
      setHistory(null);
      renderHome();
      updateProgress();
    };

    const openSection = (sectionId, preferredLessonId = null) => {
      const items = sectionLessons(sectionId);
      const lesson = items.find((item) => item.id === preferredLessonId) || items.find((item) => item.downloaded) || items[0];
      if (lesson) loadLesson(lesson.id);
    };

    async function loadLesson(id) {
      const lesson = lessons.find((item) => item.id === id) || downloadedLessons[0] || lessons[0];
      if (!lesson) return;
      state.activeId = lesson.id;
      state.activeSectionId = lesson.sectionId;
      classroomHome.classList.add("hidden");
      lessonShell.classList.remove("hidden");
      setHistory(lesson.id);
      lessonModule.textContent = lesson.section + " / " + lesson.module;
      lessonTitle.textContent = lesson.title;
      lessonBody.innerHTML = "";
      videoWrap.replaceChildren();
      videoWrap.style.display = "none";
      openOriginal.classList.toggle("hidden", !lesson.file);
      openOriginal.href = lesson.file ? encodeURI(lesson.file) : "#";
      renderResources(lesson);

      if (!lesson.file) {
        lessonBody.innerHTML = '<div class="empty">This classroom entry was present in the saved Skool menu, but the matching local HTML lesson file was not included in this folder.' + ((lesson.attachments || []).length ? " The downloaded resources for it are linked below." : "") + '</div>';
      } else {
        if (lesson.videoSrc) {
          const iframe = document.createElement("iframe");
          iframe.src = lesson.videoSrc;
          iframe.title = lesson.title + " Video";
          iframe.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture";
          iframe.allowFullscreen = true;
          videoWrap.appendChild(iframe);
          videoWrap.style.display = "block";
        }
        lessonBody.innerHTML = lesson.contentHtml || '<div class="empty">This lesson is linked in the course, but its saved lesson body could not be extracted. Use the Original button to open it directly.</div>';
        cleanLessonHtml();
      }

      const currentSectionLessons = sectionLessons(lesson.sectionId);
      const index = currentSectionLessons.findIndex((item) => item.id === lesson.id);
      prevLesson.disabled = index <= 0;
      nextLesson.disabled = index < 0 || index >= currentSectionLessons.length - 1;
      renderNav();
      updateProgress();
      document.querySelector(".content").scrollTo({ top: 0, behavior: "smooth" });
    }

    search.addEventListener("input", (event) => {
      state.query = event.target.value;
      if (classroomHome.classList.contains("hidden")) renderNav();
      else renderHome();
    });

    classroomTab.addEventListener("click", showHome);
    backToClassroom.addEventListener("click", showHome);

    completeLesson.addEventListener("click", () => {
      const lesson = lessons.find((item) => item.id === state.activeId);
      if (!lesson?.downloaded) return;
      if (state.completed.has(lesson.id)) state.completed.delete(lesson.id);
      else state.completed.add(lesson.id);
      saveCompletion();
      renderNav();
      updateProgress();
    });

    prevLesson.addEventListener("click", () => {
      const currentSectionLessons = sectionLessons(state.activeSectionId);
      const index = currentSectionLessons.findIndex((lesson) => lesson.id === state.activeId);
      if (index > 0) loadLesson(currentSectionLessons[index - 1].id);
    });

    nextLesson.addEventListener("click", () => {
      const currentSectionLessons = sectionLessons(state.activeSectionId);
      const index = currentSectionLessons.findIndex((lesson) => lesson.id === state.activeId);
      if (index >= 0 && index < currentSectionLessons.length - 1) loadLesson(currentSectionLessons[index + 1].id);
    });

    if (state.activeId) loadLesson(state.activeId);
    else renderHome();
    updateProgress();
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, "index.html"), html);
console.log(`Wrote index.html with ${downloadedCount} local lessons and ${attachmentCount} files.`);
