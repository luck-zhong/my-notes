<script setup lang="ts">
import { computed, ref } from 'vue';

const lanes = [0, 1, 2, 3];
const colors = ['#16a34a', '#2563eb', '#d97706', '#9333ea'];
const host = ref([2, 0, 3, 1]);
const line = ref([0, 1, 2, 3]);
const mode = ref<'dst' | 'src'>('dst');
const feedback = ref('');
const valid = computed(() => new Set(host.value).size === 4 && new Set(line.value).size === 4);
const mapping = computed(() => valid.value ? lanes.map(i => mode.value === 'dst'
  ? host.value[line.value.indexOf(i)]!
  : line.value[host.value.indexOf(i)]!) : []);
const code = computed(() => 'static const uint8_t egress_' + (mode.value === 'dst' ? 'dst_to_src' : 'src_to_dst') + '[4] = { ' + mapping.value.join(', ') + ' };');
const y = (i: number) => 66 + i * 44;
function reset() {
  host.value = [2, 0, 3, 1];
  line.value = [0, 1, 2, 3];
  mode.value = 'dst';
  feedback.value = '';
}
async function copy() {
  try {
    await navigator.clipboard.writeText(code.value);
    feedback.value = '已复制配置';
  } catch {
    feedback.value = '复制失败，请手动选择代码';
  }
}
</script>

<template>
  <section class="crossbar-demo" aria-label="Crossbar 交互模拟器">
    <p>修改两侧物理连接，实时生成 Egress Crossbar。假设 TX1–TX4 与 Fiber 1–4 按逻辑编号对应。</p>
    <div class="controls">
      <fieldset>
        <legend>金手指 → DSP HRx</legend>
        <label v-for="i in lanes" :key="i">TX{{ i + 1 }}
          <select v-model.number="host[i]" @change="feedback = ''">
            <option v-for="n in lanes" :key="n" :value="n">HRx{{ n }}</option>
          </select>
        </label>
      </fieldset>
      <fieldset>
        <legend>光纤 ← DSP LTx</legend>
        <label v-for="i in lanes" :key="i">Fiber {{ i + 1 }}
          <select v-model.number="line[i]" @change="feedback = ''">
            <option v-for="n in lanes" :key="n" :value="n">LTx{{ n }}</option>
          </select>
        </label>
      </fieldset>
    </div>
    <svg v-if="valid" viewBox="0 0 640 244" role="img" aria-label="实时显示金手指、DSP 输入输出和光纤连接">
      <rect x="150" y="12" width="340" height="218" rx="12" fill="currentColor" fill-opacity=".035" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="5 4"/>
      <g fill="currentColor" text-anchor="middle" font-size="14">
        <text x="50" y="34">金手指</text><text x="205" y="34">HRx</text>
        <text x="320" y="34">Crossbar</text><text x="435" y="34">LTx</text><text x="590" y="34">光纤</text>
      </g>
      <g v-for="i in lanes" :key="'wire'+i" :stroke="colors[i]" stroke-width="3" fill="none">
        <path :d="'M90 '+y(i)+' L165 '+y(host[i]!)+' M245 '+y(host[i]!)+' L395 '+y(line[i]!)+' M475 '+y(line[i]!)+' L550 '+y(i)"/>
      </g>
      <g v-for="i in lanes" :key="'node'+i" fill="currentColor" text-anchor="middle" font-size="14">
        <rect x="10" :y="y(i)-15" width="80" height="30" rx="5" fill="currentColor" fill-opacity=".08"/>
        <rect x="165" :y="y(i)-15" width="80" height="30" rx="5" fill="currentColor" fill-opacity=".08"/>
        <rect x="395" :y="y(i)-15" width="80" height="30" rx="5" fill="currentColor" fill-opacity=".08"/>
        <rect x="550" :y="y(i)-15" width="80" height="30" rx="5" fill="currentColor" fill-opacity=".08"/>
        <text x="50" :y="y(i)+5">TX{{ i+1 }}</text><text x="205" :y="y(i)+5">HRx{{ i }}</text>
        <text x="435" :y="y(i)+5">LTx{{ i }}</text><text x="590" :y="y(i)+5">Fiber {{ i+1 }}</text>
      </g>
    </svg>
    <div class="legend"><span v-for="i in lanes" :key="i"><i :style="{background: colors[i]}"></i>Lane {{ i+1 }}</span></div>
    <p v-if="!valid" class="warning" role="alert">存在重复物理 Lane，一对一映射无效。请修正后生成配置。</p>
    <template v-else>
      <label class="mode">数组下标定义
        <select v-model="mode" @change="feedback = ''">
          <option value="dst">Destination（LTx → HRx）</option>
          <option value="src">Source（HRx → LTx）</option>
        </select>
      </label>
      <pre><code>{{ code }}</code></pre>
      <ul class="routes">
        <li v-for="(v,i) in mapping" :key="i">{{ mode === 'dst' ? 'LTx'+i+' ← HRx'+v : 'HRx'+i+' → LTx'+v }}</li>
      </ul>
      <button type="button" @click="copy">复制 C 配置</button>
    </template>
    <button type="button" @click="reset">恢复示例</button>
    <span role="status" class="feedback">{{ feedback }}</span>
  </section>
</template>

<style scoped>
.crossbar-demo { border: 1px solid var(--vp-c-border, #8886); border-radius: 12px; padding: 1rem; margin: 1.5rem 0; }
.controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
fieldset { min-width: 0; border: 1px solid #8886; border-radius: 8px; padding: .6rem; }
legend { font-weight: 600; font-size: .9rem; }
label { display: flex; align-items: center; justify-content: space-between; gap: .4rem; margin: .45rem 0; }
select, button { font: inherit; font-size: .85rem; color: inherit; background: transparent; border: 1px solid #8888; border-radius: 5px; padding: .35rem; }
select option { color: #182330; background: #fff; }
button { cursor: pointer; margin-right: .5rem; padding: .4rem .75rem; }
button:hover { border-color: #2563eb; }
svg { display: block; width: 100%; height: auto; margin: .8rem 0; }
.legend { display: flex; flex-wrap: wrap; justify-content: center; gap: .8rem; font-size: .85rem; }
.legend i { display: inline-block; width: 16px; height: 3px; margin-right: 5px; vertical-align: middle; }
.routes { display: grid; grid-template-columns: repeat(2, 1fr); font-family: monospace; }
.warning { color: #dc2626; font-weight: 600; }
.feedback { font-size: .85rem; }
pre { overflow: auto; white-space: pre; }
.mode { flex-wrap: wrap; }
@media (max-width: 420px) { .controls { grid-template-columns: 1fr; } }
</style>
