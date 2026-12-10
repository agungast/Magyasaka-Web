<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { clampCropOffset, cropImageSize, cropSource } from '~/utils/avatarCrop'

const props = withDefaults(defineProps<{
  open: boolean
  file?: Blob | null
  loading?: boolean
  error?: string | null
}>(), {
  file: null,
  loading: false,
  error: null
})

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'apply', blob: Blob): void
}>()

const MIN_ZOOM = 1
const MAX_ZOOM = 3
const ZOOM_STEP = 0.25
const OUTPUT_SIZE = 512

const previewUrl = ref<string | null>(null)
const imageEl = ref<HTMLImageElement | null>(null)
const natural = ref<{ width: number; height: number } | null>(null)
const zoom = ref(1)
const offsetX = ref(0)
const offsetY = ref(0)
const cropping = ref(false)
const cropError = ref<string | null>(null)

function revokePreview() {
  if (!previewUrl.value) return
  URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = null
}

watch(() => props.file, (file) => {
  revokePreview()
  natural.value = null
  zoom.value = 1
  offsetX.value = 0
  offsetY.value = 0
  cropError.value = null
  if (file) previewUrl.value = URL.createObjectURL(file)
}, { immediate: true })

onBeforeUnmount(revokePreview)

const rendered = computed(() =>
  natural.value
    ? cropImageSize(natural.value.width, natural.value.height, zoom.value)
    : { width: 1, height: 1, scale: 1 }
)

watch(rendered, () => {
  offsetX.value = clampCropOffset(offsetX.value, rendered.value.width)
  offsetY.value = clampCropOffset(offsetY.value, rendered.value.height)
})

const shownError = computed(() => cropError.value || props.error)
const applying = computed(() => cropping.value || props.loading)

function onImageLoad(e: Event) {
  const img = e.target as HTMLImageElement
  natural.value = { width: img.naturalWidth, height: img.naturalHeight }
}

function setZoom(value: number) {
  zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

function onZoomInput(e: Event) {
  setZoom((e.target as HTMLInputElement).valueAsNumber)
}

let dragStart: { x: number, y: number, offsetX: number, offsetY: number } | null = null

function onPointerDown(e: PointerEvent) {
  if (!natural.value) return
  dragStart = { x: e.clientX, y: e.clientY, offsetX: offsetX.value, offsetY: offsetY.value }
  const el = e.currentTarget as HTMLElement
  el.focus()
  el.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!dragStart) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  if (!rect.width || !rect.height) return
  offsetX.value = clampCropOffset(
    dragStart.offsetX + (e.clientX - dragStart.x) / rect.width,
    rendered.value.width
  )
  offsetY.value = clampCropOffset(
    dragStart.offsetY + (e.clientY - dragStart.y) / rect.height,
    rendered.value.height
  )
}

function stopDrag(e: PointerEvent) {
  if (!dragStart) return
  dragStart = null
  const el = e.currentTarget as HTMLElement
  if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
}

function onCropKeydown(e: KeyboardEvent) {
  const step = 0.02
  const delta = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step]
  }[e.key]
  if (!delta) return
  e.preventDefault()
  offsetX.value = clampCropOffset(offsetX.value + delta[0]!, rendered.value.width)
  offsetY.value = clampCropOffset(offsetY.value + delta[1]!, rendered.value.height)
}

async function applyCrop() {
  const img = imageEl.value
  if (!img || !natural.value || !img.complete) return
  cropError.value = null
  cropping.value = true
  try {
    const source = cropSource(natural.value.width, natural.value.height, zoom.value, offsetX.value, offsetY.value)
    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D tidak tersedia di browser ini')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, source.x, source.y, source.size, source.size, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Gagal memotong foto'))),
        'image/webp',
        0.9
      )
    })
    emit('apply', blob)
  } catch (e) {
    cropError.value = e instanceof Error ? e.message : 'Gagal memotong foto'
  } finally {
    cropping.value = false
  }
}
</script>

<template>
  <UModal :open="open" :dismissible="!applying" @update:open="emit('update:open', $event)">
    <template #content>
      <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl w-[calc(100vw-1rem)] max-w-lg max-h-[85vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-4 border-b border-default/30">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
              <UIcon name="i-lucide-crop" class="text-xl" />
            </div>
            <div>
              <h3 class="font-bold text-lg text-default leading-snug">Atur Foto</h3>
              <p class="text-xs text-muted">Geser dan zoom agar wajah pas di lingkaran</p>
            </div>
          </div>
          <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" aria-label="Tutup" :disabled="applying" @click="emit('update:open', false)" />
        </div>

        <div class="space-y-4">
          <div
            class="relative mx-auto aspect-square w-full max-w-72 overflow-hidden rounded-xl bg-slate-950 touch-none cursor-grab active:cursor-grabbing select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            tabindex="0"
            role="group"
            aria-label="Area crop foto. Geser foto atau gunakan tombol panah untuk mengatur posisi."
            @pointerdown.prevent="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="stopDrag"
            @pointercancel="stopDrag"
            @keydown="onCropKeydown"
          >
            <img
              v-if="previewUrl"
              ref="imageEl"
              :src="previewUrl"
              alt="Pratinjau foto"
              class="absolute max-w-none pointer-events-none select-none"
              draggable="false"
              :style="{
                width: `${rendered.width * 100}%`,
                height: `${rendered.height * 100}%`,
                left: `calc(50% + ${offsetX * 100}%)`,
                top: `calc(50% + ${offsetY * 100}%)`,
                transform: 'translate(-50%, -50%)'
              }"
              @load="onImageLoad"
            >
            <div v-if="!natural" class="absolute inset-0 flex items-center justify-center">
              <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl text-white" />
            </div>
            <div class="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-white/70 shadow-[0_0_0_9999px_rgba(2,6,23,0.6)]" />
          </div>

          <div class="flex items-center gap-2">
            <UButton icon="i-lucide-zoom-out" size="xs" variant="ghost" color="neutral" aria-label="Perkecil foto" :disabled="zoom <= MIN_ZOOM" @click="setZoom(zoom - ZOOM_STEP)" />
            <input
              type="range"
              class="min-w-0 flex-1 cursor-pointer"
              style="accent-color: var(--ui-primary)"
              :min="MIN_ZOOM"
              :max="MAX_ZOOM"
              step="0.05"
              :value="zoom"
              aria-label="Zoom foto"
              @input="onZoomInput"
            >
            <UButton icon="i-lucide-zoom-in" size="xs" variant="ghost" color="neutral" aria-label="Perbesar foto" :disabled="zoom >= MAX_ZOOM" @click="setZoom(zoom + ZOOM_STEP)" />
            <span class="w-10 text-right text-xs tabular-nums text-muted">{{ Math.round(zoom * 100) }}%</span>
          </div>

          <p class="text-xs text-muted">Tips: seret foto untuk menggeser posisi, atau gunakan tombol panah saat area crop aktif.</p>
          <p v-if="shownError" class="text-xs text-error">{{ shownError }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-default/30">
          <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" :disabled="applying" @click="emit('update:open', false)" />
          <UButton color="primary" icon="i-lucide-crop" label="Terapkan" size="md" class="rounded-xl px-5 shadow-sm" :loading="applying" :disabled="!natural || applying" @click="applyCrop" />
        </div>
      </div>
    </template>
  </UModal>
</template>
