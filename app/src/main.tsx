import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { CloudGate } from './cloud/CloudUI';
import './styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><CloudGate><App /></CloudGate></StrictMode>);
