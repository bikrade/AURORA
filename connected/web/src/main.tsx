import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './auth/AuthProvider'
import { App } from './App'
import './styles.css'

const cache = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 5000, refetchOnWindowFocus: false, refetchOnReconnect: false, refetchIntervalInBackground: false },
    mutations: { retry: false },
  },
})

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={cache}><BrowserRouter>
  <AuthProvider><App /></AuthProvider>
</BrowserRouter></QueryClientProvider></StrictMode>)
