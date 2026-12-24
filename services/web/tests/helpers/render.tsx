import { type ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render } from '@testing-library/react'
import { AuthProvider, useAuth } from '../../src/auth'
import { BabiesProvider } from '../../src/babies'
import { LoadingState } from '../../src/components/Feedback'
import { ToastProvider } from '../../src/components/Toast'

export function AppProviders({
  children,
  route = '/',
}: {
  children: ReactNode
  route?: string
}) {
  return (
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{children}</ToastProvider>
    </MemoryRouter>
  )
}

export function SessionProviders({
  children,
  route = '/',
  withBabies = true,
}: {
  children: ReactNode
  route?: string
  withBabies?: boolean
}) {
  return (
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <ToastProvider>
          {withBabies ? <BabiesProvider>{children}</BabiesProvider> : children}
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

/** Mirrors App Protected: pages that gate on `user` wait until `/auth/me` settles. */
function AuthReady({ children }: { children: ReactNode }) {
  const { loading } = useAuth()
  if (loading) return <LoadingState />
  return children
}

export function renderPage(
  route: string,
  path: string,
  element: ReactNode,
  options: { withBabies?: boolean } = {},
) {
  return render(
    <SessionProviders route={route} withBabies={options.withBabies ?? true}>
      <AuthReady>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/" element={<p>Home stub</p>} />
          <Route path="/login" element={<p>Login stub</p>} />
          <Route path="/settings" element={<p>Settings stub</p>} />
          <Route path="/confirm-email" element={<p>Confirm email stub</p>} />
          <Route path="/babies/:babyId/log" element={<p>Baby log stub</p>} />
        </Routes>
      </AuthReady>
    </SessionProviders>,
  )
}
