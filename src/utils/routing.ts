import type { AppPage } from '../components/Header';

const PATH_TO_PAGE: Record<string, AppPage> = {
  '/': 'home',
  '/services': 'services',
  '/store': 'store',
  '/blog': 'blog',
  '/admin': 'admin',
};

const PAGE_TO_PATH: Record<AppPage, string> = {
  home: '/',
  services: '/services',
  store: '/store',
  blog: '/blog',
  admin: '/admin',
};

/**
 * Resolves a browser pathname (and optional query string) into an AppPage.
 * Supports direct visits to `/admin`, `/store`, `/services`, `/blog`, and `/?product=...`.
 */
export function resolvePageFromLocation(pathname: string, search = ''): AppPage {
  const normalized = (pathname || '/').trim().toLowerCase().replace(/\/+$/, '') || '/';
  const direct = PATH_TO_PAGE[normalized];
  if (direct) {
    if (direct === 'home' && search) {
      const params = new URLSearchParams(search);
      if (params.get('product')) return 'store';
    }
    return direct;
  }
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('product')) return 'store';
  }
  return 'home';
}

export function getPathForPage(page: AppPage): string {
  return PAGE_TO_PATH[page] ?? '/';
}
