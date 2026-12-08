<script setup lang="ts">
import { LEVEL_OPTIONS, type PermissionLevel, type PermissionOption, type Permissions } from '../../lib/permissions'

/**
 * Permissões de um usuário por seção do menu: Sem acesso, Só ver, Ver e alterar; e as permissões extras (ex.: ver o
 * CPF completo em Vendas). As seções vêm da API (GET /api/users).
 */
const props = defineProps<{ sections: PermissionOption[]; flags: PermissionOption[]; idPrefix: string }>()
const model = defineModel<Permissions>({ required: true })

function level(key: string): PermissionLevel {
  const value = model.value[key]
  return value === 'view' || value === 'edit' ? value : 'none'
}

function setLevel(key: string, value: PermissionLevel) {
  model.value = { ...model.value, [key]: value }
}

function setAll(value: PermissionLevel) {
  model.value = { ...model.value, ...Object.fromEntries(props.sections.map((s) => [s.key, value])) }
}

function setFlag(key: string, value: boolean) {
  model.value = { ...model.value, [key]: value }
}
</script>

<template>
  <fieldset class="space-y-3">
    <legend class="field-label">Permissões</legend>
    <div class="flex flex-wrap gap-3 text-[13px]">
      <span class="text-ink-3">Marcar todas:</span>
      <button v-for="opt in LEVEL_OPTIONS" :key="opt.value" type="button" class="btn-link" :data-test="`todas-${opt.value}`" @click="setAll(opt.value)">
        {{ opt.label }}
      </button>
    </div>
    <ul class="divide-y divide-line rounded-card border border-line">
      <li v-for="section in sections" :key="section.key" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <label :for="`${idPrefix}-${section.key}`" class="text-[14px] text-ink">{{ section.label }}</label>
        <select
          :id="`${idPrefix}-${section.key}`"
          :data-test="`perm-${section.key}`"
          :value="level(section.key)"
          class="input h-8 w-40 py-0 text-[14px]"
          @change="setLevel(section.key, ($event.target as HTMLSelectElement).value as PermissionLevel)"
        >
          <option v-for="opt in LEVEL_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </li>
    </ul>
    <label v-for="flag in flags" :key="flag.key" class="flex items-center gap-2 text-[14px] text-ink">
      <input
        type="checkbox"
        :data-test="`perm-${flag.key}`"
        :checked="model[flag.key] === true"
        @change="setFlag(flag.key, ($event.target as HTMLInputElement).checked)"
      />
      {{ flag.label }}
    </label>
  </fieldset>
</template>
