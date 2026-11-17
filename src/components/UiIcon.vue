<script setup lang="ts">
defineProps<{
  name:
    | 'music'
    | 'headphones'
    | 'keyboard'
    | 'play'
    | 'pause'
    | 'refresh'
    | 'arrow'
    | 'history'
    | 'settings'
    | 'info'
    | 'check'
    | 'volume';
  size?: number;
}>();
const paths = {
  music:
    'M9 18V5l12-2v13M9 8l12-2M9 18c0 1.7-1.8 3-4 3s-3-1-3-2.5S4 16 6 16c1.2 0 2.2.3 3 1M21 16c0 1.7-1.8 3-4 3s-3-1-3-2.5S16 14 18 14c1.2 0 2.2.3 3 1',
  headphones: 'M3 14v-3a9 9 0 0 1 18 0v3M3 13h3v8H4a1 1 0 0 1-1-1zM21 13h-3v8h2a1 1 0 0 0 1-1z',
  keyboard: 'M2 5h20v14H2zM6 5v9h3V5M15 5v9h3V5M7 14v5M12 5v14M17 14v5',
  play: 'm8 4 12 8-12 8z',
  pause: 'M8 5v14M16 5v14',
  refresh: 'M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 14 6M18 18A8 8 0 0 1 4 12',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  history: 'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',
  settings: 'M4 7h16M4 17h16M8 4v6M16 14v6',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 11v6M12 7v.1',
  check: 'm5 12 4 4L19 6',
  volume: 'm3 9 5 0 5-5v16l-5-5H3zM17 8a6 6 0 0 1 0 8M20 5a10 10 0 0 1 0 14',
};
</script>
<template>
  <svg
    :width="size ?? 20"
    :height="size ?? 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>
