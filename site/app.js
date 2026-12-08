"use strict";

const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  search: '<circle cx="10.8" cy="10.8" r="7.3"/><path d="m16 16 5 5"/>',
  bell: '<path d="M5 16h14l-2-3V9a5 5 0 0 0-10 0v4Zm5 4h4"/>',
  media: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 5 5 3-3 4 4"/>',
  bookmark: '<path d="M6 3h12v19l-6-4-6 4Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 10v7m0-11v1"/>',
  back: '<path d="m12 5-7 7 7 7M5 12h15"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  more: '<circle cx="4" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="20" cy="12" r="1"/>',
  reply: '<path d="M21 11a9 9 0 0 1-9 9H5l-3 2V11a9.5 9.5 0 0 1 19 0Z"/>',
  repost: '<path d="m3 8 4-4 4 4M7 4v12a2 2 0 0 0 2 2h3m9-2-4 4-4-4m4 4V8a2 2 0 0 0-2-2h-3"/>',
  heart: '<path d="M20.8 4.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-9.5a5.5 5.5 0 0 0 0-7.8Z"/>',
  chart: '<path d="M4 21V11m6 10V4m6 17v-7m5 7V1"/>',
  share: '<path d="M12 16V2m-5 5 5-5 5 5M5 13H3v8h18v-8h-2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  pin: '<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0Z"/><circle cx="12" cy="9" r="2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
  play: '<path d="m8 4 12 8-12 8Z"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="fill:none">${paths[name]}</svg>`;
const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const dateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "long", day: "numeric" });
const fullDateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const monthFormat = new Intl.DateTimeFormat("en", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit" });
let archive;
let currentTab = "posts";
let query = "";
let currentMonth = "all";
let sortOrder = "newest";
let bookmarks = new Set();
let allPhotos = [];
let lightboxPhotos = [];
let lightboxIndex = 0;
let toastTimer;
let storageAvailable = true;

function toast(message) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  toastTimer = setTimeout(() => { $("#toast").hidden = true; }, 3500);
}

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem("yuxi-bookmarks") || "[]");
    if (!Array.isArray(saved) || saved.some((id) => typeof id !== "string")) throw new Error("Invalid saved bookmarks");
    bookmarks = new Set(saved);
    const theme = localStorage.getItem("yuxi-theme");
    if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  } catch {
    storageAvailable = false;
    toast("浏览器本机存储不可用，书签仅保留到本次页面关闭。");
  }
  updateThemeButtons();
}

function updateThemeButtons() {
  const dark = document.documentElement.dataset.theme === "dark";
  $("#theme-toggle").textContent = dark ? "浅色模式" : "深色模式";
  $("#mobile-theme").innerHTML = icon(dark ? "sun" : "moon");
  $("#mobile-theme").setAttribute("aria-label", dark ? "切换浅色模式" : "切换深色模式");
  document.querySelector('meta[name="theme-color"]').content = dark ? "#000000" : "#ffffff";
}

function toggleTheme() {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  updateThemeButtons();
  if (storageAvailable) {
    try { localStorage.setItem("yuxi-theme", theme); }
    catch { storageAvailable = false; toast("主题已切换；浏览器未允许保存偏好。"); }
  }
}

function monthKey(timestamp) {
  const parts = monthFormat.formatToParts(new Date(timestamp * 1000));
  return `${parts.find((part) => part.type === "year").value}-${parts.find((part) => part.type === "month").value}`;
}

function monthLabel(key) {
  const [year, month] = key.split("-");
  return `${year} 年 ${Number(month)} 月`;
}

function safeLink(value) {
  const url = new URL(value);
  return ["https:", "http:"].includes(url.protocol) ? escapeHtml(url.href) : "#";
}

function linkText(text, facets = []) {
  const urls = new Map(facets.filter((facet) => facet.type === "url").map((facet) => [facet.original, facet]));
  return text.split(/(https?:\/\/[^\s]+|@[A-Za-z0-9_]{1,15})/g).map((part) => {
    if (/^https?:\/\//.test(part)) {
      const facet = urls.get(part);
      return `<a href="${safeLink(facet ? facet.replacement : part)}" target="_blank" rel="noreferrer">${escapeHtml(facet ? facet.display : part)}</a>`;
    }
    if (/^@[A-Za-z0-9_]+$/.test(part)) return `<a href="https://x.com/${part.slice(1)}" target="_blank" rel="noreferrer">${part}</a>`;
    return escapeHtml(part);
  }).join("");
}

function navigation() {
  const items = [
    ["posts", "home", "主页"], ["search", "search", "搜索"],
    ["media", "media", "媒体"], ["bookmarks", "bookmark", "书签"], ["about", "info", "存档说明"],
  ];
  $("#navigation").innerHTML = items.map(([view, symbol, label]) => `<a class="nav-link ${view === currentTab ? "active" : ""}" href="${view === "posts" ? "#" : `#${view}`}" data-view="${view}" ${view === currentTab ? 'aria-current="page"' : ""}>${icon(symbol)}<span class="nav-label">${label}</span></a>`).join("");
}

function renderProfile() {
  const p = archive.profile;
  const name = escapeHtml(p.name);
  $("#header-name").textContent = p.name;
  $("#header-subtitle").textContent = `${archive.posts.length} 条已存档动态`;
  $("#profile").innerHTML = `
    <div class="profile-banner" role="button" tabindex="0" aria-label="放大封面" data-profile-image="banner"><img src="${p.banner}" alt="语汐的个人主页封面"></div>
    <div class="profile-content">
      <div class="profile-actions"><button class="profile-avatar-button" data-profile-image="avatar" aria-label="放大头像"><img src="${p.avatar}" alt="${name}的头像"></button>
        <div class="profile-controls"><button class="outline-button" data-action="about" aria-label="存档信息">${icon("info")}</button><a class="outline-button" href="data/archive.json" download="YuXiMEOW-archive.json">导出存档</a><a class="outline-button" href="${p.url}" target="_blank" rel="noreferrer">原主页</a></div>
      </div>
      <h2 class="profile-name">${name}</h2><p class="profile-handle">@${p.handle}</p>
      <p class="profile-bio">${linkText(p.description)}</p>
      <div class="profile-meta"><span>${icon("pin")}${escapeHtml(p.location)}</span><span>${icon("calendar")}${new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", timeZone: "Asia/Shanghai" }).format(new Date(p.joined))}加入</span></div>
      <div class="profile-following"><span><strong>${p.following}</strong> 正在关注</span><span><strong>${p.followers}</strong> 关注者</span></div>
    </div>`;
  $("#account").innerHTML = `<img src="${p.avatar}" alt=""><div class="account-copy"><div class="account-name">${name}</div><div class="account-handle">@${p.handle}</div></div><span class="account-tag">存档</span>`;
  $("#keepsake-avatar").innerHTML = `<img src="${p.avatar}" alt="">`;
  const savedDate = fullDateFormat.format(new Date(archive.archive.capturedAt));
  $("#archive-strip-text").textContent = `${archive.posts.length} 条动态已保存在这里 · ${savedDate.split(" ")[0]}`;
}

function renderAbout() {
  const info = archive.archive;
  const mediaSize = (info.mediaBytes / 1_000_000).toFixed(2);
  $("#stats").innerHTML = `<h2>关于这份存档</h2>
    <div class="stat-row"><span>收下的动态</span><strong>${info.publishedPostCount} 条</strong></div>
    <div class="stat-row"><span>照片与视频动态</span><strong>${info.mediaPostCount} 条</strong></div>
    <div class="stat-row"><span>本地媒体</span><strong>${mediaSize} MB</strong></div>
    <p class="stats-caption">文字、图片和视频均已本地保存。<br>这是有范围说明的存档，非完整镜像。</p>
    <a class="download-button" href="data/archive.json" download="YuXiMEOW-archive.json">${icon("download")}导出 JSON</a>`;
  $("#about-content").innerHTML = `<h2>把这些日子，留下来。</h2><p class="about-lead">这里收着语汐的日常、照片和碎碎念。<br>可以慢慢翻，也可以随时回来。</p>
    <h3>保存了什么</h3><div class="about-stat">${info.publishedPostCount} 条动态：${info.ownPostCount} 条本人发布（含回复），${info.repostCount} 条转帖。<br>${info.mediaPostCount} 条带媒体动态，媒体合计 ${mediaSize} MB。</div>
    <h3>存档范围</h3><p>账号主页显示 ${info.sourcePostCount} 条动态。公开接口合并读到 ${info.fetchedPostCount} 条，其中 ${info.omittedPostCount} 条未收录，最终保存 ${info.publishedPostCount} 条。来源计数与抓取结果相差 ${info.sourcePostCount - info.fetchedPostCount} 条，无法确认原因，因此不标记为完整备份。</p>
    <p>资料、互动数量和内容均为保存时的快照。未保存所有其他人的评论。转帖缺少转帖发生时间，按原帖发布时间排列。已删除、无法访问以及未收录的内容不会用猜测补齐。</p>
    <h3>媒体与隐私</h3><p>图片转为 WebP，最长边不超过 1600 像素；视频保留 MP4。页面不调用 X，不加载跟踪脚本、远程头像或在线字体。书签与主题偏好只存在当前浏览器。本站无密码，任何拿到地址的人都能访问；禁止搜索引擎收录的设置不等于访问控制。</p>
    <h3>保存时间</h3><p>${fullDateFormat.format(new Date(info.capturedAt))}（北京时间）<br>数据来源：X 的公开内容，经 FxEmbed 公共接口获取。<br>本站为个人存档，与 X 无关联。</p>
    <a class="download-button" href="data/archive.json" download="YuXiMEOW-archive.json">${icon("download")}导出文字与媒体索引</a>`;
}

function renderMonths() {
  const counts = new Map();
  archive.posts.forEach((post) => { const key = monthKey(post.timestamp); counts.set(key, (counts.get(key) || 0) + 1); });
  const months = [...counts.keys()].sort().reverse();
  $("#month").innerHTML = '<option value="all">全部月份</option>' + months.map((month) => `<option value="${month}">${monthLabel(month)}</option>`).join("");
  $("#month-links").innerHTML = months.map((month) => `<button class="month-link" data-month="${month}">${monthLabel(month)}<span>${counts.get(month)} 条</span></button>`).join("");
}

function mediaMarkup(post) {
  if (!post.media.length) return "";
  const multiple = post.media.length > 1;
  return `<div class="post-media ${multiple ? "multi" : "single"} count-${post.media.length}">${post.media.map((media, index) => {
    if (media.type !== "photo") return `<video class="post-video" controls preload="none" playsinline poster="${media.poster}" aria-label="${escapeHtml(media.alt)}"><source src="${media.src}" type="video/mp4">浏览器不支持视频播放。<a href="${media.src}" download>下载视频</a></video>`;
    return `<button class="media-button" data-photo="${post.id}:${index}" aria-label="放大图片 ${index + 1}"><img src="${media.src}" width="${media.width}" height="${media.height}" loading="lazy" decoding="async" alt="${escapeHtml(media.alt)}"></button>`;
  }).join("")}</div>`;
}

function postMarkup(post, detail = false, replyCard = false) {
  const date = new Date(post.timestamp * 1000);
  const counts = post.counts;
  const saved = bookmarks.has(post.id);
  return `<article class="post ${replyCard ? "reply-card" : ""}" data-open-post="${post.id}" tabindex="0" aria-label="${escapeHtml(post.author.name)}，${dateFormat.format(date)}的动态">
    ${post.isRepost ? `<div class="repost-label">${icon("repost")}语汐汐喵 转帖了</div>` : ""}
    <div class="post-body"><img class="post-avatar" src="${post.author.avatar}" alt="" loading="lazy">
      <div class="post-content"><div class="post-heading"><a class="post-author" href="https://x.com/${post.author.handle}" target="_blank" rel="noreferrer">${escapeHtml(post.author.name)}</a><span class="post-handle">@${post.author.handle}</span><span class="post-dot">·</span><a class="post-date" href="#post/${post.id}" title="${fullDateFormat.format(date)}">${dateFormat.format(date)}</a><button class="icon-button post-menu" data-detail="${post.id}" aria-label="查看动态详情">${icon("more")}</button></div>
      ${post.replyTo ? `<p class="reply-label">回复 <a href="${safeLink(post.replyTo.profile_url)}" target="_blank" rel="noreferrer">@${escapeHtml(post.replyTo.screen_name)}</a></p>` : ""}
      <div class="post-text">${linkText(post.text, post.facets)}</div>${mediaMarkup(post)}
      ${detail ? `<div class="post-date-line">${fullDateFormat.format(date)} · 北京时间<a href="${post.url}" target="_blank" rel="noreferrer">查看原帖</a></div>` : ""}
      <div class="post-metrics"><button class="metric-button" data-detail="${post.id}" aria-label="查看动态与已存档回复，原帖回复 ${counts.replies} 条">${icon("reply")}${counts.replies || ""}</button><span class="metric" title="保存时的转帖数">${icon("repost")}${counts.reposts || ""}</span><span class="metric" title="保存时的喜欢数">${icon("heart")}${counts.likes || ""}</span><span class="metric" title="保存时的浏览数">${icon("chart")}${counts.views == null ? "—" : counts.views}</span><div class="metric-actions"><button class="metric-button ${saved ? "is-bookmarked" : ""}" data-bookmark="${post.id}" aria-label="${saved ? "移除本机书签" : "添加本机书签"}" aria-pressed="${saved}">${icon("bookmark")}</button><button class="metric-button" data-share="${post.id}" aria-label="复制这条存档的链接">${icon("share")}</button></div></div>
      </div></div></article>`;
}

function filteredPosts() {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return archive.posts.filter((post) => {
    if (currentTab === "posts" && post.replyTo) return false;
    if (currentTab === "replies" && !post.replyTo) return false;
    if (currentTab === "media" && !post.media.length) return false;
    if (currentTab === "bookmarks" && !bookmarks.has(post.id)) return false;
    if (currentMonth !== "all" && monthKey(post.timestamp) !== currentMonth) return false;
    return !normalizedQuery || `${post.text} ${post.author.name} @${post.author.handle}`.toLocaleLowerCase().includes(normalizedQuery);
  }).sort((a, b) => sortOrder === "oldest" ? a.timestamp - b.timestamp : b.timestamp - a.timestamp);
}

function renderTimeline() {
  const posts = filteredPosts();
  document.querySelectorAll("[data-tab]").forEach((tab) => {
    const active = tab.dataset.tab === currentTab;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  $("#timeline").setAttribute("aria-labelledby", `tab-${currentTab}`);
  $("#result-summary").textContent = `${{ posts: "帖子", replies: "回复", media: "媒体", bookmarks: "本机书签" }[currentTab]} · ${posts.length} 条${currentMonth !== "all" ? ` · ${monthLabel(currentMonth)}` : ""}${query.trim() ? ` · 包含“${query.trim()}”` : ""}`;
  if (!posts.length) {
    const emptyBookmark = currentTab === "bookmarks" && !query && currentMonth === "all";
    $("#timeline").innerHTML = `<div class="empty"><h2>${emptyBookmark ? "把喜欢的喵喵收起来。" : "这里还没有找到喵喵。"}</h2><p>${emptyBookmark ? "点击动态下方的书签图标，就可以在这里重新找到它。书签只保存在你的浏览器中。" : "试试其他关键词、月份，或者切换上方分类。"}</p></div>`;
  } else if (currentTab === "media") {
    $("#timeline").innerHTML = `<div class="media-grid">${posts.flatMap((post) => post.media.map((media, index) => `<button class="media-tile" ${media.type === "photo" ? `data-photo="${post.id}:${index}"` : `data-detail="${post.id}"`} aria-label="${media.type === "photo" ? "放大图片" : "播放视频"}：${escapeHtml(post.text.slice(0, 45))}"><img src="${media.type === "photo" ? media.src : media.poster}" alt="${escapeHtml(media.alt)}" loading="lazy" decoding="async">${media.type !== "photo" ? `<span class="video-badge">${icon("play")}视频</span>` : ""}</button>`)).join("")}</div>`;
  } else {
    $("#timeline").innerHTML = posts.map((post) => postMarkup(post)).join("");
  }
  $("#timeline-end").hidden = !posts.length;
  navigation();
}

function chooseTab(tab, updateUrl = true) {
  currentTab = tab;
  if (updateUrl) history.replaceState(null, "", location.pathname + location.search + (tab === "posts" ? "" : `#${tab}`));
  renderTimeline();
}

function showDetail(id) {
  const post = archive.posts.find((item) => item.id === id);
  if (!post) { toast("这条动态未包含在当前存档中。"); return; }
  const replies = archive.posts.filter((item) => item.replyTo && item.replyTo.status === id);
  $("#detail-dialog").dataset.postId = id;
  $("#detail-content").innerHTML = `<h2>帖子</h2>${postMarkup(post, true)}${replies.length ? `<div class="reply-section-title">已保存的回复</div>${replies.map((item) => postMarkup(item, false, true)).join("")}` : ""}<p class="detail-note">互动数量为保存时的快照。这里只显示已收录的回复。</p>`;
  if (!$("#detail-dialog").open) $("#detail-dialog").showModal();
}

function showImage(photos, index) {
  lightboxPhotos = photos;
  lightboxIndex = index;
  updateImage();
  if (!$("#media-dialog").open) $("#media-dialog").showModal();
}

function updateImage() {
  const photo = lightboxPhotos[lightboxIndex];
  $("#large-image").src = photo.src;
  $("#large-image").alt = photo.caption;
  $("#image-caption").textContent = `${lightboxIndex + 1} / ${lightboxPhotos.length} · ${photo.caption}`;
  $("#media-prev").disabled = lightboxIndex === 0;
  $("#media-next").disabled = lightboxIndex === lightboxPhotos.length - 1;
}

function toggleBookmark(id) {
  if (bookmarks.has(id)) bookmarks.delete(id); else bookmarks.add(id);
  if (storageAvailable) {
    try { localStorage.setItem("yuxi-bookmarks", JSON.stringify([...bookmarks])); }
    catch { storageAvailable = false; toast("书签已暂存；浏览器未允许持久保存。"); }
  }
  document.querySelectorAll(`[data-bookmark="${id}"]`).forEach((button) => {
    const saved = bookmarks.has(id);
    button.classList.toggle("is-bookmarked", saved);
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", saved ? "移除本机书签" : "添加本机书签");
  });
  if (currentTab === "bookmarks") renderTimeline();
}

function setQuery(value) {
  query = value;
  $("#query").value = value;
  $("#right-query").value = value;
  renderTimeline();
}

function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("post/")) { showDetail(hash.slice(5)); return; }
  if ($("#detail-dialog").open) $("#detail-dialog").close();
  if (["media", "replies", "bookmarks"].includes(hash)) chooseTab(hash, false);
  else if (hash === "") chooseTab("posts", false);
}

function closeDialog(dialog) {
  if (dialog.id === "detail-dialog" && location.hash === `#post/${dialog.dataset.postId}`) {
    history.replaceState(null, "", location.pathname + location.search + (currentTab === "posts" ? "" : `#${currentTab}`));
  }
  dialog.close();
}

function wireEvents() {
  $("#query").addEventListener("input", (event) => setQuery(event.target.value));
  $("#right-query").addEventListener("input", (event) => setQuery(event.target.value));
  $("#sort").addEventListener("change", (event) => { sortOrder = event.target.value; renderTimeline(); });
  $("#month").addEventListener("change", (event) => { currentMonth = event.target.value; renderTimeline(); });
  $("#back-top").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  $("#theme-toggle").addEventListener("click", toggleTheme);
  $("#mobile-theme").addEventListener("click", toggleTheme);
  $("#media-prev").addEventListener("click", () => { lightboxIndex -= 1; updateImage(); });
  $("#media-next").addEventListener("click", () => { lightboxIndex += 1; updateImage(); });
  $(".brand").addEventListener("click", (event) => { event.preventDefault(); chooseTab("posts"); window.scrollTo({ top: 0, behavior: "smooth" }); });
  $(".tabs").addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...document.querySelectorAll("[data-tab]")];
    const index = tabs.findIndex((tab) => tab.dataset.tab === currentTab);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    chooseTab(tabs[next].dataset.tab);
    tabs[next].focus();
  });
  document.addEventListener("click", async (event) => {
    const target = event.target.closest("button,a,[data-profile-image]");
    if (target) {
      if (target.dataset.tab) { chooseTab(target.dataset.tab); return; }
      if (target.dataset.close) { closeDialog(document.getElementById(target.dataset.close)); return; }
      if (target.dataset.action === "about") { $("#about-dialog").showModal(); return; }
      if (target.dataset.view) {
        event.preventDefault();
        const view = target.dataset.view;
        if (view === "about") $("#about-dialog").showModal();
        else if (view === "search") { $("#query").focus(); $("#query").scrollIntoView({ block: "center", behavior: "smooth" }); }
        else chooseTab(view);
        return;
      }
      if (target.dataset.month) { currentMonth = target.dataset.month; $("#month").value = currentMonth; chooseTab("posts"); $(".tabs").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
      if (target.dataset.bookmark) { toggleBookmark(target.dataset.bookmark); return; }
      if (target.dataset.share) {
        const url = new URL(location.href); url.hash = `post/${target.dataset.share}`;
        try { await navigator.clipboard.writeText(url.href); toast("存档链接已复制。"); }
        catch { location.hash = url.hash; toast("浏览器未允许复制，请从地址栏复制存档链接。"); }
        return;
      }
      if (target.dataset.detail) { location.hash = `post/${target.dataset.detail}`; showDetail(target.dataset.detail); return; }
      if (target.dataset.photo) { showImage(allPhotos, allPhotos.findIndex((photo) => photo.key === target.dataset.photo)); return; }
      if (target.dataset.profileImage) { showImage([{ src: archive.profile[target.dataset.profileImage], caption: target.dataset.profileImage === "avatar" ? "语汐的头像" : "语汐的封面" }], 0); return; }
      return;
    }
    const article = event.target.closest("[data-open-post]");
    if (article && !event.target.closest("video") && !window.getSelection().toString()) {
      location.hash = `post/${article.dataset.openPost}`;
      showDetail(article.dataset.openPost);
    }
  });
  document.addEventListener("keydown", (event) => {
    if ($("#media-dialog").open && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const next = lightboxIndex + (event.key === "ArrowRight" ? 1 : -1);
      if (next >= 0 && next < lightboxPhotos.length) { lightboxIndex = next; updateImage(); }
    }
    if (event.key === "Enter" && event.target.matches("article[data-open-post]")) showDetail(event.target.dataset.openPost);
    if (["Enter", " "].includes(event.key) && event.target.matches(".profile-banner")) { event.preventDefault(); showImage([{ src: archive.profile.banner, caption: "语汐的封面" }], 0); }
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => { if (event.target === dialog) { const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog(dialog); } });
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); closeDialog(dialog); });
  });
  window.addEventListener("hashchange", route);
}

async function initialize() {
  $("#back-top").innerHTML = icon("back");
  $("#inline-search-icon").innerHTML = icon("search");
  $("#right-search-icon").innerHTML = icon("search");
  document.querySelectorAll("[data-close]").forEach((button) => { button.innerHTML = icon("close"); });
  $("#media-prev").innerHTML = icon("back");
  $("#media-next").innerHTML = icon("next");
  loadPreferences();
  navigation();
  try {
    const response = await fetch("data/archive.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    archive = await response.json();
  } catch (error) {
    $("#header-subtitle").textContent = "存档未能载入";
    $("#timeline").innerHTML = '<div class="empty"><h2>存档暂时未能打开。</h2><p>请检查网络后刷新页面。下载到电脑后，请通过本地 HTTP 服务打开。</p><p><a href="data/archive.json">直接打开 JSON 存档</a></p></div>';
    console.error("Archive loading failed:", error);
    return;
  }
  allPhotos = archive.posts.flatMap((post) => post.media.map((media, index) => ({ ...media, key: `${post.id}:${index}`, caption: `${dateFormat.format(new Date(post.timestamp * 1000))} · ${post.text.slice(0, 65)}` })).filter((media) => media.type === "photo"));
  renderProfile(); renderAbout(); renderMonths(); renderTimeline(); wireEvents(); route();
}

initialize();
