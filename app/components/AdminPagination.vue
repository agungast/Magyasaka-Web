<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  page: number
  itemsPerPage: number
  total: number
  pageSizeOptions?: number[]
}>(), {
  pageSizeOptions: undefined
})

const emit = defineEmits<{
  (e: 'update:page' | 'update:itemsPerPage', value: number): void
}>()

const sizeOptions = computed(() => (props.pageSizeOptions || []).map(n => ({ label: String(n), value: n })))
</script>

<template>
  <div v-if="total > (pageSizeOptions?.length ? Math.min(...pageSizeOptions) : itemsPerPage)" class="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4">
    <p class="text-xs text-muted">{{ total }} data</p>
    <div class="flex flex-wrap items-center gap-2">
      <USelect
        v-if="sizeOptions.length"
        :model-value="itemsPerPage"
        :items="sizeOptions"
        size="xs"
        class="w-20"
        aria-label="Data per halaman"
        @update:model-value="emit('update:itemsPerPage', Number($event))"
      />
      <UPagination
        :page="page"
        :total="total"
        :items-per-page="itemsPerPage"
        size="sm"
        @update:page="emit('update:page', $event)"
      />
    </div>
  </div>
</template>
