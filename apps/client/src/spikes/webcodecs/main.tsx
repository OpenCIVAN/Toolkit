// SPDX-License-Identifier: BSD-3-Clause
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installCivaGlobal } from '../../civa-global.js';
import { SpikeApp } from './SpikeApp.js';

const tracker = installCivaGlobal();
const root = document.getElementById('root');
if (!root) throw new Error('#root missing from spike-webcodecs.html');

createRoot(root).render(
  <StrictMode>
    <SpikeApp tracker={tracker} />
  </StrictMode>,
);
