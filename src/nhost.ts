import { NhostClient } from '@nhost/react';

const subdomain = import.meta.env.VITE_NHOST_SUBDOMAIN || '';
const region = import.meta.env.VITE_NHOST_REGION || '';

if (!subdomain || !region) {
  console.warn(
    'Nhost configuration is missing VITE_NHOST_SUBDOMAIN or VITE_NHOST_REGION. Please check your .env file.'
  );
}

export const nhost = new NhostClient({
  subdomain,
  region,
});
