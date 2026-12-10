<script setup lang="ts">
import { ref } from 'vue'
import { useSeoMeta } from '#app'
import { isHttpUrl } from '~/utils/url'

useSeoMeta({
  title: 'Ajukan Galeri - Magyasaka',
  description: 'Kirim pengajuan album galeri untuk ditinjau pengurus Magyasaka.'
})

const client = useSupabaseClient()

const emptyForm = () => ({
  nama: '',
  deskripsi: '',
  tanggal_kegiatan: '',
  media_urls: '',
  pengaju_nama: '',
  website: '' // honeypot, harus tetap kosong
})

const form = ref(emptyForm())
const loading = ref(false)
const errorMsg = ref('')
const submitted = ref(false)

const splitList = (value: string) => value.split(',').map(v => v.trim()).filter(Boolean)

function showError(message: string) {
  errorMsg.value = message
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

function resetForm() {
  form.value = emptyForm()
  errorMsg.value = ''
  submitted.value = false
}

async function submit() {
  if (loading.value) return
  errorMsg.value = ''

  const missing: string[] = []
  if (!form.value.nama.trim()) missing.push('Nama album')
  if (!form.value.pengaju_nama.trim()) missing.push('Nama pengaju')
  if (missing.length) {
    showError(`Wajib diisi: ${missing.join(', ')}.`)
    return
  }
  if (form.value.nama.trim().length < 3) {
    showError('Nama album minimal 3 karakter.')
    return
  }

  const mediaLinks = splitList(form.value.media_urls)
  if (mediaLinks.some(url => !isHttpUrl(url))) {
    showError('Semua link media harus diawali http:// atau https://.')
    return
  }
  if (mediaLinks.length > 10) {
    showError('Link media maksimal 10.')
    return
  }

  // Bot biasanya mengisi kolom tersembunyi. Pura-pura berhasil, jangan simpan.
  if (form.value.website.trim()) {
    submitted.value = true
    return
  }

  loading.value = true
  try {
    const { error } = await client.from('galeri_submissions').insert({
      nama: form.value.nama.trim(),
      deskripsi: form.value.deskripsi.trim() || null,
      tanggal_kegiatan: form.value.tanggal_kegiatan || null,
      media_urls: mediaLinks,
      pengaju_nama: form.value.pengaju_nama.trim()
    })
    if (error) throw error
    submitted.value = true
  } catch (e: any) {
    errorMsg.value = e?.message || 'Gagal mengirim pengajuan. Coba lagi.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UContainer class="py-8">
    <div class="mx-auto max-w-3xl">
      <div class="mb-6">
        <UButton to="/galeri" variant="ghost" color="neutral" icon="i-lucide-arrow-left" label="Kembali ke Galeri" size="sm" class="-ml-2" />
        <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2 mt-3">
          <UIcon name="i-lucide-image-plus" class="text-primary" />
          Ajukan Galeri
        </h1>
        <p class="text-muted mt-2">
          Kirim link foto/video kegiatan. Pengurus akan meninjau, memilih media, lalu mengunggahnya ke album galeri.
        </p>
      </div>

      <UCard v-if="errorMsg" class="mb-4 border-error/50 bg-error/10" role="alert">
        <p class="text-sm text-error whitespace-pre-line">{{ errorMsg }}</p>
      </UCard>

      <UCard v-if="submitted" class="text-center py-10">
        <UIcon name="i-lucide-circle-check" class="text-4xl text-primary mx-auto mb-3" />
        <h2 class="text-lg font-semibold">Pengajuan terkirim</h2>
        <p class="mx-auto mt-2 max-w-md text-sm text-muted">
          Terima kasih. Pengurus akan meninjau pengajuan galeri terlebih dahulu; media dari link yang Anda sertakan akan ditambahkan oleh admin.
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
          <UButton to="/galeri" label="Kembali ke Galeri" icon="i-lucide-image" />
          <UButton variant="outline" color="neutral" label="Kirim Lagi" icon="i-lucide-refresh-cw" @click="resetForm" />
        </div>
      </UCard>

      <form v-else class="space-y-4" @submit.prevent="submit">
        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Data Kegiatan</h2>
              <p class="text-xs text-muted mt-0.5">Isi data singkat. Admin akan melengkapi cover dan media album.</p>
            </div>
          </template>

          <div class="space-y-4">
            <div>
              <label for="galeri_nama" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Album <span class="text-error" aria-hidden="true">*</span></label>
              <UInput id="galeri_nama" v-model="form.nama" placeholder="Contoh: Makrab Magyasaka 2024" size="md" class="w-full" maxlength="120" />
            </div>
            <div>
              <label for="galeri_deskripsi" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Album</label>
              <UTextarea id="galeri_deskripsi" v-model="form.deskripsi" placeholder="Tuliskan cerita singkat tentang kegiatan ini..." :rows="3" size="md" class="w-full" maxlength="600" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tanggal Kegiatan</label>
              <DateTimeField v-model="form.tanggal_kegiatan" date-only placeholder="Pilih tanggal kegiatan" />
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Media</h2>
              <p class="text-xs text-muted mt-0.5">Opsional. Tempel link dari Google Drive, Imgur, YouTube, atau layanan lain.</p>
            </div>
          </template>

          <div>
            <label for="galeri_media_urls" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Link Media</label>
            <UInput id="galeri_media_urls" v-model="form.media_urls" placeholder="https://drive.google.com/cover, https://drive.google.com/screenshot, https://youtu.be/demo" size="md" class="w-full" maxlength="3000" />
            <p class="text-xs text-muted mt-1">
              Bisa berisi gambar cover, foto pendukung, dan video demo. Pisahkan dengan koma (maksimal 10 link).
            </p>
            <p class="mt-3 rounded-lg border border-default/30 bg-default/40 p-2.5 text-xs text-muted">
              Pengurus akan mengunduh/memeriksa media dari link ini. Pastikan link bisa dibuka tanpa login.
            </p>
            <p v-if="!splitList(form.media_urls).length" class="mt-3 flex items-center gap-1.5 text-xs text-primary" role="note">
              <UIcon name="i-lucide-sparkles" class="shrink-0" />
              <span>Jika tidak mengirimkan gambar/media, cover album akan di-generate menggunakan AI.</span>
            </p>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Data Pengaju</h2>
              <p class="text-xs text-muted mt-0.5">Cukup nama. Pengurus sudah memiliki kontak WA/email jika ada yang perlu dikonfirmasi.</p>
            </div>
          </template>

          <div>
            <label for="galeri_pengaju_nama" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Anda <span class="text-error" aria-hidden="true">*</span></label>
            <UInput id="galeri_pengaju_nama" v-model="form.pengaju_nama" placeholder="Nama lengkap" size="md" class="w-full" maxlength="120" autocomplete="name" />
          </div>

          <!-- Honeypot anti-bot: disembunyikan dari pengguna dan pembaca layar. -->
          <div class="hidden" aria-hidden="true">
            <label for="galeri_website_hp">Website</label>
            <input id="galeri_website_hp" v-model="form.website" type="text" tabindex="-1" autocomplete="off" />
          </div>
        </UCard>

        <div class="flex flex-wrap items-center justify-end gap-3">
          <UButton to="/galeri" variant="outline" color="neutral" label="Batal" size="md" />
          <UButton type="submit" :loading="loading" label="Kirim Pengajuan" icon="i-lucide-send" size="md" />
        </div>
      </form>
    </div>
  </UContainer>
</template>
