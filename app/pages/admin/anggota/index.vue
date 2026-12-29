<script setup lang="ts">
// ------------------------------------------------------------
//  IMPORTS – semua simbol yang dipakai dalam script setup
//  Nuxt‑4 menyediakan auto‑imports, tetapi TypeScript/Volar
//  memerlukan deklarasi eksplisit agar diagnostics berfungsi.
// ------------------------------------------------------------
import { computed, ref, reactive, watch } from 'vue'
import { useSeoMeta, useAsyncData } from '#app'
import { UButton, UCard, UModal, UInput, USelect, UIcon } from '#components'
import { useAvatarUpload } from '~/composables/useAvatarUpload'
import { compressImage, isImageFile, useGalleryUpload } from '~/composables/useGalleryUpload'

useSeoMeta({ title: 'Kelola Anggota - Admin Magyasaka' })

const client = useSupabaseClient()
const toast = useToast()
const { data: items, refresh } = await useAsyncData('admin-members', async () => {
  const { data, error } = await (client.rpc as any)('get_members_admin')
  if (error) throw error
  return (data || []) as any[]
})

const modalOpen = ref(false)
const editing = ref<any>(null)
const form = reactive({ nim: '', nama: '', email: '', no_telepon: '', jurusan: 'Teknik Elektro', angkatan: 2023, status: '', foto_url: '' as string | null })
const loading = ref(false)
// Foto lama hanya dihapus dari storage setelah perubahan berhasil disimpan.
const oldFotoUrl = ref<string | null>(null)

const formErrors = ref({ nim: '', nama: '', status: '' })

function clearErrors() {
  formErrors.value = { nim: '', nama: '', status: '' }
}

// NIM: hanya angka, otomatis diformat X.XX.XX.X.XX (8 digit).
const NIM_GROUPS = [1, 2, 2, 1, 2]
function onNimInput(value: string | number) {
  const digits = String(value).replace(/\D/g, '').slice(0, 8)
  let out = ''
  let i = 0
  for (const len of NIM_GROUPS) {
    if (i >= digits.length) break
    out += (out ? '.' : '') + digits.slice(i, i + len)
    i += len
  }
  form.nim = out
}

const nimError = computed(() =>
  form.nim && !/^\d\.\d{2}\.\d{2}\.\d\.\d{2}$/.test(form.nim)
    ? 'NIM harus 8 digit dengan format X.XX.XX.X.XX'
    : ''
)

const emailError = computed(() =>
  form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)
    ? 'Format email tidak valid, contoh: nama@email.com'
    : ''
)

function openCreate() {
  editing.value = null
  oldFotoUrl.value = null
  Object.assign(form, { nim: '', nama: '', email: '', no_telepon: '', jurusan: 'Teknik Elektro', angkatan: 2023, status: '', foto_url: '' })
  clearErrors()
  modalOpen.value = true
}

function openEdit(m: any) {
  editing.value = m
  oldFotoUrl.value = m.foto_url || null
  Object.assign(form, { ...m })
  clearErrors()
  modalOpen.value = true
}

async function save() {
  form.email = form.email.trim()
  form.nim = form.nim.trim()

  clearErrors()
  let hasError = false

  if (!form.nim) {
    formErrors.value.nim = 'NIM wajib diisi'
    hasError = true
  } else if (nimError.value) {
    formErrors.value.nim = nimError.value
    hasError = true
  }
  if (!form.nama.trim()) {
    formErrors.value.nama = 'Nama lengkap wajib diisi'
    hasError = true
  }
  if (!form.status) {
    formErrors.value.status = 'Status keanggotaan wajib dipilih'
    hasError = true
  }
  if (emailError.value) {
    hasError = true
  }

  if (hasError) {
    toast.add({ title: 'Formulir belum lengkap', description: 'Lengkapi semua field yang wajib diisi sebelum menyimpan.', color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }

  loading.value = true
  try {
    // Kirim hanya kolom yang diedit: `id`/`created_at` dari baris lama tidak
    // boleh ikut tertulis lagi (updated_at di database yang akan berubah).
    const payload = {
      nim: form.nim,
      nama: form.nama,
      email: form.email,
      no_telepon: form.no_telepon,
      jurusan: form.jurusan,
      angkatan: form.angkatan,
      status: form.status,
      foto_url: form.foto_url || null
    }
    if (editing.value) {
      const { error } = await (client.from('members') as any).update(payload).eq('id', editing.value.id)
      if (error) throw error
      // File lama dihapus hanya setelah perubahan berhasil disimpan.
      if (oldFotoUrl.value && payload.foto_url !== oldFotoUrl.value) {
        await removeFromStorage(oldFotoUrl.value, 'members/')
      }
    } else {
      const { error } = await (client.from('members') as any).insert(payload)
      if (error) throw error
    }
    modalOpen.value = false
    await refresh()
  } catch (e: any) {
    toast.add({ title: 'Gagal menyimpan', description: e.message, color: 'error', icon: 'i-lucide-circle-x' })
  } finally {
    loading.value = false
  }
}

const deleteModalOpen = ref(false)
const deleteTitle = ref('Hapus Anggota Mahasiswa')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus data anggota ini? Data yang dihapus tidak dapat dipulihkan.')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(m: any) {
  deleteTitle.value = 'Hapus Anggota Mahasiswa'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus data anggota ${m.nama} (${m.nim})? Data yang dihapus tidak dapat dipulihkan.`
  pendingDeleteAction = async () => {
    const { error } = await (client.from('members') as any).delete().eq('id', m.id)
    if (error) throw error
    selectedIds.value = omitKey(selectedIds.value, m.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value)
  if (!ids.length) return
  deleteTitle.value = 'Hapus Anggota Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} anggota yang dipilih? Data yang dihapus tidak dapat dipulihkan.`
  pendingDeleteAction = async () => {
    const { error } = await (client.from('members') as any).delete().in('id', ids)
    if (error) throw error
    clearSelection()
    await refresh()
  }
  deleteModalOpen.value = true
}

async function executeDelete() {
  if (!pendingDeleteAction) return
  deleteLoading.value = true
  try {
    await pendingDeleteAction()
    deleteModalOpen.value = false
  } catch (e: any) {
    toast.add({ title: 'Gagal menghapus', description: e.message, color: 'error', icon: 'i-lucide-circle-x' })
  } finally {
    deleteLoading.value = false
  }
}

const statusOpts = ['aktif', 'tidak aktif', 'cuti'].map(s => ({ label: s, value: s }))

const sortNim = ref('asc')
const searchQuery = ref('')
// Cari di nama, NIM, dan email sekaligus — tiga hal yang paling sering diingat.
// Dibandingkan sebagai angka per segmen, jadi format NIM apa pun tetap urut benar.
const sortedItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = (items.value || []).filter((m: any) =>
    !q || [m.nama, m.nim, m.email].some(v => String(v || '').toLowerCase().includes(q))
  )
  return list.sort((a: any, b: any) => {
    const cmp = String(a.nim || '').localeCompare(String(b.nim || ''), undefined, { numeric: true })
    return sortNim.value === 'desc' ? -cmp : cmp
  })
})

// --- Seleksi anggota untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({})
const selectedCount = computed(() => Object.keys(selectedIds.value).length)
const pageIds = computed(() => sortedItems.value.map((m: any) => m.id))
const allPageSelected = computed(() => pageIds.value.length > 0 && pageIds.value.every(id => selectedIds.value[id]))
const somePageSelected = computed(() => pageIds.value.some(id => selectedIds.value[id]))
const pageSelectState = computed<boolean | 'indeterminate'>(() => allPageSelected.value ? true : somePageSelected.value ? 'indeterminate' : false)

function isSelected(id: string) {
  return !!selectedIds.value[id]
}
function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}
function toggleSelected(id: string) {
  selectedIds.value = selectedIds.value[id]
    ? omitKey(selectedIds.value, id)
    : { ...selectedIds.value, [id]: true }
}
function toggleSelectAllPage() {
  if (allPageSelected.value) {
    const ids = new Set(pageIds.value)
    selectedIds.value = Object.fromEntries(Object.entries(selectedIds.value).filter(([id]) => !ids.has(id)))
  } else {
    const next = { ...selectedIds.value }
    for (const id of pageIds.value) next[id] = true
    selectedIds.value = next
  }
}
function clearSelection() {
  selectedIds.value = {}
}
watch([searchQuery, sortNim], () => clearSelection())

// --- Upload foto profil ---
function initials(name: string) {
  return (name || '').split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || '?'
}

const fileInput = ref<HTMLInputElement | null>(null)
const { upload: uploadAvatar, uploading: avatarUploading, error: avatarError } = useAvatarUpload()
const { removeFromStorage } = useGalleryUpload()

// Foto dinormalisasi dulu (HEIC + orientasi EXIF) sebelum masuk editor crop.
const cropOpen = ref(false)
const cropFile = ref<Blob | null>(null)
const preparingPhoto = ref(false)
const photoError = ref<string | null>(null)
const photoUploadError = computed(() => photoError.value || avatarError.value)

async function onPhotoChange(e: Event) {
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return

  preparingPhoto.value = true
  photoError.value = null
  avatarError.value = null
  try {
    if (!isImageFile(file)) throw new Error('File yang dipilih bukan gambar.')
    const prepared = await compressImage(file, 2048, 0.9)
    // Jangan buka editor bila modal anggota sudah ditutup saat foto diproses.
    if (!modalOpen.value) return
    cropFile.value = prepared
    cropOpen.value = true
  } catch (err) {
    photoError.value = err instanceof Error ? err.message : 'Gagal menyiapkan foto'
  } finally {
    preparingPhoto.value = false
  }
}

watch(cropOpen, (open) => {
  if (!open) cropFile.value = null
})

async function applyCrop(blob: Blob) {
  const url = await uploadAvatar(new File([blob], `avatar-${Date.now()}.webp`, { type: blob.type || 'image/webp' }))
  if (!url) return
  form.foto_url = url
  cropOpen.value = false
}

// Hapus dari form saja. Batal = tidak ada yang berubah di database/storage;
// file lama dihapus di save() setelah URL baru berhasil disimpan.
function removePhoto() {
  form.foto_url = ''
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-users" class="text-primary" />
        Kelola Anggota
      </h2>
      <UButton label="Tambah" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div class="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
      <UButton
        :icon="sortNim === 'asc' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'"
        :label="sortNim === 'asc' ? 'NIM Terkecil' : 'NIM Terbesar'"
        size="sm"
        variant="outline"
        color="neutral"
        title="Klik untuk membalik urutan NIM"
        @click="sortNim = sortNim === 'asc' ? 'desc' : 'asc'"
      />
      <UInput v-model="searchQuery" placeholder="Cari nama, NIM, atau email..." size="sm" class="sm:w-64" aria-label="Cari anggota" />
      <div class="flex items-center gap-2 sm:ml-auto">
        <p class="text-xs text-muted">{{ sortedItems.length }} anggota</p>
        <template v-if="selectedCount">
          <UButton size="xs" color="error" variant="subtle" icon="i-lucide-trash-2" :label="`Hapus ${selectedCount} Terpilih`" @click="confirmBulkDelete" />
          <UButton size="xs" variant="ghost" label="Batal" @click="clearSelection" />
        </template>
      </div>
    </div>

    <UCard>
      <!-- Mobile: kartu per anggota -->
      <div class="space-y-3 md:hidden">
        <div v-for="m in sortedItems" :key="m.id" class="rounded-lg border border-default p-3" :class="isSelected(m.id) ? 'bg-primary/5' : ''">
          <div class="flex items-center gap-2">
            <UCheckbox
              :model-value="isSelected(m.id)"
              :aria-label="`Pilih anggota ${m.nama}`"
              @update:model-value="toggleSelected(m.id)"
            />
            <img v-if="m.foto_url" :src="m.foto_url" :alt="m.nama" class="w-9 h-9 rounded-full object-cover shrink-0" />
            <div v-else class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white bg-linear-to-br from-slate-500 to-slate-700 shrink-0">{{ initials(m.nama) }}</div>
            <div class="min-w-0 flex-1">
              <p class="font-medium wrap-break-words">{{ m.nama }}</p>
              <p class="text-xs text-muted">{{ m.nim }}</p>
            </div>
          </div>
          <dl class="mt-2 space-y-1 text-xs">
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Email</dt>
              <dd class="text-right break-all">{{ m.email }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Status</dt>
              <dd class="text-right">{{ m.status }}</dd>
            </div>
          </dl>
          <div class="flex items-center justify-end gap-1 pt-2 mt-3 -mr-3 -mb-1 border-t border-default/50">
            <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(m)" />
            <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(m)" />
          </div>
        </div>
        <p v-if="!sortedItems.length" class="py-6 text-center text-sm text-muted">
          {{ items?.length ? 'Tidak ada anggota yang cocok dengan pencarian.' : 'Belum ada anggota.' }}
        </p>
      </div>

      <!-- Desktop: tabel -->
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua anggota"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="text-left py-2">NIM</th>
              <th class="text-left py-2">Nama</th>
              <th class="text-left py-2">Email</th>
              <th class="text-left py-2">Status</th>
              <th class="text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="m in sortedItems"
              :key="m.id"
              class="border-b border-default/50"
              :class="isSelected(m.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(m.id)"
                  :aria-label="`Pilih anggota ${m.nama}`"
                  @update:model-value="toggleSelected(m.id)"
                />
              </td>
              <td class="py-2 whitespace-nowrap">{{ m.nim }}</td>
              <td class="py-2">
                <div class="flex items-center gap-2">
                  <img v-if="m.foto_url" :src="m.foto_url" :alt="m.nama" class="w-8 h-8 rounded-full object-cover shrink-0" />
                  <div v-else class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white bg-linear-to-br from-slate-500 to-slate-700 shrink-0">{{ initials(m.nama) }}</div>
                  <span class="truncate">{{ m.nama }}</span>
                </div>
              </td>
              <td class="py-2">{{ m.email }}</td>
              <td class="py-2 whitespace-nowrap">{{ m.status }}</td>
              <td class="py-2 text-right whitespace-nowrap">
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(m)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(m)" />
              </td>
            </tr>
            <tr v-if="!sortedItems.length">
              <td colspan="6" class="py-6 text-center text-sm text-muted">
                {{ items?.length ? 'Tidak ada anggota yang cocok dengan pencarian.' : 'Belum ada anggota.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UModal v-model:open="modalOpen">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-user-pen' : 'i-lucide-user-plus'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Anggota</h3>
                <p class="text-xs text-muted">Lengkapi biodata anggota mahasiswa kelas di bawah ini</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <!-- Foto Profil -->
            <div class="flex items-center gap-4">
              <div class="relative shrink-0">
                <img v-if="form.foto_url" :src="form.foto_url" :alt="form.nama" class="w-20 h-20 rounded-full object-cover border-2 border-default/50" />
                <div v-else class="w-20 h-20 rounded-full flex items-center justify-center font-display font-bold text-xl text-white bg-linear-to-br from-slate-500 to-slate-700 border-2 border-default/50">
                  {{ initials(form.nama) }}
                </div>
                <div v-if="preparingPhoto || avatarUploading" class="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                  <UIcon name="i-lucide-loader-circle" class="animate-spin text-white text-xl" />
                </div>
              </div>
              <div class="flex flex-col gap-2">
                <input ref="fileInput" type="file" accept="image/*,.heic,.heif" class="hidden" @change="onPhotoChange" />
                <UButton label="Unggah Foto" icon="i-lucide-upload" size="xs" variant="outline" :loading="preparingPhoto || avatarUploading" :disabled="preparingPhoto || avatarUploading" @click="fileInput?.click()" />
                <UButton v-if="form.foto_url" label="Hapus Foto" icon="i-lucide-trash-2" size="xs" variant="ghost" color="error" @click="removePhoto" />
                <p v-if="photoUploadError" class="text-xs text-error">{{ photoUploadError }}</p>
                <p v-else-if="preparingPhoto" class="text-xs text-muted">Menyiapkan pratinjau foto...</p>
                <p v-else class="text-xs text-muted">JPG, PNG, atau HEIC. Atur crop sebelum diunggah.</p>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">NIM <span class="text-error">*</span></label>
                <UInput
                  :model-value="form.nim"
                  inputmode="numeric"
                  maxlength="12"
                  placeholder="Contoh: 4.33.23.0.00"
                  size="md"
                  class="w-full shadow-sm"
                  :color="formErrors.nim || nimError ? 'error' : undefined"
                  @update:model-value="(v) => { onNimInput(v); formErrors.nim = '' }"
                />
                <p v-if="formErrors.nim" class="text-xs text-error mt-1">{{ formErrors.nim }}</p>
                <p v-else-if="nimError" class="text-xs text-error mt-1">{{ nimError }}</p>
                <p v-else class="text-xs text-muted mt-1">Hanya angka, otomatis diformat X.XX.XX.X.XX</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Lengkap <span class="text-error">*</span></label>
                <UInput v-model="form.nama" placeholder="Nama mahasiswa" size="md" class="w-full shadow-sm" :color="formErrors.nama ? 'error' : undefined" @input="formErrors.nama = ''" />
                <p v-if="formErrors.nama" class="text-xs text-error mt-1">{{ formErrors.nama }}</p>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Email</label>
              <UInput
                v-model="form.email"
                type="email"
                placeholder="nama@email.com"
                size="md"
                class="w-full shadow-sm"
                :color="emailError ? 'error' : undefined"
              />
              <p v-if="emailError" class="text-xs text-error mt-1">{{ emailError }}</p>
              <p v-else class="text-xs text-muted mt-1">Opsional, contoh: nama@email.com</p>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Status Keanggotaan <span class="text-error">*</span></label>
              <USelect v-model="form.status" :items="statusOpts" placeholder="Pilih status keanggotaan" size="md" class="w-full shadow-sm" :color="formErrors.status ? 'error' : undefined" @update:model-value="formErrors.status = ''" />
              <p v-if="formErrors.status" class="text-xs text-error mt-1">{{ formErrors.status }}</p>
            </div>

            <p class="text-xs text-muted"><span class="text-error font-semibold">*</span> Wajib diisi</p>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Anggota" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Modal Konfirmasi Hapus -->
    <ConfirmModal
      v-model:open="deleteModalOpen"
      :title="deleteTitle"
      :description="deleteDesc"
      :loading="deleteLoading"
      @confirm="executeDelete"
    />

    <PhotoCropModal
      v-model:open="cropOpen"
      :file="cropFile"
      :loading="avatarUploading"
      :error="avatarError"
      @apply="applyCrop"
    />
  </div>
</template>
