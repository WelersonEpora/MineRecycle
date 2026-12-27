<template>
  <!-- Com filtro e nenhuma foto: moldura vazia do mesmo tamanho, para a página não pular enquanto se digita. -->
  <div v-if="!photos.length && filtered" class="mr-gallery">
    <div class="mr-gallery-stage mr-gallery-empty">
      <span class="mr-gallery-empty-icon" aria-hidden="true"><i class="bi bi-funnel"></i></span>
      <span class="mr-gallery-empty-text">{{ t('gallery.noPhotosForFilter') }}</span>
      <button type="button" class="mr-gallery-empty-btn" @click="emit('clear')"><i class="bi bi-x-lg me-1"></i>{{ t('package.clearFilters') }}</button>
    </div>
    <div class="small mt-1 mr-gallery-caption"></div>
    <div class="mr-gallery-strip" aria-hidden="true"><span class="mr-gallery-slot"></span></div>
  </div>
  <div v-else-if="photos.length" class="mr-gallery">
    <!-- Foto principal: setas dentro da imagem, contador e tela cheia (2026-12-03). -->
    <div class="mr-gallery-stage" @touchstart.passive="touchStart" @touchend="touchEnd">
      <button type="button" class="mr-gallery-photo" :aria-label="t('gallery.enlarge', { n: index + 1 })" @click="openViewer(false)">
        <img :src="current.webUrl" :alt="current.title || ''" />
      </button>
      <template v-if="multi">
        <button type="button" class="mr-gallery-nav mr-gallery-nav--prev" :aria-label="t('gallery.previous')" @click="go(-1)">
          <i class="bi bi-chevron-left"></i>
        </button>
        <button type="button" class="mr-gallery-nav mr-gallery-nav--next" :aria-label="t('gallery.next')" @click="go(1)">
          <i class="bi bi-chevron-right"></i>
        </button>
        <span class="mr-gallery-counter">{{ index + 1 }} / {{ photos.length }}</span>
      </template>
      <!-- Só o ícone, no canto superior direito; o nome vai no balão (data-tip). -->
      <button
        type="button"
        class="mr-gallery-full"
        :aria-label="t('gallery.fullscreen')"
        :data-tip="t('gallery.fullscreen')"
        @click="openViewer(false)"
      >
        <i class="bi bi-arrows-fullscreen" aria-hidden="true"></i>
      </button>
      <!-- Com filtro: quantas fotos combinam e o atalho para limpar. -->
      <span v-if="filtered" class="mr-gallery-filter">
        <i class="bi bi-funnel-fill" aria-hidden="true"></i>
        {{ t('gallery.filterCount', { n: photos.length, total }) }}
        <button type="button" :aria-label="t('package.clearFilters')" :title="t('package.clearFilters')" @click="emit('clear')">
          <i class="bi bi-x-lg"></i>
        </button>
      </span>
    </div>
    <div class="small text-secondary mt-1 mr-gallery-caption">{{ current.title }}</div>

    <!-- Uma linha só: 5 miniaturas em volta da atual e o "+N fotos", que abre a grade com todas. -->
    <div v-if="filtered && !multi" class="mr-gallery-strip" aria-hidden="true"><span class="mr-gallery-slot"></span></div>
    <div v-if="multi" class="mr-gallery-strip">
      <button
        v-for="s in strip"
        :key="s.p.id"
        type="button"
        class="mr-gallery-tile"
        :class="{ active: s.i === index }"
        :aria-label="t('gallery.photoN', { n: s.i + 1 })"
        :aria-current="s.i === index ? 'true' : undefined"
        @click="index = s.i"
      >
        <img :src="s.p.thumbUrl" :alt="s.p.title || ''" loading="lazy" />
      </button>
      <button v-if="hasMore" type="button" class="mr-gallery-tile mr-gallery-more" :aria-label="t('gallery.seeAllN', { n: photos.length })" @click="openViewer(true)">
        <img :src="morePhoto.thumbUrl" alt="" loading="lazy" />
        <span class="mr-gallery-more-label">
          <strong>+{{ photos.length - STRIP }}</strong>
          <span>{{ t('gallery.photos') }}</span>
        </span>
      </button>
    </div>

    <!-- Visualizador em tela cheia: foto grande com faixa de miniaturas, ou a grade com todas. -->
    <Teleport to="body">
      <div v-if="viewer" ref="viewerEl" class="mr-viewer" role="dialog" aria-modal="true" :aria-label="t('gallery.title')" tabindex="-1">
        <div class="mr-viewer-top">
          <div class="mr-viewer-info">
            <span class="mr-viewer-counter">{{ index + 1 }} / {{ photos.length }}</span>
            <span v-if="current.title" class="mr-viewer-title">{{ current.title }}</span>
          </div>
          <div class="d-flex gap-2">
            <button v-if="multi && !grid" type="button" class="mr-viewer-btn" :aria-label="t('gallery.seeAll')" @click="showGrid">
              <i class="bi bi-grid-3x3-gap"></i> <span>{{ t('gallery.seeAll') }}</span>
            </button>
            <button v-if="grid" type="button" class="mr-viewer-btn" :aria-label="t('gallery.backToPhoto')" @click="grid = false">
              <i class="bi bi-image"></i> <span>{{ t('gallery.backToPhoto') }}</span>
            </button>
            <button type="button" class="mr-viewer-btn mr-viewer-btn--round" :aria-label="t('common.close')" @click="closeViewer">
              <i class="bi bi-x-lg"></i>
            </button>
          </div>
        </div>

        <template v-if="!grid">
          <div class="mr-viewer-stage" @touchstart.passive="touchStart" @touchend="touchEnd">
            <img :src="current.webUrl" :alt="current.title || ''" />
            <template v-if="multi">
              <button type="button" class="mr-viewer-nav mr-viewer-nav--prev" :aria-label="t('gallery.previous')" @click="go(-1)">
                <i class="bi bi-chevron-left"></i>
              </button>
              <button type="button" class="mr-viewer-nav mr-viewer-nav--next" :aria-label="t('gallery.next')" @click="go(1)">
                <i class="bi bi-chevron-right"></i>
              </button>
            </template>
          </div>
          <div v-if="multi" class="mr-viewer-film">
            <button
              v-for="s in film"
              :key="s.p.id"
              type="button"
              class="mr-viewer-thumb"
              :class="{ active: s.i === index }"
              :aria-label="t('gallery.photoN', { n: s.i + 1 })"
              :aria-current="s.i === index ? 'true' : undefined"
              @click="index = s.i"
            >
              <img :src="s.p.thumbUrl" alt="" loading="lazy" />
            </button>
          </div>
        </template>

        <!-- Quem rola é o contêiner; a grade dentro dele tem altura livre (com a grade
             no próprio contêiner de altura fixa, centenas de fotos viravam faixas finas). -->
        <div v-else ref="gridEl" class="mr-viewer-grid">
          <div class="mr-viewer-grid-cells">
            <button
              v-for="(p, i) in photos"
              :key="p.id"
              type="button"
              class="mr-viewer-cell"
              :class="{ active: i === index }"
              :aria-label="t('gallery.photoN', { n: i + 1 })"
              @click="pickFromGrid(i)"
            >
              <img :src="p.thumbUrl" :alt="p.title || ''" loading="lazy" />
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
  <p v-else class="text-secondary small">{{ t('package.noPhotos') }}</p>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

// Galeria de fotos (pacote e lote). Decisão de 2026-12-03: pacotes podem ter centenas de fotos, então a página mostra
// só uma linha de miniaturas em volta da atual e o "+N fotos"; o resto fica no visualizador em tela cheia (foto grande,
// faixa de miniaturas e grade com todas). Sem botão de baixar: o público nunca recebe o original.
const STRIP = 5 // miniaturas na linha da página (mais o "+N")
const FILM = 11 // miniaturas na faixa do visualizador
const SWIPE = 50 // px de arrasto para trocar de foto

// filtered/total: a página filtra as fotos (filtro dos lotes, ESP-10); a galeria guarda o espaço e mostra a contagem.
const props = defineProps({
  photos: { type: Array, required: true },
  filtered: { type: Boolean, default: false },
  total: { type: Number, default: 0 }
})
const emit = defineEmits(['clear'])
const { t } = useI18n()
const index = ref(0)
const viewer = ref(false)
const grid = ref(false)
const viewerEl = ref(null)
const gridEl = ref(null)
let returnFocus = null
let touchX = null

const multi = computed(() => props.photos.length > 1)
const current = computed(() => props.photos[Math.min(index.value, props.photos.length - 1)] || {})
const hasMore = computed(() => props.photos.length > STRIP + 1)

// Janela de `size` fotos em volta da atual, sempre cheia (perto das pontas, encosta nelas).
function windowAround(size) {
  const n = Math.min(size, props.photos.length)
  const start = Math.max(0, Math.min(index.value - Math.floor(size / 2), props.photos.length - n))
  return props.photos.slice(start, start + n).map((p, k) => ({ p, i: start + k }))
}
const strip = computed(() => windowAround(hasMore.value ? STRIP : props.photos.length))
const film = computed(() => windowAround(FILM))
const morePhoto = computed(() => {
  const last = strip.value.at(-1)
  return props.photos[(last.i + 1) % props.photos.length]
})

function go(step) {
  const n = props.photos.length
  index.value = (index.value + step + n) % n
}

function touchStart(e) {
  touchX = e.changedTouches[0].clientX
}
function touchEnd(e) {
  if (touchX === null || !multi.value) return
  const dx = e.changedTouches[0].clientX - touchX
  touchX = null
  if (Math.abs(dx) >= SWIPE) go(dx < 0 ? 1 : -1)
}

async function openViewer(withGrid) {
  returnFocus = document.activeElement
  grid.value = withGrid && multi.value
  viewer.value = true
  document.body.style.overflow = 'hidden'
  // Captura em window: o Esc do visualizador não chega ao modal do lote que estiver por baixo.
  window.addEventListener('keydown', onKey, true)
  await nextTick()
  viewerEl.value?.focus()
  if (grid.value) void scrollGridToCurrent()
}

function closeViewer() {
  viewer.value = false
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey, true)
  returnFocus?.focus?.()
}

function showGrid() {
  grid.value = true
  void scrollGridToCurrent()
}

async function scrollGridToCurrent() {
  await nextTick()
  gridEl.value?.querySelector('.mr-viewer-cell.active')?.scrollIntoView({ block: 'center' })
}

function pickFromGrid(i) {
  index.value = i
  grid.value = false
}

function onKey(e) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    if (grid.value) grid.value = false
    else closeViewer()
  } else if (!grid.value && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault()
    go(e.key === 'ArrowRight' ? 1 : -1)
  }
}

// Pré-carrega a próxima e a anterior, para a navegação ser imediata.
watch(index, (i) => {
  const n = props.photos.length
  if (n < 2) return
  for (const k of [(i + 1) % n, (i - 1 + n) % n]) {
    const url = props.photos[k]?.webUrl
    if (url) new Image().src = url
  }
})
watch(
  () => props.photos.map((p) => p.id).join(),
  () => (index.value = 0)
)
onBeforeUnmount(() => {
  if (viewer.value) closeViewer()
})
</script>
