<script setup lang="ts">
import { computed, ref } from 'vue';
const mode = ref('internal');
const clock = ref(20);
const bits = ref(12);
const source = ref('divider');
const r1 = ref(20);
const r2 = ref(10);
const rs = ref(10);
const radc = ref(0.5);
const cap = ref(4);
const internalMin = ref(3);
const sample = ref(71.5);
const conv = ref(12.5);
const slots = ref('1.5, 7.5, 13.5, 28.5, 41.5, 55.5, 71.5, 239.5');
const positive = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;
const nonnegative = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const result = computed(() => {
  const parts = slots.value.split(/[,，]/).map(x => x.trim());
  const choices = [...new Set(parts.map(Number))].sort((a,b) => a-b);
  if (!parts.every(x => x !== '') || !choices.every(positive) || !positive(clock.value) ||
      !positive(sample.value) || !nonnegative(conv.value)) return null;
  let min: number;
  let resistance = 0, tau = 0, error = 0;
  if (mode.value === 'internal') {
    if (!positive(internalMin.value)) return null;
    min = internalMin.value;
  } else {
    if (!positive(cap.value) || !nonnegative(radc.value) ||
        !Number.isInteger(bits.value) || bits.value < 1 || bits.value > 32) return null;
    if (source.value === 'divider') {
      if (!positive(r1.value) || !positive(r2.value)) return null;
      resistance = r1.value*r2.value/(r1.value+r2.value);
    } else {
      if (!nonnegative(rs.value)) return null;
      resistance = rs.value;
    }
    tau = (resistance+radc.value)*cap.value; // kΩ × pF = ns
    if (!positive(tau)) return null;
    min = tau*(bits.value+1)*Math.LN2/1000; // μs
    error = 2**bits.value*Math.exp(-sample.value/clock.value*1000/tau);
  }
  const required = min*clock.value;
  const actual = sample.value/clock.value;
  const total = (sample.value+conv.value)/clock.value;
  const margin = (actual/min-1)*100;
  if (![min,required,actual,total,margin,1000/total].every(Number.isFinite)) return null;
  return {min,required,actual,total,margin,resistance,tau,error,choices,
    recommended: choices.find(x => x >= required), supported: choices.includes(sample.value),
    meets: actual >= min};
});
const fmt = (v: number,d=3) => v.toFixed(d);
</script>

<template>
  <section class="adc-calc" aria-label="ADC 采样时间在线计算器">
    <div class="modes">
      <button type="button" :aria-pressed="mode === 'internal'" @click="mode='internal'">内部通道</button>
      <button type="button" :aria-pressed="mode === 'external'" @click="mode='external'">外部通道</button>
    </div>
    <div class="fields">
      <label>ADC Clock (MHz)<input v-model.number="clock" type="number" min="0" step="any"></label>
      <label v-if="mode === 'internal'">手册最小采样时间 (μs)<input v-model.number="internalMin" type="number" min="0" step="any"></label>
      <template v-else>
        <label>ADC 分辨率 (bit)<input v-model.number="bits" type="number" min="1" max="32" step="1"></label>
        <label>信号源类型<select v-model="source"><option value="divider">电阻分压</option><option value="direct">直接输入阻抗</option></select></label>
        <template v-if="source === 'divider'">
          <label>R1 (kΩ)<input v-model.number="r1" type="number" min="0" step="any"></label>
          <label>R2 (kΩ)<input v-model.number="r2" type="number" min="0" step="any"></label>
        </template>
        <label v-else>Rsource (kΩ)<input v-model.number="rs" type="number" min="0" step="any"></label>
        <label>RADC (kΩ)<input v-model.number="radc" type="number" min="0" step="any"></label>
        <label>CADC (pF)<input v-model.number="cap" type="number" min="0" step="any"></label>
      </template>
      <label>当前采样周期 (cycles)<input v-model.number="sample" type="number" min="0" step="any"></label>
      <label>转换周期 (cycles)<input v-model.number="conv" type="number" min="0" step="any"></label>
      <label class="wide">可用档位（逗号分隔，cycles）<input v-model="slots" type="text"></label>
    </div>
    <div v-if="result" aria-live="polite">
      <div class="metrics">
        <div><small>最小采样时间</small><strong>{{ fmt(result.min) }} μs</strong></div>
        <div><small>最小采样周期</small><strong>{{ fmt(result.required) }} cycles</strong></div>
        <div><small>最小可选档位</small><strong>{{ result.recommended ?? '无可用档位' }}</strong><button v-if="result.recommended !== undefined" type="button" @click="sample=result.recommended ?? sample">应用推荐档位</button></div>
        <div><small>当前配置</small><strong :class="result.meets && result.supported ? 'ok' : 'bad'">{{ !result.supported ? '不在可用档位中' : result.meets ? '满足要求' : '采样时间不足' }}</strong></div>
      </div>
      <p v-if="result.recommended === undefined" class="bad">需要降低 ADC 时钟、增加可用采样周期，或改善外部驱动电路。</p>
      <dl class="details">
        <dt>实际采样时间</dt><dd>{{ fmt(result.actual) }} μs</dd>
        <dt>总转换时间</dt><dd>{{ fmt(result.total) }} μs</dd>
        <dt>理论最大采样率</dt><dd>{{ fmt(1000/result.total,2) }} kSPS</dd>
        <dt>采样时间余量</dt><dd>{{ fmt(result.margin,2) }}%</dd>
        <template v-if="mode === 'external'">
          <dt>外部等效阻抗</dt><dd>{{ fmt(result.resistance) }} kΩ</dd>
          <dt>RC 时间常数</dt><dd>{{ fmt(result.tau) }} ns</dd>
          <dt>满量程跳变建立误差</dt><dd>{{ result.error.toExponential(3) }} LSB</dd>
        </template>
      </dl>
      <div v-for="c in result.choices" :key="c" class="slot">
        <span>{{ c }} cycles</span><span>{{ fmt(c/clock) }} μs</span>
        <span :class="c >= result.required ? 'ok' : 'bad'">{{ c >= result.required ? '满足' : '不足' }}</span>
        <div class="track"><div :class="c >= result.required ? 'pass' : 'fail'" :style="{width: (100*c/Math.max(result.required,...result.choices))+'%'}"></div></div>
      </div>
    </div>
    <p v-else class="bad" role="alert">请输入有效参数：时钟、电容、采样时间及档位须为正数，电阻和转换周期不能为负。</p>
    <small>内部模式不推算未知输出阻抗或实际误差；外部模式仅估算一阶 RC、满量程跳变、0.5 LSB 建立误差。实际配置仍需核对手册及硬件。</small>
  </section>
</template>

<style scoped>
.adc-calc{border:1px solid var(--vp-c-border,#8885);border-radius:12px;padding:1rem;margin:1rem 0}
.modes{display:flex;gap:.5rem;margin-bottom:1rem}
button,input,select{font:inherit;color:inherit;background:transparent;border:1px solid #8887;border-radius:6px;padding:.45rem .65rem}
button{cursor:pointer}
button[aria-pressed=true]{border-color:#16856b;background:#16856b20;font-weight:600}
.fields,.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:.8rem}
.fields label{display:flex;flex-direction:column;gap:.25rem;font-size:.9rem}
.fields input,.fields select{width:100%;box-sizing:border-box}
.wide{grid-column:1/-1}
.metrics{margin:1rem 0}
.metrics>div{border:1px solid #8884;border-radius:8px;padding:.65rem;display:flex;flex-direction:column;gap:.3rem}
.metrics strong{font-size:1.2rem}
.details{display:grid;grid-template-columns:1fr auto;gap:.35rem .75rem}
.details dd{margin:0;text-align:right}
.ok{color:#16856b}.bad{color:#c45132}
.slot{display:grid;grid-template-columns:1fr 1fr auto;gap:.2rem .5rem;font-size:.85rem;margin:.55rem 0}
.track{grid-column:1/-1;height:6px;border-radius:4px;background:#8883;overflow:hidden}
.track div{height:100%}.pass{background:#16856b}.fail{background:#c45132}
</style>
