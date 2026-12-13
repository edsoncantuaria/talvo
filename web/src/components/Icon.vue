<script setup lang="ts">
defineProps<{ name: string }>();
const paths: Record<string, string[]> = {
  groups: ["M12 2 2 7l10 5 10-5-10-5z", "m2 17 10 5 10-5", "m2 12 10 5 10-5"],
  folders: ["M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"],
  quarantine: ["M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"],
  report: ["M3 3v18h18", "M18 17V9", "M13 17V5", "M8 17v-3"],
  billing: ["M2 8.5A2.5 2.5 0 0 1 4.5 6h15A2.5 2.5 0 0 1 22 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 15.5z", "M2 10h20"],
  company: ["M3 21h18", "M5 21V7l7-4 7 4v14", "M9 21v-6h6v6"],
  info: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 16v-4", "M12 8h.01"],
  chevron: ["m6 9 6 6 6-6"],
  check: ["M20 6 9 17l-5-5"],
  close: ["M18 6 6 18", "M6 6l12 12"],
};
</script>

<template>
  <svg
       class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
  >
    <path v-for="d in paths[name] ?? []" :key="d" :d="d" />
  </svg>
</template>
