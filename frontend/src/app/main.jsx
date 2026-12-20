import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AppPage } from './AppPage.jsx';
import { initializeAdminLink } from '../features/admin/adminAccess.js';
import { initializeWorkspace } from './workspace.js';
import '../styles/app.css';
import '../features/points/pointCabinet.css';
import '../features/support/support.css';
import '../styles/install.css';

const root = createRoot(document.getElementById('root'));
const actions = {};
const showServiceLink = !location.pathname.endsWith('/login.html');

flushSync(() => root.render(<AppPage actions={actions} showServiceLink={showServiceLink} />));
Object.assign(actions, initializeWorkspace());
initializeAdminLink();
