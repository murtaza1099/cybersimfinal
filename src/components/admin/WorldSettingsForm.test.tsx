// Task A4: the org admin's world settings form saves and reloads values.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorldData } from '@/store/dataStore';

// In-memory stand-in for the database behind loadWorld/saveWorld.
const db = vi.hoisted(() => ({ current: null as unknown as WorldData }));
vi.mock('@/store/dataStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/dataStore')>();
  return {
    ...actual,
    loadWorld: vi.fn(async () => structuredClone(db.current)),
    saveWorld: vi.fn(async (_orgId: string, next: WorldData) => { db.current = structuredClone(next); }),
  };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { loadWorld, saveWorld, emptyWorld } from '@/store/dataStore';
import { WorldSettingsForm } from './WorldSettingsForm';

beforeEach(() => {
  cleanup();
  vi.mocked(saveWorld).mockClear();
  db.current = {
    ...emptyWorld(),
    staff: [
      { id: 'e1', name: 'Zara Malik', jobTitle: '', department: '', managerId: null },
      { id: 'e2', name: 'Hannah Ortiz', jobTitle: 'Operations Manager', department: '', managerId: null },
    ],
  };
});

describe('WorldSettingsForm', () => {
  it('saves and reloads values', async () => {
    render(<WorldSettingsForm orgId="org-1" />);
    const domain = await screen.findByLabelText('Company email domain');
    fireEvent.change(domain, { target: { value: 'Acme.Example' } });
    fireEvent.change(screen.getByLabelText('Office city'), { target: { value: 'Lahore' } });
    fireEvent.change(screen.getByLabelText('Chat app'), { target: { value: 'Slack' } });
    fireEvent.change(screen.getByLabelText('CEO name'), { target: { value: 'Omar Siddiqui' } });
    fireEvent.change(screen.getByLabelText('CEO job title'), { target: { value: 'Chief Executive' } });
    fireEvent.change(screen.getByLabelText('Manager of Zara Malik'), { target: { value: 'e2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save world settings' }));
    await waitFor(() => expect(saveWorld).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveWorld).mock.calls[0][0]).toBe('org-1');

    cleanup();
    render(<WorldSettingsForm orgId="org-1" />);
    expect(await screen.findByLabelText('Company email domain')).toHaveValue('Acme.Example');
    expect(screen.getByLabelText('Office city')).toHaveValue('Lahore');
    expect(screen.getByLabelText('Chat app')).toHaveValue('Slack');
    expect(screen.getByLabelText('CEO name')).toHaveValue('Omar Siddiqui');
    expect(screen.getByLabelText('CEO job title')).toHaveValue('Chief Executive');
    expect(screen.getByLabelText('Manager of Zara Malik')).toHaveValue('e2');
    expect(loadWorld).toHaveBeenCalledWith('org-1');
  }, 15_000); // many userEvent keystrokes: > 5 s when the whole suite runs in parallel

  it('shows validation errors and does not save', async () => {
    render(<WorldSettingsForm orgId="org-1" />);
    fireEvent.change(await screen.findByLabelText('Company email domain'), { target: { value: 'not a domain' } });
    fireEvent.change(screen.getByLabelText('CFO desk line'), { target: { value: '0300-1234567' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save world settings' }));
    expect(await screen.findByText('Use a domain like acme.com')).toBeInTheDocument();
    expect(screen.getByText('Use a desk line from 555-0100 to 555-0149')).toBeInTheDocument();
    expect(saveWorld).not.toHaveBeenCalled();
  });

  it('a person cannot be picked as their own manager', async () => {
    render(<WorldSettingsForm orgId="org-1" />);
    const select = await screen.findByLabelText('Manager of Zara Malik');
    const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);
    expect(options).toEqual(['No manager', 'Hannah Ortiz']);
  });
});
