<script setup lang="ts">
import { computed } from 'vue'
import { reloadNuxtApp, useHead } from '#app'

const props = defineProps<{
  error: { statusCode?: number; statusMessage?: string; message?: string }
}>()

const isNotFound = computed(() => props.error?.statusCode === 404)
const isMaintenance = computed(() => props.error?.statusCode === 503)

useHead({
  title: computed(() => isMaintenance.value ? 'Sedang Pemeliharaan - Magyasaka' : 'Terjadi Kesalahan - Magyasaka')
})
</script>

<template>
  <div class="min-h-screen flex items-center justify-center px-4 sm:px-6 py-12 bg-default">
    <!-- Mode pemeliharaan: satu kartu simetris, tanpa navbar/footer. -->
    <div v-if="isMaintenance" class="w-full max-w-md text-center">
      <div class="maint-enter rounded-2xl border border-default/60 bg-elevated/90 backdrop-blur-md shadow-xl p-8 sm:p-10">
        <div class="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center">
          <span class="maint-halo" aria-hidden="true" />
          <div class="maint-crest relative">
            <MagyasakaCrest :size="48" class="text-highlighted" />
          </div>
        </div>
        <UBadge
          color="warning"
          variant="subtle"
          size="md"
          class="mb-4"
        >
          <span class="maint-dot" aria-hidden="true" />
          Mode Pemeliharaan
        </UBadge>
        <h1 class="font-display text-2xl sm:text-3xl font-extrabold tracking-[-0.02em] mb-3">
          Website sedang dalam perawatan
        </h1>
        <p class="text-sm text-muted mb-7">
          Kami sedang melakukan pembaruan agar portal Magyasaka berjalan lebih baik.
          Silakan kembali beberapa saat lagi.
        </p>
        <UButton
          label="Coba lagi"
          icon="i-lucide-refresh-cw"
          size="lg"
          class="w-full sm:w-auto justify-center"
          @click="reloadNuxtApp()"
        />
      </div>
    </div>

    <UContainer v-else class="py-20 text-center">
      <UIcon
        :name="isNotFound ? 'i-lucide-file-x' : 'i-lucide-circle-alert'"
        class="text-6xl text-muted mb-6"
      />
      <h1 class="text-4xl font-bold mb-3">
        {{ isNotFound ? 'Halaman Tidak Ditemukan' : 'Terjadi Kesalahan' }}
      </h1>
      <p class="text-muted mb-6">
        {{ isNotFound
          ? 'Halaman yang Anda cari mungkin sudah dipindahkan atau tidak tersedia.'
          : (error.statusMessage || error.message || 'Terjadi kesalahan saat memuat halaman.') }}
      </p>
      <div class="flex flex-wrap gap-3 justify-center">
        <UButton to="/" label="Kembali ke Beranda" />
        <UButton
          v-if="isNotFound"
          to="/galeri"
          label="Lihat Galeri"
          variant="outline"
        />
        <UButton
          label="Coba lagi"
          icon="i-lucide-refresh-cw"
          variant="outline"
          @click="reloadNuxtApp()"
        />
      </div>
    </UContainer>
  </div>
</template>
