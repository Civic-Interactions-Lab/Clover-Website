import { useEffect, useState } from "react";
import { User } from "../types/user";
import { UserRole } from "../types/user";
import { useLocation } from "react-router-dom";
import { recordPage, resetBrowserAnalytics } from "@/lib/browserAnalytics";
import { useAuth } from "../hooks/useAuth";
import { getUserData } from "../api/user";
import { UserContext } from "./UserContext";
import { supabase } from "@/lib/supabaseClient.ts";

export const UserProvider = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const { pathname } = useLocation();
  const [userData, setUserData] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user || isPasswordRecovery) resetBrowserAnalytics();
    else if (userData?.id === user.id && userData.role === UserRole.STUDENT) recordPage(user.id, pathname);
    else if (userData?.id === user.id) resetBrowserAnalytics();
  }, [authLoading, user, userData, isPasswordRecovery, pathname]);

  // Check for password recovery state and handle route protection
  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === "PASSWORD_RECOVERY") {
          setIsPasswordRecovery(true);
          // Check if user is on the correct reset page
          if (window.location.pathname !== "/reset-form") {
            // If they're not on reset page, sign them out
            console.log(
              "Password recovery detected on wrong page, signing out...",
            );
            await supabase.auth.signOut();
          }
        } else if (event === "SIGNED_OUT") {
          setIsPasswordRecovery(false);
        } else if (event === "SIGNED_IN") {
          setIsPasswordRecovery(false);
        }
      },
    );

    return () => authListener.subscription.unsubscribe();
  }, []);

  const fetchUserData = async () => {
    if (!isAuthenticated || !user || isPasswordRecovery) {
      setUserData(null);
      setLoading(false);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const { data, error: fetchError } = await getUserData(user.id);

      if (fetchError) {
        throw new Error(fetchError);
      }

      setUserData(data || null);
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Failed to fetch user data";
      setError(errorMessage);
      console.error("Failed to fetch user:", err);
      setUserData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isPasswordRecovery]);

  const refetchUser = () => {
    fetchUserData();
  };

  return (
    <UserContext.Provider
      value={{
        userData,
        loading,
        error,
        refetchUser,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
