---
title: DSP Bit MUX 与 Symbol MUX
permalink: /optical-module/DSP/lane-mux.html
---

## 1. 功能定义

`capi_config_info_t.mux_type` 用于选择 DSP 的 Lane Multiplexing 模式。

- `CAPI_LANE_MUX_BIT_MUX`：按比特复用（Bit Multiplexing）。
- `CAPI_LANE_MUX_SYMBOL_MUX`：按符号复用（Symbol Multiplexing）。

以下数据排列是通用 Gearbox 原理的教学示例，不是 Broadcom Cygnus 内部映射规范。当前 Programming Guide 没有明确给出 SYMBOL_MUX 的粒度；Symbol 也可能指 FEC Symbol，而非 PAM4 调制符号，必须结合 SDK 和接口标准确认。

## 2. Bit 与 Symbol 的区别

| 调制方式 | 电平数 | 每个调制 Symbol 携带的 Bit 数 |
| --- | --- | --- |
| NRZ | 2 | 1 |
| PAM4 | 4 | 2 |

以 Gray Code 映射为例：

```text
PAM4 Level 3 ── 10
PAM4 Level 2 ── 11
PAM4 Level 1 ── 01
PAM4 Level 0 ── 00
```

106.25 Gbps 的 PAM4 线路对应 53.125 GBaud。Bit Rate 表示每秒传输的比特数，Baud Rate 表示每秒传输的调制符号数。

## 3. 两种 MUX 的数据交织原理

假设将两条标称 50G PAM4 Lane 合并为一条 100G PAM4 Lane（2:1 Gearbox），每个方括号表示一个 2-bit PAM4 Symbol：

```text
Lane A: [A0 A1] [A2 A3] [A4 A5] [A6 A7]
Lane B: [B0 B1] [B2 B3] [B4 B5] [B6 B7]
```

![Bit MUX 与 Symbol MUX 数据交织示意](./assets/lane-mux.svg)

### BIT_MUX

每次从一个输入 Lane 取出一个 Bit，交替排列后重新组成输出 Symbol。

```text
[A0 B0] [A1 B1] [A2 B2] [A3 B3]
[A4 B4] [A5 B5] [A6 B6] [A7 B7]
```

输出 PAM4 Symbol 的两个 Bit 可以来自不同输入 Lane。

### SYMBOL_MUX

假设此处的 Symbol 指 PAM4 调制符号，则每次取出一整个 2-bit Symbol，交替排列。

```text
[A0 A1] [B0 B1] [A2 A3] [B2 B3]
[A4 A5] [B4 B5] [A6 A7] [B6 B7]
```

输入 Symbol 内部的两个 Bit 保持在一起。

| 对比项 | BIT_MUX | SYMBOL_MUX（假设为 PAM4 Symbol） |
| --- | --- | --- |
| 复用粒度 | 1 bit | 2 bit |
| 保留原调制 Symbol | 不一定 | 是 |
| 聚合数据速率 | 不改变 | 不改变 |
| 数据排列 | 按 Bit 交织 | 按 Symbol 交织 |

接收端必须使用与发送端匹配的解复用规则，才能还原原始数据流。

## 4. 与 FEC、Crossbar 的关系

PAM4 Symbol 与 FEC Symbol 不应混淆。例如 RS(544,514) KP4 FEC 的一个 FEC Symbol 为 10 bit，并不是一个 2-bit PAM4 Symbol。特定接口的 Symbol MUX 可能以 FEC Symbol 为单位进行交织，因此不能仅凭枚举名称推断真实硬件行为。

Crossbar 用于改变 Lane 的转发目标；MUX 用于改变不同 Lane 的数据交织方式。两者不能互相替代。

FEC Bypass 表示不终结原 FEC 数据流，并不意味着传输的数据中没有 FEC。

## 5. Cygnus DSP 实际配置

### 8×100G Repeater 配置

已有配置的关键参数如下：

```c
config_info.func_mode = CAPI_MODE_100G;
config_info.mux_type = CAPI_LANE_MUX_BIT_MUX;
config_info.fec_term = CAPI_LANE_FEC_TERM_BYPASS;
config_info.lw_br = CAPI_LW_BR_106_25;
config_info.bh_br = CAPI_BH_BR_106_25;
config_info.line_lane.modulation = CAPI_MODULATION_PAM4;
config_info.host_lane.modulation = CAPI_MODULATION_PAM4;
config_info.line_lane.lane_mask = 0xFF;
config_info.host_lane.lane_mask = 0xFF;
```

Host 和 Line 均选择 8 条 106.25 Gbps PAM4 Lane，标称聚合速率为 800G。对于 1:1 Repeater，无需为了减少 Lane 数量而单独修改 MUX 类型；该字段是否实际参与数据处理，需要厂商确认。

### 400G Repeater 配置

Cygnus CAPI User Programming Guide 第 9.1 节（第 31–32 页）的 4×106G PAM4 到 4×106G PAM4 示例，使用以下关键参数：

```c
config_info.func_mode = CAPI_MODE_400G;
config_info.mux_type = CAPI_LANE_MUX_BIT_MUX;
config_info.fec_term = CAPI_LANE_FEC_TERM_BYPASS;
config_info.line_fec_type = CAPI_LINE_FEC_TYPE_NA;
config_info.host_fec_type = CAPI_HOST_FEC_TYPE_NA;
config_info.lw_br = CAPI_LW_BR_106_25;
config_info.bh_br = CAPI_BH_BR_106_25;
config_info.line_lane.modulation = CAPI_MODULATION_PAM4;
config_info.host_lane.modulation = CAPI_MODULATION_PAM4;
config_info.line_lane.lane_mask = 0x0F;
config_info.host_lane.lane_mask = 0x0F;
```

这里只列出与模式相关的字段，实际调用仍需完整初始化结构体。该示例使用 400G Function Mode，而不是简单将原 100G Function Mode 的掩码减半。四个独立 100G Port 是否支持，需要额外确认。

## 6. 调试与验证

在存在实际 Lane 复用的模式下，错误的 MUX 配置可能导致 CDR 正常锁定，但 PCS/FEC Alignment 失败、BER 异常或交换机无法 LinkUp。

1. 查阅 `capi_lane_mux_t` 的枚举注释、芯片支持模式表及 CLI 示例。
2. 检查 `capi_set_config()` 返回值，并通过 `capi_get_config()` 读回实际配置。
3. 验证 Host/Line CDR Lock、LOS、PRBS Lock 和 BER。
4. 在业务模式下进一步检查 PCS/FEC Alignment、Pre-FEC BER 和 LinkUp。
5. 使用不同 Lane 的独立测试数据验证交织及解复用，避免相同 PRBS 掩盖映射错误。

不要仅根据 CDR Lock 判断 MUX 配置是否正确。

## 7. 参考资料与适用范围

- Cygnus CAPI User Programming Guide，Revision 0.1，2023-01-22，第 9 节 Mode Configuration（第 31–33 页）。
- 本文的 Bit/Symbol 交织图为通用原理示例。该手册仅展示 BIT_MUX 的配置，未定义 SYMBOL_MUX 的实际粒度、交织顺序和芯片支持范围；以具体 SDK、Datasheet 和接口标准为准。
