import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import App from './App.tsx'
import { GroundProvider } from './ui/ground/Ground.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GroundProvider>
      <App />
    </GroundProvider>
  </StrictMode>,
)
