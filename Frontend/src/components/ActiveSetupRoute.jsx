import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { errMsg, getCachedActiveSetup, hydrateActiveSetup, resolveActiveSetup } from "../api/endpoints";
import { Alert, Button } from "./Ui";
import PageLoader from "./PageLoader";

const REVALIDATE_MS = 15000;

const toState = (resolved) => ({
  loading: false,
  setup: resolved?.setup || null,
  redirect: resolved?.noSetup ? resolved.redirectTo : "",
  error: "",
});

const ActiveSetupRoute = () => {
  const [state, setState] = useState(() => {
    const cached = getCachedActiveSetup();
    return cached
      ? toState(cached)
      : { loading: true, setup: null, redirect: "", error: "" };
  });

  const aliveRef = useRef(true);
  const setupRef = useRef(state.setup);

  useEffect(() => {
    setupRef.current = state.setup;
  }, [state.setup]);

  useEffect(() => {
    aliveRef.current = true;
    if (!setupRef.current) {
      hydrateActiveSetup().then((persisted) => {
        if (aliveRef.current && persisted?.setup && !setupRef.current) {
          setState(toState(persisted));
        }
      });
    }
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async ({ force = false } = {}) => {
    const freshCached = !force ? getCachedActiveSetup(REVALIDATE_MS, { freshOnly: true }) : null;
    if (freshCached?.setup && setupRef.current?._id === freshCached.setup._id) {
      return freshCached.setup;
    }

    try {
      const resolved = await resolveActiveSetup();
      if (!aliveRef.current) return null;
      setState(toState(resolved));
      return resolved.setup;
    } catch (e) {
      if (!aliveRef.current) return null;
      if (setupRef.current) return setupRef.current;
      setState({
        loading: false,
        setup: null,
        redirect: "",
        error: errMsg(e, "Could not load your setups"),
      });
      return null;
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  if (state.loading && !state.setup && !state.redirect) {
    return <PageLoader message="Loading your active setup..." />;
  }
  if (state.redirect) return <Navigate to={state.redirect} replace />;

  if (state.error || !state.setup) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 space-y-4">
        <Alert type="error">{state.error || "No active setup."}</Alert>
        <Button
          onClick={() => {
            setState((s) => ({ ...s, loading: true, error: "" }));
            load({ force: true });
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return <Outlet context={{ setup: state.setup, reload: () => load({ force: true }) }} />;
};

export default ActiveSetupRoute;
