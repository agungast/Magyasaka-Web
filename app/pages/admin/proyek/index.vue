<script setup lang="ts">

import { useGalleryUpload, isImageFile, isVideoFile, isVideoUrl, type UploadItem } from '~/composables/useGalleryUpload'
import { useMembers } from '~/composables/useData'
import { projectKategoriLabel, projectKategoriOptions, projectKategoris } from '~/utils/project'
import { formatDateId, formatDateTime } from '~/utils/date'
import { isHttpUrl } from '~/utils/url'

useSeoMeta({ title: 'Kelola Proyek - Admin Magyasaka' })

const client = useSupabaseClient()
const toast = useToast()
const { data: members } = useMembers()
const { data: items, refresh } = useAsyncData('admin-projects', async () => {
  const { data, error } = await client.from('projects').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return (data || []) as any[]
})

// Antrean pengajuan publik; hanya yang masih pending yang ditampilkan.
const { data: submissions, refresh: refreshSubmissions } = useAsyncData('admin-project-submissions', async () => {
  const { data, error } = await client
    .from('project_submissions')
    .select('id, nama, kategori, deskripsi, detail, teknologi, anggota, repo_url, website_url, demo_url, media_urls, tanggal_selesai, pengaju_nama, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .range(0, 99)
  if (error) {
    // Jangan gagalkan seluruh halaman proyek bila migration belum dijalankan.
    console.error('Gagal memuat pengajuan proyek:', error.message)
    return []
  }
  return (data || []) as any[]
})

const sortBy = ref('added-desc')
const filterKategori = ref('semua')
const filterHighlighted = ref('semua')
const searchQuery = ref('')

const kategoriOpts = projectKategoriOptions
const sortOpts = [
  { label: 'Terbaru Ditambahkan', value: 'added-desc' },
  { label: 'Terlama Ditambahkan', value: 'added-asc' },
  { label: 'Nama A–Z', value: 'nama-asc' },
  { label: 'Tanggal Selesai Terbaru', value: 'selesai-desc' },
  { label: 'Tanggal Selesai Terlama', value: 'selesai-asc' }
]
const kategoriFilterOpts = [
  { label: 'Semua Kategori', value: 'semua' },
  ...kategoriOpts
]
// Label kategori pengajuan dihitung di script agar vue-tsc tidak salah
// menganggap pemanggilan fungsi import di template sebagai ref ('.value').
const submissionKategoriLabels = (value?: string | string[] | null) =>
  projectKategoris(value).map(k => ({ value: k, label: projectKategoriLabel(k) }))
const highlightedOpts = [
  { label: 'Semua Status', value: 'semua' },
  { label: 'Unggulan: Ya', value: 'ya' },
  { label: 'Unggulan: Tidak', value: 'tidak' }
]

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  // teknologi/anggota bisa berupa array; disatukan supaya ikut tercari.
  const text = (v: any) => (Array.isArray(v) ? v.join(' ') : String(v || '')).toLowerCase()
  const list = (items.value || []).filter((p: any) => {
    if (filterKategori.value !== 'semua' && !projectKategoris(p.kategori).includes(filterKategori.value)) return false
    if (filterHighlighted.value !== 'semua' && (p.is_highlighted ? 'ya' : 'tidak') !== filterHighlighted.value) return false
    if (q && ![p.nama, p.deskripsi, p.detail, p.teknologi, p.anggota].some(v => text(v).includes(q))) return false
    return true
  })

  const time = (value: any) => {
    const t = value ? new Date(value).getTime() : Number.NaN
    return Number.isNaN(t) ? null : t
  }
  const byTime = (a: any, b: any, field: string, dir: 1 | -1) => {
    const ta = time(a[field])
    const tb = time(b[field])
    if (ta === tb) return 0
    if (ta === null) return 1
    if (tb === null) return -1
    return dir * (ta - tb)
  }

  switch (sortBy.value) {
    case 'added-asc': return list.sort((a, b) => byTime(a, b, 'created_at', 1))
    case 'nama-asc': return list.sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id', { sensitivity: 'base' }))
    case 'selesai-desc': return list.sort((a, b) => byTime(a, b, 'tanggal_selesai', -1))
    case 'selesai-asc': return list.sort((a, b) => byTime(a, b, 'tanggal_selesai', 1))
    default: return list.sort((a, b) => byTime(a, b, 'created_at', -1))
  }
})

const { page, itemsPerPage, total, pagedItems } = usePagination(filteredItems)
watch([sortBy, filterKategori, filterHighlighted, searchQuery], () => { page.value = 1; clearSelection() })

// --- Seleksi proyek untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({})
const selectedCount = computed(() => Object.keys(selectedIds.value).length)
const pageIds = computed(() => pagedItems.value.map((p: any) => p.id))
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

const modalOpen = ref(false)
const editing = ref<any>(null)
const sourceSubmission = ref<any>(null)
const submissionsOpen = ref(false)
const form = ref({ nama: '', deskripsi: '', detail: '', thumbnail_url: '', thumb_url: null as string | null, screenshots: [] as string[], repo_url: '', website_url: '', demo_url: '', teknologi: '', anggota: [] as string[], is_highlighted: false, kategori: [] as string[], tanggal_selesai: '' })
const loading = ref(false)
// URL media lama dihapus dari storage hanya setelah update berhasil.
const oldMediaUrls = ref<string[]>([])

// Kuota sorotan, sama seperti album unggulan Galeri.
const FEATURED_LIMIT = 4
const featuredCount = computed(() =>
  (items.value || []).filter((p: any) => p.is_highlighted && p.id !== editing.value?.id).length
)
const featuredLimitReached = computed(() => featuredCount.value >= FEATURED_LIMIT)

// Pilihan anggota tim dari data Anggota Kelas; nama lama tetap tampil saat edit.
const anggotaOpts = computed(() => {
  const opts = (members.value || []).map((m: any) => ({ label: m.nama, value: m.nama, nim: m.nim }))
  const known = new Set(opts.map(o => o.value))
  for (const nama of form.value.anggota) {
    if (!known.has(nama)) opts.push({ label: nama, value: nama, nim: '' })
  }
  return opts
})

function openCreate() {
  editing.value = null
  sourceSubmission.value = null
  oldMediaUrls.value = []
  form.value = { nama: '', deskripsi: '', detail: '', thumbnail_url: '', thumb_url: null, screenshots: [], repo_url: '', website_url: '', demo_url: '', teknologi: '', anggota: [], is_highlighted: false, kategori: [], tanggal_selesai: '' }
  modalOpen.value = true
}

// Isi form Tambah Proyek dari pengajuan publik; admin tetap melengkapi media.
function openCreateFromSubmission(s: any) {
  editing.value = null
  sourceSubmission.value = s
  oldMediaUrls.value = []
  form.value = {
    nama: s.nama || '',
    deskripsi: s.deskripsi || '',
    detail: s.detail || '',
    thumbnail_url: '',
    thumb_url: null,
    screenshots: [],
    repo_url: s.repo_url || '',
    website_url: s.website_url || '',
    demo_url: s.demo_url || '',
    teknologi: Array.isArray(s.teknologi) ? s.teknologi.join(', ') : s.teknologi || '',
    anggota: Array.isArray(s.anggota) ? s.anggota : [],
    is_highlighted: false,
    kategori: projectKategoris(s.kategori).filter(k => projectKategoriOptions.some(o => o.value === k)),
    tanggal_selesai: s.tanggal_selesai || ''
  }
  submissionsOpen.value = false
  modalOpen.value = true
}

function openEdit(p: any) {
  editing.value = p
  sourceSubmission.value = null
  oldMediaUrls.value = [p.thumbnail_url, p.demo_url, ...(Array.isArray(p.screenshots) ? p.screenshots : [])].filter(Boolean) as string[]
  form.value = {
    nama: p.nama,
    deskripsi: p.deskripsi,
    detail: p.detail,
    thumbnail_url: p.thumbnail_url || '',
    thumb_url: p.thumb_url || null,
    screenshots: Array.isArray(p.screenshots) ? p.screenshots : [],
    repo_url: p.repo_url || '',
    website_url: p.website_url || '',
    demo_url: p.demo_url || '',
    teknologi: Array.isArray(p.teknologi) ? p.teknologi.join(', ') : p.teknologi || '',
    anggota: Array.isArray(p.anggota) ? p.anggota : [],
    is_highlighted: p.is_highlighted,
    kategori: projectKategoris(p.kategori),
    tanggal_selesai: p.tanggal_selesai || ''
  }
  modalOpen.value = true
}

async function save() {
  const requiredFields: [keyof typeof form.value, string][] = [
    ['nama', 'Nama Proyek'],
    ['kategori', 'Kategori'],
    ['deskripsi', 'Deskripsi Singkat'],
    ['thumbnail_url', 'Thumbnail'],
    ['teknologi', 'Teknologi / Stack'],
    ['anggota', 'Anggota Tim Pengembang']
  ]
  const missing = requiredFields
    .filter(([key]) => {
      const value = form.value[key]
      return Array.isArray(value) ? value.length === 0 : !String(value ?? '').trim()
    })
    .map(([, label]) => label)
  if (missing.length) {
    toast.add({ title: 'Lengkapi data proyek', description: `Wajib diisi: ${missing.join(', ')}.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }
  const invalidLinks = ([
    ['repo_url', 'Link Repository'],
    ['website_url', 'Website'],
    ['demo_url', 'Live Demo']
  ] as const).filter(([key]) => form.value[key].trim() && !isHttpUrl(form.value[key]))
  if (invalidLinks.length) {
    toast.add({ title: 'Link tidak valid', description: `Gunakan URL http/https: ${invalidLinks.map(([, label]) => label).join(', ')}.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }
  if (form.value.is_highlighted && !editing.value?.is_highlighted && featuredLimitReached.value) {
    toast.add({ title: 'Kuota sorotan penuh', description: `Maksimal ${FEATURED_LIMIT} proyek unggulan. Nonaktifkan sorotan proyek lain terlebih dahulu.`, color: 'warning', icon: 'i-lucide-triangle-alert' })
    return
  }
  loading.value = true
  try {
    const payload = {
      nama: form.value.nama,
      deskripsi: form.value.deskripsi,
      detail: form.value.detail,
      thumbnail_url: form.value.thumbnail_url || null,
      thumb_url: form.value.thumb_url || null,
      screenshots: form.value.screenshots,
      repo_url: form.value.repo_url || null,
      website_url: form.value.website_url || null,
      demo_url: form.value.demo_url || null,
      teknologi: form.value.teknologi ? form.value.teknologi.split(',').map((s: string) => s.trim()).filter(Boolean) : [],
      anggota: form.value.anggota,
      is_highlighted: form.value.is_highlighted,
      kategori: form.value.kategori,
      tanggal_selesai: form.value.tanggal_selesai || null
    }
    if (editing.value) {
      const { error } = await client.from('projects').update(payload).eq('id', editing.value.id)
      if (error) throw error
      const newUrls = [payload.thumbnail_url, payload.demo_url, ...payload.screenshots].filter(Boolean) as string[]
      for (const url of oldMediaUrls.value) {
        if (!newUrls.includes(url)) await removeFromStorage(url, 'projects/')
      }
    } else {
      const { data: created, error } = await client.from('projects').insert(payload).select('id').single()
      if (error) throw error
      if (sourceSubmission.value) {
        const { error: reviewError } = await client.from('project_submissions').update({
          status: 'diterima',
          project_id: created?.id ?? null,
          reviewed_at: new Date().toISOString()
        }).eq('id', sourceSubmission.value.id)
        if (reviewError) {
          toast.add({ title: 'Proyek tersimpan, status pengajuan gagal diubah', description: reviewError.message, color: 'error', icon: 'i-lucide-circle-x' })
        }
        sourceSubmission.value = null
        await refreshSubmissions()
      }
    }
    modalOpen.value = false
    await refresh()
  } catch (e: any) {
    alert(e.message)
  } finally {
    loading.value = false
  }
}

async function rejectSubmission(s: any) {
  const { error } = await client.from('project_submissions').update({
    status: 'ditolak',
    reviewed_at: new Date().toISOString()
  }).eq('id', s.id)
  if (error) {
    toast.add({ title: 'Gagal menolak pengajuan', description: error.message, color: 'error', icon: 'i-lucide-circle-x' })
    return
  }
  toast.add({ title: 'Pengajuan ditolak', description: `Pengajuan dari ${s.pengaju_nama} tidak dipublikasikan.`, color: 'neutral', icon: 'i-lucide-inbox' })
  await refreshSubmissions()
  if (!submissions.value?.length) submissionsOpen.value = false
}

const deleteModalOpen = ref(false)
const deleteTitle = ref('Hapus Proyek Karya')
const deleteDesc = ref('Apakah Anda yakin ingin menghapus proyek ini? Tindakan ini bersifat permanen dan tidak dapat dibatalkan.')
const deleteLoading = ref(false)
let pendingDeleteAction: (() => Promise<void>) | null = null

function confirmDelete(p: any) {
  deleteTitle.value = 'Hapus Proyek Karya'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus proyek '${p.nama}'? Tindakan ini bersifat permanen dan tidak dapat dibatalkan.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('projects').delete().eq('id', p.id)
    if (error) throw error
    if (p.thumbnail_url) await removeFromStorage(p.thumbnail_url, 'projects/')
    if (p.demo_url) await removeFromStorage(p.demo_url, 'projects/')
    for (const url of p.screenshots || []) await removeFromStorage(url, 'projects/')
    selectedIds.value = omitKey(selectedIds.value, p.id)
    await refresh()
  }
  deleteModalOpen.value = true
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value)
  if (!ids.length) return
  const projects = (items.value || []).filter((p: any) => ids.includes(p.id))
  const mediaUrls = projects
    .flatMap((p: any) => [p.thumbnail_url, p.demo_url, ...(Array.isArray(p.screenshots) ? p.screenshots : [])])
    .filter(Boolean) as string[]
  deleteTitle.value = 'Hapus Proyek Terpilih'
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} proyek yang dipilih? Tindakan ini bersifat permanen dan tidak dapat dibatalkan.`
  pendingDeleteAction = async () => {
    const { error } = await client.from('projects').delete().in('id', ids)
    if (error) throw error
    for (const url of mediaUrls) await removeFromStorage(url, 'projects/')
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

// Upload thumbnail (foto) dan video demo langsung dari browser.
const { uploadOne, removeFromStorage } = useGalleryUpload()
const thumbInput = ref<HTMLInputElement | null>(null)
const demoInput = ref<HTMLInputElement | null>(null)
const thumbUploading = ref(false)
const demoUploading = ref(false)

function projectFolder() {
  return `projects/${editing.value?.id || Date.now()}`
}

async function uploadThumb(e: Event) {
  const t = e.target as HTMLInputElement
  const file = t.files?.[0]
  t.value = ''
  if (!file || !isImageFile(file)) return
  thumbUploading.value = true
  try {
    const item: UploadItem = { file, status: 'pending', progress: 0 }
    form.value.thumbnail_url = await uploadOne(item, projectFolder())
    form.value.thumb_url = item.thumbUrl ?? null
  } catch (err: any) {
    alert(err?.message || 'Gagal mengunggah thumbnail')
  } finally {
    thumbUploading.value = false
  }
}

async function uploadDemo(e: Event) {
  const t = e.target as HTMLInputElement
  const file = t.files?.[0]
  t.value = ''
  if (!file || !isVideoFile(file)) return
  demoUploading.value = true
  try {
    const item: UploadItem = { file, status: 'pending', progress: 0 }
    form.value.demo_url = await uploadOne(item, projectFolder())
  } catch (err: any) {
    alert(err?.message || 'Gagal mengunggah video demo')
  } finally {
    demoUploading.value = false
  }
}

// Beberapa screenshot sekaligus (capture web, proses, hasil karya).
const screensInput = ref<HTMLInputElement | null>(null)
const screensUploading = ref(false)

async function uploadScreens(e: Event) {
  const t = e.target as HTMLInputElement
  const files = Array.from(t.files || [])
  t.value = ''
  const images = files.filter(isImageFile)
  if (!images.length) return
  screensUploading.value = true
  try {
    for (const file of images) {
      const item: UploadItem = { file, status: 'pending', progress: 0 }
      form.value.screenshots.push(await uploadOne(item, projectFolder()))
    }
  } catch (err: any) {
    alert(err?.message || 'Gagal mengunggah screenshot')
  } finally {
    screensUploading.value = false
  }
}

function removeScreenshot(i: number) {
  form.value.screenshots.splice(i, 1)
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between gap-2 mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-folder-code" class="text-primary" />
        Kelola Proyek
      </h2>
      <div class="flex items-center gap-2">
        <UButton
          v-if="submissions?.length"
          color="primary"
          variant="subtle"
          icon="i-lucide-inbox"
          :label="`Pengajuan (${submissions.length})`"
          @click="submissionsOpen = true"
        />
        <UButton label="Tambah" icon="i-lucide-plus" @click="openCreate" />
      </div>
    </div>

    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
      <USelect v-model="sortBy" :items="sortOpts" size="sm" class="sm:w-56" aria-label="Urutkan proyek" />
      <USelect v-model="filterKategori" :items="kategoriFilterOpts" size="sm" class="sm:w-44" aria-label="Filter kategori" />
      <USelect v-model="filterHighlighted" :items="highlightedOpts" size="sm" class="sm:w-44" aria-label="Filter status unggulan" />
      <UInput v-model="searchQuery" placeholder="Cari nama, teknologi, atau anggota..." size="sm" class="sm:w-64" aria-label="Cari proyek" />
      <div class="flex items-center gap-2 sm:ml-auto">
        <p class="text-xs text-muted">{{ total }} proyek</p>
        <template v-if="selectedCount">
          <UButton size="xs" color="error" variant="subtle" icon="i-lucide-trash-2" :label="`Hapus ${selectedCount} Terpilih`" @click="confirmBulkDelete" />
          <UButton size="xs" variant="ghost" label="Batal" @click="clearSelection" />
        </template>
      </div>
    </div>

    <!-- Kartu mobile; tabel hanya desktop -->
    <div class="md:hidden space-y-3 mb-4">
      <UCard v-for="p in pagedItems" :key="p.id" :class="isSelected(p.id) ? 'ring-2 ring-primary/40' : ''">
        <div class="flex items-start gap-2">
          <UCheckbox
            class="mt-0.5"
            :model-value="isSelected(p.id)"
            :aria-label="`Pilih proyek ${p.nama}`"
            @update:model-value="toggleSelected(p.id)"
          />
          <div class="min-w-0 flex-1">
            <p class="font-medium">{{ p.nama }}</p>
            <p class="text-xs text-muted mt-1">
              <span v-if="p.tanggal_selesai">{{ p.tanggal_selesai }} · </span>{{ p.is_highlighted ? 'Unggulan' : 'Tidak unggulan' }}
            </p>
            <div class="flex flex-wrap gap-1 mt-2">
              <UBadge
                v-for="kategori in projectKategoris(p.kategori).slice(0, 3)"
                :key="kategori"
                :label="projectKategoriLabel(kategori)"
                variant="outline"
                size="xs"
              />
              <UBadge v-if="projectKategoris(p.kategori).length > 3" :label="`+${projectKategoris(p.kategori).length - 3}`" variant="outline" size="xs" />
            </div>
          </div>
        </div>
        <div class="flex items-center justify-end gap-1 pt-3 mt-3 border-t border-default/50">
          <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(p)" />
          <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(p)" />
        </div>
      </UCard>
      <UCard v-if="!pagedItems.length" class="text-center py-6 text-sm text-muted">
        {{ items?.length ? 'Tidak ada proyek yang cocok dengan filter atau pencarian.' : 'Belum ada proyek.' }}
      </UCard>
    </div>

    <UCard class="hidden md:block">
      <div class="overflow-x-auto">
        <table class="w-full table-fixed text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua proyek di halaman ini"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="text-left py-2">Nama</th>
              <th class="w-40 text-left py-2 pr-2">Kategori</th>
              <th class="w-32 text-left py-2">Selesai</th>
              <th class="w-24 text-left py-2">Unggulan</th>
              <th class="w-24 text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in pagedItems"
              :key="p.id"
              class="border-b border-default/50"
              :class="isSelected(p.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(p.id)"
                  :aria-label="`Pilih proyek ${p.nama}`"
                  @update:model-value="toggleSelected(p.id)"
                />
              </td>
              <td class="py-2 pr-8">
                <p class="truncate" :title="p.nama">{{ p.nama }}</p>
              </td>
              <td class="py-2 pr-2 truncate" :title="projectKategoris(p.kategori).map(projectKategoriLabel).join(', ')">{{ projectKategoris(p.kategori).map(projectKategoriLabel).join(', ') }}</td>
              <td class="py-2 whitespace-nowrap">{{ p.tanggal_selesai || '—' }}</td>
              <td class="py-2">{{ p.is_highlighted ? 'Ya' : 'Tidak' }}</td>
              <td class="py-2 text-right">
                <UButton size="xs" variant="ghost" icon="i-lucide-edit" aria-label="Edit" @click="openEdit(p)" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" aria-label="Hapus" @click="confirmDelete(p)" />
              </td>
            </tr>
            <tr v-if="!pagedItems.length">
              <td colspan="6" class="py-6 text-center text-sm text-muted">
                {{ items?.length ? 'Tidak ada proyek yang cocok dengan filter atau pencarian.' : 'Belum ada proyek.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <AdminPagination
      v-model:page="page"
      v-model:items-per-page="itemsPerPage"
      :total="total"
      :page-size-options="[10, 20, 50, 100]"
    />

    <UModal v-model:open="modalOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-4xl' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon :name="editing ? 'i-lucide-folder-pen' : 'i-lucide-folder-plus'" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">{{ editing ? 'Edit' : 'Tambah' }} Proyek Karya</h3>
                <p class="text-xs text-muted">Showcase portofolio karya mahasiswa kelas Magyasaka</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="modalOpen = false" />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div class="sm:col-span-2">
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Nama Proyek <span class="text-error" aria-hidden="true">*</span></label>
                <UInput v-model="form.nama" placeholder="Contoh: Sistem Monitoring IoT Smart Farm" size="md" class="w-full shadow-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Kategori <span class="text-error" aria-hidden="true">*</span></label>
                <USelectMenu
                  v-model="form.kategori"
                  :items="kategoriOpts"
                  value-key="value"
                  multiple
                  placeholder="Pilih kategori"
                  size="md"
                  class="w-full"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Tanggal Selesai</label>
                <!-- Komponen kalender bertema, sama seperti form Tugas. -->
                <DateTimeField
                  v-model="form.tanggal_selesai"
                  date-only
                  placeholder="Pilih tanggal selesai"
                />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Singkat <span class="text-error" aria-hidden="true">*</span></label>
              <UTextarea v-model="form.deskripsi" placeholder="Penjelasan singkat 1-2 kalimat untuk kartu proyek..." :rows="2" size="md" class="w-full shadow-sm" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Deskripsi Lengkap / Detail</label>
              <UTextarea v-model="form.detail" placeholder="Detail arsitektur, fitur utama, dan tujuan proyek..." :rows="4" size="md" class="w-full shadow-sm" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Thumbnail (Gambar Sampul) <span class="text-error" aria-hidden="true">*</span></label>
              <div v-if="form.thumbnail_url" class="relative group rounded-xl overflow-hidden border border-default/50">
                <img :src="form.thumbnail_url" alt="Thumbnail proyek" class="w-full h-40 object-cover" />
                <div class="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                  <UButton size="xs" color="neutral" icon="i-lucide-refresh-cw" label="Ganti" @click="thumbInput?.click()" />
                  <UButton size="xs" color="error" icon="i-lucide-trash-2" label="Hapus" @click="form.thumbnail_url = ''; form.thumb_url = null" />
                </div>
              </div>
              <button
                v-else
                type="button"
                class="w-full border-2 border-dashed border-default hover:border-primary/50 rounded-xl p-6 text-center transition-colors disabled:opacity-60"
                :disabled="thumbUploading"
                @click="thumbInput?.click()"
              >
                <UIcon :name="thumbUploading ? 'i-lucide-loader-2' : 'i-lucide-image-up'" :class="['text-2xl text-muted mb-1', thumbUploading ? 'animate-spin' : '']" />
                <p class="text-sm text-default font-medium">{{ thumbUploading ? 'Mengompres & mengunggah...' : 'Pilih gambar sampul' }}</p>
                <p class="text-xs text-muted mt-1">JPG, PNG, WebP, HEIC — otomatis dikompres ke WebP.</p>
              </button>
              <input ref="thumbInput" type="file" accept="image/*,.heic,.heif" class="hidden" @change="uploadThumb" />
            </div>

            <div v-if="sourceSubmission?.media_urls?.length" class="p-3.5 rounded-xl bg-primary/5 border border-primary/20">
              <p class="text-xs font-medium text-default">Media dari pengaju — periksa/unduh lalu unggah di atas atau di video demo:</p>
              <div class="mt-2 flex flex-wrap gap-3 text-xs">
                <template v-for="(url, i) in (sourceSubmission.media_urls || [])" :key="url">
                  <a v-if="isHttpUrl(url)" :href="url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary hover:underline">
                    <UIcon :name="isVideoUrl(url) ? 'i-lucide-video' : 'i-lucide-image'" /> Media {{ Number(i) + 1 }}
                  </a>
                </template>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider">Screenshot Proyek (Opsional)</label>
                <span class="text-xs text-muted">{{ form.screenshots.length }} foto</span>
              </div>
              <div v-if="form.screenshots.length" class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                <div v-for="(shot, i) in form.screenshots" :key="shot" class="relative group rounded-xl overflow-hidden border border-default/50">
                  <img :src="shot" alt="Screenshot proyek" class="w-full h-24 object-cover" />
                  <div class="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                    <UButton size="xs" color="error" icon="i-lucide-trash-2" @click="removeScreenshot(i)" />
                  </div>
                </div>
              </div>
              <button
                type="button"
                class="w-full border-2 border-dashed border-default hover:border-primary/50 rounded-xl p-4 text-center transition-colors disabled:opacity-60"
                :disabled="screensUploading"
                @click="screensInput?.click()"
              >
                <UIcon :name="screensUploading ? 'i-lucide-loader-2' : 'i-lucide-images'" :class="['text-2xl text-muted mb-1', screensUploading ? 'animate-spin' : '']" />
                <p class="text-sm text-default font-medium">{{ screensUploading ? 'Mengompres & mengunggah...' : 'Tambah screenshot' }}</p>
                <p class="text-xs text-muted mt-1">Capture website, proses pembuatan, atau hasil karya. Bisa pilih banyak sekaligus.</p>
              </button>
              <input ref="screensInput" type="file" accept="image/*,.heic,.heif" multiple class="hidden" @change="uploadScreens" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Repository / Link Karya (Opsional)</label>
                <UInput v-model="form.repo_url" placeholder="https://github.com/..." size="md" class="w-full shadow-sm" />
                <p class="text-xs text-muted mt-1">GitHub, Figma, Drive, atau tautan karya lainnya.</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Link Website (Opsional)</label>
                <UInput v-model="form.website_url" placeholder="https://..." size="md" class="w-full shadow-sm" />
                <p class="text-xs text-muted mt-1">Isi jika proyek sudah di-hosting.</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Live Demo URL (Opsional)</label>
                <UInput v-model="form.demo_url" placeholder="https://..." size="md" class="w-full shadow-sm" />
                <p class="text-xs text-muted mt-1">Atau unggah video demo di bawah.</p>
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Video Demo (Opsional)</label>
              <div v-if="form.demo_url && isVideoUrl(form.demo_url)" class="rounded-xl overflow-hidden border border-default/50 bg-default/40">
                <video :src="form.demo_url" controls class="w-full max-h-56 object-contain" />
                <div class="flex items-center justify-between gap-2 p-2">
                  <span class="text-xs text-muted">Video demo terpasang</span>
                  <UButton size="xs" color="error" variant="soft" icon="i-lucide-trash-2" label="Hapus video" @click="form.demo_url = ''" />
                </div>
              </div>
              <div v-else class="flex flex-col sm:flex-row sm:items-center gap-2">
                <UButton :loading="demoUploading" :label="demoUploading ? 'Mengompres & mengunggah...' : 'Unggah Video Demo'" icon="i-lucide-video" variant="outline" size="sm" @click="demoInput?.click()" />
                <p class="text-xs text-muted">Atau isi link demo di atas. Video otomatis dikompres ke MP4.</p>
              </div>
              <input ref="demoInput" type="file" accept="video/*" class="hidden" @change="uploadDemo" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Teknologi / Stack <span class="text-error" aria-hidden="true">*</span></label>
                <UInput v-model="form.teknologi" placeholder="Vue, Nuxt, Tailwind, Supabase" size="md" class="w-full shadow-sm" />
                <p class="text-xs text-muted mt-1">Pisahkan dengan koma</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">Anggota Tim Pengembang <span class="text-error" aria-hidden="true">*</span></label>
                <USelectMenu
                  v-model="form.anggota"
                  :items="anggotaOpts"
                  value-key="value"
                  :filter-fields="['label', 'nim']"
                  :search-input="{ placeholder: 'Cari nama atau NIM...' }"
                  multiple
                  placeholder="Pilih anggota kelas"
                  size="md"
                  class="w-full"
                />
                <p class="text-xs text-muted mt-1">{{ form.anggota.length }} anggota dipilih</p>
              </div>
            </div>

            <div class="p-3.5 rounded-xl bg-default/40 border border-default/30">
              <label
                class="flex items-center gap-3 text-sm select-none"
                :class="!form.is_highlighted && featuredLimitReached ? 'cursor-not-allowed' : 'cursor-pointer'"
              >
                <UCheckbox v-model="form.is_highlighted" :disabled="!form.is_highlighted && featuredLimitReached" />
                <div>
                  <p class="font-medium text-default text-xs sm:text-sm">Jadikan Karya Sorotan Terbaik (Highlight Proyek)</p>
                  <p class="text-xs text-muted">Proyek ini akan tampil di bagian unggulan beranda dan puncak daftar proyek</p>
                </div>
              </label>
              <p v-if="!form.is_highlighted && featuredLimitReached" class="mt-2 text-xs text-warning flex items-center gap-1.5">
                <UIcon name="i-lucide-triangle-alert" class="shrink-0" />
                Kuota {{ FEATURED_LIMIT }} proyek unggulan sudah penuh. Nonaktifkan sorotan proyek lain terlebih dahulu.
              </p>
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-default/30">
            <UButton variant="outline" color="neutral" label="Batal" size="md" class="rounded-xl px-4" @click="modalOpen = false" />
            <UButton :loading="loading" label="Simpan Proyek" color="primary" icon="i-lucide-check" size="md" class="rounded-xl px-5 shadow-sm" @click="save" />
          </div>
        </div>
      </template>
    </UModal>

    <!-- Antrean pengajuan proyek dari form publik -->
    <UModal v-model:open="submissionsOpen" :ui="{ content: 'w-[calc(100vw-1rem)] max-w-2xl' }">
      <template #content>
        <div class="p-6 sm:p-7 space-y-4 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-3 border-b border-default/30">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm">
                <UIcon name="i-lucide-inbox" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">Pengajuan Proyek</h3>
                <p class="text-xs text-muted">{{ submissions?.length || 0 }} menunggu ditinjau</p>
              </div>
            </div>
            <UButton variant="ghost" color="neutral" icon="i-lucide-x" size="xs" class="rounded-lg" @click="submissionsOpen = false" />
          </div>

          <UCard v-for="s in submissions" :key="s.id">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="font-semibold wrap-anywhere">{{ s.nama }}</p>
                <p class="text-xs text-muted mt-0.5">
                  {{ s.pengaju_nama }} · {{ formatDateTime(s.created_at) }}
                </p>
              </div>
              <div class="flex flex-wrap gap-1">
                <UBadge
                  v-for="item in submissionKategoriLabels(s.kategori)"
                  :key="item.value"
                  :label="item.label"
                  variant="outline"
                  size="xs"
                />
              </div>
            </div>

            <p class="mt-3 text-sm text-default whitespace-pre-line">{{ s.deskripsi }}</p>
            <div v-if="s.detail" class="mt-2 max-h-32 overflow-y-auto rounded-lg border border-default/30 bg-default/40 p-2.5 text-xs text-muted whitespace-pre-line">{{ s.detail }}</div>

            <div v-if="s.teknologi?.length" class="mt-3 flex flex-wrap gap-1">
              <UBadge v-for="t in s.teknologi" :key="t" :label="t" variant="subtle" color="neutral" size="xs" />
            </div>
            <p v-if="s.anggota?.length" class="mt-2 text-xs text-muted">
              <span class="font-medium text-default">Tim:</span> {{ s.anggota.join(', ') }}
            </p>
            <p v-if="s.tanggal_selesai" class="mt-1 text-xs text-muted">
              Selesai: {{ formatDateId(s.tanggal_selesai) }}
            </p>

            <div v-if="(s.repo_url && isHttpUrl(s.repo_url)) || (s.website_url && isHttpUrl(s.website_url)) || (s.demo_url && isHttpUrl(s.demo_url))" class="mt-2 flex flex-wrap gap-3 text-xs">
              <a v-if="isHttpUrl(s.repo_url)" :href="s.repo_url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary hover:underline">
                <UIcon name="i-lucide-github" /> Repository
              </a>
              <a v-if="isHttpUrl(s.website_url)" :href="s.website_url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary hover:underline">
                <UIcon name="i-lucide-globe" /> Website
              </a>
              <a v-if="isHttpUrl(s.demo_url)" :href="s.demo_url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary hover:underline">
                <UIcon name="i-lucide-external-link" /> Live Demo
              </a>
            </div>

            <div v-if="s.media_urls?.length" class="mt-2 flex flex-wrap gap-3 text-xs">
              <template v-for="(url, i) in (s.media_urls || [])" :key="url">
                <a v-if="isHttpUrl(url)" :href="url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-primary hover:underline">
                  <UIcon :name="isVideoUrl(url) ? 'i-lucide-video' : 'i-lucide-image'" /> Media {{ Number(i) + 1 }}
                </a>
              </template>
            </div>

            <div class="mt-4 flex flex-wrap justify-end gap-2 border-t border-default/30 pt-3">
              <UButton size="sm" variant="ghost" color="error" icon="i-lucide-x" label="Tolak" @click="rejectSubmission(s)" />
              <UButton size="sm" icon="i-lucide-folder-plus" label="Buat Proyek" @click="openCreateFromSubmission(s)" />
            </div>
          </UCard>

          <UCard v-if="!submissions?.length" class="text-center py-6 text-sm text-muted">
            Tidak ada pengajuan baru.
          </UCard>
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
  </div>
</template>

