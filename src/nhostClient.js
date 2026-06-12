import { NhostClient } from '@nhost/react';

const subdomain = (import.meta.env.VITE_NHOST_SUBDOMAIN || '').replace(/^["']|["']$/g, '');
const region = (import.meta.env.VITE_NHOST_REGION || '').replace(/^["']|["']$/g, '');

// Initialize Nhost Client with cleaned Vite environment variables.
export const nhost = new NhostClient({
  subdomain,
  region,
});

