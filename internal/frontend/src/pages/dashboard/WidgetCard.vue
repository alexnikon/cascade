<script setup>
defineProps({ widget: { type: Object, required: true }, label: String });
defineEmits(['scale', 'remove']);
</script>

<template>
  <div class="grid-stack-item-content content-panel">
    <div class="dash-card">
      <div class="dash-card-header">
        <span>{{ widget.type === 'monitoring' && widget.title ? widget.title : label }}</span>
        <div style="display:flex; align-items:center; gap:4px;" @pointerdown.stop @mousedown.stop @touchstart.stop>
          <slot name="actions" />
          <template v-if="widget.type !== 'monitoring'">
            <button @click="$emit('scale', -0.1)" title="Smaller text"
              style="opacity:0.55; background:none; border:none; cursor:pointer; padding:0 2px; line-height:1; color:inherit; font-size:0.8rem;" class="icon-action">−</button>
            <span style="opacity:0.4; font-size:0.65rem; min-width:2.2em; text-align:center;">{{ Math.round((widget.fontScale || 1) * 100) }}%</span>
            <button @click="$emit('scale', 0.1)" title="Larger text"
              style="opacity:0.55; background:none; border:none; cursor:pointer; padding:0 2px; line-height:1; color:inherit; font-size:0.8rem;" class="icon-action">+</button>
          </template>
          <button @click="$emit('remove')" title="Remove widget"
            style="opacity:0.5; background:none; border:none; cursor:pointer; padding:0; line-height:1; color:inherit; margin-left:2px;" class="icon-action">✕</button>
        </div>
      </div>
      <div class="dash-card-body" :class="{
        'monitoring-body': widget.type === 'monitoring',
        'monitoring-body-fit': widget.type === 'monitoring' && (widget.graphs || []).length <= 2,
      }" :style="{ zoom: widget.type !== 'monitoring' && widget.fontScale ? widget.fontScale : null }">
        <slot />
      </div>
    </div>
  </div>
</template>
