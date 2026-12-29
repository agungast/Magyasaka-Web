<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSeoMeta } from '#app'
import { isGoogleDriveUrl } from '~/utils/url'

type MediaMethod = 'drive' | 'whatsapp'

useSeoMeta({
  title: 'Ajukan Galeri - Magyasaka',
  description: 'Kirim foto/video kegiatan lewat Google Drive atau WhatsApp untuk album Galeri Magyasaka.'
})

const client = useSupabaseClient()

// Tabel albums bisa dibaca publik; dipakai untuk pilihan "Tambahkan ke Album yang Ada".
const { data: albums } = useAsyncData('galeri-album-options', async () => {
  const { data, error } = await client.from('albums').select('id, nama, tanggal_kegiatan').order('tanggal_kegiatan', { ascending: false })
  if (error) {
    console.error('Gagal memuat pilihan album:', error.message)
    return []
  }
  return (data || []) as { id: string; nama: string; tanggal_kegiatan?: string | null }[]
})

const albumOptions = computed(() => (albums.value || []).map(a => ({
  label: a.tanggal_kegiatan ? `${a.nama} (${a.tanggal_kegiatan.slice(0, 4)})` : a.nama,
  value: a.id
})))

const emptyForm = () => ({
  album_mode: 'baru' as 'baru' | 'ada',
  nama: '',
  existing_album_id: '',
  deskripsi: '',
  tanggal_kegiatan: '',
  media_method: 'drive' as MediaMethod,
  media_urls: '',
  pengaju_nama: '',
  website: '' // honeypot, harus tetap kosong
})

const albumModeOptions = [
  { label: 'Album Baru', value: 'baru', description: 'Buat album baru dari media yang dikirim.', icon: 'i-lucide-folder-plus' },
  { label: 'Tambahkan ke Album yang Ada', value: 'ada', description: 'Pilih album yang sudah tampil di Galeri.', icon: 'i-lucide-folder-input' }
]

const form = ref(emptyForm())
const loading = ref(false)
const errorMsg = ref('')
const submitted = ref(false)

const mediaMethodOptions = [
  { label: 'Google Drive', value: 'drive', description: 'Tempel link Drive yang bisa diakses publik.', icon: 'i-lucide-hard-drive' },
  { label: 'WhatsApp', value: 'whatsapp', description: 'Kirim foto/video langsung ke Agung.', icon: 'i-simple-icons-whatsapp' }
]

// Nama album yang dipakai di pesan WhatsApp dan hasil akhir.
const targetAlbumName = computed(() => {
  if (form.value.album_mode === 'ada') {
    return (albums.value || []).find(a => a.id === form.value.existing_album_id)?.nama || ''
  }
  return form.value.nama.trim()
})

// wa.me tanpa nomor membuka pemilih kontak; pengguna memilih Agung sendiri.
const waUrl = computed(() => {
  const album = targetAlbumName.value || 'kegiatan Magyasaka'
  const pengirim = form.value.pengaju_nama.trim()
  const text = `Halo Agung, ${pengirim ? `saya ${pengirim}. ` : ''}Saya ingin mengirim foto/video untuk album Galeri "${album}".`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
})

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

  const isDrive = form.value.media_method === 'drive'
  const mediaLinks = isDrive ? splitList(form.value.media_urls) : []
  const isExistingAlbum = form.value.album_mode === 'ada'
  const targetAlbum = isExistingAlbum ? (albums.value || []).find(a => a.id === form.value.existing_album_id) : null
  const missing: string[] = []
  if (isExistingAlbum) {
    if (!form.value.existing_album_id) missing.push('Album tujuan')
  } else if (!form.value.nama.trim()) {
    missing.push('Nama album')
  }
  if (isDrive && !mediaLinks.length) missing.push('Link Google Drive')
  if (!form.value.pengaju_nama.trim()) missing.push('Nama pengaju')
  if (missing.length) {
    showError(`Wajib diisi: ${missing.join(', ')}.`)
    return
  }
  if (isExistingAlbum && !targetAlbum) {
    showError('Album tujuan tidak ditemukan. Muat ulang halaman lalu pilih ulang album.')
    return
  }
  if (!isExistingAlbum && form.value.nama.trim().length < 3) {
    showError('Nama album minimal 3 karakter.')
    return
  }

  if (isDrive) {
    if (mediaLinks.length > 10) {
      showError('Link media maksimal 10.')
      return
    }
    if (mediaLinks.some(url => !isGoogleDriveUrl(url))) {
      showError('Link media harus berupa link Google Drive (https://drive.google.com/...).')
      return
    }
  }

  // Bot biasanya mengisi kolom tersembunyi. Pura-pura berhasil, jangan simpan.
  if (form.value.website.trim()) {
    submitted.value = true
    return
  }

  loading.value = true
  try {
    await $fetch('/api/public/galeri-submissions', {
      method: 'POST',
      body: {
        // nama wajib diisi (NOT NULL): untuk album lama pakai nama album yang dipilih.
        nama: isExistingAlbum ? targetAlbum!.nama : form.value.nama.trim(),
        deskripsi: isExistingAlbum ? null : form.value.deskripsi.trim() || null,
        tanggal_kegiatan: isExistingAlbum ? null : form.value.tanggal_kegiatan || null,
        existing_album_id: isExistingAlbum ? targetAlbum!.id : null,
        media_method: form.value.media_method,
        media_urls: mediaLinks,
        pengaju_nama: form.value.pengaju_nama.trim(),
        website: form.value.website
      }
    })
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
        <UButton to="/galeri" variant="ghost" color="neutral" icon="i-lucide-arrow-left" label="Kembali ke Galeri" size="sm" class="-ml-2" />
        <h1 class="text-2xl md:text-3xl font-bold flex items-center gap-2 mt-3">
          <UIcon name="i-lucide-image-plus" class="text-primary" />
          Ajukan Galeri
        </h1>
        <p class="text-muted mt-2">
          Kirim foto/video kegiatan lewat Google Drive atau WhatsApp ke Agung. Pengurus akan meninjau dan menambahkannya ke album Galeri.
        </p>
      </div>

      <UCard v-if="errorMsg" class="mb-4 border-error/50 bg-error/10" role="alert">
        <p class="text-sm text-error whitespace-pre-line">{{ errorMsg }}</p>
      </UCard>

      <UCard v-if="submitted" class="text-center py-10">
        <UIcon name="i-lucide-circle-check" class="text-4xl text-primary mx-auto mb-3" />
        <h2 class="text-lg font-semibold">Pengajuan terkirim</h2>
        <p v-if="form.media_method === 'whatsapp'" class="mx-auto mt-2 max-w-md text-sm text-muted">
          Data pengajuan sudah dikirim. Sekarang kirim foto/video ke Agung lewat WhatsApp agar pengurus dapat menambahkannya ke
          {{ form.album_mode === 'ada' ? `album "${targetAlbumName}"` : 'album baru' }}.
        </p>
        <p v-else class="mx-auto mt-2 max-w-md text-sm text-muted">
          <template v-if="form.album_mode === 'ada'">
            Terima kasih. Pengurus akan meninjau media Drive Anda dan menambahkannya ke album "{{ targetAlbumName }}".
          </template>
          <template v-else>
            Terima kasih. Pengurus akan meninjau media Drive Anda, membuat album, lalu mengunggah foto/video ke Galeri.
          </template>
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
          <UButton
            v-if="form.media_method === 'whatsapp'"
            :to="waUrl"
            target="_blank"
            rel="noopener noreferrer"
            color="success"
            icon="i-simple-icons-whatsapp"
            label="Kirim Media via WhatsApp"
          />
          <UButton to="/galeri" label="Kembali ke Galeri" icon="i-lucide-image" />
          <UButton variant="outline" color="neutral" label="Kirim Lagi" icon="i-lucide-refresh-cw" @click="resetForm" />
        </div>
      </UCard>

      <form v-else class="space-y-4" @submit.prevent="submit">
        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Media Galeri</h2>
              <p class="text-xs text-muted mt-0.5">Wajib. Pilih cara mengirim foto/video kegiatan.</p>
            </div>
          </template>

          <div class="space-y-4">
            <URadioGroup
              v-model="form.media_method"
              legend="Cara kirim media"
              :items="mediaMethodOptions"
              variant="card"
              orientation="horizontal"
            />

            <div v-if="form.media_method === 'drive'">
              <label for="galeri_media_urls" class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Link Google Drive <span class="text-error" aria-hidden="true">*</span></label>
              <UInput id="galeri_media_urls" v-model="form.media_urls" placeholder="https://drive.google.com/drive/folders/..." size="md" class="w-full" inputmode="url" maxlength="3000" />
              <p class="mt-3 rounded-lg border border-default/30 bg-default/40 p-2.5 text-xs text-muted">
                Bagikan link dengan akses "Siapa saja yang memiliki link" agar pengurus dapat mengunduh foto/video.
              </p>
            </div>

            <div v-else class="rounded-xl border border-default/30 bg-default/40 p-3.5">
              <p class="text-sm text-default">
                Media dikirim langsung ke <span class="font-semibold">Agung</span> lewat WhatsApp.
              </p>
              <p class="mt-1 text-xs text-muted">
                Tombol ini membuka WhatsApp; pilih kontak Agung, lalu lampirkan foto/video. Tidak perlu link Drive.
              </p>
              <UButton
                :to="waUrl"
                target="_blank"
                rel="noopener noreferrer"
                color="success"
                icon="i-simple-icons-whatsapp"
                label="Buka WhatsApp"
                class="mt-3"
              />
              <p class="mt-2 text-xs text-muted">
                Setelah media terkirim, lengkapi data album di bawah agar pengurus dapat menyiapkan albumnya.
              </p>
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Album</h2>
              <p class="text-xs text-muted mt-0.5">Pilih album baru atau tambahkan ke album yang sudah ada di Galeri.</p>
            </div>
          </template>

          <div class="space-y-4">
            <URadioGroup
              v-model="form.album_mode"
              legend="Tujuan album"
              :items="albumModeOptions"
              variant="card"
              orientation="horizontal"
            />

            <template v-if="form.album_mode === 'baru'">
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
            </template>

            <div v-else>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Album Tujuan <span class="text-error" aria-hidden="true">*</span></label>
              <USelectMenu
                v-model="form.existing_album_id"
                :items="albumOptions"
                value-key="value"
                placeholder="Pilih album"
                size="md"
                class="w-full"
                aria-label="Album tujuan"
              />
              <p v-if="!albumOptions.length" class="text-xs text-muted mt-1">
                Belum ada album yang bisa dipilih. Pilih "Album Baru".
              </p>
              <p v-else class="text-xs text-muted mt-1">
                Media akan ditambahkan ke album yang Anda pilih tanpa membuat album baru.
              </p>
            </div>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <div>
              <h2 class="font-semibold">Pengirim Media</h2>
              <p class="text-xs text-muted mt-0.5">Cukup nama; pengurus memakai kontak kelas bila perlu konfirmasi.</p>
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
