import { createRouter, createWebHistory } from 'vue-router'
import ElectronicBoardView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'electronic-board', component: ElectronicBoardView },
    { path: '/:pathMatch(.*)*', redirect: { name: 'electronic-board' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

export default router
