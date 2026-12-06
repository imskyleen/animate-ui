import { source } from '@/lib/source';
import { createFromSource } from 'fumadocs-core/search/server';

// Exported once at build, searched in the browser.
export const revalidate = false;

// Titles, descriptions and headings only: page bodies made the index 7 MB.
export const { staticGET: GET } = createFromSource(source, {
  // Results are never sorted: this only added to the download.
  sort: { enabled: false },
  buildIndex(page) {
    const { headings } = page.data.structuredData;
    return {
      id: page.url,
      url: page.url,
      title: page.data.title,
      description: page.data.description,
      structuredData: { headings, contents: [] },
    };
  },
});
