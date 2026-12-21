import { createRouter, createWebHistory } from 'vue-router'
import { useSession } from '../stores/session.js'

const routes = [
  { path: '/', name: 'catalog', component: () => import('../views/CatalogView.vue') },
  { path: '/packages/:number(\\d+)', name: 'package', component: () => import('../views/PackageView.vue') },
  // O token vem no fragmento (#): /access#<token>.
  { path: '/access', name: 'access', component: () => import('../views/AccessView.vue') },
  { path: '/buyer', name: 'buyer', component: () => import('../views/BuyerView.vue') },
  { path: '/login', name: 'login', component: () => import('../views/LoginView.vue') },
  {
    path: '/seller',
    component: () => import('../views/seller/SellerLayout.vue'),
    meta: { seller: true },
    children: [
      // A área abre em Lotes: a ordem das abas segue o fluxo (lotes da planilha, depois os pacotes que os agrupam).
      // A área do vendedor abre no Painel de vendas (2026-12-21; antes em Lotes).
      { path: '', redirect: { name: 'seller-sales' } },
      { path: 'lots', name: 'seller-lots', component: () => import('../views/seller/SellerLotsView.vue') },
      { path: 'lots/:id', name: 'seller-lot', component: () => import('../views/seller/LotView.vue') },
      { path: 'packages', name: 'seller-packages', component: () => import('../views/seller/SellerPackagesView.vue') },
      { path: 'packages/:id', name: 'seller-package', component: () => import('../views/seller/PackageEditView.vue') },
      { path: 'sales', name: 'seller-sales', component: () => import('../views/seller/SalesDashboardView.vue') },
      { path: 'buyers', name: 'seller-buyers', component: () => import('../views/seller/BuyersView.vue') },
      { path: 'buyers/:id', name: 'seller-buyer', component: () => import('../views/seller/BuyerView.vue') },
      { path: 'inquiries', name: 'seller-inquiries', component: () => import('../views/seller/InquiriesView.vue') },
      { path: 'links', name: 'seller-links', component: () => import('../views/seller/AccessLinksView.vue') },
      { path: 'settings', name: 'seller-settings', component: () => import('../views/seller/SettingsView.vue') },
      { path: 'users', name: 'seller-users', component: () => import('../views/seller/UsersView.vue'), meta: { admin: true } },
      { path: 'account', name: 'seller-account', component: () => import('../views/seller/AccountView.vue') },
      { path: 'help', redirect: { name: 'seller-help-how' } },
      { path: 'help/how', name: 'seller-help-how', component: () => import('../views/seller/HowItWorksView.vue') },
      { path: 'help/guide', name: 'seller-help-guide', component: () => import('../views/seller/GuideView.vue') },
      { path: 'help/import', name: 'seller-help-import', component: () => import('../views/seller/HelpView.vue') }
    ]
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../views/NotFoundView.vue') }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, from, saved) => saved || (to.path !== from.path ? { top: 0 } : undefined)
})

router.beforeEach(async (to) => {
  const session = useSession()
  await session.load()
  if (to.matched.some((r) => r.meta.seller) && !session.state.user) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.matched.some((r) => r.meta.admin) && session.state.user?.role !== 'admin') {
    return { name: 'seller-sales' }
  }
  return true
})

export default router
