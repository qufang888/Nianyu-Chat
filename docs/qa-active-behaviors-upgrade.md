# QA 报告 · 多行为主动调度升级（v3.0.31）

> 验证人：team-lead（默认模式，专家选择已取消）
> 日期：2026-12-21
> 仓库：`H:/NY/Nianyu-Chat`

## 一、总览

| 项 | 结果 |
|---|---|
| 新增行为级闸门 `verify:active-behaviors` | **55 通过 / 0 失败** |
| BREAK 自证（activityScale 倍率、场景阈值 两处变异） | 均变红（exit 1，精确断言失败），基线 exit 0 |
| 既有主动消息回归 `verify:proactive-skip` / `verify:proactive-wait` | 42/0、69/0 |
| 全量 verify 脚本 | **51 个脚本，0 失败** |
| i18n `verify:i18n` / `verify:i18n-coverage` / `verify:diary-i18n-10` | 22/0、2/0、55/0 |
| 冻结区三闸门（diary-ui-3022/3023、portable-compat） | 46/0、47/0、43/0（经 allow3031 显式白名单升级） |
| typecheck / build | 通过（build 4.63s） |
| **最终判定** | **PASS / 可交付** |

## 二、NHPP 引擎复用验证
- `nhppCore.ts` 提炼 `poissonSample/gauss/thinningSample/curveAt`，`proactive.ts` 的 `sampleCandidate` 改为调用 `thinningSample`，参数与默认 RNG 完全一致（调用序列不变）。
- 同种子采样逐位一致（确定性）、λ=0 泊松为 0、200 次采样均非负整数、时段曲线白天/夜间/高峰正确、本地日期口径正确。
- 既有主动消息两闸门 42/0、69/0，**聊天/日记 NHPP 行为零回归**。

## 三、三行为独立调度验证
- 三类行为 `cooldownMs / dailyLimit / peakHours` 各不相同（绝不共享一个概率）。
- 执行一个行为只写自己的每日计数，不污染其它行为 store。
- 全局协调对任意最近行为按优先级抑制（proactive_message=4 纳入），factor 用记录里的 `priority` 字段，覆盖 `proactive_message`。

## 四、场景变化检测（需求三/四）
- 地点/时段词提取正确；卧室→海边+夕阳判为真变化；仅表情/一句话不判为变化（区分真场景变化与普通对话）。
- 视觉价值评分、场景指纹（相似场景稳定、不同场景不同）正确。
- 门控顺序：场景信息不足→insufficient、场景未变→deny、视觉价值不足→deny、去重/冷却/全局→对应判定、AI 价值判定→最终生成。

## 五、判定五态与硬门禁（需求七/八）
- allow / deny /（无机会）deny /（开关关）deny / insufficient / cooldown / 每日上限 deny / 去重 deny / 全局协调 defer / 随机事件对话中 defer / force 绕过——全部断言通过。
- AI 输出严格校验：缺失、空对象、非法枚举一律 insufficient（不执行危险行为）；理由截断 ≤120 字。

## 六、角色级配置与生命周期（需求六/九/十）
- 角色级开关/主动程度覆盖正确，未配置角色继承全局；主动程度倍率 0.3~1.8 边界正确，程度越高强度越大。
- 过期候选（>24h）pruning 不补发；hydrate 幂等、坏数据退化为空 store、逐字段合并保留已有字段。
- 判定日志含行为/时间/机会/强度/AI参与/结果/原因/冷却/全局/执行，且只存摘要不存正文。

## 七、稳健性与边界
- 空文本指纹为空、忽略空格标点；NaN/空 settings 脏输入不抛异常；clamp 处理 NaN。

## 八、协调与白名单
- 随机事件弹窗状态在 ChatWindow 内，监听器必须落在该文件 → 触发三个冻结区闸门。按项目 `allow3026→3027→3029` 惯例新建 `allow3031.mjs`（旧白名单并集 + 6 行精确增量），三闸门改用 `only3031Diff`，旧断言文案保留并追加 v3.0.31 说明。三闸门转绿（46/0、47/0、43/0）。
- 冻结文件 diff 仅 6 行白名单内增量，其它任意改动仍判红（白名单最小化）。

## 九、遗留与限制
1. **性能**：README 无相关基准；内存调度规模为单用户个人角色与会话，无性能瓶颈预期。
2. **朋友圈/随机事件内容判定走默认模型**：独立生活分享与随机事件合理性判定用默认模型（与既有 `judgeAndPostMoments`/`handleRandomEvent` 同口径），计入现有 QPS 队列（标注用途），不新增模型 API 调用。
3. **随机事件广播**：主进程只广播 `behavior:autoRandomEvent` 信号，事件内容仍由渲染端复用既有 `handleRandomEvent` 生成，弹窗/选择逻辑零改动。
4. **主动程度是唯一暴露给用户的调节**：NHPP 数学参数保留在 `DEFAULT_TUNINGS` 常量（已登记硬编码清单），不暴露给普通用户；角色级配置通过 `activeBehaviorRoles` 结构预留，UI 暂只暴露全局开关+滑块。
5. **版本号**：`package.json` 保持 3.0.29 未 bump，版本记录追加在 v3.0.30 活跃段，最终版本号由发版时裁定。
