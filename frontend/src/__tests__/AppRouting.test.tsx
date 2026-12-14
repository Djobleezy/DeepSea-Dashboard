import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NavLink } from 'react-router-dom';
import App from '../App';

// Exercise App's real BrowserRouter, Routes and Navigate without network/audio work.
vi.mock('../hooks/useWalletScope', () => ({ useWalletScope: vi.fn() }));
vi.mock('../hooks/useUnreadCount', () => ({ useUnreadCount: vi.fn() }));
vi.mock('../hooks/useSSE', () => ({ useSSE: vi.fn() }));
vi.mock('../hooks/useMetrics', () => ({ useMetrics: vi.fn() }));
vi.mock('../hooks/useServerTime', () => ({ useServerTime: vi.fn() }));
vi.mock('../hooks/useTheme', () => ({ useTheme: vi.fn() }));
vi.mock('../theme/themes', () => ({ applyTheme: vi.fn() }));
vi.mock('../stores/store', () => ({
  useAppStore: (select: (state: { theme: string }) => unknown) => select({ theme: 'deepsea' }),
}));
vi.mock('../api/client', () => ({ postClientError: vi.fn() }));
vi.mock('../components/BootSequence', () => ({ BootSequence: () => <p>Intro</p> }));
vi.mock('../components/Layout', () => ({
  Layout: ({ children }: { children: ReactNode }) => <>
    <nav><NavLink to="/dashboard">Dashboard</NavLink><NavLink to="/workers">Workers</NavLink></nav>
    <main>{children}</main>
  </>,
}));
vi.mock('../pages/Dashboard', () => ({ Dashboard: () => <h1>Dashboard page</h1> }));
vi.mock('../pages/Workers', () => ({ Workers: () => <h1>Workers page</h1> }));
vi.mock('../pages/Blocks', () => ({ Blocks: () => <h1>Blocks page</h1> }));
vi.mock('../pages/Earnings', () => ({ Earnings: () => <h1>Earnings page</h1> }));
vi.mock('../pages/Notifications', () => ({ Notifications: () => <h1>Notifications page</h1> }));
vi.mock('../pages/Boot', () => ({ Boot: () => <h1>Configuration page</h1> }));

beforeEach(() => {
  localStorage.setItem('deepsea_skip_intro', '1');
  sessionStorage.removeItem('deepsea_boot_shown');
});
afterEach(() => {
  cleanup();
  localStorage.removeItem('deepsea_skip_intro');
  sessionStorage.removeItem('deepsea_boot_shown');
  window.history.replaceState(null, '', '/');
});

describe('App routing after React Router security update', () => {
  it.each([
    ['/dashboard', 'Dashboard page'], ['/workers', 'Workers page'],
    ['/blocks', 'Blocks page'], ['/earnings', 'Earnings page'],
    ['/notifications', 'Notifications page'], ['/config', 'Configuration page'],
  ])('renders the correct page for direct URL %s', async (path, heading) => {
    window.history.replaceState(null, '', path);
    render(<App />);
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
  });

  it.each(['/', '/unknown-deepsea-route'])('redirects %s to the dashboard', async (path) => {
    window.history.replaceState(null, '', path);
    const initialLength = window.history.length;
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/dashboard');
    expect(window.history.length).toBe(initialLength);
  });

  it('preserves internal navigation, active-link state and browser back navigation', async () => {
    window.history.replaceState(null, '', '/dashboard');
    render(<App />);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('link', { name: 'Workers' }));
    expect(await screen.findByRole('heading', { name: 'Workers page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Workers' })).toHaveAttribute('aria-current', 'page');
    expect(window.location.pathname).toBe('/workers');
    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'));
    expect(await screen.findByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });
});
