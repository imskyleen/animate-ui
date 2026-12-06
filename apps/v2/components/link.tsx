'use client';

import NextLink from 'next/link';
import { useState, type ComponentProps } from 'react';

/**
 * Prefetches its page once hovered or focused, not as soon as it's on screen:
 * a docs page shows dozens of links, and every prefetch is a billed request.
 */
export default function Link({
  prefetch,
  onPointerEnter,
  onFocus,
  ...props
}: ComponentProps<typeof NextLink>) {
  const [intent, setIntent] = useState(false);
  return (
    <NextLink
      prefetch={prefetch ?? (intent ? null : false)}
      onPointerEnter={(event) => {
        setIntent(true);
        onPointerEnter?.(event);
      }}
      onFocus={(event) => {
        setIntent(true);
        onFocus?.(event);
      }}
      {...props}
    />
  );
}

/** The same link for Fumadocs' own components (sidebar, cards, page footer). */
export function FumadocsLink({
  href = '#',
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & { href?: string; prefetch?: boolean }) {
  return <Link href={href} {...props} />;
}
