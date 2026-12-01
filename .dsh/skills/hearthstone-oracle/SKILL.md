---
name: hearthstone-oracle
description: 查询炉石传说卡牌。当用户问某张卡的费用、攻击/生命、稀有度、职业、所属卡包或卡牌效果，想按名称或效果描述找卡（中英文都可以），想列出某个关键词（战吼、亡语、嘲讽、圣盾、吸血）都有哪些卡，或需要卡池统计时使用。卡牌数据是本地离线快照，不需要联网。
---

# 炉石卡牌查询

本地离线卡牌库：36,000+ 张卡（含酒馆战棋、佣兵、皮肤），英文 + 简体中文双语言。查询全部通过 `scripts/search.mjs` 完成，不要试图直接读取 `data/cards.json`（10 MB，浪费上下文）。

## 怎么查

在技能根目录执行：

```bash
node scripts/search.mjs --name "Fireball"          # 按卡名（中英文都行）
node scripts/search.mjs --q "战吼 龙" --class PALADIN --limit 5
node scripts/search.mjs --keyword TAUNT --cost-max 3
node scripts/search.mjs --q "冻结" --type SPELL --json
```

`--help` 会打印全部参数。常用参数：

| 参数 | 作用 |
|---|---|
| `--q <文本>` | 在卡名、中文名、卡牌描述、中文描述、机制里搜索（多个词取交集） |
| `--name <文本>` | 只匹配卡名 |
| `--keyword <机制>` | 按机制过滤，如 `BATTLECRY`、`DEATHRATTLE`、`TAUNT`、`DIVINE_SHIELD` |
| `--class` `--type` `--rarity` `--set` `--race` `--spell-school` | 过滤器，大小写不敏感 |
| `--cost` `--cost-min` `--cost-max` `--attack` `--health` | 数值过滤 |
| `--limit <n>` | 返回条数，默认 10，上限 40 |
| `--all` | 包含不可收集卡、战棋/佣兵/皮肤 |
| `--prints` | 同名卡的每个印刷版本都列出（默认只留一张） |
| `--lang en\|zh\|both` | 输出卡名语言，默认中英并列 |
| `--json` | 输出结构化 JSON（要给程序处理或需要完整字段时用） |
| `--stats` | 输出数据集统计（卡包/类型/职业/机制分布） |

## 结果怎么读

文本模式每张卡两行：第一行 `卡名 — 费用 · 稀有度 类型 · 职业 · 卡包代码(卡包名) · 攻击/生命`，第二行是去标签的效果描述。方括号里是机制标签。

默认规则：
- 只返回可收集的构筑卡；战棋/佣兵/皮肤要加 `--all`。
- 同名多版本（经典/核心/狂野）只显示最新印刷；要对比旧版数值用 `--prints`。

## 数据维护

- 数据快照日期见每次输出的 `snapshot YYYY-MM-DD`，或 `--stats`。
- 需要更新时运行 `node scripts/update-data.mjs`（联网下载 enUS + zhCN 并重建 `data/`，约 10 MB）。
- 数据源：HearthstoneJSON（hearthstonejson.com，HearthSim 社区项目，游戏文件自动提取）。

## 边界

- 只有卡牌静态数据：没有实时对局、天梯胜率、卡组推荐、价格。
- 卡牌文本里的 `$` 表示法术伤害加成位，`[x]` 是游戏内占位标记，输出时已去掉标签。
- 找不到卡时先确认名称拼写，再用 `--q` 搜描述片段；中文搜不到就换英文名或反过来试。
