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
import Partners from './pages/Partners';
import AiGenerations from './pages/AiGenerations';
import VisitorJourney from './pages/VisitorJourney';
import Inbox from './pages/Inbox';
import WhatsApp from './pages/WhatsApp';
import Invite from './pages/Invite';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/invite/:token" element={<Invite />} />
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
                <ProtectedRoute page="stores">
                  <Stores />
                </ProtectedRoute>
              }
            />
            <Route
              path="stores/:id"
              element={
                <ProtectedRoute page="stores">
                  <StoreDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="employees"
              element={
                <ProtectedRoute page="employees">
                  <Employees />
                </ProtectedRoute>
              }
            />
            <Route
              path="accounting"
              element={
                <ProtectedRoute page="accounting">
                  <Accounting />
                </ProtectedRoute>
              }
            />
            <Route
              path="financial-ai"
              element={
                <ProtectedRoute page="financial-ai">
                  <FinancialAi />
                </ProtectedRoute>
              }
            />
            <Route
              path="inbox"
              element={
                <ProtectedRoute page="inbox">
                  <Inbox />
                </ProtectedRoute>
              }
            />
            <Route
              path="whatsapp"
              element={
                <ProtectedRoute page="whatsapp">
                  <WhatsApp />
                </ProtectedRoute>
              }
            />
            <Route
              path="journey"
              element={
                <ProtectedRoute page="journey">
                  <VisitorJourney />
                </ProtectedRoute>
              }
            />
            <Route
              path="ai-generations"
              element={
                <ProtectedRoute page="ai-generations">
                  <AiGenerations />
                </ProtectedRoute>
              }
            />
            <Route
              path="partners"
              element={
                <ProtectedRoute page="partners">
                  <Partners />
                </ProtectedRoute>
              }
            />
            {/* The sales team now lives in «شركاء ميل» › الشركاء (type «مندوب مبيعات»). */}
            <Route path="sales-team" element={<Navigate to="/dashboard/partners" replace />} />
            <Route
              path="unlimited-ai"
              element={
                <ProtectedRoute page="unlimited-ai">
                  <UnlimitedAi />
                </ProtectedRoute>
              }
            />
            <Route
              path="plans"
              element={
                <ProtectedRoute page="plans">
                  <SubscriptionPlans />
                </ProtectedRoute>
              }
            />
            <Route
              path="subscriptions"
              element={
                <ProtectedRoute page="subscriptions">
                  <Subscriptions />
                </ProtectedRoute>
              }
            />
            <Route
              path="support"
              element={
                <ProtectedRoute page="support">
                  <Support />
                </ProtectedRoute>
              }
            />
            <Route
              path="developer"
              element={
                <ProtectedRoute page="developer">
                  <Developer />
                </ProtectedRoute>
              }
            />
            <Route
              path="domains"
              element={
                <ProtectedRoute page="domains">
                  <DomainHealth />
                </ProtectedRoute>
              }
            />
            <Route
              path="delivery"
              element={
                <ProtectedRoute page="delivery">
                  <DeliveryCompanies />
                </ProtectedRoute>
              }
            />
            <Route
              path="delivery/:deliveryCompanyId/zones"
              element={
                <ProtectedRoute page="delivery">
                  <DeliveryZones />
                </ProtectedRoute>
              }
            />
            <Route
              path="payments"
              element={
                <ProtectedRoute page="payments">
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
