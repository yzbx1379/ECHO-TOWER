# ⟲ 回声之塔 · ECHO TOWER

> [!IMPORTANT]
> ### ▶ 打开即玩，无需安装
> ## <https://yzbx1379.github.io/ECHO-TOWER/>
> 推荐 Chrome / Edge 浏览器。也可以下载仓库后双击 `index.html` 离线游玩。

![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-%E6%B5%8F%E8%A7%88%E5%99%A8-8fe388) ![类型](https://img.shields.io/badge/%E7%B1%BB%E5%9E%8B-%E5%9B%9E%E5%90%88%E5%88%B6Roguelite-c084fc) ![关卡](https://img.shields.io/badge/%E5%85%B3%E5%8D%A1-100%E5%B1%82%C3%97%E2%89%A550%E6%AD%A5-ffd27d) ![依赖](https://img.shields.io/badge/%E4%BE%9D%E8%B5%96-%E9%9B%B6-59c9a5)

> 原创回合制爬塔 Roguelite ｜ 纯 HTML5 Canvas，零依赖、零素材
> **100 层程序生成地牢 × 每层最短通关路线 ≥50 步（数学保证）× "你的行动会被重演"核心机制**

---

## ▶ 怎么玩

**打开 <https://yzbx1379.github.io/ECHO-TOWER/>** 在线游玩，或**双击本地 `index.html`**（Chrome / Edge 浏览器）离线开始。

| 按键 | 功能 |
|---|---|
| 方向键 / WASD | 移动（回合制；**长按自动连走**） |
| 空格 | 原地等待一回合（站在已开启的出口上按=进入下一层） |
| **J / F** | **攻击**：朝面向方向挥击——命中敌人**不吃反伤**，可劈宝箱、碎回声；挥空也耗 1 回合 |
| Shift+方向 | 冲撞（解锁后）：直线冲刺撞击敌人（可击退） |
| Q / E / R | 时停 / 置换·星火弹 / 脉冲（解锁后生效） |
| B | 投掷炸弹 |
| Esc / P | 暂停 |

> 手机/触屏：左下角虚拟方向键支持长按连走，另有 ⚔攻击 / ⏳等待 / 💥炸弹 按钮。

**目标**：收集本层所有 ◆ 回响碎片 → 出口传送门开启 → 登上第 100 层击败「初生回声」。

## ⟲ 核心机制：回声

塔会记录你在每一层的**全部行动**。进入下一层时，一个幽灵"回声"将从出生点出发，
**逐步重演你上一层的每一步移动与等待**——

- 它碰到你会让你掉血；但把它**引到尖刺上/用炸弹/让敌人弹道命中**可以击碎它，掉落回尘 ✦；
- 它踩上**压力板**也算数！高层"充能栅栏门"可以靠它加速；
- HUD 有虚线预览它的未来轨迹；「回声透镜」遗物可延长预览；
- 解锁技能【置换】可与回声瞬间换位——逃生或解谜的底牌。

## ⚔ 内容一览

- **5 大生物群系**：苔石回廊(1-20) → 蒸汽锅炉(21-40) → 霜寒冰窟(41-60) → 熔火之心(61-80) → 虚空回廊(81-100)
- **10 个机制各异的 BOSS**（每 10 层）：守门双子 / 发条暴君 / 寒霜之心 / 熔核巨人 / 时之沙漏王 / 虚空之眼 / 回声合唱团 / 双面神 / 万象织网者 / 初生回声
- **12 种敌人 AI** + 尖刺/冰面/薄冰/熔岩/蒸汽喷口/箭头地砖/传送门/相位墙/压力板机关
- **3 职业** × **30 条天赋三选一** × **24 件遗物**（流派组合）× 商店
- **元进度**：回尘解锁 8 种开局护符；通关解锁无尽模式 ∞；自动存档可续爬

## 📐 "每层 ≥50 步"是如何保证的

生成器（`js/gen.js`）在生成每一层时：

1. 用 **Dijkstra 距离场**精确计算任意两点最短行动数（含冰面滑行、传送门的真实语义）；
2. 对出生点→全部碎片→出口做 **Held-Karp 精确 TSP**，得到理论最优通关步数 OPT；
3. `OPT < 目标值(52~76)` 则重新布置碎片/出口并重生成地图；
4. 软锁防护：用与玩家 `doMove` 完全一致的**推动语义**（冰面滑行 / 传送门 / 箭头推动链）做正向 + 反向可达性搜索，校验「出生点 → 所有碎片 → 出口」存在合法收集顺序；压力板只允许放在与出生点双向互通的格子上，无解层直接作废重生成。仅靠几何泛洪会把玩家放进「能进不能出」的箭头单向阀里。

自动化校验：`node test/gen.test.cjs` —— 5 种子 × 100 层 = **12,950 项断言全通过**
（碎片可达性、出口可达性、OPT≥52、实体不嵌墙、门板配对完整）。

## 🗂 工程结构

```
LICENSE                 MIT 许可全文（唯一事实源；GitHub / 合规工具识别用）
index.html              入口页面
css/style.css           霓虹暗黑美术风格
js/data.js              数据表（群系/敌人/BOSS/遗物/天赋/职业/护符）
js/gen.js               地牢生成器（Dijkstra + Held-Karp 步数保证 + 推动语义软锁防护）
js/core.js              引擎基建（输入/相机/粒子/hitstop）
js/entities.js          敌人与 BOSS AI
js/systems.js           Game 核心：构造 / 属性聚合 / 格子与实体查询（合并下列 mixin）
js/systems.move.js      玩家行动 / 移动语义 / 机关触发（mixin）
js/systems.combat.js    攻击 / 回合管线 / 技能 / 战斗与伤害结算（mixin）
js/systems.hazards.js   投射物 / 激光 / 爆炸 / BOSS 支援效果（mixin）
js/systems.echo.js      回声重演 / 拾取 / 宝箱 / 碎片（mixin）
js/systems.progress.js  楼层流程 / 成长 / 商店 / 存档（mixin）
js/render.js            Canvas 世界渲染 + 小地图 + 调试叠层 + 组号标记
js/audio.js             WebAudio 合成音效与环境音乐
js/prefetch.js          楼层预生成调度（Worker 缓存 + 同步 fallback）
js/gen.worker.js        地牢生成 Worker（由 new Worker 加载，非 <script>）
js/main.js              标题流程/输入泵/主循环/存档/调试开关
sw.js                   Service Worker（清单派生缓存 + 同源 network-first + 离线回落）
manifest.webmanifest    PWA 安装清单
icon-192.png / icon-512.png  PWA PNG 图标
og.png                  1200×630 社交预览图（不进离线缓存）
test/gen.test.cjs       生成器自动化测试（5 种子 × 100 层）
test/sim.test.cjs       端到端逻辑模拟（3 种子通关 F100 → F101）
test/combat.test.cjs    真实 HP 战斗 / 死亡 / 复活回归（20 项，不用 9999 HP）
test/echo.test.cjs      回声重演核心机制回归（36 项：录像/重演/消散/回尘/BOSS 回声/回溯）
test/dom-stub.cjs       DOM 桩冒烟（常规 / --debug / --url-debug 三种模式）
test/static.test.cjs    index.html ↔ sw.js 清单双向比对（101 项：白名单、SW 版本化、许可与存储收敛）
test/smoke.cjs          Playwright 浏览器截图冒烟（需本机执行权限）
test/i18n.test.cjs      UI 文案国际化护栏（跨行三元感知扫描）
test/docs.test.cjs      文档口径护栏（项数 / 过时口径 / 源码断言数）
test/sw-stale.cjs       SW 发布陈旧真浏览器回归 + 离线回落
test/perf.cjs           渲染性能护栏（drawMinimap 耗时上限）
test/fetch-browser.cjs  浏览器下载辅助脚本
DESIGN.md               完整设计文档
plan.md                 优化执行计划与变更记录
```

## 🧪 测试

```bash
npm test                 # 一键跑完全部 Node 测试（见下）
npm run lint             # ESLint，0 error / 0 warning 门槛，已纳入 CI
npm run format:check     # Prettier 全量格式门禁，已纳入 CI
npm run test:sw          # SW 发布陈旧真浏览器回归（4 项）
npm run test:perf        # 渲染性能护栏（3 项）
npm run test:i18n        # UI 文案国际化护栏

node test/gen.test.cjs            # 12,950 项断言：可解性 + 每层≥50步（约 2.8ms/层）
node test/sim.test.cjs            # 端到端：3 种子真实爬塔通关 F100 → F101
node test/combat.test.cjs         # 20 项：真实 6~8 HP 的减伤/闪避/复活/失败结算
node test/echo.test.cjs           # 36 项：回声重演核心机制（此前零直接断言）
node test/dom-stub.cjs            # UI 冒烟 + 调试关闭 + 色盲组号 + 无障碍/键盘护栏
node test/dom-stub.cjs --debug      # 调试模式（localStorage 通路）
node test/dom-stub.cjs --url-debug  # 调试模式（URL ?debug=1 通路）
node test/static.test.cjs         # 101 项：清单双向比对 + SW 版本化 + 许可/存储收敛 + PNG 图标
node test/i18n.test.cjs           # UI 文案国际化护栏：3 个 UI 文件 65 处中文字符串零未翻译
node test/smoke.cjs               # 真浏览器 28 项（PWA/Worker/灰度/三分辨率/触屏/小字号/SW 离线回落）
npm run test:survival          # 观测工具（非门禁）：真实 HP 下机器人死亡楼层分布
```

`npm test` 依次执行 `gen` → `sim` → `combat` → `echo` → `dom-stub` ×3 模式 → `static` → `i18n` → `docs`。`static.test.cjs` 是 PWA 的防白屏守卫：新增资源若忘了写进 `sw.js` 的 `ASSETS`，或清单里留了已删除的文件，测试会直接失败；它同时断言 SW 缓存名由清单派生、同源请求 network-first、`CACHE_ONLY` 白名单单一事实源，
以及 LICENSE / package.json / lock root / README 四处许可声明一致。浏览器侧新增探针一律独立文件
（`test:sw` / `test:perf`），不再往 `smoke.cjs` 里堆。

> 质检口径：以上为**代码检测结果**（gen 12950/12950、combat 20 项真实 HP 回归、echo 36 项回声重演、dom-stub 89/101/101、static 101/101）；另在 Chromium headless 跑 `npm run smoke:browser`，**28/28 通过、控制台零错误**——含 Worker 生成层确定性、http 换层预取命中、`file://` 双击兜底、灰度滤镜、三档分辨率、触屏虚拟按键、390 宽小字号、SW 版本化缓存与离线 reload 九类实测；并留存 `?debug=1`、`grayscale(1)`、门/板徽记专项与小字号放大截图。灰度下组号徽记局部 `min=8 / max=245 / spread=237`，三分辨率横向溢出均为 0，小字号已统一 11px + 深色衬底。**第五轮修掉一个真 bug**：`damagePlayer` 扣血后 `recalcStats()` 把 HP 夹到至少 1，致死判定在其后，导致玩家永不死亡、复活与失败结算失效，现改用扣血后的 `lethal` 判定。**第六轮**：`npm run test:survival` 给出真实 HP 生存基线（3 种子死亡楼层 `[3, 2, 2]`、均值 2.3），但 **3/3 种子死亡前都超过 5000 回合**（内层 guard 上限 8000），属于机器人卡关后持续挨打，**不构成真人难度证据，因此不调整任何平衡数值**；真实平衡性仍需人工试玩。口径仍是「代码检测 + 真浏览器实测通过」，不写作「达标」。

**第八轮（2026-11-11，CI 报错修复）**：CI 的「Node 测试」job 失败，原始日志定位到 `dom-stub.cjs:288` 找不到中文「开始攀登」按钮。根因是上一轮把 CI 的 Node 从 20 升到 22 后，Node 22 的全局 `navigator` 在 Linux runner 上是**只读属性**，`dom-stub` 的语言桩赋值被 `catch` 吞掉，`navigator.language='en-US'` 使 i18n 自动切英文；本机 Windows 的 Node 22 该属性可写且为 `zh-CN`，因此本地从未复现。修法：在桩里预置 `echoTower.lang='zh'`（i18n 优先读 localStorage，完全绕过宿主 navigator），并加一条断言锁定中文界面。已用「只读 navigator + en-US」场景**先复现、再验证**三种模式全绿。CI 的 Node.js 20 / ubuntu-latest 迁移提示属平台 notice，不是项目错误。

同轮另修一个独立问题：在线字体的 woff2 请求在网络受限时会挂起，令 `page.goto({ waitUntil: 'load' })` 超时，实测拦截后 `load` 从 >12s 降到 **39ms**。新增 `test/browser-helpers.cjs` 在测试侧对外部字体返回空 CSS（不用 abort，避免产生 `net::ERR_FAILED` 被「控制台零错误」断言抓到），**不改生产页面**，三个浏览器测试不再依赖外网可达性。

**第九轮（2026-11-13）**：按第三轮全项目复查结论做三件事。① 存档码从「只查 `v` 与 `typeof`」
升级为**字段白名单 + 范围校验 + 可选 `sum` 校验和**（FNV-1a 32 位，防粘贴截断/位翻转）：
实测空 `run`、缺必需字段、负 HP、荒谬楼层全部被拒；`v:1` 不变，旧码无 `sum` 时跳过校验和
但同样走白名单，保持向后兼容。顺带**更正上一轮判断**：`floor > 100` 是无尽模式合法值
（`endlessMul` 按 `f-100` 成长），不是越界，校验只挡荒谬值。② `DESIGN.md` 两处数值与实现
对齐：相撞与击碎同走 `shatterEcho`，基础 4~8 回尘（主动猎手翻倍）、**无金币掉落**；
BOSS 层表 F10…F100、回声透镜 6→12 步预览已核对一致。③ 修 4 处英文模式下仍弹中文的文案，
新增 `test/i18n.test.cjs` 跨行三元感知护栏（3 个 UI 文件 65 处中文字符串零未翻译，
负例注入自检确证能抓漏）。

**本轮明确未做**：全量 i18n 三元重构（57 处，改动面大收益有限）、静态层离屏 canvas 优化
（F100 约 6.64 MB RGBA，单引用由 GC 回收，未实测到压力）、存档码压缩（实测 1000 步录像
23.8 KB / 8000 步 187.9 KB，如实记录但不擅自引入压缩依赖）。真实 HP 平衡性仍待人工试玩，
本轮未调任何平衡数值。

**第七轮（2026-11-10）**：修复三类确证缺陷——① `sw.js` 同源资源全面改 network-first + 离线回落，
消除「改 JS 内容但 `ASSETS` 清单不变」时首帧执行旧脚本的混版本窗口（真浏览器探针 `npm run test:sw`
断言第 1 次 reload 即拿到新脚本、断网仍回落缓存）；② `render.js` 静态层缓存 key 加入 seed 并校验
level 对象身份，防止同一页面换一局显示上一局地图（碰撞却用新 grid）；③ `main.js` 统一 `EchoStore`
封装，隐私模式 / 配额满时开局不再中断。新增 `test/echo.test.cjs` **echo 36 项**覆盖回声重演核心机制
（此前零直接断言）。小地图性能实测 F100 仅 ~0.09ms/次（约 0.5% 帧预算），**推翻上轮「中优先级
优化」判断**，只做零风险常量提权 + `npm run test:perf` 护栏，不上离屏缓存与脏标记。补 192 与 512 像素 PNG
图标与 `og.png` 社交预览图；CI 改 `npm ci` + Node 22 + concurrency + `npm audit`，`CACHE_ONLY`
白名单改为 `sw.js` 单一事实源，新增 `test/docs.test.cjs` 锁定文档数字与源码断言数。

**已知边界**：`smoke.cjs` 是单浏览器会话的线性流程（483 行），本轮**不做纯为减行数的拆分**
（跨文件传 page/context 反而增加耦合），改为约定「新增浏览器探针一律独立文件」并加行数护栏；
本机 npm registry 为 npmmirror，`npm audit` 端点未实现（换官方源实测 0 漏洞 / 103 依赖），CI 已显式指定官方源。

## 🐞 调试模式

在地址栏加 `?debug=1`，或在控制台执行 `localStorage.setItem('echoTower.debug','1')` 后刷新，即可开启：

| 操作 | 效果 |
|---|---|
| `]` / `[` | 上 / 下跳一层（钳制在 F1–F100；重建该层、清空录像与回声、不发回尘与天赋） |
| `I` | 切换无敌（`damagePlayer` 直接早退） |
| 屏幕左下叠层 | 楼层 / seed / 坐标、`OPT` 生成器保证步数 vs 本层实际步数、录像帧数与回声状态、碎片/出口锁/HP、无敌状态 |
| 控制台 `__echoDebug` | `jump(n)` / `toggleInvuln()` / `state`，便于脚本化复现 |

调试 flag **关闭时不注册按键监听、不挂全局 API、不绘制叠层**，正式玩法路径零变化；两种开启通路与「关闭时零副作用」都由 `dom-stub.cjs` 三种模式回归覆盖。调试跳层会把运行时随机流重置为该层的规范种子，保证同一 seed + 层号得到同一布局；**但它不复现「从 F1 连续爬上来」的 rng 连续流**（那段随机消耗没有被记录）。调试叠层第 6 行明示 `rng=per-floor seed (jump != climb)`，`dom-stub.cjs` 已把该差异锁为设计行为回归——这是取舍，不是 bug。

## ♿ 色盲友好

碎片（菱形）、宝箱（横箱）、未解锁出口（圆+叉）、栅栏门（竖栏）、压力板（圆环）、箭头（三角）、传送门（圆）、相位墙（虚线框）、尖刺（锯齿）本就有形状区分。唯一曾只靠色相关联的是**栅栏门与压力板的分组**（4 种组色），现在两者叠加一致的 **1–4 组号数字徽记**，灰度下也能判断哪块板开哪扇门，组色退为辅助线索。**灰度实测**：注入 `grayscale(1)` 后真实画面有效灰阶 9~11 档、亮度 spread 197~237（随该局随机 seed 波动；自动化门槛 levels≥8 / spread≥100）；专项探针把一对门/板放到出生点旁单独渲染，徽记区域灰度后 `min=8 / max=245 / spread=237`，截图目视确认数字 `1/2/3` 清晰、无重叠遮挡。

## ⌨️ 键盘与读屏可用性

游戏主体是 Canvas，但**所有菜单都是真实 DOM**，因此键盘与读屏这两条路径是完整可用的：

| 能力 | 实现 |
|---|---|
| 焦点可见 | 全局 `:focus-visible` 描边（键盘导航时高亮，鼠标点击不出现轮廓） |
| 菜单可用键盘操作 | Tab 移动焦点、空格/回车激活按钮；输入泵在焦点落到 `button/a` 时**不再抢走**空格与回车（否则原生激活会被 `preventDefault` 取消） |
| 文本输入不被吞 | 焦点在 `input/textarea/select/contenteditable` 时输入泵完全让行——存档码框里可以正常手打 `w/a/s/d/空格` |
| 弹窗语义 | `#modal-layer` 为 `role="dialog"` + `aria-modal="true"` + `aria-label`；打开即自动聚焦首个可操作控件，关闭后焦点归还来源元素 |
| 焦点陷阱 | Tab / Shift+Tab 在对话框内循环，不会跑到背后的游戏界面 |
| Esc 语义分级 | 帮助 / 商店 / 暂停 / 存档码 → Esc 关闭；**天赋三选一与结算** → Esc 被吞掉但不关闭（避免误触跳过成长或跳过终局选择） |
| 状态播报 | 提示条与楼层横幅为 `aria-live="polite"`；生命值容器带 `aria-label="生命 5/6"` |
| 画布描述 | `canvas#game` 为 `role="img"`，`aria-label` 每层更新（楼层 / 群系 / 是否 BOSS / 本层目标） |
| 触屏按键可读 | 虚拟方向键与动作键均有中文/英文 `aria-label`，容器为 `role="group"`；小地图是 `role="button"` + `tabindex="0"`，回车/空格可唤出菜单 |

触屏布局与按键显隐现在由**同一个判定**驱动：`ui.js` 的 `coarsePointer()`（综合 `pointer: coarse` / `maxTouchPoints` / `ontouchstart`）在 `<html>` 上打 `touch-ui` 类，CSS 消费该类。旧实现脚本看 `ontouchstart`、样式看 `pointer: coarse`，在触屏笔记本上会出现「按键显示了、布局却按桌面排」的错位。

> 这组行为由 `dom-stub.cjs` 的 15 条断言锁定（对话框语义 / Esc 分级 / 输入框放行 / 按钮空格放行 / 触屏判定三方一致 / 画布与 live region 标签）。

## 🛠 开发说明

- 无任何外部运行时依赖；字体为可选在线加载，离线自动降级。
- 音频全部由 WebAudio 实时合成；图形全部由 Canvas 程序化绘制。
- 存档位于 localStorage：`echoTower.run`（当前局）/ `echoTower.meta`（元进度）/ `echoTower.debug`（可选调试开关）。
- 代码风格已用 `prettier --write` **全量统一**（23 个文件、+6491/−4016 行纯格式改动，单独提交以便 review）；`npm run lint` 与 `npm run format:check` **均为 CI 门禁**。27 条存量 ESLint warning 已全部清理（未用变量删除/补齐真实用途、`ui.js` 的 `close` 定义提前、DOM 桩声明提前、`fetch-browser.cjs` 补上失败诊断输出），当前 **0 error / 0 warning**。
- 楼层预生成：`js/gen.worker.js` 在 Worker 中跑 Dijkstra + Held-Karp，`js/prefetch.js` 负责首层异步生成与下一层预取；`nextFloor()` 保持同步语义，命中缓存即零阻塞。`file://` 双击、DOM 桩、Worker 加载失败一律走同步 fallback，双击 `index.html` 仍可玩。`sim.test.cjs` 不加载该模块，端到端模拟确定性不受影响。
- PWA 缓存：`sw.js` 的缓存名由 `ASSETS` 清单内容（FNV-1a）自动派生，清单变化即换缓存、activate 清旧缓存；导航请求 network-first，离线时回落预缓存（`smoke.cjs` 实测断网 reload 仍可打开）。不再需要人工 bump 版本号。
- 存档确定性：`mulberry32` 暴露 `getState/setState`，`snapshot()` 新增可选 `rng` 整数（存档 `v: 1` 不变），`restoreFrom()` 有则恢复。续爬后的暴击 / 闪避 / 掉落 / 商店随机流与首次连续游玩逐位一致；旧存档缺该字段时保持原行为，无需迁移。
- 平衡性：`npm run test:survival` 是可重复的难度下界观测，**不是门禁**。机器人不主动躲避 / 攻击 / 用技能 / 购物，实测数据不可外推为真人难度，因此修复「玩家不会死」后**未调整任何平衡参数**；真实 HP 下的可通关性 / 难度仍需人工试玩拍板。
- `package-lock.json` 原为陈旧文件（`"name": "geom"` 且无 devDependencies），2026-10-24 随 `npm install` 重建为 `echo-tower` 并补全 3 个 devDependencies，使 `npm ci` 可用；仅安装期依赖，不进入运行时。
- CI（`.github/workflows/ci.yml`）三个并行 job：Node 测试、ESLint + Prettier（lint + format:check）、Playwright 浏览器冒烟。

## 📄 许可与来源

- 运行时零第三方依赖；图形全部由 Canvas 程序化绘制、音效全部由 WebAudio 合成，未包含外部美术/音频素材。在线字体为可选加载，离线自动降级。
- 本项目采用 **MIT License**，许可全文见仓库根目录的 [`LICENSE`](LICENSE)；`package.json` 的 `license` 字段同步为 `MIT`。
- 单独放 `LICENSE` 是为了让 GitHub Licensee、`license:mit` 检索与依赖合规扫描等工具能机器可读地识别许可——README 内的散文式声明不会被这些工具解析。来源与说明仍集中在本节，不散落为多份文档。
- Copyright 年份取自本仓库最早提交（2026），持有人取自 Git 提交身份 `叶子不小 (yzbx1379)`；如需改用其它署名，同步修改 `LICENSE` 与 `package.json` 即可。
- `LICENSE` 是许可文本的**唯一事实源**，README 不再重复全文；`test/static.test.cjs` 校验四处一致性，防止漂移。

*—— 塔记住了你的每一步。*
