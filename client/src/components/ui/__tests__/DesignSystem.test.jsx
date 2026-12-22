import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../../../context/ThemeContext';
import {
  Button,
  Input,
  Modal,
  Drawer,
  ConfirmDialog,
  ToastProvider,
  useToast,
  EmptyState,
  ErrorState,
} from '../index';

function ThemeTester() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme}>
      Theme: {theme}
    </button>
  );
}

function ToastTester() {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast.success('Saved changes', 'Done')}>
      Trigger Toast
    </button>
  );
}

describe('Frontend Module 1: Design System & Theme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
  });

  it('toggles dark/light theme and syncs documentElement class', () => {
    render(
      <ThemeProvider>
        <ThemeTester />
      </ThemeProvider>
    );

    expect(screen.getByRole('button')).toHaveTextContent('Theme: light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toHaveTextContent('Theme: dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('nexus-theme')).toBe('dark');
  });

  it('renders Button loading state and Input accessible error', () => {
    const onClick = vi.fn();
    render(
      <div>
        <Button loading onClick={onClick}>
          Save
        </Button>
        <Input label="Workspace Name" error="Name is required" />
      </div>
    );

    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();

    const input = screen.getByLabelText('Workspace Name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Name is required');
  });

  it('opens and closes Modal, Drawer, and ConfirmDialog', () => {
    const onCloseModal = vi.fn();
    const onConfirm = vi.fn();

    render(
      <div>
        <Modal open title="Create Project" onClose={onCloseModal}>
          <p>Modal content</p>
        </Modal>
        <Drawer open title="Task Details" onClose={vi.fn()}>
          <p>Drawer content</p>
        </Drawer>
        <ConfirmDialog
          open
          title="Delete item"
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />
      </div>
    );

    expect(screen.getByText('Modal content')).toBeInTheDocument();
    expect(screen.getByText('Drawer content')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseModal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders Toast notifications, EmptyState, and ErrorState retry', () => {
    const onRetry = vi.fn();
    render(
      <ToastProvider>
        <ToastTester />
        <EmptyState title="No projects yet" description="Create one to start." />
        <ErrorState message="Network failed" onRetry={onRetry} />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Toast' }));
    expect(screen.getByText('Saved changes')).toBeInTheDocument();
    expect(screen.getByText('No projects yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
