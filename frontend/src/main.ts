import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import '@fontsource/source-sans-3/latin-400.css'
import '@fontsource/source-sans-3/latin-600.css'
import '@fontsource/source-sans-3/latin-700.css'
import '@fontsource/source-sans-3/latin-800.css'
import '@fontsource/source-sans-3/latin-900.css'
import './style.css'
import { useData } from './stores/data'
import { useSync } from './stores/sync'
import { useAuth } from './stores/auth'

const app = createApp(App).use(createPinia()).use(router)

const sync = useSync()
const data = useData()
sync.init().then(() => data.load())
useAuth().refresh()

app.mount('#app')
