# EA Tracker · Steam 抢先体验专题

资料核查与数据快照日期为 2026 年 12 月 14 日。中文和英文各 10 篇，可直接编辑。阅读版含目录、来源链接和样本附录。

## 编辑安排

| 序号 | 中文稿 | English | 编辑重点 |
|---|---|---|---|
| 01 | [如何查看游戏在结束抢先体验后是否仍在更新](zh/01-after-early-access.md) | [How to Check Whether a Steam Game Still Gets Updates After Early Access](en/01-after-early-access.md) | 跟一款游戏查到具体补丁 |
| 02 | [为什么有些 Steam 抢先体验游戏要花数年才能发布 1.0？](zh/02-years-to-1-0.md) | [Why Some Steam Early Access Games Take Years to Reach 1.0](en/02-years-to-1-0.md) | 解释开发周期、技术依赖和范围变化 |
| 03 | [用这些追踪器找到即将发布 1.0 的优质 Steam 抢先体验游戏](zh/03-coming-to-1-0.md) | [How to Find the Best Steam Early Access Games Approaching 1.0](en/03-coming-to-1-0.md) | 发稿前复查发售日与清档规则 |
| 04 | [哪个 Steam 抢先体验追踪器能最清晰地显示 1.0 后的更新？](zh/04-post-launch-trackers.md) | [Which Steam Early Access Tracker Shows Post-1.0 Updates Most Clearly?](en/04-post-launch-trackers.md) | 对照不同追踪器的转正字段 |
| 05 | [抢先体验游戏在正式发售后通常会变好吗？数据能告诉我们什么？](zh/05-do-games-improve.md) | [Do Early Access Games Usually Get Better After Launch? What the Data Shows](en/05-do-games-improve.md) | 原创小样本分析，保留口径和附件 |
| 06 | [Steam 上抢先体验最久的游戏，和它们漫长的开发故事](zh/06-longest-early-access.md) | [Steam’s Longest-Running Early Access Games and the Stories Behind Them](en/06-longest-early-access.md) | 榜单注明样本范围和日期 |
| 07 | [购买前，怎样判断一款 Steam 抢先体验游戏是否已经停止开发？](zh/07-before-you-buy.md) | [How to Tell If a Steam Early Access Game Has Been Abandoned Before You Buy](en/07-before-you-buy.md) | 更新已有购买指南，保留原网址 |
| 08 | [EA Tracker 与手动查 Steam，哪种方法更适合检查抢先体验游戏的开发活跃度？](zh/08-tracker-vs-manual.md) | [EA Tracker vs. Manual Steam Research for Checking Early Access Activity](en/08-tracker-vs-manual.md) | 两种查证方式的实操演示 |
| 09 | [如何比较抢先体验追踪器，判断停更风险和补丁历史？](zh/09-compare-trackers.md) | [Comparing Early Access Trackers for Abandonment Risk and Patch History](en/09-compare-trackers.md) | 解释不同追踪器的日期冲突 |
| 10 | [如何评估抢先体验游戏的补丁历史和开发者沟通？](zh/10-patches-and-communication.md) | [How to Evaluate Early Access Patch History and Developer Communication](en/10-patches-and-communication.md) | 按故障复测记录评估沟通质量 |

## 发稿前检查

- 第 7 篇与[已有指南](https://eatrackers.com/guides/how-to-tell-if-early-access-game-is-abandoned)服务同一类搜索。建议更新旧页面，保留现有网址和有用的补充问答。
- 第 3 篇引用的是开发者发布的计划。Hack Protocol 的 10 月 16 日公告位于 Steam 汇总页，可在浏览器中查找 Hack Protocol。若发布日期已过，重新核实并更新案例。
- 第 4、5 篇的 CSV 链接指向本包内文件。发到网站前，上传同一份 CSV 并改用实际下载路径。第 6 篇按快照日期比较，实时榜单会变化。
- 截图右侧数字没有标明统计口径，未当作流量、搜索量或篇幅要求使用。
- 术语统一采用 Early Access、EA Tracker 和 Steam。开发者声明均为概述并附原文链接，未把未证实的停更断言写成事实。

## 数据说明

[逐款 CSV](ea-tracker-2026-12-14.csv) 的前四列为本站转正页快照中的游戏名、记录的离开日期、截至快照日相隔天数、从离开当日开始的累计补丁候选数。最后三列来自本站保存的 Steam 新闻，按 UTC 日历日计数。空值表示首月观察期不足，0 表示满足观察期但没有匹配记录。

- tagged_d1_7 与 tagged_d1_30 分别统计离开次日至第 7 天、第 30 天的明确补丁标签记录。
- tagged_or_title_d1_30 额外纳入标题符合补丁、热修、更新、版本号、变更日志或构建等特征的候选记录。标题识别可能误收预告。
- 只分析有至少 30 天观察期的 12 款游戏。对每一列，统计大于 0 的行数再除以 12，得到第 5 篇中的比例。三个区间有重叠，不能相加。无需把不同日期的实时页面当作同一组数据。
- 年月日和补丁数由站内记录提供。分析受历史数据完整程度和正式版识别准确度影响。研究论文中的评价数字属于另一份独立样本。
