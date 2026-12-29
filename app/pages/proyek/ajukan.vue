<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSeoMeta } from '#app'
import { projectKategoriOptions } from '~/utils/project'
import { isHttpUrl } from '~/utils/url'

useSeoMeta({
  title: 'Ajukan Proyek - Magyasaka',
  description: 'Kirim usulan karya proyek untuk ditinjau pengurus Magyasaka.'
})

const emptyForm = () => ({
  nama: '',
  kategori: [] as string[],
  deskripsi: '',
  detail: '',
  teknologi: '',
  anggota: '',
  repo_url: '',
  website_url: '',
  demo_url: '',
  media_urls: '',
  tanggal_selesai: '',
  pengaju_nama: '',
  website: '' // honeypot, harus tetap kosong
})

const form = ref(emptyForm())
const loading = ref(false)
const errorMsg = ref('')
const submitted = ref(false)
const confirmOpen = ref(false)

const splitList = (value: string) => value.split(',').map(v => v.trim()).filter(Boolean)

function showError(message: string) {
  errorMsg.value = message
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

function resetForm() {
  form.value = emptyForm()
  errorMsg.value = ''
  submitted.value = false
  confirmOpen.value = false
}

// Ringkasan untuk konfirmasi sebelum kirim; baris kosong disembunyikan.
const ringkasan = computed(() => {
  const mediaCount = splitList(form.value.media_urls).length
  return [
    ['Nama Proyek', form.value.nama.trim()],
    ['Kategori', form.value.kategori.join(', ')],
    ['Deskripsi Singkat', form.value.deskripsi.trim()],
    ['Deskripsi Lengkap', form.value.detail.trim()],
    ['Teknologi / Stack', splitList(form.value.teknologi).join(', ')],
    ['Anggota Tim', splitList(form.value.anggota).join(', ')],
    ['Tanggal Selesai', formatDateId(form.value.tanggal_selesai)],
    ['Repository', form.value.repo_url.trim()],
    ['Website', form.value.website_url.trim()],
    ['Live Demo', form.value.demo_url.trim()],
    ['Media', mediaCount ? `${mediaCount} link` : 'Tidak ada — cover dibuat AI'],
    ['Pengaju', form.value.pengaju_nama.trim()]
  ].filter(([, value]) => value)
})

// Validasi dulu; data baru dikirim setelah pengaju menyetujui ringkasan.
function submit() {
  if (loading.value) return
  errorMsg.value = ''

  const missing: string[] = []
  if (!form.value.nama.trim()) missing.push('Nama proyek')
  if (!form.value.kategori.length) missing.push('Kategori')
  if (!form.value.deskripsi.trim()) missing.push('Deskripsi singkat')
  if (!splitList(form.value.teknologi).length) missing.push('Teknologi / stack')
  if (!splitList(form.value.anggota).length) missing.push('Anggota tim')
  if (!form.value.pengaju_nama.trim()) missing.push('Nama pengaju')
  if (missing.length) {
    showError(`Wajib diisi: ${missing.join(', ')}.`)
    return
  }
  if (form.value.nama.trim().length < 3) {
    showError('Nama proyek minimal 3 karakter.')
    return
  }
  if (form.value.deskripsi.trim().length < 10) {
    showError('Deskripsi singkat minimal 10 karakter.')
    return
  }

  const ringkas = (value: string) => {
    const text = value.trim()
    return JSON.stringify(text.length > 80 ? `${text.slice(0, 80)}…` : text)
  }
  const invalidLinks: string[] = ([
    ['repo_url', 'Repository'],
    ['website_url', 'Website'],
    ['demo_url', 'Live Demo']
  ] as const)
    .filter(([key]) => form.value[key].trim() && !isHttpUrl(form.value[key]))
    .map(([key, label]) => `${label} (${ringkas(form.value[key])})`)
  const mediaLinks = splitList(form.value.media_urls)
  const invalidMedia = mediaLinks.find(url => !isHttpUrl(url))
  if (invalidMedia) invalidLinks.push(`Media (${ringkas(invalidMedia)})`)
  if (mediaLinks.length > 10) {
    showError('Link media maksimal 10.')
    return
  }
  if (invalidLinks.length) {
    showError(`Link belum valid pada field: ${invalidLinks.join(', ')}. Gunakan URL lengkap yang diawali http:// atau https://, contoh: https://contoh.com.`)
    return
  }

  // Bot biasanya mengisi kolom tersembunyi. Pura-pura berhasil, jangan simpan.
  if (form.value.website.trim()) {
    submitted.value = true
    return
  }

  confirmOpen.value = true
}

async function confirmSubmit() {
  if (loading.value) return
  loading.value = true
  try {
    const mediaLinks = splitList(form.value.media_urls)
    await $fetch('/api/public/project-submissions', {
      method: 'POST',
      body: {
        nama: form.value.nama.trim(),
        kategori: form.value.kategori,
        deskripsi: form.value.deskripsi.trim(),
        detail: form.value.detail.trim() || null,
        teknologi: splitList(form.value.teknologi),
        anggota: splitList(form.value.anggota),
        repo_url: form.value.repo_url.trim() || null,
        website_url: form.value.website_url.trim() || null,
        demo_url: form.value.demo_url.trim() || null,
        media_urls: mediaLinks,
        tanggal_selesai: form.value.tanggal_selesai || null,
        pengaju_nama: form.value.pengaju_nama.trim(),
        website: form.value.website
      }
    })
    confirmOpen.value = false
    submitted.value = true
  } catch (e: any) {
    errorMsg.value = e?.data?.statusMessage || e?.data?.message || 'Gagal mengirim pengajuan. Coba lagi.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UContainer class="py-8">
    <div class="mx-auto max-w-3xl">
      <div class="mb-6">
        <UButton to="/proyek" variant="ghost" color="neutral" icon="i-lucide-arrow-left" label="Kembali ke Proyek" size="sm" class="-ml-2" />
        <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2 mt-3">
          <UIcon name="i-lucide-send" class="text-primary" />
          Ajukan Proyek
        </h1>
        <p class="text-muted mt-1">
          Usulkan karya proyek kelas. Pengurus akan meninjau sebelum proyek tampil di katalog.
        </p>
      </div>

      <UCard v-if="submitted">
        <div class="py-8 text-center">
          <div class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/10 text-success">
            <UIcon name="i-lucide-check" class="text-3xl" />
          </div>
          <h2 class="text-lg font-semibold">Pengajuan terkirim</h2>
          <p class="mx-auto mt-2 max-w-md text-sm text-muted">
            Terima kasih. Pengurus akan meninjau data proyek terlebih dahulu; media dari link
            yang Anda sertakan akan ditambahkan oleh admin saat proyek dipublikasikan.
          </p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <UButton to="/proyek" label="Kembali ke Proyek" icon="i-lucide-folder-code" />
            <UButton variant="outline" color="neutral" label="Kirim pengajuan lain" icon="i-lucide-plus" @click="resetForm" />
          </div>
        </div>
      </UCard>

      <form v-else class="space-y-4" @submit.prevent="submit">
        <UAlert
          v-if="errorMsg"
          color="error"
          icon="i-lucide-alert-circle"
          :description="errorMsg"
        />

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Informasi Proyek</h2>
              <p class="text-xs text-muted mt-0.5">Tanda * wajib diisi.</p>
            </div>
          </template>

          <div class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="nama" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Proyek <span class="text-error" aria-hidden="true">*</span></label>
                <UInput id="nama" v-model="form.nama" placeholder="Contoh: Sistem Monitoring IoT Smart Farm" size="md" class="w-full" maxlength="120" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Kategori <span class="text-error" aria-hidden="true">*</span></label>
                <USelectMenu
                  v-model="form.kategori"
                  :items="projectKategoriOptions"
                  value-key="value"
                  multiple
                  placeholder="Pilih kategori"
                  size="md"
                  class="w-full"
                  aria-label="Kategori proyek"
                />
              </div>
            </div>

            <div>
              <label for="deskripsi" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Singkat <span class="text-error" aria-hidden="true">*</span></label>
              <UTextarea id="deskripsi" v-model="form.deskripsi" placeholder="Penjelasan singkat 1-2 kalimat untuk kartu proyek..." :rows="2" size="md" class="w-full" maxlength="600" />
            </div>

            <div>
              <label for="detail" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Lengkap</label>
              <UTextarea id="detail" v-model="form.detail" placeholder="Detail arsitektur, fitur utama, dan tujuan proyek (opsional)..." :rows="4" size="md" class="w-full" maxlength="5000" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="teknologi" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Teknologi / Stack <span class="text-error" aria-hidden="true">*</span></label>
                <UInput id="teknologi" v-model="form.teknologi" placeholder="Vue, Nuxt, Tailwind, Supabase" size="md" class="w-full" maxlength="1000" />
                <p class="text-xs text-muted mt-1">Pisahkan dengan koma.</p>
              </div>
              <div>
                <label for="anggota" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Anggota Tim <span class="text-error" aria-hidden="true">*</span></label>
                <UInput id="anggota" v-model="form.anggota" placeholder="Nama 1, Nama 2, Nama 3" size="md" class="w-full" maxlength="1000" />
                <p class="text-xs text-muted mt-1">Nama lengkap, pisahkan dengan koma.</p>
              </div>
            </div>

            <div class="sm:max-w-xs">
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tanggal Selesai</label>
              <DateTimeField v-model="form.tanggal_selesai" date-only placeholder="Pilih tanggal selesai" />
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Tautan Karya</h2>
              <p class="text-xs text-muted mt-0.5">Semua opsional. Isi jika sudah ada.</p>
            </div>
          </template>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label for="repo" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Repository</label>
              <UInput id="repo" v-model="form.repo_url" placeholder="https://github.com/..." size="md" class="w-full" inputmode="url" maxlength="500" />
            </div>
            <div>
              <label for="website" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Website</label>
              <UInput id="website" v-model="form.website_url" placeholder="https://..." size="md" class="w-full" inputmode="url" maxlength="500" />
            </div>
            <div>
              <label for="demo" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Live Demo</label>
              <UInput id="demo" v-model="form.demo_url" placeholder="https://..." size="md" class="w-full" inputmode="url" maxlength="500" />
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Media</h2>
              <p class="text-xs text-muted mt-0.5">Opsional. Tempel link media dari Google Drive, Imgur, YouTube, atau layanan lain.</p>
            </div>
          </template>

          <div>
            <label for="media_urls" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Link Media</label>
            <UInput id="media_urls" v-model="form.media_urls" placeholder="https://drive.google.com/cover, https://drive.google.com/screenshot, https://youtu.be/demo" size="md" class="w-full" maxlength="3000" />
            <p class="text-xs text-muted mt-1">
              Bisa berisi gambar cover, screenshot/foto pendukung, dan video demo. Pisahkan dengan koma (maksimal 10 link).
            </p>
            <p class="mt-3 rounded-lg border border-default/30 bg-default/40 p-2.5 text-xs text-muted">
              Pengurus akan mengunduh/memeriksa media dari link ini lalu mengunggahnya ke proyek. Pastikan link bisa dibuka tanpa login.
            </p>
            <p v-if="!splitList(form.media_urls).length" class="mt-3 flex items-center gap-1.5 text-xs text-primary" role="note">
              <UIcon name="i-lucide-sparkles" class="shrink-0" />
              <span>Jika tidak mengirimkan gambar/media, cover proyek akan di-generate menggunakan AI.</span>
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
            <label for="pengaju_nama" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Anda <span class="text-error" aria-hidden="true">*</span></label>
            <UInput id="pengaju_nama" v-model="form.pengaju_nama" placeholder="Nama lengkap" size="md" class="w-full" maxlength="120" autocomplete="name" />
          </div>

          <!-- Honeypot anti-bot: disembunyikan dari pengguna dan pembaca layar. -->
          <div class="hidden" aria-hidden="true">
            <label for="website_hp">Website</label>
            <input id="website_hp" v-model="form.website" type="text" tabindex="-1" autocomplete="off" />
          </div>
        </UCard>

        <div class="flex flex-wrap items-center justify-end gap-3">
          <UButton to="/proyek" variant="outline" color="neutral" label="Batal" size="md" />
          <UButton type="submit" :loading="loading" label="Kirim Pengajuan" icon="i-lucide-send" size="md" />
        </div>
      </form>

      <UModal v-model:open="confirmOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-lg' }">
        <template #content>
          <div class="p-6 sm:p-7 space-y-4 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div class="flex items-center justify-between pb-3 border-b border-default/30">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                  <UIcon name="i-lucide-clipboard-check" class="text-xl" />
                </div>
                <div>
                  <h3 class="font-bold text-lg text-default leading-snug">Periksa Data Proyek</h3>
                  <p class="text-xs text-muted">Belum terkirim sampai Anda menekan tombol kirim.</p>
                </div>
              </div>
              <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="confirmOpen = false" />
            </div>

            <UAlert v-if="errorMsg" color="error" icon="i-lucide-alert-circle" :description="errorMsg" />

            <dl class="space-y-2.5 text-sm">
              <div v-for="[label, value] in ringkasan" :key="label" class="flex gap-3">
                <dt class="w-28 sm:w-32 shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">{{ label }}</dt>
                <dd class="min-w-0 flex-1 text-default wrap-anywhere whitespace-pre-line">{{ value }}</dd>
              </div>
            </dl>

            <p class="text-xs text-muted rounded-xl border border-default/30 bg-default/40 p-3">
              Sudah yakin data di atas benar? Setelah terkirim, perubahan harus lewat pengurus.
              Tekan <span class="font-medium text-default">Periksa Lagi</span> jika masih ingin mengedit.
            </p>

            <div class="flex flex-wrap justify-end gap-2 pt-1">
              <UButton variant="outline" color="neutral" icon="i-lucide-pencil" label="Periksa Lagi" @click="confirmOpen = false" />
              <UButton :loading="loading" icon="i-lucide-send" label="Ya, Kirim Pengajuan" @click="confirmSubmit" />
            </div>
          </div>
        </template>
      </UModal>
    </div>
  </UContainer>
</template>
