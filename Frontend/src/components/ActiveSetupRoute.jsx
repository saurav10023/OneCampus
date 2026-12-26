import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { errMsg, getCachedActiveSetup, hydrateActiveSetup, resolveActiveSetup } from "../api/endpoints";
import { subscribeCacheInvalidation } from "../lib/appCache";
import { Alert, Button } from "./Ui";
import PageLoader from "./PageLoader";
import NoSetupNavigator from "./NoSetupNavigator";

const REVALIDATE_MS = 15000;

const toState = (resolved) => ({
  loading: false,
  setup: resolved?.setup || null,
  noSetup: Boolean(resolved?.noSetup || !resolved?.setup),
  hasSetups: Boolean(resolved?.hasSetups),
  setupsCount: resolved?.setupsCount ?? (resolved?.hasSetups ? 1 : 0),
  archivedCount: resolved?.archivedCount ?? 0,
  activatableCount: resolved?.activatableCount ?? 0,
  error: "",
});

const ActiveSetupRoute = () => {
  const { user } = useAuth();
  const [state, setState] = useState(() => {
    const cached = getCachedActiveSetup();
    return cached
      ? toState(cached)
      : { loading: true, setup: null, noSetup: false, hasSetups: false, setupsCount: 0, archivedCount: 0, activatableCount: 0, error: "" };
  });

  const aliveRef = useRef(true);
  const setupRef = useRef(state.setup);
  const staleInvalidatedRef = useRef(false);

  useEffect(() => {
    setupRef.current = state.setup;
  }, [state.setup]);

  useEffect(() => {
    aliveRef.current = true;
    if (!setupRef.current) {
      hydrateActiveSetup().then((persisted) => {
        if (aliveRef.current && persisted?.setup && !setupRef.current && !staleInvalidatedRef.current) {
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
      staleInvalidatedRef.current = false;
      setState(toState(resolved));
      return resolved.setup;
    } catch (e) {
      if (!aliveRef.current) return null;
      if (setupRef.current && !staleInvalidatedRef.current) return setupRef.current;
      setupRef.current = null;
      setState({
        loading: false,
        setup: null,
        noSetup: false,
        hasSetups: false,
        setupsCount: 0,
        archivedCount: 0,
        activatableCount: 0,
        error: errMsg(e, "Could not load your setups"),
      });
      return null;
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeCacheInvalidation((prefix) => {
      if (prefix === "*" || prefix === "activeSetup") {
        staleInvalidatedRef.current = true;
        if (aliveRef.current) load({ force: true });
      }
    });
    const id = setTimeout(() => {
      load();
    }, 0);
    return () => {
      unsub();
      clearTimeout(id);
    };
  }, [load]);

  if (state.loading && !state.setup && !state.noSetup) {
    return <PageLoader message="Loading your active setup..." />;
  }

  if (state.noSetup) {
    return (
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-10">
        <NoSetupNavigator
          hasSetups={state.hasSetups}
          setupsCount={state.setupsCount}
          archivedCount={state.archivedCount}
          activatableCount={state.activatableCount}
          contextLabel="This page"
          showHomeLink
          onRefresh={() => {
            setState((s) => ({ ...s, loading: true, error: "" }));
            load({ force: true });
          }}
          refreshing={state.loading}
          user={user}
        />
      </div>
    );
  }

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

  return <Outlet key={state.setup._id} context={{ setup: state.setup, reload: () => load({ force: true }) }} />;
};

export default ActiveSetupRoute;
