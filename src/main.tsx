import { createRoot } from 'react-dom/client';
import { ModuleErrorBoundary } from './components/ModuleErrorBoundary';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ModuleErrorBoundary name="Vortex AI">
    <App />
  </ModuleErrorBoundary>,
);
