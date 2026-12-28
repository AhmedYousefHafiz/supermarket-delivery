import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import '../core/i18n';
import { useAuthStore } from '../core/stores/authStore';
import { useUiStore } from '../core/stores/uiStore';
import { createQueryClient } from './providers';
import { routes } from './router';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  useAuthStore.setState({ user: null, accessToken: null });
  useUiStore.setState({ language: 'en' });
});

describe('routing and auth guard', () => {
  it('redirects anonymous users to the login screen', async () => {
    const router = renderAt('/admin');
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('shows validation errors without calling the API', async () => {
    renderAt('/login');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter a valid email or mobile number')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
  });

  it('logs a customer in with a mobile number and an OTP', async () => {
    const router = renderAt('/login');
    await userEvent.click(screen.getByRole('link', { name: /Customer\? Log in/ }));
    await userEvent.type(await screen.findByLabelText('Mobile'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Enter a valid Egyptian mobile number')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Mobile'));
    await userEvent.type(screen.getByLabelText('Mobile'), '01012345678');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await userEvent.type(await screen.findByLabelText('Verification code'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Verification code'));
    await userEvent.type(screen.getByLabelText('Verification code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/customer'));
  });

  it('lets an admin reach the customer management page and add a customer', async () => {
    const router = renderAt('/login');
    await userEvent.type(screen.getByLabelText('Email or mobile number'), 'admin@demo.com');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    await userEvent.click((await screen.findAllByRole('link', { name: 'Customers' }))[0]!);
    expect(await screen.findByRole('heading', { name: 'Customers' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '+ Add new customer' }));
    await userEvent.type(screen.getByLabelText('Full name'), 'New Person');
    await userEvent.type(screen.getByLabelText('Mobile'), '01212345678');
    await userEvent.click(screen.getByRole('button', { name: 'Add customer' }));
    expect(await screen.findByText('New Person')).toBeInTheDocument();

    await userEvent.click((await screen.findAllByRole('button', { name: 'Edit' }))[0]!);
    expect(await screen.findByText('No addresses yet')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('City'), 'Cairo');
    await userEvent.type(screen.getByLabelText('Area'), 'Nasr City');
    await userEvent.type(screen.getByLabelText('Street'), 'Abbas El Akkad');
    await userEvent.click(screen.getByRole('button', { name: 'Add address' }));
    expect(await screen.findByText(/Abbas El Akkad/)).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
  });

  it('logs a customer in and lands on the customer home with sample data', async () => {
    const router = renderAt('/login');
    await userEvent.type(screen.getByLabelText('Email or mobile number'), 'customer@demo.com');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Hello, Mona Hassan')).toBeInTheDocument();
    expect(await screen.findByText('Fresh Tomatoes')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/customer');
  });

  it('keeps customers out of the admin dashboard', async () => {
    useAuthStore.setState({
      accessToken: 't',
      user: { id: '1', email: 'c@x.com', fullName: 'Cust', role: 'customer' },
    });
    const router = renderAt('/admin');
    expect(await screen.findByText('Hello, Cust')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/customer');
  });

  it('lets admins open the admin dashboard', async () => {
    useAuthStore.setState({
      accessToken: 't',
      user: { id: '1', email: 'a@x.com', fullName: 'Adm', role: 'admin' },
    });
    renderAt('/admin');
    expect(await screen.findByText('Operations overview')).toBeInTheDocument();
    expect(await screen.findByText('Orders today')).toBeInTheDocument();
  });
});

describe('language and RTL', () => {
  it('switches to Arabic and flips the document direction', async () => {
    renderAt('/login');
    await userEvent.click(screen.getByRole('button', { name: 'العربية' }));

    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(await screen.findByRole('button', { name: 'تسجيل الدخول' })).toBeInTheDocument();
  });
});
