import { Route, Routes, useParams } from 'react-router-dom';
import { RequireAuth } from './auth/RequireAuth';
import { Layout } from './components/Layout';
import { AnalysisPage } from './pages/AnalysisPage';
import { DashboardPage } from './pages/DashboardPage';
import { ImportPage } from './pages/ImportPage';
import { LoginPage } from './pages/LoginPage';
import { MonthlyListPage } from './pages/MonthlyListPage';
import { TransactionFormPage } from './pages/TransactionFormPage';


/** Keyed by id so switching between transactions (or to "Add") resets the form. */
function EditTransactionRoute() {
  const { id } = useParams();
  return <TransactionFormPage key={id} id={id} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="transactions" element={<MonthlyListPage />} />
        <Route path="transactions/new" element={<TransactionFormPage key="new" />} />
        <Route path="transactions/:id/edit" element={<EditTransactionRoute />} />
        <Route path="import" element={<ImportPage />} />
         <Route path="analysis" element={<AnalysisPage />} />
      </Route>
    </Routes>
  );
}
