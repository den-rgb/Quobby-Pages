'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * Renders children in the server HTML (for crawlers) and removes them once the
 * page hydrates, so the client UI that shows the same content isn't duplicated.
 */
export function PreHydrationOnly({ children }: { children: React.ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? null : <>{children}</>;
}
