import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://skills.vn',
  trailingSlash: 'never',
  build: { format: 'file' },
  // Mọi script nằm ở file riêng, để tiêu đề Content-Security-Policy chặn được script lạ chèn vào trang.
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    sitemap({ filter: (page) => !page.includes('/thanh-toan') && !page.includes('/404') }),
  ],
});
