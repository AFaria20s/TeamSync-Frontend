import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() =>
    localStorage.getItem("teamsync_token"),
  );
  const [manager, setManager] = useState(null);
  const [team, setTeam] = useState(null);
  const [teamError, setTeamError] = useState(false);
  useEffect(() => {
    let active = true;
    const signOut = () => {
      setToken(null);
      setManager(null);
      setTeam(null);
      setTeamError(false);
    };
    window.addEventListener("teamsync:unauthorized", signOut);
    if (token) {
      api
        .manager()
        .then((currentManager) => {
          if (active) setManager(currentManager);
        })
        .catch(() => {});
      api
        .team()
        .then((currentTeam) => {
          if (!active) return;
          setTeam(currentTeam);
          setTeamError(false);
        })
        .catch((reason) => {
          if (!active) return;
          setTeamError(true);
          console.error("Failed to load team:", reason);
        });
    } else {
      setTeam(null);
      setTeamError(false);
    }
    return () => {
      active = false;
      window.removeEventListener("teamsync:unauthorized", signOut);
    };
  }, [token]);

  async function signIn(credentials) {
    const result = await api.login(credentials);
    localStorage.setItem("teamsync_token", result.token);
    setToken(result.token);
  }

  async function signUp(details) {
    return api.register(details);
  }

  function signOut() {
    localStorage.removeItem("teamsync_token");
    setToken(null);
    setManager(null);
    setTeam(null);
    setTeamError(false);
  }

  const value = useMemo(
    () => ({
      token,
      manager,
      team,
      teamError,
      updateManager: setManager,
      updateTeam: setTeam,
      signIn,
      signUp,
      signOut,
    }),
    [token, manager, team, teamError],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
