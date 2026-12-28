import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import UserToolbar from '../components/UserToolbar';
import UserTable from '../components/UserTable';

const SAMPLE_USERS = [
  {
    id: 'u1',
    name: 'Alice Johnson',
    email: 'alice@example.com',
    status: 'ACTIVE',
    lastLoginAt: '2026-12-20T10:00:00.000Z',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'u2',
    name: 'Bob Smith',
    email: 'bob@example.com',
    status: 'BLOCKED',
    lastLoginAt: '2026-12-18T10:00:00.000Z',
    createdAt: '2026-12-02T10:00:00.000Z',
  },
  {
    id: 'u3',
    name: 'Carol Davis',
    email: 'carol@example.com',
    status: 'UNVERIFIED',
    lastLoginAt: null,
    createdAt: '2026-12-03T10:00:00.000Z',
  },
];

function SelectionHarness({ onBlock = vi.fn(), onUnblock = vi.fn(), onDelete = vi.fn(), onDeleteUnverified = vi.fn() }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const hasSelectedBlocked = SAMPLE_USERS.filter((u) => selectedIds.includes(u.id)).some(
    (u) => u.status === 'BLOCKED'
  );

  const toggle = (id) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );

  const toggleAll = () =>
    setSelectedIds((prev) =>
      prev.length === SAMPLE_USERS.length ? [] : SAMPLE_USERS.map((u) => u.id)
    );

  return (
    <div>
      <UserToolbar
        selectedCount={selectedIds.length}
        hasSelectedBlocked={hasSelectedBlocked}
        unverifiedCount={1}
        isMutating={false}
        search=""
        onSearchChange={vi.fn()}
        onBlock={() => onBlock(selectedIds)}
        onUnblock={() => onUnblock(selectedIds)}
        onDelete={() => onDelete(selectedIds)}
        onDeleteUnverified={onDeleteUnverified}
      />
      <UserTable
        users={SAMPLE_USERS}
        currentUserId="u1"
        selectedIds={selectedIds}
        onToggleSelect={toggle}
        onToggleSelectAll={toggleAll}
        sortBy="lastLoginAt"
        sortOrder="desc"
        onSort={vi.fn()}
        loading={false}
        error=""
        onRetry={vi.fn()}
        search=""
      />
    </div>
  );
}

describe('UserToolbar & UserTable Selection', () => {
  test('renders exact 4 toolbar actions and no row-level action buttons', () => {
    render(<SelectionHarness />);

    const toolbar = screen.getByRole('toolbar', { name: /user actions/i });
    const toolbarButtons = toolbar.querySelectorAll('button');
    expect(toolbarButtons).toHaveLength(4);

    // Table body must contain checkboxes only — no buttons inside rows
    const tableBody = document.querySelector('tbody');
    expect(tableBody.querySelectorAll('button')).toHaveLength(0);
  });

  test('supports multiple selection and header select-all/deselect-all', () => {
    const onBlock = vi.fn();
    render(<SelectionHarness onBlock={onBlock} />);

    const blockBtn = screen.getByRole('button', { name: /^block$/i });
    const unblockBtn = screen.getByRole('button', { name: /unblock selected users/i });
    const deleteBtn = screen.getByRole('button', { name: /delete selected users/i });
    const deleteUnvBtn = screen.getByRole('button', { name: /delete all unverified users/i });

    expect(blockBtn).toBeDisabled();
    expect(unblockBtn).toBeDisabled();
    expect(deleteBtn).toBeDisabled();
    expect(deleteUnvBtn).toBeEnabled();

    // Select Alice (ACTIVE) only -> Block & Delete enabled, Unblock still disabled
    fireEvent.click(screen.getByRole('checkbox', { name: /select alice johnson/i }));
    expect(blockBtn).toBeEnabled();
    expect(deleteBtn).toBeEnabled();
    expect(unblockBtn).toBeDisabled();

    // Select Bob (BLOCKED) as well -> Unblock becomes enabled
    fireEvent.click(screen.getByRole('checkbox', { name: /select bob smith/i }));
    expect(unblockBtn).toBeEnabled();
    expect(screen.getByText(/2 selected/i)).toBeInTheDocument();

    fireEvent.click(blockBtn);
    expect(onBlock).toHaveBeenCalledWith(['u1', 'u2']);

    // Header checkbox selects all, then deselects all
    const selectAll = screen.getByRole('checkbox', { name: /select all users/i });
    fireEvent.click(selectAll);
    expect(screen.getByText(/3 selected/i)).toBeInTheDocument();

    fireEvent.click(selectAll);
    expect(blockBtn).toBeDisabled();
    expect(screen.queryByText(/\d+ selected/i)).not.toBeInTheDocument();
  });
});
