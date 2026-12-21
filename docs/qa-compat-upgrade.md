# QA 报告 · 全链路模型/供应商兼容性升级（v3.0.30）

> 日期 2026-12-21 · 默认模式 · 基线 commit `3800ffb`
> 立场：先冻结现有 40+ API 兼容基线，再增量扩展；旧接口零回归。

## 一、总览
| 项 | 结果 |
|---|---|
| 全量 verify 脚本 | **56 个，0 失败** |
| typecheck / build | 通过（build ~4s） |
| 红线文件（光标链路/fuzzySearch/App/MiniChat/ChatWindow） | diff = 0 |
| BREAK 自证 | 5 个新闸门全部可被变异变红（能力探针/参数兼容/角色配置/模型路由/占位提示） |
| 既有兼容性基线 | probe-connection 28/0、error-diagnosis 66/0、model-config 合规、active-behaviors 55/0、diary-search 174/0 |
| **判定** | **PASS / 可交付** |

## 二、新增闸门（真转译执行纯函数，非字符串检查）
| 脚本 | 断言 | BREAK 变异 → 结果 |
|---|---|---|
| verify-capability-probe | 45/0 | 综合态 unsupported→supported 变红 |
| verify-param-compat | 26/0 | — |
| verify-active-role-config | 29/0 | U1 映射改回裸模板 → 4 断言变红 |
| verify-behavior-model-router | 17/0 | 降级链移除全局默认 → 变红 |
| verify-model-field-hints | 24/0 | 切换供应商预填默认值 → 3 断言变红（历史 Bug） |

## 三、用户 15 项测试覆盖
1. 协议请求构建：paramCompat 三协议参数映射 + 过滤断言；基线 probe/error 脚本正常。
2. 响应/流式/异常解析：既有 probe-connection 28/0 + error-diagnosis 66/0 未回归。
3. 探针结果：capability-probe 45/0（四态/三层/来源优先级/失败分类）。
4. 同模型不同供应商：capability-probe 缓存键含 provider/baseUrl/协议/Key 指纹，身份变化即失效。
5. 未知/自定义：失败分类 8 类、名字 hint 不冒充支持、未知 provider 默认 OpenAI 兼容。
6. 失败场景：auth/quota/network/timeout/interface-not-open/param-incompatible 全测，错误不判为不支持。
7. 切换缓存刷新：cacheKey/mergeSnapshot/TTL/identityChanged 全测。
8. 工具/多模态/生图链路：既有 diary-search + active-behaviors 闸门未回归。
9. 旧兼容回归：56 verify 全绿 + 22 条基线处理逐条冻结于 api-compat-baseline.md。
10. 角色级配置：active-role-config 29/0（U1 修复、继承/覆盖/恢复继承、角色隔离）。
11. 模型路由：behavior-model-router 17/0（三行为独立模型、降级链、安全跳过）。
12. 占位提示历史 Bug：model-field-hints 24/0（未填为空、切换不污染、已保存不覆盖、保存/重载一致）。
13. 生命周期：角色删除/复制/导入导出联动（abOnRoleDeleted/abOnRoleCopied/abPruneOrphanRoleConfig）。
14. QPS/成本：所有主动行为与探针继续走 enqueueAndWait；model-config 合规闸门确认无绕过 effectiveModel。
15. 无新依赖、无模型 API 新增；全本地。

## 四、已知限制
1. **能力探针**：Anthropic/Gemini 仍走早退（只探连通性+上下文），能力标 not-testable——这是**既有稳定行为**，本版以四态元信息如实标注，未改探测请求路径以免破坏 28 条基线。对其进行原生格式尽力探测需真实 API 验证，留待有 Key 环境。
2. **需真实 API 验证**：各国内服务商真实端点鉴权、聚合平台协议差异、音视频/文件/生图能力真实返回——本次仅做协议符合性模拟测试，不宣称已真实调用。
3. **角色级模型能力门槛**：仅对明确 `supportsImages===false` 的场景生图判定阻止；unknown 允许知情尝试（保留既有行为，不误伤旧配置）。
4. **版本号**：package.json 保持 3.0.29，变更追加在 v3.0.30 活跃段，最终版本号由发版裁定。
