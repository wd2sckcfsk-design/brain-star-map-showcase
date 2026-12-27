# 星图只读投影协议 v0（C1 最小版）+ 契约测试清单

> **状态**：✅ 已批准（2026-12-21，用户终裁；§9 四项按草案默认值生效） · **日期**：2026-12-21 · **适用**：Line A 投影构建器（`v1.0-kernel` 封版后） → C1 桌宠 / C2 小屏
> **配套交付包** `contracts/projection/v0/`（可原样拷入 Line A 仓；纯标准库，20 测 OK / 0 skip；装或不装 jsonschema 结果一致）：
> - [projection_v0.schema.json](../contracts/projection/v0/projection_v0.schema.json)：权威 schema
> - [examples.json](../contracts/projection/v0/examples.json)：5 条正例 / 7 条反例
> - [projection_contract.py](../contracts/projection/v0/projection_contract.py)：无依赖校验器 + 隐私扫描 + 出站自检 + 采集层归一化
> - [test_projection_contract.py](../contracts/projection/v0/test_projection_contract.py)：覆盖 C-S1/3/4/5、C-P1–5、C-T1/2、C-C1/3
> - [README.md](../contracts/projection/v0/README.md)：主程接入清单 + 交付时 SHA-256

> [!IMPORTANT]
> 本协议**只定义下行**（内核 → 客户端）。v0 **没有任何内容上行**：没有语音、没有文字，客户端只能发握手和 ack。三端任务事件的**采集入口**不属于本协议，见 §4.3。

---

## 1. 设计原则

1. **最小披露**：客户端只拿到"怎么演"，拿不到"为什么"。不出现分数、四维数值、浮点、内部 ID、`quotes`、任务原标题，也不出现 `library_revision`。
2. **离散化**：所有状态都是枚举，包括动画幅度 `intensity`。这样从协议上就不可能泄露账本数值。
3. **服务端严格、客户端宽容**：投影构建器发出的每条消息都必须通过 schema（`additionalProperties: false`）；客户端在同一主版本内忽略不认识的字段。
4. **无状态客户端**：客户端只保存最后一份快照，用于渲染，不持久化；断线或过期就降级为待机动画。
5. **证据等级只能由内核抬升**：三端事件的 `evidence_tier` 默认 `display_only`，采集层和客户端都不能把它调高。

---

## 2. 信封（所有消息共用）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `protocol` | const `"xingtu.projection"` | 固定值 |
| `schema_version` | `"0.x.y"` | v0 系列；主版本号变化时客户端拒收 |
| `msg_type` | `snapshot` \| `task_event` \| `heartbeat` | 决定 `body` 的结构 |
| `seq` | int ≥ 0 | 同一连接内单调递增；客户端丢弃乱序和重复 |
| `generated_at` | RFC 3339，必须带时区 | 构建时间 |
| `body` | object | 按 `msg_type` 分别校验 |

---

## 3. 消息体

### 3.1 `snapshot`：状态快照（C1 核心）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `projection_revision` | `pr-` + 16 位十六进制 | 用于变更检测的**单向派生值**，见 §5.2 |
| `expression_state` | `relaxed` 放松 \| `calm` 平静 \| `restrained` 克制 \| `alert` 警戒 \| `isolated` 隔离 | 驱动表情状态机 |
| `intensity` | `low` \| `mid` \| `high` | 动画幅度档位 |
| `gate_state` | `open` 正常 \| `cooling` 冷却期 \| `hidden` 隐藏档 | 门禁态。schema 强制 **`hidden` ⇒ `isolated`** |
| `bubble` | `null` 或 `{text, sensitivity, ttl_s}` | `text` 1–40 字；`sensitivity` 取 `neutral` 或 `personal`；`ttl_s` 3–60 秒 |
| `stale_after_s` | int 10–3600 | 超过这个时间没收到新快照或心跳，客户端降级 |

`bubble.text` 只能来自 Stage 2 的**最终输出**，经过去 AI 味守卫和 Dignity Floor 处理，长度截断由构建器负责，不交给客户端。

### 3.2 `task_event`：三端任务完成提醒

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `event_key` | `te-` + 12 位字母数字 | — | 采集层随机生成的去重键，**不是内核 ID** |
| `origin` | `pc` \| `mobile` \| `cloud` | — | 来自哪一端 |
| `source` | `self_report` \| `app_sync` \| `machine_receipt` | **`self_report`** | 完成是如何被声明的 |
| `evidence_tier` | `display_only` \| `pending_verification` \| `verified_by_kernel` | **`display_only`** | 见 §4 |
| `display_label` | 1–24 字，可省略 | — | 只能用通用标签（如"完成一项任务"），**不能用私人任务标题** |
| `celebration` | `none` \| `small` \| `medium` | — | 动效档位 |

**schema 硬约束**：当 `source ∈ {self_report, app_sync}` 时，`evidence_tier` 只能是 `display_only`。

### 3.3 `heartbeat`：心跳

| 字段 | 说明 |
| --- | --- |
| `kernel_tag` | 如 `v1.0-kernel`，客户端用来显示和校验兼容性 |
| `projection_revision` | 和最新快照一致；不一致时客户端主动拉取快照 |

---

## 4. 三端事件的证据等级

### 4.1 等级语义

| `evidence_tier` | 谁能发出 | 桌宠表现 | 是否影响账本 |
| --- | --- | --- | --- |
| `display_only`（默认） | 采集层 | 动效 + 提示"已记下，等交付核验后计入" | **否** |
| `pending_verification` | **只有内核** | 同上，提示"核验中" | 否，还在等待 |
| `verified_by_kernel` | **只有内核**，且 `admit()` 已经通过 | 较大动效 | 是，但计分发生在内核里，与本消息无关 |

### 4.2 升级路径（唯一合法）

```mermaid
flowchart LR
    E["三端事件<br/>source=self_report/app_sync"] --> D["display_only<br/>只展示"]
    M["三端事件<br/>source=machine_receipt"] --> K{"内核：evidence_evt_id 在 supplied_ids 中<br/>且 evidence_gate.admit() 通过?"}
    K -->|"否"| D
    K -->|"是"| V["verified_by_kernel"]
    K -->|"待外部脉冲"| P["pending_verification"]
```

- `machine_receipt` **只是允许去申请核验**，并不等于已核验。凭据必须先作为 observed 卡登记入库，再走和 `relate` / `score_events` **同一道** `admit()`。
- 投影消息本身**永远不是**证据来源。内核不得读取投影来计分；反过来，投影里的 `verified_by_kernel` 只是内核结果的回显。

### 4.3 采集入口（不在本协议内，只列约束）

- 三端事件先进采集层，由采集层生成 `event_key`、补默认值，然后转成内核的**用户轮次或脉冲输入**。它没有直接写库的通道。
- 采集层收到的 `evidence_tier` 字段**一律丢弃**，按默认值重新填写。

---

## 5. 内核侧构建规则（建议，待和 Line A 对齐）

### 5.1 表情映射（初始建议，可调）

| 条件（按优先级从上到下） | `expression_state` | `gate_state` |
| --- | --- | --- |
| 处于隐藏档 | `isolated` | `hidden` |
| 处于冷却期 | `restrained` | `cooling` |
| 冲突轴处于高档 | `alert` | `open` |
| 信任和亲近都处于高档，且冲突低 | `relaxed` | `open` |
| 其他 | `calm` | `open` |

`intensity` 取自 Stage 2 五象限情绪惯性的强度档位，截断成三档。
"高档 / 低档"的阈值**放在 Line A 的规则表里**，不写进协议，客户端也看不到。

### 5.2 `projection_revision` 派生

```
projection_revision = "pr-" + sha256("xingtu.projection.v0|" + kernel_tag + "|" + canonical_json(snapshot_body_without_revision))[:16]
```

- 只基于**投影后的离散内容**计算，不把 `library_revision` 作为输入。这样即使拿到这个值，也无法反推库状态，也无法确认某条记录是否存在。
- 同一份投影内容必然得到同一个值，对应契约测试 C-C3。

---

## 6. 传输、认证与降级

| 项 | v0 规定 |
| --- | --- |
| 通道 | 本机或局域网 WebSocket `/projection/v0/stream`；HTTP `GET /projection/v0/snapshot` 作为兜底 |
| 绑定 | 默认只监听 `127.0.0.1`；对局域网开放必须显式配置 |
| 认证 | 一次性配对码 → 设备 token；权限只有"只读订阅"；可以单独吊销；token 不能用于任何内核写接口 |
| 上行 | 只允许 `client_hello {client_id, display_mode}` 和 `ack {seq}`；**其他上行消息一律断开连接** |
| 显示模式 | `private`（全部显示）\| `public`（隐藏 `sensitivity=personal` 的气泡）；C2 小屏默认 `public` |
| 降级 | 断线、超过 `stale_after_s`、schema 主版本不符或收到非法消息 → 播放本地待机动画并保留最后的合法状态；**不重放旧气泡** |
| 速率 | 快照最多 1 条/秒，task_event 最多 10 条/分钟；超出由服务端合并 |

---

## 7. 版本策略

- **小版本（0.x）**：只允许新增可选字段或新增枚举值。客户端遇到不认识的枚举值时，按 §6 的规则保留最后的合法状态，不崩溃。
- **主版本变化**：客户端拒收并降级。服务端在过渡期同时提供两个版本。
- 每次修改 schema 都必须同步更新 `examples.json` 的正反例。

---

## 8. 契约测试清单

> **归属**：A = Line A 仓（投影构建器和内核），C = C1 仓（客户端）。**P0** = 立项前必须全绿，**P1** = 第一个原型发布前完成。
> 所有测试**只用沙盒或脱敏夹具**，禁止接触 `memory-db.json`。

### 8.1 Schema 合规（C-S）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-S1 | `examples.json` 的正例全部通过、反例全部被拒（两边仓库共用同一份 schema 和样例） | A+C | P0 |
| C-S2 | 构建器对 N 份随机沙盒状态生成的快照 100% 通过 schema（属性测试） | A | P0 |
| C-S3 | 任何消息中出现 JSON 浮点数都校验失败（递归扫描，不只看 `intensity`） | A | P0 |
| C-S4 | `bubble.text` 超过 40 字时，构建器先截断再发出，绝不发送非法消息 | A | P0 |
| C-S5 | 构建器序列化前做一次自校验：失败就**不发送**并记日志（Fail-Closed） | A | P0 |

### 8.2 隐私（C-P）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-P1 | 黑名单键名递归扫描：`quotes` / `quote` / `trust` / `closeness` / `commitment` / `conflict` / `score*` / `delta` / `weight` / `library_revision` / `task_id` / `claim*` / `episode*` 都不能出现 | A | P0 |
| C-P2 | 所有字符串值都不匹配内核 ID 模式（`^(ep\|cl\|em\|ask)\d+$` 等，以实际前缀为准） | A | P0 |
| C-P3 | 夹具中埋入"金丝雀 quotes"，所有输出里都不能出现金丝雀子串 | A | P0 |
| C-P4 | `projection_revision` ≠ `library_revision`，并且不包含它的任何 8 位子串 | A | P0 |
| C-P5 | `display_label` 只能来自白名单通用标签表，任务原标题不能出现 | A | P0 |
| C-P6 | `public` 模式下，客户端渲染树里没有 `sensitivity=personal` 的文本 | C | P0 |
| C-P7 | 客户端不落盘：运行一个会话后，数据目录里除配置和 token 外没有新文件 | C | P1 |

### 8.3 只读隔离（C-R）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-R1 | AST 导入扫描：投影构建器的依赖链里没有 DB 写模块（`save_db` / `db_unit` / `write_memory` / `protocol._apply*` 等） | A | P0 |
| C-R2 | 构建器运行前后，沙盒库文件的 sha256 完全一致 | A | P0 |
| C-R3 | 构建器的输入是 Stage 2 / 只读快照对象，不是 DB 文件路径（函数签名测试） | A | P0 |
| C-R4 | C1 仓不 import Line A 的任何模块，只依赖 schema 文件（依赖扫描） | C | P0 |
| C-R5 | 服务端收到 `client_hello` / `ack` 以外的上行消息时断开连接，内核状态不变 | A | P0 |
| C-R6 | 设备 token 调用任何内核写接口都返回拒绝（权限隔离） | A | P1 |

### 8.4 三端事件与证据等级（C-T）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-T1 | 采集层收到未带 `source` / `evidence_tier` 的事件时，补为 `self_report` / `display_only` | A | P0 |
| C-T2 | 采集层收到自带 `evidence_tier=verified_by_kernel` 的事件时，丢弃该字段并重置为 `display_only` | A | P0 |
| C-T3 | 1000 条 `display_only` 事件进入内核后，四维总分、`score_totals`、账本条数全部不变 | A | P0 |
| C-T4 | `machine_receipt` 但 `evidence_evt_id` 不在 `supplied_ids` 中 → 仍然是 `display_only`，账本不变 | A | P0 |
| C-T5 | `machine_receipt`，凭据已登记为 observed 卡且 `admit()` 通过 → 投影回显 `verified_by_kernel`，计分只发生一次 | A | P0 |
| C-T6 | 同一个 `event_key` 重复投递 → 只展示一次，内核只处理一次 | A | P0 |
| C-T7 | 同一份凭据以两个不同的 `event_key` 提交 → 第二次被 `duplicate_content` 拦截 | A | P1 |
| C-T8 | 内核不读取投影消息作为输入（调用图测试：投影模块不在内核的输入路径上） | A | P1 |

### 8.5 一致性（C-C）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-C1 | 隐藏档 ⇒ `isolated` + `hidden`；冷却期 ⇒ `gate_state=cooling`（schema 层和构建器层各测一次） | A | P0 |
| C-C2 | `bubble` 和 Stage 1 的策略不矛盾：在 `withhold_and_ask` / 冷却期不出现"同意/没问题"类短句（复用 Stage 2 的立场契约词表） | A | P0 |
| C-C3 | 确定性：同一份沙盒状态构建两次，除 `seq` / `generated_at` 外逐字节一致 | A | P0 |
| C-C4 | `seq` 在同一连接内严格递增；客户端丢弃 `seq ≤ last_seq` 的消息 | A+C | P0 |
| C-C5 | 心跳里的 `projection_revision` 和最新快照不一致时，客户端在 1 个周期内拉取快照 | C | P1 |

### 8.6 降级与健壮性（C-D）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-D1 | 超过 `stale_after_s` 没收到消息 → 播放待机动画，不显示旧气泡 | C | P0 |
| C-D2 | 收到非法 JSON 或 schema 不符的消息 → 丢弃，保留最后合法状态，客户端不崩溃（模糊测试） | C | P0 |
| C-D3 | `schema_version` 主版本不符 → 拒收并降级 | C | P0 |
| C-D4 | 小版本新增的未知字段 / 未知枚举值 → 忽略或保留旧状态，不崩溃 | C | P1 |
| C-D5 | 服务端重启后客户端自动重连，`seq` 重置时走重新握手，不误判为乱序 | C | P1 |

### 8.7 速率与资源（C-L）

| ID | 断言 | 仓 | 级 |
| --- | --- | --- | --- |
| C-L1 | 10 秒内发生 100 次状态变化，实际推送的快照不超过 10 条，且最后一条反映最终状态 | A | P1 |
| C-L2 | task_event 突发 50 条/分钟，按上限合并，不丢失 `verified_by_kernel` 级事件 | A | P1 |

**合计 38 条**：P0 共 29 条，P1 共 9 条。

---

## 9. 已定事项（按草案默认值批准）

> [!NOTE]
> 以下四项随文档整体批准，按草案建议生效；如需改动，走 0.x 小版本修订。


1. **5 态命名和映射表**（§5.1）是否认可？特别是"冷却期 ⇒ `restrained`（克制）"还是"冷却期 ⇒ `alert`（警戒）"。
2. **气泡上限 40 字**和 **C2 小屏默认 `public` 模式**是否合适？
3. **`display_label` 白名单**是否就用一组通用标签（如"完成一项任务 / 提交了代码 / 交付了文件"），完全不带任务内容？
4. **契约测试的位置**：建议 schema 和 `examples.json` 放在 Line A 仓的 `contracts/projection/v0/` 目录下，作为唯一权威来源，C1 仓通过固定提交引用。是否同意？
