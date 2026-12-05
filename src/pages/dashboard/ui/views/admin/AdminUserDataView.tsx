import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAllUsers } from "@/api/user";
import UserDataViewer from "@/pages/dashboard/ui/components/UserDataViewer";
import type { User } from "@/types/user";

export default function AdminUserDataView() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAllUsers({ page: 1, limit: 1000 }).then(({ data, error }) => {
      if (cancelled) return;
      setUsers(data?.users ?? []);
      setError(error ?? null);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <UserDataViewer
      mode="admin"
      users={users}
      loading={loading}
      error={error}
      onUserClick={(id) => navigate(`/dashboard/users/${id}`)}
    />
  );
}
