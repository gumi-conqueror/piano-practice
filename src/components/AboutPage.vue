<script setup lang="ts">
import { ref } from 'vue';
import { invoke, isTauri } from '@tauri-apps/api/core';
import links from '../platform/about-links.json';
import { version } from '../../package.json';

const error = ref('');
async function openLink(event: MouseEvent, link: keyof typeof links) {
  if (!isTauri() || event.button > 1) return;
  event.preventDefault();
  error.value = '';
  try {
    await invoke('open_about_link', { link });
  } catch {
    error.value = '无法打开外部浏览器，请稍后重试。';
  }
}
</script>

<template>
  <section class="workspace about-page">
    <div class="eyebrow">ABOUT PIANO PRACTICE</div>
    <h1>关于</h1>
    <p>Piano Practice {{ version }} · 看谱弹奏与听后复述</p>
    <p>练习、声音和记录均在本机处理。应用不会上传数据或连接在线服务。</p>
    <h2>项目与开源组件</h2>
    <p>以下链接仅在点击时通过外部浏览器或新标签页打开。</p>
    <ul>
      <li
        v-for="(link, id) in links"
        :key="id"
      >
        <a
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          @click="openLink($event, id)"
          @auxclick="openLink($event, id)"
          >{{ link.label }}</a
        >
      </li>
    </ul>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
  </section>
</template>

<style scoped>
.about-page {
  max-width: 900px;
}
h2 {
  margin-top: 36px;
  font-size: 18px;
}
p {
  color: #56635c;
  line-height: 1.8;
}
ul {
  padding-left: 20px;
}
li {
  margin: 18px 0;
}
a {
  color: #27634b;
  text-underline-offset: 4px;
}
</style>
