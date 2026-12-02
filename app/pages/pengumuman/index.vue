<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAnnouncements } from '~/composables/useData'
import { parseDescription } from '~/utils/description'
import { announcementColors } from '~/utils/announcement'
import { formatDateId } from '~/utils/date'

useSeoMeta({ title: 'Pengumuman - Magyasaka' })

const { data: announcements, status } = useAnnouncements()

// Arsip: tampilkan bertahap supaya halaman tidak panjang sejak awal di mobile.
const STEP = 10
const visibleCount = ref(STEP)
const list = computed(() => announcements.value || [])
const visible = computed(() => list.value.slice(0, visibleCount.value))
const remaining = computed(() => Math.max(list.value.length - visibleCount.value, 0))
</script>

<template>
  <UContainer class="py-8">
    <div class="mb-8">
      <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2">
        <UIcon name="i-lucide-megaphone" class="text-primary" />
        Pengumuman
      </h1>
      <p class="text-muted mt-1">Semua pengumuman kelas, terbaru di atas.</p>
    </div>

    <div v-if="status === 'pending' && !list.length" class="space-y-4">
      <USkeleton v-for="i in 3" :key="i" class="h-24 rounded-xl" />
    </div>

    <div v-else-if="!list.length" class="text-center py-16 border-y border-default">
      <UIcon name="i-lucide-megaphone" class="text-3xl text-muted mb-2" />
      <p class="text-muted text-sm">Belum ada pengumuman.</p>
    </div>

    <template v-else>
      <div class="divide-y divide-default">
        <article v-for="announcement in visible" :key="announcement.id" class="py-5 flex items-start gap-4">
          <div class="accent w-10 h-10 rounded-md flex items-center justify-center shrink-0" :style="{ '--accent': 'var(--ui-color-primary)' }">
            <UIcon name="i-lucide-megaphone" class="text-lg" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 mb-1">
              <h2 class="font-display font-semibold text-sm sm:text-base">{{ announcement.judul }}</h2>
              <span v-if="announcement.is_pinned" class="text-primary inline-flex items-center">
                <UIcon name="i-lucide-pin" class="text-sm" />
                <span class="sr-only">Disematkan</span>
              </span>
            </div>
            <div class="text-sm text-muted space-y-1">
              <template v-for="(block, bi) in parseDescription(announcement.konten)" :key="bi">
                <ul v-if="block.type === 'ul'" class="list-disc pl-4 space-y-1">
                  <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                </ul>
                <ol v-else-if="block.type === 'ol'" class="list-decimal pl-4 space-y-1">
                  <li v-for="(item, ii) in block.items" :key="ii">{{ item }}</li>
                </ol>
                <p v-else class="whitespace-pre-wrap">{{ block.text }}</p>
              </template>
            </div>
            <div class="flex flex-wrap items-center gap-3 mt-2">
              <UBadge
                :label="announcement.kategori || 'umum'"
                :color="announcementColors[announcement.kategori || 'umum'] || 'neutral'"
                variant="outline"
                size="sm"
                class="capitalize"
              />
              <span class="text-xs text-muted">{{ formatDateId(announcement.created_at) }} • {{ announcement.penulis }}</span>
            </div>
          </div>
        </article>
      </div>

      <div v-if="remaining" class="mt-8 flex justify-center">
        <UButton
          variant="outline"
          color="neutral"
          icon="i-lucide-chevron-down"
          :label="`Muat lebih banyak (${remaining} lagi)`"
          @click="visibleCount += STEP"
        />
      </div>
    </template>
  </UContainer>
</template>
