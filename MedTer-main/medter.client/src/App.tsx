import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import AmbientBackground from "./components/AmbientBackground";
import Layout from "./components/Layout";
import Register from "./pages/Register";
import Login from "./pages/Login";
import Home from "./pages/Home";
import About from "./pages/About";
import Chat from "./pages/Chat";
import Announcements from "./pages/Announcements";
import Dashboard from "./pages/Dashboard";
import CenterDetail from "./pages/CenterDetail";
import AdminDashboard from "./pages/AdminDashboard";
import Profile from "./pages/Profile";
import PublicProfile from "./pages/PublicProfile";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import { CHAT_ENABLED } from "./features";
import { parsePostId } from "./lib/postLink";
import { type ReactNode } from "react";

function Protected({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** Old feed URLs keep their query (search, mine, welcome) and land on `/` for signed-in users. */
function ToFeed() {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  const postId = parsePostId(params.get("a"));
  if (postId) {
    params.delete("a");
    const rest = params.toString();
    return <Navigate to={{ pathname: `/announcements/${postId}`, search: rest ? `?${rest}` : "", hash }} replace />;
  }
  return <Navigate to={{ pathname: "/", search, hash }} replace />;
}

/** Old share links used `/?a=12` or `/announcements?a=12`. Send them to the post permalink. */
function LegacyPostQuery({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  if (pathname === "/" || pathname === "/announcements") {
    const params = new URLSearchParams(search);
    const postId = parsePostId(params.get("a"));
    if (postId) {
      params.delete("a");
      const rest = params.toString();
      return <Navigate to={{ pathname: `/announcements/${postId}`, search: rest ? `?${rest}` : "", hash }} replace />;
    }
  }
  return <>{children}</>;
}

export default function App() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isGuest = !user;

  return (
    <>
      <AmbientBackground />
      <Routes>
        <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Header stays mounted; only the page outlet changes. */}
        <Route element={<Layout />}>
          <Route
            path="/"
            element={
              <LegacyPostQuery>
                {isAdmin ? <AdminDashboard /> : isGuest ? <Home /> : <Announcements />}
              </LegacyPostQuery>
            }
          />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/centers" element={<Dashboard />} />
          <Route path="/centers/:userId" element={<CenterDetail />} />
          <Route path="/profiles" element={<Navigate to="/" replace />} />
          <Route path="/profiles/:userId" element={<PublicProfile />} />
          <Route
            path="/chat"
            element={CHAT_ENABLED ? <Protected><Chat /></Protected> : <Navigate to="/" replace />}
          />
          <Route
            path="/announcements"
            element={
              <LegacyPostQuery>
                {isAdmin || isGuest ? <Announcements /> : <ToFeed />}
              </LegacyPostQuery>
            }
          />
          <Route path="/announcements/:id" element={<Announcements />} />
          <Route path="/dashboard" element={<ToFeed />} />
          <Route path="/my-announcements" element={<ToFeed />} />
          <Route path="/certificates" element={<Navigate to="/profile" replace />} />
          <Route path="/profile" element={<Protected><Profile /></Protected>} />
          <Route path="/subscriptions" element={<Navigate to="/" replace />} />
          <Route path="/pricing" element={<Navigate to="/" replace />} />
          <Route path="/admin" element={<Protected><AdminDashboard /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
}
