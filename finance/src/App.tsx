import { type FC } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthGate } from './auth/AuthGate'
import { Shell } from './components/Shell'
import { AppUpdateToast } from './components/AppUpdateToast'
import AccountablePage from './pages/accountable'
import PaymentsPage from './pages/payments'

const App: FC = () => (
  <BrowserRouter>
    <AuthGate>
      {userId => (
        <Shell>
          <Routes>
            <Route path="/accountable" element={<AccountablePage key={userId} owner={userId} />} />
            <Route path="/payments" element={<PaymentsPage key={userId} owner={userId} />} />
            <Route path="*" element={<Navigate to="/accountable" replace />} />
          </Routes>
        </Shell>
      )}
    </AuthGate>
    <AppUpdateToast />
  </BrowserRouter>
)

export default App
