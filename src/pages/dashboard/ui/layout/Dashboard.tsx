import { useState } from "react";
import { UserRole } from "@/types/user";
import DashboardSidebar from "@/pages/dashboard/ui/components/DashboardSidebar";
import { Navigate, useLocation, useNavigate, useOutlet } from "react-router-dom";
import { useUser } from "@/context/UserContext";
import { useAuth } from "@/hooks/useAuth";
import Loading from "@/components/Loading";
import { SidebarProvider } from "@/components/ui/sidebar";
import { ROLE_SELECT_CONFIG, sidebarItems } from "@/constants/sidebarConfigs";
import DashboardHeader from "@/pages/dashboard/ui/components/DashboardHeader";
import { Chart, registerables } from "chart.js";

Chart.register(...registerables);

const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const { userData, loading, error } = useUser();
  const location = useLocation();
  const navigate = useNavigate();
  const detail = useOutlet();

  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);

  if (authLoading) return <Loading />;
  if (!user) {
    return location.pathname.replace(/\/$/, "") === "/dashboard/participant" ? (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10">
        <h1 className="text-2xl font-bold">Event Timeline</h1>
        <p>Sign in to access your timeline.</p>
      </div>
    ) : <Navigate to="/" replace />;
  }
  if (loading || (userData?.id !== user.id && !error)) return <Loading />;
  if (userData?.id !== user.id) return <p role="alert">Could not verify your account.</p>;

  const roles = ROLE_SELECT_CONFIG[userData.role];
  if (!roles) return <p role="alert">Could not verify your dashboard role.</p>;
  const effectiveRole = selectedRole && roles.includes(selectedRole) ? selectedRole : userData.role;
  const visibleItems = sidebarItems.filter((item) => item.roles.includes(effectiveRole));
  const currentTab = location.pathname.slice("/dashboard".length).replace(/^\/|\/$/g, "") || "user-stats";
  const currentSidebarItem = visibleItems.find((item) => item.id === currentTab);
  // Nested dashboard routes are researcher detail pages, not participant views.
  const canViewDetail = detail && (effectiveRole === UserRole.ADMIN || effectiveRole === UserRole.DEV);
  if (!currentSidebarItem && !canViewDetail) {
    return <Navigate to={`/dashboard/${visibleItems[0].id}`} replace />;
  }

  const handleTabClick = (tabId: string) => {
    if (tabId !== currentTab) navigate(`/dashboard/${tabId}`);
  };

  const handleRoleChange = (role: UserRole) => {
    if (!roles.includes(role)) return;
    setSelectedRole(role);
    const firstTab = sidebarItems.find((item) => item.roles.includes(role))?.id;
    if (firstTab) {
      navigate(`/dashboard/${firstTab}`);
    }
  };

  const ActiveComponentView = currentSidebarItem?.dashboardView;
  const title = currentSidebarItem?.title || "Dashboard";
  const description =
    currentSidebarItem?.description || "Welcome to your dashboard";

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full">
        <DashboardSidebar
          sidebarItems={visibleItems}
          effectiveRole={effectiveRole}
          currentTab={currentTab}
          onTabClick={handleTabClick}
          onRoleChange={handleRoleChange}
          userRole={userData.role}
        />
        <main className="flex-1 bg-background/80 dark:bg-[#0a0a0a] overflow-auto">
          <DashboardHeader title={title} role={effectiveRole} />
          <div className="w-full max-w-7xl mx-auto px-6">
            {ActiveComponentView ? (
              <ActiveComponentView key={user.id} description={description} />
            ) : (
              detail
            )}
          </div>
          <div className="h-32" />
        </main>
      </div>
    </SidebarProvider>
  );
};

export default Dashboard;
