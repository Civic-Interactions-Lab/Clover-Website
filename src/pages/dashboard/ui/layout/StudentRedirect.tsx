import { Navigate, Outlet } from "react-router-dom";
import Loading from "@/components/Loading";
import { useUser } from "@/context/UserContext";
import { useAuth } from "@/hooks/useAuth";
import { UserRole } from "@/types/user";

export default function StudentRedirect() {
  const { user, loading: authLoading } = useAuth();
  const { userData, loading, error } = useUser();

  if (authLoading) return <Loading />;
  if (!user) return <Outlet />;
  if (loading || (userData?.id !== user.id && !error)) return <Loading />;
  if (userData?.id !== user.id) return <p role="alert">Could not verify your account.</p>;
  if (userData.role === UserRole.STUDENT) return <Navigate to="/dashboard/participant" replace />;

  return <Outlet />;
}
