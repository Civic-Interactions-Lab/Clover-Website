import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import "./index.css";
import RootLayout from "./RootLayout";
import Dashboard from "./pages/dashboard/ui/layout/Dashboard";
import { QuizPage } from "./pages/Quiz";
import Landing from "./pages/Landing";
import About from "./pages/About";
import { useAuth } from "./hooks/useAuth";
import Download from "./pages/Download";
import Help from "./pages/Help";
import AuthCallback from "./components/AuthCallback";
import Reset from "./pages/PasswordReset";
import PasswordCallback from "./pages/PasswordCallback";
import VSCodeAuthCallback from "./components/VscodeAuth";
import { JSX } from "react";
import { UserProvider } from "./context/UserProvider";
import Profile from "./pages/profile/ui/layout/Profile";
import Loading from "./components/Loading";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ClassDetailsView from "./pages/classes/ui/views/ClassDetailsView";
import ClassCreateEditView from "./pages/classes/ui/views/ClassCreateEditView";
import SettingsView from "./pages/settings/ui/views/SettingsView";
import SignUpView from "./pages/auth/ui/views/SignUpView";
import LogInView from "./pages/auth/ui/views/LogInView";
import AnonymousLoginView from "./pages/auth/ui/views/AnonymousLoginView";
import { PublicLayout } from "./pages/PublicLayout";
import UserDetailsView from "./pages/dashboard/ui/views/admin/UserDetailsView";
import CreateEditConsentView from "./pages/dashboard/ui/views/admin/CreateEditConsentView";
import SurveyView from "./pages/SurveyView";
import CreateEditSurveyView from "./pages/dashboard/ui/views/admin/CreateEditSurveyView";
import UserEditsViewer from "./pages/dashboard/ui/views/admin/UserEditsViewer";
import CompletedSurveyView from "./pages/dashboard/ui/components/CompletedSurveyView";
import ClassStatView from "./pages/dashboard/ui/views/admin/ClassStatView";
import StudentRedirect from "./pages/dashboard/ui/layout/StudentRedirect";

const queryClient = new QueryClient();

/**
 * ProtectedRoute component that checks if the user is authenticated.
 * @returns {JSX.Element} - Renders the Outlet if authenticated, otherwise redirects to the main page.
 */
const ProtectedRoute = (): JSX.Element => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <Loading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
};

const LoginGate = (): JSX.Element => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Loading />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  return (
    <div className="flex min-h-screen flex-col px-4 py-8">
      <LogInView />
    </div>
  );
};

/**
 * App component that contains the main routing logic for the application.
 * @returns {JSX.Element} - The main application component.
 */
const App = (): JSX.Element => {
  return (
    <QueryClientProvider client={queryClient}>
      <UserProvider>
        <main className="flex flex-col">
          <Routes>
            <Route element={<RootLayout />}>
              <Route path="/dashboard/*" element={<Dashboard />}>
                <Route path="users/:userId" element={<UserDetailsView />} />
                <Route path="users/:userId/edits" element={<UserEditsViewer />} />
                <Route path="admin-surveys/completed" element={<CompletedSurveyView />} />
                <Route path="admin-classes/:instructorId/:classId" element={<ClassStatView />} />
              </Route>
              <Route element={<StudentRedirect />}>
                <Route index element={<LoginGate />} />
                <Route path="/login" element={<LoginGate />} />
                <Route path="/early-access" element={<Navigate to="/" replace />} />
                <Route element={<PublicLayout />}>
                  <Route path="/signup" element={<SignUpView />} />
                  <Route path="/passwordreset" element={<Reset />} />
                </Route>
                <Route element={<ProtectedRoute />}>
                  <Route path="/quiz" element={<QuizPage />} />
                  <Route path="/settings" element={<SettingsView />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/classes/:classId" element={<ClassDetailsView />} />
                  <Route path="/classes/:classId/edit" element={<ClassCreateEditView />} />
                  <Route path="/classes/create" element={<ClassCreateEditView />} />
                  <Route path="/consent" element={<CreateEditConsentView />} />
                  <Route path="/survey/:surveyId" element={<CreateEditSurveyView />} />
                  <Route element={<PublicLayout />}>
                    <Route path="/home" element={<Landing />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/download" element={<Download />} />
                    <Route path="/getting-started" element={<Help />} />
                  </Route>
                </Route>
              </Route>
              <Route path="/anonymous" element={<AnonymousLoginView />} />
              <Route path="/resetform" element={<PasswordCallback />} />
              <Route path="/auth" element={<AuthCallback />} />
              <Route path="/auth/vscode" element={<VSCodeAuthCallback />} />
              <Route path="/survey" element={<SurveyView />} />
            </Route>
          </Routes>
        </main>
      </UserProvider>
    </QueryClientProvider>
  );
};

export default App;
