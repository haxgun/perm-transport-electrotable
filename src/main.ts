import type { App } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

export default function configureBoard(app: App) {
  app.use(createPinia().use(piniaPluginPersistedstate))
}
