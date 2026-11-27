import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

try { document.documentElement.dataset.theme = localStorage.getItem('cc-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch { /* private mode */ }
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
