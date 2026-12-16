import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/work-sans'
import '@fontsource-variable/fraunces/full'
import '@fontsource-variable/fraunces/full-italic'
import '@fontsource-variable/bricolage-grotesque/standard'
import '@fontsource/caveat-brush'
import '@fontsource/space-mono/400'
import '@fontsource/space-mono/700'
import '@fontsource-variable/doto'
import './index.css'
import App from './App.tsx'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
