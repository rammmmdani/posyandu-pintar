import { Navigate, Route, Routes } from "react-router-dom";

import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./routes/ProtectedRoute";
import AppLayout from "./layouts/AppLayout";

import LoginPage from "./features/auth/LoginPage";
import PlaceholderPage from "./components/PlaceholderPage";
import DashboardPage from "./features/dashboard/DashboardPage";

import ChildrenPage from "./features/children/ChildrenPage";
import ChildFormPage from "./features/children/ChildFormPage";
import ChildDetailPage from "./features/children/ChildDetailPage";
import ChildPickerPage from "./features/children/ChildPickerPage";

import MeasurementFormPage from "./features/measurements/MeasurementFormPage";

import MenuRecommendationPage from './features/menus/MenuRecommendationPage';
import MenuManagementPage from './features/menus/MenuManagementPage';

// Halaman peringatan
import AlertsPage from "./features/alerts/AlertsPage";
import AlertDetailPage from "./features/alerts/AlertDetailPage";

// Halaman notifikasi dan laporan
import NotificationsPage from "./features/notifications/NotificationsPage";
import ReportsPage from "./features/reports/ReportsPage";

// Halaman harga dan pengaturan akun
import FoodPricesPage from "./features/menus/FoodPricesPage";
import AccountsPage from "./features/settings/AccountsPage";

// Kader mendarat di Data Balita, koordinator di Dashboard.

function HomeRedirect() {
  const { isKoordinator } = useAuth();

  return <Navigate to={isKoordinator ? "/dashboard" : "/balita"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<HomeRedirect />} />

          {/* Data Balita */}
          <Route path="balita" element={<ChildrenPage />} />
          <Route path="balita/baru" element={<ChildFormPage />} />
          <Route path="balita/:id" element={<ChildDetailPage />} />
          <Route path="balita/:id/ubah" element={<ChildFormPage />} />

          {/* Pengukuran */}
          <Route
            path="balita/:id/pengukuran/baru"
            element={<MeasurementFormPage />}
          />

          <Route
            path="pengukuran"
            element={
              <ChildPickerPage
                title="Pengukuran"
                description="Pilih balita untuk mencatat pengukuran."
                to={(c) => `/balita/${c.id}/pengukuran/baru`}
                actionLabel="Catat pengukuran"
              />
            }
          />

          {/* Grafik Pertumbuhan */}
          <Route
            path="grafik"
            element={
              <ChildPickerPage
                title="Grafik Pertumbuhan"
                description="Pilih balita untuk melihat grafik dan riwayat."
                to={(c) => `/balita/${c.id}`}
                actionLabel="Lihat grafik"
              />
            }
          />

          {/* Peringatan */}
          <Route path="peringatan" element={<AlertsPage />} />
          <Route path="peringatan/:id" element={<AlertDetailPage />} />

          {/* Notifikasi - dapat diakses semua role */}
          <Route path="notifikasi" element={<NotificationsPage />} />

          {/* Rekomendasi Menu */}
          <Route
            path="menu"
            element={<ChildPickerPage title="Rekomendasi Menu" description="Pilih balita untuk melihat rekomendasi menu sesuai usia, anggaran, dan alergi." to={(c) => `/menu/${c.id}`} actionLabel="Lihat menu" />}
          />
          <Route path="menu/:id" element={<MenuRecommendationPage />} />

            {/* Khusus Koordinator */}
            <Route element={<ProtectedRoute roles={["koordinator"]} />}>
              <Route path="dashboard" element={<DashboardPage />} />

              <Route path="laporan" element={<ReportsPage />} />

              {/* Harga Pangan */}
              <Route path="harga" element={<FoodPricesPage />} />
              <Route path="kelola-menu" element={<MenuManagementPage />} />

              {/* Pengaturan Akun */}
              <Route path="pengaturan" element={<AccountsPage />} />
            </Route>
        </Route>
      </Route>

      {/* Halaman tidak ditemukan */}
      <Route
        path="*"
        element={<PlaceholderPage title="Halaman tidak ditemukan" />}
      />
    </Routes>
  );
}
