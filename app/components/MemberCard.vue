<script setup lang="ts">
import { computed, ref } from 'vue'

interface Member {
  id: string
  nim: string
  nama: string
  email?: string | null
  status?: string | null
  foto_url?: string | null
  jurusan?: string | null
  program_studi?: string | null
}

const props = defineProps<{ member: Member }>()

// --- Inisial nama (fallback avatar) ---
const initials = computed(() =>
  props.member.nama
    .split(' ')
    .filter(Boolean)
    .map(n => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase()
)

// --- Detail anggota ---
const detailOpen = ref(false)
const photoOpen = ref(false)

// --- Copy email ke clipboard ---
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

async function copyEmail() {
  const email = props.member.email
  if (!email) return
  try {
    await navigator.clipboard.writeText(email)
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => (copied.value = false), 1600)
  } catch {
    copied.value = false
  }
}

const isActive = computed(() => (props.member.status || 'aktif').toLowerCase() === 'aktif')
const statusLabel = computed(() => (props.member.status || 'aktif').toLowerCase())

// Jurusan = Teknik Elektro. "Teknik Rekayasa Komputer" tidak ada; nilai itu
// sebenarnya Program Studi, bukan Jurusan, jadi jangan tampilkan sebagai jurusan.
const jurusanLabel = computed(() => {
  const v = (props.member.jurusan || '').trim()
  if (!v || /rekayasa komputer/i.test(v)) return 'Teknik Elektro'
  return v
})
const programStudiLabel = computed(() => (props.member.program_studi || '').trim() || 'Teknologi Rekayasa Komputer')
</script>

<template>
  <UCard class="card-hover cursor-pointer" @click="detailOpen = true">
    <!-- Body: avatar + nama + NIM -->
    <div class="flex items-center gap-3">
      <!-- Avatar: foto bila ada, fallback inisial dengan gradasi slate -->
      <div class="shrink-0">
        <img
          v-if="member.foto_url"
          :src="member.foto_url"
          :alt="member.nama"
          class="w-12 h-12 rounded-full object-cover border-2 border-default/50"
          loading="lazy"
          decoding="async"
          width="48"
          height="48"
        >
        <div
          v-else
          class="w-12 h-12 rounded-full flex items-center justify-center font-display font-bold text-sm text-white bg-linear-to-br from-slate-500 to-slate-700 border-2 border-default/50"
        >
          {{ initials }}
        </div>
      </div>

      <div class="flex-1 min-w-0">
        <h2 class="font-semibold text-sm line-clamp-2" :title="member.nama">{{ member.nama }}</h2>
        <p class="font-mono tracking-wide text-xs text-muted mt-0.5">{{ member.nim || '-' }}</p>
      </div>
    </div>

    <!-- Footer: garis pemisah tipis + aksi salin email + label status -->
    <div class="mt-3 pt-3 border-t border-default/40 flex items-center justify-between gap-2">
      <UButton
        v-if="member.email"
        :label="copied ? 'Tersalin!' : 'Kontak Email'"
        :icon="copied ? 'i-lucide-check-check' : 'i-lucide-mail'"
        :color="copied ? 'success' : 'neutral'"
        :variant="copied ? 'soft' : 'ghost'"
        size="sm"
        @click.stop="copyEmail"
      />
      <span v-else class="text-xs text-muted/60">Email tidak tersedia</span>

      <!-- Badge status "aktif": chip success statis, tanpa kedip -->
      <span
        v-if="isActive"
        class="accent inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
        :style="{ '--accent': 'var(--ui-color-success-500)' }"
      >
        <span class="inline-flex rounded-full h-1.5 w-1.5" :style="{ backgroundColor: 'var(--ui-color-success-500)' }" />
        Aktif
      </span>
      <UBadge
        v-else
        :label="statusLabel"
        color="warning"
        variant="subtle"
        size="xs"
      />
    </div>
  </UCard>

  <UModal v-model:open="detailOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon name="i-lucide-user" class="text-xl" />
              </div>
              <div class="min-w-0">
                <h3 class="font-bold text-lg text-default leading-snug wrap-anywhere">{{ member.nama }}</h3>
                <p class="text-xs text-muted">Detail anggota kelas</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" aria-label="Tutup" @click="detailOpen = false" />
          </div>

          <!-- Body -->
          <div class="space-y-4">
            <div class="flex items-center gap-3">
              <button
                v-if="member.foto_url"
                type="button"
                class="group relative shrink-0 cursor-zoom-in rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                title="Lihat foto profil"
                :aria-label="`Lihat foto profil ${member.nama}`"
                @click.stop="photoOpen = true"
              >
                <img
                  :src="member.foto_url"
                  :alt="member.nama"
                  class="w-16 h-16 rounded-full object-cover border-2 border-default/50 transition-all group-hover:border-primary/60 group-hover:brightness-90"
                >
                <span class="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-elevated border border-default text-primary shadow-sm">
                  <UIcon name="i-lucide-zoom-in" class="text-xs" />
                </span>
              </button>
              <div v-else class="w-16 h-16 rounded-full flex items-center justify-center font-display font-bold text-base text-white bg-linear-to-br from-slate-500 to-slate-700 border-2 border-default/50">
                {{ initials }}
              </div>
              <div class="min-w-0">
                <p class="font-semibold text-default wrap-anywhere">{{ member.nama }}</p>
                <p class="font-mono tracking-wide text-xs text-muted mt-0.5">{{ member.nim || '-' }}</p>
              </div>
            </div>

            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt class="text-xs text-muted">Nama</dt>
                <dd class="text-default font-medium wrap-anywhere">{{ member.nama || '-' }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted">NIM</dt>
                <dd class="text-default font-medium font-mono">{{ member.nim || '-' }}</dd>
              </div>
              <div class="sm:col-span-2 min-w-0">
                <dt class="text-xs text-muted">Email</dt>
                <dd class="text-default font-medium truncate" :title="member.email || undefined">{{ member.email || '-' }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted">Jurusan</dt>
                <dd class="text-default font-medium wrap-anywhere">{{ jurusanLabel }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted">Program Studi</dt>
                <dd class="text-default font-medium wrap-anywhere">{{ programStudiLabel }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted">Status</dt>
                <dd class="text-default font-medium">
                  <span v-if="isActive" class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium accent" :style="{ '--accent': 'var(--ui-color-success-500)' }">
                    <span class="inline-flex rounded-full h-1.5 w-1.5" :style="{ backgroundColor: 'var(--ui-color-success-500)' }" />
                    Aktif
                  </span>
                  <UBadge v-else :label="statusLabel" color="warning" variant="subtle" size="xs" />
                </dd>
              </div>
            </dl>
          </div>

          <!-- Footer -->
          <div class="flex items-center justify-end pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Tutup" size="md" class="rounded-xl px-4" @click="detailOpen = false" />
          </div>
        </div>
      </template>
  </UModal>

  <UModal v-model:open="photoOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
    <template #content>
      <div class="p-3 sm:p-4 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl">
        <img
          v-if="member.foto_url"
          :src="member.foto_url"
          :alt="`Foto profil ${member.nama}`"
          class="mx-auto block h-auto max-h-[78vh] w-auto max-w-full rounded-xl object-contain"
        >
        <div class="flex items-center justify-between gap-3 pt-3">
          <p class="min-w-0 truncate text-sm font-medium">{{ member.nama }}</p>
          <UButton variant="outline" color="neutral" label="Tutup" size="sm" class="rounded-lg" @click="photoOpen = false" />
        </div>
      </div>
    </template>
  </UModal>
</template>
