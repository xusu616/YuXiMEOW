# YuXiMEOW

语汐汐喵的个人动态存档。黑色界面参考 X 个人主页，支持手机、文字搜索、月份筛选、时间排序、媒体网格、图片放大、视频播放、本机书签与 JSON 导出。

网站：https://xusu616.github.io/YuXiMEOW/

## 当前保存范围

- 2026 年 12 月 8 日保存的快照。
- 原主页显示 82 条；公开接口分页合并取得 81 条（含 8 条转帖）。
- 当前发布 74 条：本人动态 67 条（含 10 条回复），转帖 7 条；7 条未收录。
- 23 条带媒体动态，含 1 个视频。本地媒体约 4.72 MB，完整网站不到 5 MB。
- 不是完整镜像。1 条来源计数差异尚无法解释，已删除或不可读取的内容无法恢复。
- 没有保存所有第三方评论。转帖按原帖时间排序，因为接口未给出转帖时间。

原始入口为 https://x.com/Yuxi520Lingyue ，公开数据经 FxEmbed API 获取。头像、封面、图片和视频均存于仓库，浏览页面无需连接 X。WebP 图片最长边 1600 像素、质量 84，视频保留 MP4。

## 本地查看

需要 Python 3.10+，浏览不需要安装依赖：

```powershell
python -m http.server 8765 --bind 127.0.0.1 --directory site
```

打开 http://127.0.0.1:8765/ 。请通过 HTTP 服务打开；直接双击 HTML 会受浏览器对本地 JSON 读取的限制。

## 校验与部署

```powershell
python scripts/validate.py
node --check site/app.js
```

校验包含动态去重、计数一致性、本地媒体引用、SHA-256 完整性、无未引用媒体以及网站小于 100 MB。推送 `main` 后，GitHub Actions 仅发布 `site/`，不会发布本地抓取暂存文件。仓库 Pages 发布源配置为 GitHub Actions。

Remote：`git@github.com:xusu616/YuXiMEOW.git`。

## 再次整理存档

抓取和发布分开，新增内容须先核对再收录，不会自动将原始抓取结果发布：

```powershell
python -m pip install -r requirements.txt
python scripts/collect.py
python scripts/stage_media.py
```

抓取结果在 `.local/capture/collected.json`，媒体在 `.local/media/`，联系表预览为 `.local/review.jpg`。核对后，在 `.local/review.json` 的 `approvedPostIds` 数组中列出要发布的动态 ID，再运行：

```powershell
python scripts/publish_archive.py
python scripts/validate.py
```

公共接口可能返回 404、503 或缺少分页；脚本记录实际结果，不把读取失败当成空账号，也不声称取得已删除的动态。无需 X 登录 Cookie、X API Token 或其他付费密钥。公共接口失效时可保留现有存档继续浏览。

## 访问范围与权利

网站按要求不设密码。任何得到地址的人都可以读取页面和原始 JSON；`noindex` 不是隐私保护。GitHub Pages 网站的可访问性不能仅凭仓库是否私密来判断，修改仓库可见性前请检查账户的 Pages 支持与站点设置。

原始抓取暂存、核对名单和预览文件均由 `.gitignore` 排除，不上传 GitHub。代码沿用仓库的 MIT License；动态文字和媒体的权利归原作者，不因代码许可证而转授。本站与 X 无关联。
