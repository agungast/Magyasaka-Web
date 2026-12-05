<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useSeoMeta } from "#app";
import { useSupabaseClient, useAsyncData } from "#imports";
import { effectiveDate, isPastDue } from "~/utils/date";

useSeoMeta({ title: "Kelola Tugas & Ujian - Admin Magyasaka" });

const client = useSupabaseClient();
const { data: items, refresh } = useAsyncData("admin-assignments", async () => {
  const { data, error } = await client
    .from("assignments")
    .select("*")
    .order("deadline", { ascending: true });
  if (error) throw error;
  return data || [];
});

const tipeOpts = ["tugas", "uts", "uas", "tubes", "praktikum"].map((t) => ({
  label: t.toUpperCase(),
  value: t,
}));

const sortBy = ref("deadline-asc");
const filterTipe = ref("semua");
const filterMataKuliah = ref("semua");
const filterStatus = ref("semua");
const searchQuery = ref("");

const sortOpts = [
  { label: "Deadline Terdekat", value: "deadline-asc" },
  { label: "Deadline Terjauh", value: "deadline-desc" },
  { label: "Terbaru Ditambahkan", value: "newest" },
  { label: "Terlama Ditambahkan", value: "oldest" },
];
const tipeFilterOpts = [{ label: "Semua Tipe", value: "semua" }, ...tipeOpts];
const statusOpts = [
  { label: "Semua Status", value: "semua" },
  { label: "Akan Datang", value: "akan-datang" },
  { label: "Terlewat", value: "terlewat" },
  { label: "Tanpa Tenggat", value: "tanpa-tenggat" },
];

const mataKuliahOpts = computed(() => {
  const names = [
    ...new Set(
      (items.value || []).map((a: any) => a.mata_kuliah).filter(Boolean),
    ),
  ];
  return [
    { label: "Semua Mata Kuliah", value: "semua" },
    ...names
      .sort((a, b) => a.localeCompare(b))
      .map((n) => ({ label: n, value: n })),
  ];
});

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const list = (items.value || []).filter((a: any) => {
    if (filterTipe.value !== "semua" && a.tipe !== filterTipe.value)
      return false;
    if (
      filterMataKuliah.value !== "semua" &&
      a.mata_kuliah !== filterMataKuliah.value
    )
      return false;
    if (filterStatus.value !== "semua") {
      const date = effectiveDate(a);
      if (filterStatus.value === "tanpa-tenggat") return !date;
      if (filterStatus.value === "terlewat") return isPastDue(a);
      if (filterStatus.value === "akan-datang") return !!date && !isPastDue(a);
    }
    // Judul, mata kuliah, deskripsi, dan ruangan — tanpa mengubah filter yang aktif.
    if (
      q &&
      ![a.judul, a.mata_kuliah, a.deskripsi, a.ruangan_ujian].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      )
    )
      return false;
    return true;
  });

  const deadlineTime = (a: any) => {
    const d = effectiveDate(a);
    return d ? new Date(d).getTime() : Number.POSITIVE_INFINITY;
  };
  const newest = (a: any, b: any) =>
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  const oldest = (a: any, b: any) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  const byDeadline = (a: any, b: any, dir: 1 | -1) => {
    const ta = deadlineTime(a);
    const tb = deadlineTime(b);
    if (ta === tb) return 0;
    if (ta === Number.POSITIVE_INFINITY) return 1;
    if (tb === Number.POSITIVE_INFINITY) return -1;
    return dir * (ta - tb);
  };

  switch (sortBy.value) {
    case "newest":
      return list.sort(newest);
    case "oldest":
      return list.sort(oldest);
    case "deadline-desc":
      return list.sort((a, b) => byDeadline(a, b, -1));
    default:
      return list.sort((a, b) => byDeadline(a, b, 1));
  }
});

const { page, itemsPerPage, total, pagedItems } = usePagination(filteredItems);
watch([sortBy, filterTipe, filterMataKuliah, filterStatus, searchQuery], () => {
  page.value = 1;
  clearSelection();
});

// --- Seleksi tugas/ujian untuk hapus batch ---
const selectedIds = ref<Record<string, boolean>>({});
const selectedCount = computed(() => Object.keys(selectedIds.value).length);
const pageIds = computed(() => pagedItems.value.map((a: any) => a.id));
const allPageSelected = computed(
  () =>
    pageIds.value.length > 0 &&
    pageIds.value.every((id) => selectedIds.value[id]),
);
const somePageSelected = computed(() =>
  pageIds.value.some((id) => selectedIds.value[id]),
);
const pageSelectState = computed<boolean | "indeterminate">(() =>
  allPageSelected.value
    ? true
    : somePageSelected.value
      ? "indeterminate"
      : false,
);

function isSelected(id: string) {
  return !!selectedIds.value[id];
}
function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}
function toggleSelected(id: string) {
  selectedIds.value = selectedIds.value[id]
    ? omitKey(selectedIds.value, id)
    : { ...selectedIds.value, [id]: true };
}
function toggleSelectAllPage() {
  if (allPageSelected.value) {
    const ids = new Set(pageIds.value);
    selectedIds.value = Object.fromEntries(
      Object.entries(selectedIds.value).filter(([id]) => !ids.has(id)),
    );
  } else {
    const next = { ...selectedIds.value };
    for (const id of pageIds.value) next[id] = true;
    selectedIds.value = next;
  }
}
function clearSelection() {
  selectedIds.value = {};
}

const toast = useToast();

const modalOpen = ref(false);
const editing = ref<any>(null);
const form = ref({
  judul: "",
  deskripsi: "",
  mata_kuliah: "",
  tipe: "",
  deadline: "",
  tanggal_ujian: "",
  ruangan_ujian: "",
});
const loading = ref(false);

const formErrors = ref({
  judul: "",
  mata_kuliah: "",
  deskripsi: "",
  tipe: "",
  deadline: "",
  tanggal_ujian: "",
});

function clearErrors() {
  formErrors.value = {
    judul: "",
    mata_kuliah: "",
    deskripsi: "",
    tipe: "",
    deadline: "",
    tanggal_ujian: "",
  };
}

// Tipe yang mewajibkan deadline pengumpulan
const TIPE_DEADLINE = ["tugas", "tubes"];
// Tipe yang mewajibkan jadwal pelaksanaan
const TIPE_JADWAL = ["uts", "uas", "praktikum"];

const needsDeadline = computed(() => TIPE_DEADLINE.includes(form.value.tipe));
const needsJadwal = computed(() => TIPE_JADWAL.includes(form.value.tipe));
// Saat tipe diganti, bersihkan error deadline/jadwal yang tidak lagi relevan
// dan kosongkan nilai field yang dinonaktifkan agar data tidak tersimpan
watch(
  () => form.value.tipe,
  () => {
    formErrors.value.deadline = "";
    formErrors.value.tanggal_ujian = "";
    if (needsDeadline.value) form.value.tanggal_ujian = "";
    if (needsJadwal.value) form.value.deadline = "";
  },
);

const detailOpen = ref(false);
const detailItem = ref<any>(null);

function openDetail(a: any) {
  detailItem.value = a;
  detailOpen.value = true;
}

function openCreate() {
  editing.value = null;
  form.value = {
    judul: "",
    deskripsi: "",
    mata_kuliah: "",
    tipe: "",
    deadline: "",
    tanggal_ujian: "",
    ruangan_ujian: "",
  };
  clearErrors();
  modalOpen.value = true;
}

function openEdit(a: any) {
  editing.value = a;
  // Kirim nilai apa adanya (ISO UTC); DateTimeField yang mengubahnya ke jam lokal.
  form.value = {
    ...a,
    deadline: a.deadline || "",
    tanggal_ujian: a.tanggal_ujian || "",
    ruangan_ujian: a.ruangan_ujian || "",
  };
  clearErrors();
  modalOpen.value = true;
}

async function save() {
  clearErrors();
  let hasError = false;

  if (!form.value.judul.trim()) {
    formErrors.value.judul = "Judul tugas / ujian wajib diisi";
    hasError = true;
  }
  if (!form.value.tipe) {
    formErrors.value.tipe = "Tipe aktivitas wajib dipilih";
    hasError = true;
  }
  if (!form.value.mata_kuliah.trim()) {
    formErrors.value.mata_kuliah = "Mata kuliah wajib diisi";
    hasError = true;
  }
  if (!form.value.deskripsi.trim()) {
    formErrors.value.deskripsi = "Deskripsi / petunjuk pengerjaan wajib diisi";
    hasError = true;
  }
  if (needsDeadline.value && !form.value.deadline) {
    formErrors.value.deadline = `Deadline wajib diisi untuk tipe ${form.value.tipe.toUpperCase()}`;
    hasError = true;
  }
  if (needsJadwal.value && !form.value.tanggal_ujian) {
    formErrors.value.tanggal_ujian = `Jadwal pelaksanaan wajib diisi untuk tipe ${form.value.tipe.toUpperCase()}`;
    hasError = true;
  }

  if (hasError) {
    toast.add({
      title: "Formulir belum lengkap",
      description: "Lengkapi semua field yang wajib diisi sebelum menyimpan.",
      color: "warning",
      icon: "i-lucide-triangle-alert",
    });
    return;
  }

  loading.value = true;
  try {
    const payload = {
      judul: form.value.judul.trim(),
      deskripsi: form.value.deskripsi.trim(),
      mata_kuliah: form.value.mata_kuliah.trim(),
      tipe: form.value.tipe,
      deadline: form.value.deadline || null,
      tanggal_ujian: form.value.tanggal_ujian || null,
      ruangan_ujian: form.value.ruangan_ujian || null,
    };
    if (editing.value) {
      const { error } = await client
        .from("assignments")
        .update(payload)
        .eq("id", editing.value.id);
      if (error) throw error;
    } else {
      const { error } = await client.from("assignments").insert(payload);
      if (error) throw error;
    }
    modalOpen.value = false;
    await refresh();
  } catch (e: any) {
    toast.add({
      title: "Gagal menyimpan",
      description: e.message,
      color: "error",
      icon: "i-lucide-circle-x",
    });
  } finally {
    loading.value = false;
  }
}

const deleteModalOpen = ref(false);
const deleteTitle = ref("Hapus Tugas / Ujian");
const deleteDesc = ref(
  "Apakah Anda yakin ingin menghapus data ini? Tindakan ini bersifat permanen.",
);
const deleteLoading = ref(false);
let pendingDeleteAction: (() => Promise<void>) | null = null;

function confirmDelete(a: any) {
  deleteTitle.value = "Hapus Tugas / Ujian";
  deleteDesc.value = `Apakah Anda yakin ingin menghapus data '${a.judul}' (${a.mata_kuliah})? Tindakan ini bersifat permanen.`;
  pendingDeleteAction = async () => {
    const { error } = await client.from("assignments").delete().eq("id", a.id);
    if (error) throw error;
    selectedIds.value = omitKey(selectedIds.value, a.id);
    await refresh();
  };
  deleteModalOpen.value = true;
}

function confirmBulkDelete() {
  const ids = Object.keys(selectedIds.value);
  if (!ids.length) return;
  deleteTitle.value = "Hapus Tugas / Ujian Terpilih";
  deleteDesc.value = `Apakah Anda yakin ingin menghapus ${ids.length} tugas/ujian yang dipilih? Tindakan ini bersifat permanen.`;
  pendingDeleteAction = async () => {
    const { error } = await client.from("assignments").delete().in("id", ids);
    if (error) throw error;
    clearSelection();
    await refresh();
  };
  deleteModalOpen.value = true;
}

async function executeDelete() {
  if (!pendingDeleteAction) return;
  deleteLoading.value = true;
  try {
    await pendingDeleteAction();
    deleteModalOpen.value = false;
  } catch (e: any) {
    toast.add({
      title: "Gagal menghapus",
      description: e.message,
      color: "error",
      icon: "i-lucide-circle-x",
    });
  } finally {
    deleteLoading.value = false;
  }
}

// Compact id-ID date + time for the table columns. Tugas rows carry their time
// in `deadline`; ujian/kuis rows (uts/uas/praktikum) carry it in `tanggal_ujian`.
function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <h2 class="text-lg font-semibold flex items-center gap-2">
        <UIcon name="i-lucide-clipboard-list" class="text-primary" />
        Kelola Tugas & Ujian
      </h2>
      <UButton label="Tambah" icon="i-lucide-plus" @click="openCreate" />
    </div>

    <div
      class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4"
    >
      <USelect
        v-model="sortBy"
        :items="sortOpts"
        size="sm"
        class="sm:w-52"
        aria-label="Urutkan tugas"
      />
      <USelect
        v-model="filterTipe"
        :items="tipeFilterOpts"
        size="sm"
        class="sm:w-40"
        aria-label="Filter tipe"
      />
      <USelect
        v-model="filterMataKuliah"
        :items="mataKuliahOpts"
        size="sm"
        class="sm:w-52"
        aria-label="Filter mata kuliah"
      />
      <USelect
        v-model="filterStatus"
        :items="statusOpts"
        size="sm"
        class="sm:w-44"
        aria-label="Filter status tenggat"
      />
      <UInput
        v-model="searchQuery"
        placeholder="Cari judul, mata kuliah, atau ruangan..."
        size="sm"
        class="sm:w-64"
        aria-label="Cari tugas atau ujian"
      />
      <div class="flex items-center gap-2 sm:ml-auto">
        <p class="text-xs text-muted">{{ total }} tugas/ujian</p>
        <template v-if="selectedCount">
          <UButton
            size="xs"
            color="error"
            variant="subtle"
            icon="i-lucide-trash-2"
            :label="`Hapus ${selectedCount} Terpilih`"
            @click="confirmBulkDelete"
          />
          <UButton
            size="xs"
            variant="ghost"
            label="Batal"
            @click="clearSelection"
          />
        </template>
      </div>
    </div>

    <UCard>
      <!-- Mobile: kartu per tugas/ujian -->
      <div class="space-y-3 md:hidden">
        <div
          v-for="a in pagedItems"
          :key="a.id"
          class="rounded-lg border border-default p-3"
          :class="isSelected(a.id) ? 'bg-primary/5' : ''"
        >
          <div class="flex items-start gap-2">
            <UCheckbox
              class="mt-0.5"
              :model-value="isSelected(a.id)"
              :aria-label="`Pilih ${a.judul}`"
              @update:model-value="toggleSelected(a.id)"
            />
            <div class="min-w-0 flex-1">
              <p class="font-medium wrap-break-words">{{ a.judul }}</p>
              <p class="text-xs text-muted wrap-break-words">
                {{ a.mata_kuliah }}
              </p>
            </div>
          </div>
          <dl class="mt-2 space-y-1 text-xs">
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Tipe</dt>
              <dd class="text-right uppercase">{{ a.tipe }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Deadline</dt>
              <dd class="text-right">{{ formatDateTime(a.deadline) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Pelaksanaan</dt>
              <dd class="text-right">{{ formatDateTime(a.tanggal_ujian) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="shrink-0 text-muted">Ruangan</dt>
              <dd class="text-right">{{ a.ruangan_ujian || "-" }}</dd>
            </div>
          </dl>
          <div
            class="flex items-center justify-end gap-1 pt-2 mt-3 -mr-3 -mb-1 border-t border-default/50"
          >
            <UButton
              size="xs"
              variant="ghost"
              icon="i-lucide-info"
              aria-label="Detail"
              @click="openDetail(a)"
            />
            <UButton
              size="xs"
              variant="ghost"
              icon="i-lucide-edit"
              aria-label="Edit"
              @click="openEdit(a)"
            />
            <UButton
              size="xs"
              variant="ghost"
              color="error"
              icon="i-lucide-trash-2"
              aria-label="Hapus"
              @click="confirmDelete(a)"
            />
          </div>
        </div>
        <p
          v-if="!pagedItems.length"
          class="py-6 text-center text-sm text-muted"
        >
          {{
            items?.length
              ? "Tidak ada tugas/ujian yang cocok dengan filter atau pencarian."
              : "Belum ada tugas atau ujian."
          }}
        </p>
      </div>

      <!-- Desktop: tabel -->
      <div class="hidden overflow-x-auto md:block">
        <table class="w-full min-w-225 table-fixed text-sm">
          <thead>
            <tr class="border-b border-default">
              <th class="w-10 py-2">
                <UCheckbox
                  :model-value="pageSelectState"
                  aria-label="Pilih semua tugas/ujian di halaman ini"
                  @update:model-value="toggleSelectAllPage"
                />
              </th>
              <th class="text-left py-2 pr-8">Judul</th>
              <th class="w-40 text-left py-2 pr-2">Mata Kuliah</th>
              <th class="w-24 text-left py-2">Tipe</th>
              <th class="w-36 text-left py-2">Deadline</th>
              <th class="w-36 text-left py-2">Pelaksanaan</th>
              <th class="w-32 text-left py-2 pr-2">Ruangan</th>
              <th class="w-20 text-right py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="a in pagedItems"
              :key="a.id"
              class="border-b border-default/50"
              :class="isSelected(a.id) ? 'bg-primary/5' : ''"
            >
              <td class="py-2">
                <UCheckbox
                  :model-value="isSelected(a.id)"
                  :aria-label="`Pilih ${a.judul}`"
                  @update:model-value="toggleSelected(a.id)"
                />
              </td>
              <td class="py-2 pr-8">
                <p class="truncate" :title="a.judul">{{ a.judul }}</p>
              </td>
              <td class="py-2 pr-2 truncate" :title="a.mata_kuliah">
                {{ a.mata_kuliah }}
              </td>
              <td class="py-2 uppercase whitespace-nowrap">{{ a.tipe }}</td>
              <td class="py-2 whitespace-nowrap">
                {{ formatDateTime(a.deadline) }}
              </td>
              <td class="py-2 whitespace-nowrap">
                {{ formatDateTime(a.tanggal_ujian) }}
              </td>
              <td class="py-2 pr-2 truncate" :title="a.ruangan_ujian || '-'">
                {{ a.ruangan_ujian || "-" }}
              </td>
              <td class="py-2 text-right">
                <UButton
                  size="xs"
                  variant="ghost"
                  icon="i-lucide-info"
                  aria-label="Detail"
                  @click="openDetail(a)"
                />
                <UButton
                  size="xs"
                  variant="ghost"
                  icon="i-lucide-edit"
                  @click="openEdit(a)"
                />
                <UButton
                  size="xs"
                  variant="ghost"
                  color="error"
                  icon="i-lucide-trash-2"
                  @click="confirmDelete(a)"
                />
              </td>
            </tr>
            <tr v-if="!pagedItems.length">
              <td colspan="8" class="py-6 text-center text-sm text-muted">
                {{
                  items?.length
                    ? "Tidak ada tugas/ujian yang cocok dengan filter atau pencarian."
                    : "Belum ada tugas atau ujian."
                }}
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

    <UModal v-model:open="detailOpen">
      <template #content>
        <div
          class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto"
        >
          <!-- Header -->
          <div
            class="flex items-center justify-between pb-4 border-b border-default/30"
          >
            <div class="flex items-center gap-3">
              <div
                class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm"
              >
                <UIcon name="i-lucide-clipboard-list" class="text-xl" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">
                  Detail Tugas / Ujian
                </h3>
                <p class="text-xs text-muted">
                  Informasi lengkap tugas atau ujian
                </p>
              </div>
            </div>
            <UButton
              variant="ghost"
              color="neutral"
              icon="i-lucide-x"
              size="xs"
              class="rounded-lg"
              @click="detailOpen = false"
            />
          </div>

          <!-- Body -->
          <div class="space-y-4">
            <div>
              <h4 class="font-bold text-lg text-default leading-snug">
                {{ detailItem?.judul }}
              </h4>
              <p class="text-sm text-muted">{{ detailItem?.mata_kuliah }}</p>
              <div class="flex flex-wrap items-center gap-2 mt-2">
                <span
                  class="text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary font-medium capitalize"
                  >{{ detailItem?.tipe }}</span
                >
                <span
                  v-if="effectiveDate(detailItem)"
                  class="text-xs px-2.5 py-1 rounded-full bg-elevated text-muted font-medium"
                  >{{ formatDateTime(effectiveDate(detailItem)) }}</span
                >
              </div>
            </div>

            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <dt class="text-xs text-muted">Deadline</dt>
                <dd class="text-default font-medium">
                  {{ formatDateTime(detailItem?.deadline) }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">Pelaksanaan</dt>
                <dd class="text-default font-medium">
                  {{ formatDateTime(detailItem?.tanggal_ujian) }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">Ruangan</dt>
                <dd class="text-default font-medium">
                  {{ detailItem?.ruangan_ujian || "-" }}
                </dd>
              </div>
            </dl>

            <div>
              <p
                class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
              >
                Deskripsi / Petunjuk Pengerjaan
              </p>
              <p class="text-sm text-default whitespace-pre-wrap">
                {{ detailItem?.deskripsi || "Belum ada deskripsi." }}
              </p>
            </div>
          </div>

          <!-- Footer -->
          <div
            class="flex items-center justify-end pt-4 border-t border-default/30"
          >
            <UButton
              variant="outline"
              color="neutral"
              label="Tutup"
              size="md"
              class="rounded-xl px-4"
              @click="detailOpen = false"
            />
          </div>
        </div>
      </template>
    </UModal>

    <UModal v-model:open="modalOpen">
      <template #content>
        <div
          class="p-6 sm:p-7 space-y-5 bg-elevated/95 backdrop-blur-md rounded-2xl border border-default/50 shadow-2xl max-h-[85vh] overflow-y-auto"
        >
          <!-- Header -->
          <div
            class="flex items-center justify-between pb-4 border-b border-default/30"
          >
            <div class="flex items-center gap-3">
              <div
                class="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 shadow-sm"
              >
                <UIcon
                  :name="
                    editing
                      ? 'i-lucide-clipboard-pen'
                      : 'i-lucide-clipboard-plus'
                  "
                  class="text-xl"
                />
              </div>
              <div>
                <h3 class="font-bold text-lg text-default leading-snug">
                  {{ editing ? "Edit" : "Tambah" }} Tugas / Ujian
                </h3>
                <p class="text-xs text-muted">
                  Kelola tugas kuliah, kuis, praktikum, serta jadwal UTS/UAS
                </p>
              </div>
            </div>
            <UButton
              variant="ghost"
              color="neutral"
              icon="i-lucide-x"
              size="xs"
              class="rounded-lg"
              @click="modalOpen = false"
            />
          </div>

          <!-- Form Fields -->
          <div class="space-y-4">
            <div>
              <label
                class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                >Judul Tugas / Ujian <span class="text-error">*</span></label
              >
              <UInput
                v-model="form.judul"
                placeholder="Contoh: Laporan Akhir Praktikum Jaringan"
                size="md"
                class="w-full shadow-sm"
                :color="formErrors.judul ? 'error' : undefined"
                @input="formErrors.judul = ''"
              />
              <p v-if="formErrors.judul" class="text-xs text-error mt-1">
                {{ formErrors.judul }}
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                  >Mata Kuliah <span class="text-error">*</span></label
                >
                <UInput
                  v-model="form.mata_kuliah"
                  placeholder="Contoh: Jaringan Komputer"
                  size="md"
                  class="w-full shadow-sm"
                  :color="formErrors.mata_kuliah ? 'error' : undefined"
                  @input="formErrors.mata_kuliah = ''"
                />
                <p
                  v-if="formErrors.mata_kuliah"
                  class="text-xs text-error mt-1"
                >
                  {{ formErrors.mata_kuliah }}
                </p>
              </div>
              <div>
                <label
                  class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                  >Tipe Aktivitas <span class="text-error">*</span></label
                >
                <USelect
                  v-model="form.tipe"
                  :items="tipeOpts"
                  placeholder="Pilih tipe aktivitas"
                  size="md"
                  class="w-full shadow-sm"
                  :color="formErrors.tipe ? 'error' : undefined"
                  @update:model-value="formErrors.tipe = ''"
                />
                <p v-if="formErrors.tipe" class="text-xs text-error mt-1">
                  {{ formErrors.tipe }}
                </p>
              </div>
            </div>

            <div>
              <label
                class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                >Deskripsi / Petunjuk Pengerjaan
                <span class="text-error">*</span></label
              >
              <UTextarea
                v-model="form.deskripsi"
                placeholder="Tuliskan instruksi pengerjaan, format file, atau link submit..."
                :rows="3"
                size="md"
                class="w-full shadow-sm"
                :color="formErrors.deskripsi ? 'error' : undefined"
                @input="formErrors.deskripsi = ''"
              />
              <p v-if="formErrors.deskripsi" class="text-xs text-error mt-1">
                {{ formErrors.deskripsi }}
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                >
                  Deadline Pengumpulan (Tugas)
                  <span v-if="needsDeadline" class="text-error">*</span>
                </label>
                <DateTimeField
                  v-model="form.deadline"
                  default-time="23:59"
                  placeholder="Pilih tanggal & waktu deadline"
                  :disabled="!needsDeadline"
                  @update:model-value="formErrors.deadline = ''"
                />
                <p v-if="formErrors.deadline" class="text-xs text-error mt-1">
                  {{ formErrors.deadline }}
                </p>
                <p v-else-if="needsDeadline" class="text-xs text-muted mt-1">
                  Wajib untuk tipe TUGAS dan TUBES
                </p>
                <p v-else class="text-xs text-muted mt-1">
                  Tidak berlaku untuk tipe {{ form.tipe.toUpperCase() }}
                </p>
              </div>
              <div>
                <label
                  class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                >
                  Jadwal Pelaksanaan (Ujian/Praktikum)
                  <span v-if="needsJadwal" class="text-error">*</span>
                </label>
                <DateTimeField
                  v-model="form.tanggal_ujian"
                  placeholder="Pilih tanggal & waktu pelaksanaan"
                  :disabled="!needsJadwal"
                  @update:model-value="formErrors.tanggal_ujian = ''"
                />
                <p
                  v-if="formErrors.tanggal_ujian"
                  class="text-xs text-error mt-1"
                >
                  {{ formErrors.tanggal_ujian }}
                </p>
                <p v-else-if="needsJadwal" class="text-xs text-muted mt-1">
                  Wajib untuk tipe UTS, UAS dan PRAKTIKUM
                </p>
                <p v-else class="text-xs text-muted mt-1">
                  Tidak berlaku untuk tipe {{ form.tipe.toUpperCase() }}
                </p>
              </div>
            </div>

            <div>
              <label
                class="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5"
                >Ruangan Ujian / Lokasi (Opsional)</label
              >
              <UInput
                v-model="form.ruangan_ujian"
                placeholder="Contoh: Ruang 301 / Lab Komputer 1"
                size="md"
                class="w-full shadow-sm"
              />
            </div>

            <p class="text-xs text-muted">
              <span class="text-error font-semibold">*</span> Wajib diisi
            </p>
          </div>

          <!-- Footer Actions -->
          <div
            class="flex items-center justify-end gap-3 pt-4 border-t border-default/30"
          >
            <UButton
              variant="outline"
              color="neutral"
              label="Batal"
              size="md"
              class="rounded-xl px-4"
              @click="modalOpen = false"
            />
            <UButton
              :loading="loading"
              label="Simpan Tugas"
              color="primary"
              icon="i-lucide-check"
              size="md"
              class="rounded-xl px-5 shadow-sm"
              @click="save"
            />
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
  </div>
</template>
