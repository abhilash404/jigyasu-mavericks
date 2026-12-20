<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js'

Chart.register(
  BarController, BarElement, LineController, LineElement, PointElement, DoughnutController, ArcElement,
  CategoryScale, LinearScale, Tooltip, Legend, Filler,
)
Chart.defaults.font.family = '"Source Sans 3", system-ui, sans-serif'
Chart.defaults.color = '#6b6788'

const props = withDefaults(defineProps<{ config: ChartConfiguration; height?: number }>(), { height: 200 })
const canvas = ref<HTMLCanvasElement | null>(null)
let chart: Chart | null = null

function draw() {
  chart?.destroy()
  if (!canvas.value) return
  chart = new Chart(canvas.value, {
    ...props.config,
    options: { responsive: true, maintainAspectRatio: false, animation: false, ...props.config.options },
  })
}
onMounted(draw)
watch(() => props.config, draw, { deep: true })
onBeforeUnmount(() => chart?.destroy())
</script>

<template>
  <div :style="{ height: `${height}px` }"><canvas ref="canvas" /></div>
</template>
