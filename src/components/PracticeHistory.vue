<script setup lang="ts">
import UiIcon from './UiIcon.vue';
import { sessionHistoryLimit, type SessionSummary } from '../practice/storage.ts';
defineProps<{ history: readonly SessionSummary[]; storageError: string }>();
const emit = defineEmits<{ back: [] }>();
function dateLabel(date: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}
</script>
<template>
  <div class="workspace history-page">
    <div class="page-heading">
      <div>
        <div class="eyebrow">YOUR PRACTICE JOURNAL</div>
        <h1>每一次练习，都算数。</h1>
        <p>最近 {{ sessionHistoryLimit }} 次练习保存在当前设备。辅助、重试与首次完成分别记录。</p>
      </div>
      <button
        class="button primary"
        @click="emit('back')"
      >
        返回练习室
        <UiIcon
          name="arrow"
          :size="16"
        />
      </button>
    </div>
    <div
      v-if="storageError"
      class="notice warning"
      role="alert"
    >
      {{ storageError }}
    </div>
    <section
      v-if="history.length"
      class="panel history-list"
    >
      <article
        v-for="session in history"
        :key="session.id"
        class="history-row"
      >
        <span class="history-icon"
          ><UiIcon :name="session.mode === 'read' ? 'music' : 'headphones'"
        /></span>
        <div>
          <h2>{{ session.mode === 'read' ? '看谱弹奏' : '听后复述' }}</h2>
          <p>{{ dateLabel(session.date) }}</p>
        </div>
        <div><strong>{{ session.completed }}</strong><small>完成</small></div>
        <div><strong>{{ session.firstTry }}</strong><small>首次独立完成</small></div>
        <div><strong>{{ session.wrong }}</strong><small>错音</small></div>
        <div>
          <strong>{{ Math.floor(session.seconds / 60) }}<small> 分钟</small></strong
          ><small>{{ session.skipped }} 题跳过</small>
        </div>
      </article>
    </section>
    <section
      v-else
      class="panel empty-history"
    >
      <UiIcon
        name="history"
        :size="44"
      />
      <h2>从第一段旋律开始</h2>
      <p>完成练习后，这里会留下你的练习记录。</p>
      <button
        class="button primary"
        @click="emit('back')"
      >
        去练习
        <UiIcon
          name="arrow"
          :size="16"
        />
      </button>
    </section>
    <p class="history-note">
      记录仅保存在本机。浏览器清理数据后可能丢失；完整音符记录可在练习结束前导出。
    </p>
  </div>
</template>
<style scoped>
.history-list {
  padding: 0 25px;
}
.history-row {
  display: grid;
  grid-template-columns: 40px 1.8fr repeat(4, 1fr);
  align-items: center;
  gap: 16px;
  padding: 25px 0;
  border-bottom: 1px solid var(--border);
}
.history-row:last-child {
  border: 0;
}
.history-row h2 {
  margin: 0 0 8px;
}
.history-row p {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
}
.history-row strong {
  font-size: 18px;
  font-weight: 500;
  display: block;
  margin-bottom: 5px;
}
.history-row small {
  font-size: 10px;
  color: var(--muted);
}
.history-icon {
  width: 38px;
  height: 40px;
  border-radius: 8px;
  background: #ecf1e4;
  color: #7f986e;
  display: grid;
  place-items: center;
}
.history-note {
  font-size: 11px;
  color: #a1ab96;
  margin-top: 20px;
}
.empty-history {
  text-align: center;
  padding: 85px 20px;
  color: #8ea480;
}
.empty-history h2 {
  margin: 24px 0 12px;
  color: var(--green);
}
.empty-history p {
  font-size: 12px;
  color: var(--muted);
}
.empty-history .button {
  margin-top: 15px;
}
@media (max-width: 740px) {
  .history-row {
    grid-template-columns: 30px 1fr 1fr;
    gap: 13px;
  }
  .history-row > div:nth-last-child(-n + 3) {
    display: none;
  }
  .history-page .page-heading {
    display: block;
  }
  .history-page .page-heading > .button {
    margin-top: 20px;
  }
}
</style>
