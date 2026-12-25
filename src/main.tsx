import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import App from './App.tsx'
import { BackdropProvider } from './ui/paper/BackdropProvider.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BackdropProvider>
      <App />
    </BackdropProvider>
  </StrictMode>,
)
