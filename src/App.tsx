import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { SidebarProvider } from './components/Sidebar';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './components/DashboardLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Stores from './pages/Stores';
import StoreDetails from './pages/StoreDetails';
import Employees from './pages/Employees';
import Accounting from './pages/Accounting';
import FinancialAi from './pages/FinancialAi';
import SubscriptionPlans from './pages/SubscriptionPlans';
import Subscriptions from './pages/Subscriptions';
import Support from './pages/Support';
import DeliveryCompanies from './pages/DeliveryCompanies';
import DeliveryZones from './pages/DeliveryZones';
import PaymentMethods from './pages/PaymentMethods';
import Developer from './pages/Developer';
import DomainHealth from './pages/DomainHealth';
import UnlimitedAi from './pages/UnlimitedAi';
import SalesTeam from './pages/SalesTeam';
import Partners from './pages/Partners';
import AiGenerations from './pages/AiGenerations';
import VisitorJourney from './pages/VisitorJourney';
import Inbox from './pages/Inbox';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <SidebarProvider>
                  <DashboardLayout />
                </SidebarProvider>
              </ProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route
              path="stores"
              element={
                <ProtectedRoute requiredRoles={['owner', 'employee']}>
                  <Stores />
                </ProtectedRoute>
              }
            />
            <Route
              path="stores/:id"
              element={
                <ProtectedRoute requiredRoles={['owner', 'employee']}>
                  <StoreDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="employees"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <Employees />
                </ProtectedRoute>
              }
            />
            <Route
              path="accounting"
              element={
                <ProtectedRoute requiredRoles={['owner', 'employee']}>
                  <Accounting />
                </ProtectedRoute>
              }
            />
            <Route
              path="financial-ai"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <FinancialAi />
                </ProtectedRoute>
              }
            />
            <Route
              path="inbox"
              element={
                <ProtectedRoute requiredRoles={['owner', 'employee', 'support', 'developer']}>
                  <Inbox />
                </ProtectedRoute>
              }
            />
            <Route
              path="journey"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <VisitorJourney />
                </ProtectedRoute>
              }
            />
            <Route
              path="ai-generations"
              element={
                <ProtectedRoute requiredRoles={['owner', 'developer']}>
                  <AiGenerations />
                </ProtectedRoute>
              }
            />
            <Route
              path="partners"
              element={
                <ProtectedRoute requiredRoles={['owner', 'accountant']}>
                  <Partners />
                </ProtectedRoute>
              }
            />
            <Route
              path="sales-team"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <SalesTeam />
                </ProtectedRoute>
              }
            />
            <Route
              path="unlimited-ai"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <UnlimitedAi />
                </ProtectedRoute>
              }
            />
            <Route
              path="plans"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <SubscriptionPlans />
                </ProtectedRoute>
              }
            />
            <Route
              path="subscriptions"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <Subscriptions />
                </ProtectedRoute>
              }
            />
            <Route
              path="support"
              element={
                <ProtectedRoute requiredRoles={['support', 'owner', 'developer']}>
                  <Support />
                </ProtectedRoute>
              }
            />
            <Route
              path="developer"
              element={
                <ProtectedRoute requiredRoles={['developer']}>
                  <Developer />
                </ProtectedRoute>
              }
            />
            <Route
              path="domains"
              element={
                <ProtectedRoute requiredRoles={['owner', 'developer']}>
                  <DomainHealth />
                </ProtectedRoute>
              }
            />
            <Route
              path="delivery"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <DeliveryCompanies />
                </ProtectedRoute>
              }
            />
            <Route
              path="delivery/:deliveryCompanyId/zones"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <DeliveryZones />
                </ProtectedRoute>
              }
            />
            <Route
              path="payments"
              element={
                <ProtectedRoute requiredRoles={['owner']}>
                  <PaymentMethods />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="/developer" element={<Navigate to="/dashboard/developer" replace />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
