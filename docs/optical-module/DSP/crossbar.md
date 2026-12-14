---
title: DSP Crossbar 与 Lane Mapping 配置
permalink: /optical-module/DSP/crossbar.html
---

Crossbar（交叉开关矩阵）用于配置 DSP 内部的数据转发关系。本文记录如何根据 PCB 物理走线、产品逻辑通道定义和 DSP API 推导映射，并通过误码仪验证。通用推导以 4:4 Retimer 为教学示例，另附实际 8 Lane 原理图连接案例。

## 核心概念

Crossbar 改变的是 DSP 内部的数据路径，而不是 PCB 走线。硬件设计为了减少高速差分线交叉、过孔以及改善信号完整性，可能交换物理 Lane 的连接顺序，固件需要按照产品定义进行补偿。

![正常映射与交叉映射](./assets/crossbar-principle.svg)

图 1：不同颜色代表不同输入 Lane；Crossbar 在 DSP 内部改变数据转发目标。

![Egress 与 Ingress 信号流向](./assets/crossbar-directions.svg)

图 2：两条方向独立的高速数据链路。

HRx、HTx 分别是 Host-side Receiver、Transmitter；LRx、LTx 分别是 Line-side Receiver、Transmitter。DSP 的四组接口本身都是电信号接口，光电转换由外部光电器件完成。

Egress 和 Ingress 的物理布线可能不同，必须分别计算映射，不能默认两者相同或互为逆映射。

## 如何根据原理图确定映射

### 确认物理连接与逻辑目标

假设产品要求金手指 TX1 对应 Fiber 1，以此类推。根据金手指、DSP 引脚定义、Driver、PIC 和光纤装配图得到以下连接。

![金手指、DSP 与光纤的完整 Lane Mapping](./assets/crossbar-routing.svg)

图 3：同色连线表示同一条逻辑数据路径。

左侧和右侧是实际硬件连接，中间是需要配置的内部数据路径。注意金手指示例从 1 编号，而 DSP 从 0 编号。

对应关系如下（每行代表一条完整的逻辑数据路径）。

- Lane 1：HRx2 → LTx0。
- Lane 2：HRx0 → LTx1。
- Lane 3：HRx3 → LTx2。
- Lane 4：HRx1 → LTx3。

### 确认 API 的映射方向

如果数组下标表示 Destination，元素表示 Source，则配置为：

```c
/* LTx index -> HRx source */
static const uint8_t egress_dst_to_src[4] = {
    2, 0, 3, 1
};
```

如果数组下标表示 Source，元素表示 Destination，则同一组路径应配置为：

```c
/* HRx index -> LTx destination */
static const uint8_t egress_src_to_dst[4] = {
    1, 3, 0, 2
};
```

两组数组互为逆排列，表达的是同一个 Crossbar，而不是两个不同方向的 Crossbar。实际使用时必须查阅 DSP SDK，确认编号、Source/Destination 语义、掩码格式、Lane Group 限制及生效时机。

### 通用推导方法

对于一对一映射，设 `host[i]` 为逻辑 Lane i 对应的 HRx，`line[i]` 为该逻辑 Lane 对应的 LTx，则：

```c
/* Destination-indexed mapping */
crossbar[line[i]] = host[i];

/* Source-indexed mapping */
crossbar[host[i]] = line[i];
```

如果采用 8:4 或 4:8 Gearbox 模式，需要额外考虑复用、解复用、FEC 和 Lane Group，不能直接套用一对一排列算法。

## 实际原理图识读案例：8 Lane DSP

### 先区分 Lane Swap 和 Polarity Swap

Lane Swap 判断的是整组差分信号接到了哪个物理通道；Polarity Swap 判断的是同一组差分信号的 P/N 是否反接。两者独立，可以同时存在。

![正常连接、Lane Swap 与 Polarity Swap 对比](./assets/crossbar-swap-comparison.svg)

图中 PCB 从 1 编号，DSP 从 0 编号，因此 PCB Lane 1 接 DSP Lane 0 是正常顺序。这里的正常顺序以产品目标为同序映射为前提。

| 判断对象 | 正常连接 | Swap |
| --- | --- | --- |
| Lane 编号 | PCB Lane 1 接 DSP Lane 0 | PCB Lane 1 接 DSP Lane 1 |
| 差分极性 | P 接 P，N 接 N | P 接 N，N 接 P |

### 实际识读：以 HRX2 为例

以下连接来自板级原理图 DSP 高速接口页。先沿金手指网络及 AC 耦合电容追踪到 DSP 引脚，不要根据中间网络名称猜测连接关系。

![HRX2 差分信号实际连接](./assets/crossbar-hrx2-trace.svg)

第一步只看通道编号：HRX2 的两根线均接 CL1。PCB 从 1 编号、DSP 从 0 编号，因此没有 Lane Swap。

第二步只看极性：HRX2_P 经电容接 D_HRX2_N，最终接 CL1_IN；HRX2_N 经电容接 D_HRX2_P，最终接 CL1_IP。因此存在 Polarity Swap。

AC 耦合电容不会因为网络名称变化而反转信号。判断依据是实际起点与终点的 P/N 连接。HTx 和 LTx 则沿 DSP 输出 OP/ON 到外部网络追踪，判断原则相同。

### HRx：Host TX 到 DSP 输入

| PCB 网络 | DSP Lane | P 接入 | N 接入 | Lane Swap | Polarity Swap |
| --- | --- | --- | --- | --- | --- |
| HRX1 | CL0 | IN | IP | 否 | 是 |
| HRX2 | CL1 | IN | IP | 否 | 是 |
| HRX3 | CL2 | IN | IP | 否 | 是 |
| HRX4 | CL3 | IN | IP | 否 | 是 |
| HRX5 | CL4 | IN | IP | 否 | 是 |
| HRX6 | CL5 | IN | IP | 否 | 是 |
| HRX7 | CL6 | IN | IP | 否 | 是 |
| HRX8 | CL7 | IN | IP | 否 | 是 |

### HTx：DSP 输出到 Host RX

| PCB 网络 | DSP Lane | P 接自 | N 接自 | Lane Swap | Polarity Swap |
| --- | --- | --- | --- | --- | --- |
| HTX1 | CL0 | ON | OP | 否 | 是 |
| HTX2 | CL1 | ON | OP | 否 | 是 |
| HTX3 | CL2 | ON | OP | 否 | 是 |
| HTX4 | CL3 | ON | OP | 否 | 是 |
| HTX5 | CL4 | ON | OP | 否 | 是 |
| HTX6 | CL5 | ON | OP | 否 | 是 |
| HTX7 | CL6 | ON | OP | 否 | 是 |
| HTX8 | CL7 | ON | OP | 否 | 是 |

### LTx：DSP 输出到光发送侧

| PCB 网络 | DSP Lane | P 接自 | N 接自 | Lane Swap | Polarity Swap |
| --- | --- | --- | --- | --- | --- |
| LTX1 | LN0 | OP | ON | 否 | 否 |
| LTX2 | LN1 | OP | ON | 否 | 否 |
| LTX3 | LN2 | OP | ON | 否 | 否 |
| LTX4 | LN3 | OP | ON | 否 | 否 |
| LTX5 | LN4 | OP | ON | 否 | 否 |
| LTX6 | LN5 | OP | ON | 否 | 否 |
| LTX7 | LN6 | OP | ON | 否 | 否 |
| LTX8 | LN7 | OP | ON | 否 | 否 |

### LRx：光接收侧到 DSP TIA 输入

| PCB 网络 | DSP 输入 | Lane Swap |
| --- | --- | --- |
| PD1 | LN0_TIA | 否 |
| PD2 | LN1_TIA | 否 |
| PD3 | LN2_TIA | 否 |
| PD4 | LN3_TIA | 否 |
| PD5 | LN4_TIA | 否 |
| PD6 | LN5_TIA | 否 |
| PD7 | LN6_TIA | 否 |
| PD8 | LN7_TIA | 否 |

LRx 为单端 PD/TIA 输入，不适用差分 P/N Swap 判断。上述 Lane Swap 列仅针对 PCB 网络与 DSP 引脚的同序关系，不代表已确认光纤装配顺序。

![八通道 PCB 网络与 DSP 物理编号总览](./assets/crossbar-schematic-mapping.svg)

### 最后才转换为固件配置

四组 PCB 到 DSP 的物理编号均为 0～7。只有在产品要求同编号 Host/Media 网络互通、光纤顺序确认且 DSP 工作在一对一 8:8 模式时，才能推导 Egress 和 Ingress 均为 identity Crossbar。

极性补偿单独处理：HRx 和 HTx 的八条差分 Lane 均反接，LTx 均未反接。具体是否需要显式设置、参数取值及物理或逻辑索引语义，以 DSP SDK 为准；不能把硬件反接直接等同于某个寄存器值。

对于一对一模式，设 h_rx、h_tx、l_rx、l_tx 为同一目标数据路径的物理编号。Destination-indexed API 使用 egress[l_tx] = h_rx 和 ingress[h_tx] = l_rx；Source-indexed API 使用 egress[h_rx] = l_tx 和 ingress[l_rx] = h_tx。

配置前核对光纤装配图、Application、SDK 路由限制；配置后逐 Lane PRBS 验证，并检查 CMIS 控制和监控是否落在预期通道。本例仅确认原理图连接，未验证最终 SDK 配置。

## Crossbar 交互模拟器

修改金手指到 HRx、光纤到 LTx 的映射，观察内部连线及 C 配置的变化。模拟器仅适用于一对一 4:4 映射，不代表特定 DSP 的路由能力。

<!-- markdownlint-disable MD033 -->

<CrossbarSimulator />

<!-- markdownlint-enable MD033 -->

## 工程调试与验证

### 确认四组物理通道

利用 BERT（Bit Error Rate Tester，误码仪）和 DSP 的 PRBS（Pseudo-Random Binary Sequence，伪随机二进制序列）功能逐 Lane 验证。

1. HRx：仅开启 BERT 的一个电口发送通道，在 DSP HRx 上检查 PRBS Lock、BER 和 Signal Detect。
2. LTx：仅开启一个物理 LTx 的 PRBS Generator，使用光口误码仪确认实际输出的光纤通道。
3. LRx：逐根接入匹配速率及调制格式的光 PRBS 信号，检查 DSP 对应 LRx。
4. HTx：逐个启用物理 HTx 的 PRBS Generator，在电口误码仪上确认接收通道。

![BERT 单通道 PRBS 验证示意图](./assets/crossbar-prbs.svg)

图 4：仅发送 TX1，检查 HRx2 是否正确锁定。

测试前确认 PRBS Generator / Checker 相对于 Crossbar 的位置、速率、调制格式和码型，避免把已经重映射的逻辑编号误认为物理编号。必要时逐 Lane 注入误码来验证端到端对应关系。

### 验证完整数据路径

完成单通道验证后，配置 Crossbar 并检查各方向端到端 PRBS、业务 LinkUp 和 Breakout 分组。还应验证 CMIS 的逐 Lane 控制与状态上报，例如 TxDisable、Tx/Rx LOS、FFE 和 BER 对应关系。测试应在实验环境进行，结束后恢复业务模式。

## 常见问题

- CDR Lock 正常但不能 LinkUp：检查 Lane Mapping、PCS/FEC 模式以及对齐状态。
- 单 Lane PRBS 正常但多 Lane 业务异常：检查 Lane 顺序及分组。
- 800G 正常但 2×400G Breakout 异常：重点检查是否存在跨 Data Path 的映射。
- 调节某 Lane 的 FFE，却观察到其他 Lane 眼图变化：检查逻辑编号到物理编号的转换。
- TxDisable 关闭了错误的光通道：检查 CMIS Media Lane 到 Driver/PIC 的映射，不能仅归因于 Crossbar。

**CDR Lock 和 BER 正常不代表 Lane Mapping 正确。** 某些 PCS 模式具备 Lane 重排序能力，可能掩盖错误映射。

Crossbar 与 Polarity Swap 也不能混淆：前者交换通道之间的数据路径，后者处理同一个差分通道内 P/N 极性反转。

## 固件架构建议

将板级物理映射与 CMIS 逻辑 Lane 编号分离。以下是一个 8:8 产品的示例配置，数组下标统一为零起始的逻辑 Lane，数组元素为 DSP 物理 Lane。

```c
typedef struct
{
    uint8_t hrx[8];
    uint8_t htx[8];
    uint8_t lrx[8];
    uint8_t ltx[8];
} dsp_lane_mapping_t;

static const dsp_lane_mapping_t dsp_lane_mapping = {
    .hrx = {2, 0, 3, 1, 6, 4, 7, 5},
    .htx = {1, 3, 0, 2, 5, 7, 4, 6},
    .lrx = {0, 1, 2, 3, 4, 5, 6, 7},
    .ltx = {0, 1, 2, 3, 4, 5, 6, 7}
};
```

DSP Adapter 根据当前 Application、Data Path 和板级映射生成 Crossbar 配置，并检查编号范围、重复映射和硬件支持的路由限制。监控及控制 API 同样应在适当的边界完成逻辑编号与物理编号转换。

CMIS 的 Host/Media Lane 与 DSP 物理 Lane 不是同一个概念。对于 Gearbox 或非一对一应用，应分别建模 Host 与 Media 的 Lane 分组，而不是假定相同数组下标必然表示同一个数据流。

## 新项目配置检查清单

- 确认金手指 TX → HRx 和 HTx → 金手指 RX。
- 确认 LTx → Driver → PIC → Fiber 和 Fiber → PD → TIA → LRx。
- 确认光纤编号、P/N Polarity Swap、DSP Lane Group 和 Application 定义。
- 确认 SDK 的 Source/Destination 方向及 Crossbar 配置时机。
- 分别验证 Egress、Ingress、逐 Lane 控制和 Breakout 数据路径。

## 参考资料与适用范围

本文来自 Crossbar 学习讨论中的通用工程推导，并非特定 DSP 厂商的寄存器规范。产品实际配置以 PCB 原理图、光学装配图、DSP SDK 和对应接口标准为准。

CMIS 5.2 的 6.2.2 节（Data Path Lane Assignment）可作为逻辑通道分配的进一步阅读入口，但不能替代厂商 Crossbar API 定义。
