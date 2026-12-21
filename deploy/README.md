# 在 VPS 上运行 EATracker 爬虫

在仓库根目录用 root 和 Bash 操作。需要 Docker、systemd、flock 和 curl 8.3+（告警）。网站与爬虫共用 Dockerfile 的依赖层。合入 main 后，GitHub Actions 分别发布 `eatracker` 和 `eatracker-crawler` 到 GHCR，支持 `latest`、`sha-短提交号`、`sha-完整提交号` 和版本标签。PR 只构建和测试，不发布。

## 1. 检查现状，准备镜像

2026-12-14 核对过，生产机的旧任务放在 `/etc/cron.d/eatracker`，每天分别调用 6 种任务和 `seed-migrate`。只查 `crontab -l` 会漏掉它。先检查本机调度，暂时保留旧文件。

```bash
crontab -l
ls -l /etc/cron.d/
systemctl list-timers --all 'eatracker*'
docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{println $name}}{{end}}' eatracker-db
docker pull ghcr.io/xhlovexh-lang/eatracker-crawler:latest
install -d -m 700 /etc/eatracker
install -d -m 755 /usr/local/lib/eatracker
install -m 755 deploy/crawler.sh /usr/local/lib/eatracker/
install -m 644 deploy/systemd/* /etc/systemd/system/
systemctl daemon-reload
systemd-analyze verify /etc/systemd/system/eatracker-crawler*
```

私有镜像先用具备包读取权限的账号登录 GHCR。默认网络是生产机的 `eatracker-db_default`，爬虫通过这个网络访问 Postgres，仍需能向外访问 Steam。无需发布数据库端口。若需更换网络或固定版本，在 `/etc/eatracker/runtime.env` 中设置 `CRAWLER_NETWORK` 和 `CRAWLER_IMAGE`。镜像名必须包含标签，并提前 `docker pull` 同一版本。运行任务时使用本地镜像，更新版本前先拉取。

## 2. 配置环境

创建权限为 600 的 `/etc/eatracker/crawler.env`。使用 Docker env-file 语法，每行一个键值对，值不加引号。可从网站的运行环境复制对应变量，避免把密钥写进命令历史。

```dotenv
DATABASE_URL=postgresql://eatracker:CHANGE_ME@eatracker-db:5432/eatracker?sslmode=disable
NEXT_PUBLIC_SITE_URL=https://eatrackers.com
REVALIDATE_SECRET=CHANGE_ME
STEAM_WEB_API_KEY=
CRAWL_BATCH_SIZE=50
DISCOVER_PAGES_PER_RUN=5
```

- 替换数据库用户名、密码和库名，密码中的 URL 特殊字符需编码。站点地址不要带末尾斜杠。刷新页面时使用与网站一致的 `REVALIDATE_SECRET`。目前的 Steam 接口允许留空 API key。
- 批次和页数默认分别为 8、2。建议先用 50、5，观察耗时及限流后在 40–60、5–10 之间调整。每页 100 条，按 Steam 返回的总数或空页回绕。先排除已收录和未发售的候选，批量查询 GetItems 并优先处理标记为 EA 的游戏，入库仍需 appdetails 验证类型和 Genre 70。日志中的 processed 为尝试数，added 为此前未跟踪且本轮后已入库的数量。每日 refresh-reviews 同时补齐缺失标签，首次可按下文运行全库补录。
- 网站保留默认小批次。手动调用 `/api/cron/*` 需配置 `CRON_SECRET` 并发送 Bearer 密钥或 `x-cron-secret`。定时器直接运行 CLI。GitHub Actions 的手动爬虫仅供应急，不要为它开放数据库公网访问。手动 HTTP 和 Actions 不共享 VPS 文件锁。
- 如需告警，另建权限为 600 的 `/etc/eatracker/alert.env`，写入 `ALERT_WEBHOOK_URL=https://...`。接收端需支持 JSON 的 `text` 字段。任务异常退出或失败比例超过 10% 时，systemd 触发通知。没有此文件时只记日志。Webhook 地址不传入爬虫容器。

现有生产库已初始化。仅在新库初始化或需要补录种子数据时单独运行以下命令，网络、镜像按实际配置替换。旧 HTTP 入口的自动迁移和补录不会随 CLI 定时执行。

```bash
docker run --rm --env-file /etc/eatracker/crawler.env --network eatracker-db_default \
  ghcr.io/xhlovexh-lang/eatracker-crawler:latest seed-migrate
```

## 首次升级评论任务

在更换网站和爬虫镜像前备份数据库，用新爬虫镜像运行幂等的 `ensureSchema` 添加 `review_percent_positive`、`reviews_checked_at`。确保网站和爬虫都切到同一版本，再执行全量补录。以下命令适用于已设置 `runtime.env` 的生产机，先把文件里的 `CRAWLER_IMAGE` 改为新版本。脚本由 root 管理，容器凭据留在 `crawler.env`。

```bash
set -a
. /etc/eatracker/runtime.env
set +a
docker run --rm --env-file /etc/eatracker/crawler.env --network "$CRAWLER_NETWORK" \
  --entrypoint node "$CRAWLER_IMAGE" --import tsx -e \
  'require("./src/db/migrate.ts").ensureSchema().then(r => { if (!r.ok) process.exit(1) })'
# 完成网站和爬虫切换后执行，等待全量补录成功再启用新计时器
/usr/local/lib/eatracker/crawler.sh refresh-reviews --all
systemctl enable --now eatracker-crawler@refresh-reviews.timer
```

定时任务优先更新从未检查、随后是最久未检查的 500 款，每次 GetItems 请求最多 50 个 ID，无需 API key。没有有效摘要时保留旧数据和上次成功时间，计入失败。Steam 明确返回 0 条评论时也会记录检查时间。页面使用全语言好评率，正负评价数为兼容旧字段而估算。可用以下查询区分真正的零评论和缺失数据。

```sql
SELECT count(*) AS tracked, count(reviews_checked_at) AS checked,
       count(*) FILTER (WHERE total_reviews > 0) AS with_reviews,
       count(*) FILTER (WHERE total_reviews = 0 AND reviews_checked_at IS NOT NULL) AS confirmed_zero
FROM games;
```

## 首次升级周报和状态事件

在切换网站和爬虫前备份数据库。用新爬虫镜像执行上面的 `ensureSchema` 命令，或在已配置数据库连接的仓库执行 `pnpm db:migrate`。本次无需重跑评论任务。首次引入 Drizzle 迁移的 `0000_baseline` 兼容已通过 `ensureSchema` 初始化的表，`0001_status_events` 增加事件表和两项时间索引。

首次迁移按已有日期为每款未下架游戏最多补一条记录，在 EA 的游戏取最近补丁或构建时间，已离开 EA 的游戏取已知离开日期。没有日期的跳过。`crawl_state` 中的 `status_events_baseline_v1` 保证不会重复补录。历史停滞、恢复时间无法从单次快照推断，切换后才开始采集。

核对 `/this-week` 和 `/sitemaps/lists.xml`。周报使用 UTC 的 ISO 周，当周规范网址为 `/this-week`，跨周后使用固定的 `/this-week/YYYY-wNN`。少于 5 条公开变化的周报和空名单不进入 sitemap。可用以下查询核对采集结果。

```sql
SELECT kind, count(*), max(occurred_at) FROM status_events GROUP BY kind;
```

## 3. 切换与验收

先确认旧任务没有正在抓取，再把旧 cron 移出调度目录。保留原来的 `cron.env` 供回滚。用 `discover` 试跑一次，检查日志和数据库，成功后再启用定时器。

```bash
mv -n /etc/cron.d/eatracker /etc/eatracker/cron.disabled
test ! -e /etc/cron.d/eatracker && systemctl start eatracker-crawler@discover.service
journalctl -u eatracker-crawler@discover -n 50 --no-pager
```

```bash
systemctl enable --now eatracker-crawler@{discover,refresh-hot,refresh-news,refresh-store,refresh-players,refresh-reviews,rescore}.timer
systemctl list-timers --all 'eatracker-crawler@*'
journalctl -u 'eatracker-crawler@*.service' -u 'eatracker-crawler-alert@*.service' --since today
```

所有时间均为北京时间。错过的任务开机后会补跑一次。相同任务不会重叠，不同任务共享一把锁顺序运行，避免多个容器分别限速导致 Steam 请求叠加。若 Steam 返回 429，等待中的任务可能延后。

| 任务 | 计划时间 | 默认 VPS 批次上限 |
| --- | --- | ---: |
| discover | 00:05 起每 2 小时 | 50 |
| refresh-hot | 每小时 20 分 | 50 |
| refresh-news | 00:35 起每 3 小时 | 50 |
| refresh-store | 01:05 起每 6 小时 | 50 |
| refresh-players | 03:50 起每 6 小时 | 150 |
| refresh-reviews | 每天 02:45 | 500 |
| rescore | 每天 04:40 | 200 |

连续观察 7 天，按北京时间检查七个任务每天的完成次数、失败数和实际新增数。异常中断要结合日志与 `notes` 排查。

```sql
SELECT (started_at AT TIME ZONE 'Asia/Shanghai')::date AS day, job,
       count(*) AS runs, count(finished_at) AS finished, sum(ok) AS ok,
       sum(failed) AS failed, count(*) FILTER (WHERE notes LIKE '%error=%') AS errors
FROM crawl_runs WHERE started_at >= now() - interval '7 days'
GROUP BY 1, 2 ORDER BY 1 DESC, 2;

SELECT (first_seen_at AT TIME ZONE 'Asia/Shanghai')::date AS day, count(*) AS added
FROM games WHERE first_seen_at >= now() - interval '7 days'
GROUP BY 1 ORDER BY 1 DESC;
```

## 4. RSS 和邮件周报

切换前用新镜像执行上面的 `ensureSchema`，或执行 `pnpm db:migrate`。仅开启 RSS 无需配置 Resend。检查 `/feed.xml` 和 `/game/valheim/feed.xml` 的 RSS 内容以及三个订阅表单。

邮件投递使用 Resend。将以下两个服务端变量分别放到网站的 `/opt/eatracker/.env` 和周报任务的 `/etc/eatracker/newsletter.env`，两个文件均设为 600。发件地址使用在 Resend 通过验证的域名。修改后重建网站容器使运行环境生效。不要将密钥放进浏览器、镜像或仓库。

```dotenv
RESEND_API_KEY=
NEWSLETTER_FROM=
```

单独部署周报单元时执行以下命令。预览复用网站的事件数据，按 UTC 上一个完整 ISO 周分组，不发送邮件。运行镜像与数据库网络由现有的 `runtime.env` 指定。

```bash
install -m 644 deploy/systemd/eatracker-weekly.{service,timer} /etc/systemd/system/
systemctl daemon-reload
. /etc/eatracker/runtime.env
docker run --rm --network "$CRAWLER_NETWORK" --env-file /etc/eatracker/crawler.env \
  --entrypoint node "$CRAWLER_IMAGE" --import tsx crawler/weekly.ts
```

确认发件配置及订阅、退订流程后启用 `systemctl enable --now eatracker-weekly.timer`。任务每周一北京时间 09:00 运行，错过后开机补跑。周报只发给已确认地址，每类最多列出 10 条并链接当周归档。整周没有公开变化时跳过发送。未确认链接 24 小时过期，周任务会清理过期请求。

检查 `journalctl -u eatracker-weekly.service`。部分投递失败时任务以非零状态退出，在同一周内执行 `systemctl start eatracker-weekly.service` 会再次投递未成功的地址。已发送周次保存在订阅记录，重试使用同一 Resend 幂等键。详情见 [Resend 文档](https://resend.com/docs/dashboard/emails/idempotency-keys)。退订链接包含私密令牌，日志中应避免记录查询参数。回滚到不含周报的镜像前停用 `systemctl disable --now eatracker-weekly.timer`。

## 回滚

只需退回旧版镜像时，在 `runtime.env` 指定已拉取的旧标签，下次任务会读取。要恢复原有 cron，先停用全部定时器，确认没有正在执行的服务和容器，再移回备份。

```bash
systemctl disable --now eatracker-crawler@{discover,refresh-hot,refresh-news,refresh-store,refresh-players,refresh-reviews,rescore}.timer
systemctl list-units 'eatracker-crawler@*.service'
docker ps --filter name=eatracker-crawler-
# 等待上面列出的任务结束后执行
mv -n /etc/eatracker/cron.disabled /etc/cron.d/eatracker
```

### Catalog verification after deploying a standalone image

The web image builds without DATABASE_URL. Supply it to the running web
container before the first request. With no URL, local development uses the
bundled JSON catalog. A configured but empty or unavailable database fails
readiness and must be repaired before switching traffic.

Before any crawler run or manual invalidation, compare the gameCount from
/api/health/db to the length of items from /api/search-index and the totals on
/ and /stats. All must agree. Search must send Cache-Control: no-store.
The server shares a 60-second catalog snapshot between requests. Each authorized
POST to /api/revalidate clears it and expires affected ISR pages. Verify the
next search includes a newly discovered game. Sitemap totals can be lower
because only indexable game pages are included.

### 阶段三　Search Console 周报

周报容器复用爬虫镜像，通过公网读取本站搜索索引和列表站点地图。网站和爬虫镜像均需包含本次变更。任务不使用爬虫数据库、邮件或 Steam 凭据。

1. 为服务账号所在项目启用 Search Console API，在目标资源中给服务账号邮箱授予读取效果报告的权限。参见 [Google 服务账号授权](https://developers.google.com/identity/protocols/oauth2/service-account)和 [Search Analytics 查询](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)。
2. 将服务账号 JSON 压缩为一行，保留私钥中的转义换行。写入仅 root 可读的 `/etc/eatracker/gsc.env`，格式为 `GSC_SERVICE_ACCOUNT_JSON=单行JSON`，不额外包引号。默认资源为 `sc-domain:eatrackers.com`。只授权网址前缀时另加 `GSC_SITE_URL=https://eatrackers.com/`。无需把密钥放入网站环境或 GitHub。
3. 先手动运行一次。检查报告覆盖日期、页面总量和候选列表后，再启用北京时间每周一 10:30 的定时任务。

```bash
chmod 600 /etc/eatracker/gsc.env
install -d -m 700 -o 1000 -g 1000 /var/lib/eatracker/docs/gsc
install -m 644 deploy/systemd/eatracker-gsc.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl start eatracker-gsc.service
journalctl -u eatracker-gsc.service -n 20
ls -l /var/lib/eatracker/docs/gsc
systemctl enable --now eatracker-gsc.timer
```

容器以 node 用户运行，官方镜像默认 UID 为 1000。容器内的 `docs/gsc/YYYY-MM-DD.md` 映射至 VPS 的私有目录。也可在已注入相同环境变量的本地终端执行 `pnpm gsc:report`。报告文件名使用北京时间，数据窗口使用 GSC 太平洋时间。同日重跑成功后覆盖当天文件。明细含搜索词，已排除在 Git 和 Docker 上下文之外。

### 游戏页标题实验

先保留一份基线周报。确认两组标题后，在网站 `.env` 设置 `TITLE_EXPERIMENT_START=YYYY-MM-DD`，填写实际启动的太平洋日期，重新创建网站容器以清除旧 ISR 页面。抽查 `/api/search-index` 中的 experimentStart、variant 与对应详情页的 HTML title。周报以网站返回的开始日和分组为准。实验关闭时旧模板继续生效。

AppID 十位偶数分到 A，奇数分到 B。A 显示距上次 Steam 补丁或构建的天数，B 显示上次更新的月份。过滤不允许索引、已毕业、无更新日期、开发者声明需特殊措辞和标题过长的游戏。实验期间避免重写参与页面。待完整 28 天数据定稿后，周报单独查询首个 28 天窗口，展示两组总点击与总展示计算的 CTR。按报告生成时符合条件的游戏统计，人工检查分组变化、排名与样本规模后再决定是否采用胜出模板。

回滚时移除网站的实验开始日并重新创建容器。若要回滚爬虫镜像，先执行 `systemctl disable --now eatracker-gsc.timer`。

### 徽章与分享卡片验收

部署后打开一个游戏页，点击 **Embed badge**。检查三种复制代码都使用正式域名并链接回同一个游戏。允许外部 SVG 的站点可以展示徽章。平台不支持外部图片时，直接分享游戏链接。

- 检查 `/badge/valheim.svg` 的响应类型为 `image/svg+xml`，有效期为 21600 秒。一个不存在的游戏应返回 HTTP 200 和灰色 unknown 徽章。
- 在游戏、榜单、分类、活动列表、当周和周归档页面检查 HTML 中的 `og:image` 和 `twitter:image`。按返回的完整地址请求图片，确认是 1200×630 PNG。游戏页应展示最近 12 个日历月的补丁记录。
- 图片在运行时生成，使用与页面相同的数据库。分享图的 HTTP 缓存为一小时。第三方抓取器可能保留旧预览更久。

### 4.3 开发者认领和声明

使用新爬虫镜像运行上面的 `ensureSchema` 或先执行 `pnpm db:migrate`，再切换网站。迁移为原有 `reports` 表增加可空字段和两个仅用于开发者认领的唯一索引。若需要回滚网站，保留字段和认领记录即可。

网站在游戏详情页提供 **I’m the developer** 入口。开发者在 `/developer/<Steam AppID>` 提交工作邮箱、证明链接和身份说明。相同游戏和邮箱重复提交时保留第一份待审核申请。认领不自动发信，也不改变游戏状态。只有 VPS 操作员能核实、签发发布码和撤销认领。

在 VPS 的受信任终端中操作。邮件使用现有 Resend 配置，审核命令无需公开管理端口。

```bash
. /etc/eatracker/runtime.env
review_claim() {
  docker run --rm --log-driver=none --pull=never --network "$CRAWLER_NETWORK" \
    --env-file /etc/eatracker/crawler.env --env-file /etc/eatracker/newsletter.env \
    --entrypoint node "$CRAWLER_IMAGE" --import tsx crawler/claims.ts "$@"
}
review_claim list
```

| 命令参数 | 操作 |
| --- | --- |
| `show <认领ID>` | 私下查看申请内容。不要将输出粘贴到公开日志、工单或仓库。 |
| `verified <AppID>` | 查询这个游戏已核实的认领 ID。 |
| `verify <认领ID> --send` | 人工核实后批准并发邮件。同一游戏只能有一个已核实的认领。 |
| `dismiss <认领ID>` | 驳回待审核的申请。 |
| `renew <已核实的认领ID> --send` | 发新码到原核实邮箱，旧码立即失效。保留当前声明，直到开发者提交替代内容。 |
| `revoke <已核实的认领ID>` | 撤销发布资格，停用发布码，隐藏声明并刷新游戏页。 |
| `refresh <AppID>` | 撤销后如网站刷新失败，单独重试页面刷新。 |

审核时从 Steam 商店核对 AppID、开发工作室及官方站点。通过独立查到的工作室联系渠道确认申请人获授权代表游戏，核对收件邮箱。不要仅凭申请人提交的链接确认身份。审核通过后再执行带 `--send` 的命令，这会实际投递邮件。使用已有认领申请换码时核对新旧申请的邮箱和身份，用原认领 ID 执行 `renew`，再用新申请 ID 执行 `dismiss`。

发布码只适用于该游戏，七天内可用一次。网页仅显示公开声明原文和日期，申请资料和发布码不会显示。开发者提交的内容不传入评分、状态、补丁时间或 Steam 公告判定逻辑。

## 单款游戏提醒及创作者询价

首批游戏由 `src/config/alert-pilot.ts` 控制。部署前先备份数据库，按现有部署方式执行
`0004_growth` 迁移或运行新版爬虫的 `seed-migrate`。旧版网站可继续使用新增字段的默认值。
网站和爬虫需指向同一数据库，并使用上方周报的 Resend 配置。确认公开分支采集正常后，
在已安装爬虫服务的主机上安装提醒任务，并同步发布网站。

```sh
install -m 644 deploy/systemd/eatracker-alerts.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now eatracker-alerts.timer
systemctl list-timers eatracker-alerts.timer
journalctl -u eatracker-alerts.service -n 20
```

每小时检查已入库的公开版本。发现时间取决于原有爬虫的抓取周期，任务本身不请求 Steam。
确认时没有版本记录的游戏首次同步只建立基准。发送失败会保留进度供后续重试。
监控日志中的 failed 数量。暂停发送可执行 `systemctl disable --now eatracker-alerts.timer`。
切勿记录邮件 URL 中的 token。周报任务仍须独立运行。

询价保存在 PostgreSQL，暂时没有自动通知、扣款或回复。工作日查看下列第一条查询，
核对主题、价格、可交付日期及来源授权后人工回复。不要将工作邮箱导入订阅名单。
样刊的三个链接依赖生产游戏目录，发布前检查对应历史页及 2026-w51 周报。

```sql
SELECT id, created_at, email, channel, topics FROM creator_inquiries ORDER BY id DESC LIMIT 30;

SELECT date_trunc('week', created_at AT TIME ZONE 'UTC') AS week_utc,
       event, source, appid, count(*) AS actions
FROM consent_events GROUP BY 1,2,3,4 ORDER BY 1 DESC,2,3,4;
```

构建网站时设置 NEXT_PUBLIC_GA_MEASUREMENT_ID。浏览器事件包括 game_view、alert_click、
alert_submit、newsletter_submit、creator_sample_view 和 creator_inquiry。提交事件表示接口已接受请求，
重复提交也可能计入。确认及退订以 consent_events 为准，链接页不加载第三方分析脚本。
确认数按订阅动作计算，不等于跨游戏去重访客数。询价不代表成交。

## 20 款游戏试点与搜索复盘

试点以 src/config/alert-pilot.ts 的 Steam AppID 为准。首页 /#game-alerts 和游戏详情页共用这份名单。
每小时 refresh-hot 优先处理最多 4 款超过 12 小时未检查公开版本的试点游戏，
受抓取批次上限和上游可用性影响。提醒仍由独立任务按确认状态与公开版本发送。

每周搜索报告增加美国和加拿大页面表。按太平洋时间使用最近 28 天完整数据，
统计时长榜和试点游戏的展示、点击、点击率和加权平均排名。首个完整上线日为
2026-12-22（太平洋时间），首次完整四周窗口截至 2027-01-18。
与上线前 2026-11-22 至 2026-12-19 的基线比较，确认订阅另查 consent_events。
原有标题实验分组保持不变，试点页面同期调整了正文和内链，解读标题效果时应单独检查。
