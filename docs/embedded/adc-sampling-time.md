---
title: ADC 采样时间的选择与计算
permalink: /embedded/adc-sampling-time.html
---

本文以 MCU 的 SAR ADC 为例，记录外部模拟通道的采样时间推导、内部通道的最小采样时间要求，以及 GD32E512 采集 VREFINT 的配置方法。

## ADC 采样原理

![ADC 采样保持等效电路](./assets/adc-sampling-circuit.svg)

图 1：简化等效电路，非特定芯片的实际内部原理图。

采样阶段开关闭合，信号源通过等效电阻给内部采样电容充放电；转换阶段开关断开，ADC 将保持的电压转换为数字量。采样时间不足会产生建立误差，即使 EOC 正常置位也不能保证结果准确。

| 参数 | 含义 |
| --- | --- |
| $R_{source}$ | 信号源等效输出阻抗 |
| $R_{ADC}$ | 内部采样开关等效电阻 |
| $C_{ADC}$ | 内部采样电容 |
| $f_{ADC}$ | ADC 实际工作时钟 |

## 采样时间与转换时间

$$
T_s=\frac{N_s}{f_{ADC}}
$$

$$
T_{total}=\frac{N_s+N_{conv}}{f_{ADC}}
$$

其中 $N_s$ 是采样周期数，$N_{conv}$ 是转换周期数。两者不能混淆。理论最大转换速率为 $1/T_{total}$，实际还需考虑触发、软件及其他硬件开销。ADC 时钟不一定等于 MCU 主频或 APB 时钟。

## 外部通道最小采样时间

一阶 RC 模型的时间常数及电压误差为：

$$
\tau=(R_{source}+R_{ADC})C_{ADC}
$$

$$
V_C(t)=V_{in}+(V_C(0)-V_{in})e^{-t/\tau}
$$

$$
|\Delta V(t)|=|\Delta V(0)|e^{-t/\tau}
$$

![RC 充放电与采样建立误差](./assets/adc-settling.svg)

图 2：归一化 RC 模型示意，分别从较低和较高的初始电压趋近目标电压。

对于 N bit ADC，理想量化步长为 $V_{FS}/2^N$。按满量程跳变、采样建立误差不超过 0.5 LSB 推导：

$$
e^{-t/\tau}\leq 2^{-(N+1)}
$$

$$
T_{s,min}=(R_{source}+R_{ADC})C_{ADC}(N+1)\ln 2
$$

$$
N_{s,min}=T_{s,min}f_{ADC}
$$

| 分辨率 | 最小建立时间 |
| --- | ---: |
| 8 bit | 6.238τ |
| 10 bit | 7.625τ |
| 12 bit | 9.011τ |
| 14 bit | 10.397τ |
| 16 bit | 11.784τ |

注意：5τ 只能达到约 99.326% 的建立程度，对 12 bit ADC 的 0.5 LSB 要求仍然不够。公式仅约束建立误差，不保证 ADC 总误差，也不适用于未经分析的多阶 RC、外部滤波电容或运放驱动电路。

### 电阻分压案例

假设 5 V 电源通过 R1 = 20 kΩ、R2 = 10 kΩ 分压，ADC 输入为 1.667 V。理想电源的交流等效阻抗为零，因此 ADC 看到的阻抗为：

$$
R_{source}=R_1\parallel R_2=\frac{R_1R_2}{R_1+R_2}=6.667\,k\Omega
$$

假设内部电阻 0.5 kΩ、电容 4 pF、12 bit、ADC Clock = 30 MHz（这些为教学参数，不是 GD32E512 电气规格）。

- RC 时间常数：28.667 ns。
- 最小采样时间：258.26 ns。
- 最小采样周期：7.748 cycles。
- 如果支持 7.5 和 13.5 cycles，应向上选择 13.5 cycles，并按精度要求留余量。

## 内部通道最小采样时间

VREFINT、内部温度传感器等信号来自芯片内部模拟电路。内部信号源仍有输出阻抗，不能假设 $R_{source}=0$。如果厂家没有提供内部输出阻抗，不应根据外部输入模型猜测其数值。

内部通道优先采用 Datasheet 规定的最小采样时间，注意不同通道、芯片型号可能有不同要求。内部电路使能后的启动稳定时间与每次 ADC 的采样时间是两项独立要求。

$$
N_{s,min}=T_{s,min}f_{ADC}
$$

### GD32E512 VREFINT 案例

本案例采用工程输入条件：VREFINT 最小采样时间 3 μs，ADC Clock = 20 MHz。3 μs 为本次记录提供的参数，量产配置前应核对对应型号及版本的 Datasheet。

每个 ADC 周期为 50 ns，因此最小采样周期为 60 cycles。

| 配置（cycles） | 采样时间（μs） | 是否满足 |
| ---: | ---: | --- |
| 1.5 | 0.075 | 否 |
| 7.5 | 0.375 | 否 |
| 13.5 | 0.675 | 否 |
| 28.5 | 1.425 | 否 |
| 41.5 | 2.075 | 否 |
| 55.5 | 2.775 | 否 |
| 71.5 | 3.575 | 是 |
| 239.5 | 11.975 | 是 |

最小可选档位是 71.5 cycles。若用于低速 DDM 或 VREFP 补偿，可以选择 239.5 cycles。假设转换阶段需要 12.5 cycles，两档总耗时分别为 4.2 μs 和 12.6 μs。

~~~c
/* ADC 已初始化；使能内部参考后按手册等待稳定 */
adc_tempsensor_vrefint_enable();
adc_routine_channel_config(
    ADC0,
    0U,
    ADC_CHANNEL_17,
    ADC_SAMPLETIME_239POINT5
);
~~~

代码仅展示通道配置，需核对当前固件库、内部通道映射及 ADC 初始化流程。

## 采样时间不足的影响

ADC 通常仍然完成转换，但采样电容可能未建立到目标电压。若初始电压低于输入，结果可能偏小；反之可能偏大。前序通道及 ADC 内部复位行为都会影响结果，不能仅凭采样时间估算真实误差。

以 VREFINT = 1.2 V、VREFP = 2.5 V、12 bit 为例，理想 ADC Code 约为 1966。若错误读得 1900：

$$
V_{REFP,calc}=\frac{1.2\times4096}{1900}=2.587\,V
$$

相对误差约 +3.48%，会传递到使用该参考电压计算的 VCC Monitor。实际应优先使用厂家提供的校准值和对应校准公式，而不是假定所有芯片的 VREFINT 都精确等于 1.2 V。

## ADC 采样时间在线计算器

外部模式使用一阶 RC 模型，内部模式直接使用手册最小采样时间。采样档位默认采用本案例的 GD32 配置，可编辑为其他 MCU 的档位。

<AdcSamplingCalculator />

## 工程验证方法

1. 确认 ADC 时钟源、分频、内部通道使能及启动稳定时间。
2. 保持输入及 VREFP 稳定，依次修改采样周期，每档记录 1000 个原始 ADC Code。
3. 比较平均值、标准差及与最长采样档位的差值。
4. 交替采样电压差较大的通道，单独记录切换后的第一次转换结果。
5. 在不同温度、供电及样品条件下验证，不使用低于手册最小采样时间的配置。

平均滤波不能保证消除系统性建立误差。对于 VCC、温度、VREFINT 等低速监控量，优先保证精度；对 TEC PID、MZM Bias Loop 等反馈通道，还需考虑控制周期及采样相位。

## 参考资料

- [GD32E512 产品及资料下载](https://www.gigadevice.com.cn/product/mcu/specific-mcus/gd32e512-511-501-series/gd32e512)：核对对应版本 Datasheet 和 User Manual。
- [ST AN2834](https://www.st.com/resource/en/application_note/an2834-how-to-optimize-the-adc-accuracy-in-the-stm32-mcus-stmicroelectronics.pdf)：ADC 精度与外部输入建立时间的通用参考，不作为 GD32 电气规格。
