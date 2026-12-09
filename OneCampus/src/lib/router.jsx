import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable } from 'react-native';
import {
  StackActions,
  createNavigationContainerRef,
} from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

const RouterStateContext = createContext({
  pathname: '/',
  search: '',
  state: null,
  params: {},
  navigate: () => {},
  setSearchParams: () => {},
});

const OutletDataContext = createContext(undefined);

const TAB_ROUTES = {
  Dashboard: '/dashboard',
  Timetable: '/timetable',
  Attendance: '/attendance',
  Calendar: '/calendar',
  Setups: '/setups',
};

const STACK_PATHS = {
  Home: '/',
  Login: '/login',
  Register: '/register',
  Onboarding: '/onboarding/setup',
  Official: '/official',
  Profile: '/profile',
  CRStudio: '/cr-studio',
  AdminUsers: '/admin/users',
  Support: '/support',
};

function parseTo(to) {
  if (typeof to !== 'string') return { pathname: '/', search: '' };
  const idx = to.indexOf('?');
  if (idx === -1) return { pathname: to || '/', search: '' };
  return { pathname: to.slice(0, idx) || '/', search: to.slice(idx) };
}

export function resolveRouteTarget(to, options = {}) {
  const { pathname, search } = parseTo(to);
  const clean = pathname.replace(/\/+$/, '') || '/';
  const meta = {
    __pathname: clean,
    __search: search,
    __state: options.state ?? null,
  };

  for (const [tabName, tabPath] of Object.entries(TAB_ROUTES)) {
    if (clean === tabPath) {
      return {
        isTab: true,
        name: 'MainTabs',
        screen: tabName,
        params: meta,
      };
    }
  }

  for (const [screenName, routePath] of Object.entries(STACK_PATHS)) {
    if (clean === routePath) {
      return {
        isTab: false,
        name: screenName,
        params: meta,
      };
    }
  }

  const setupMatch = clean.match(/^\/setups\/([^/]+)$/);
  if (setupMatch) {
    return {
      isTab: false,
      name: 'SetupDetail',
      params: { ...meta, setupId: decodeURIComponent(setupMatch[1]) },
    };
  }

  const crMatch = clean.match(/^\/cr-studio\/([^/]+)$/);
  if (crMatch) {
    return {
      isTab: false,
      name: 'CRSchedule',
      params: { ...meta, scheduleId: decodeURIComponent(crMatch[1]) },
    };
  }

  return {
    isTab: false,
    name: 'NotFound',
    params: meta,
  };
}

function getDeepestRoute(state) {
  if (!state || !Array.isArray(state.routes) || state.routes.length === 0) {
    return null;
  }
  const index = typeof state.index === 'number' ? state.index : state.routes.length - 1;
  const route = state.routes[index];
  if (route?.state) return getDeepestRoute(route.state);
  return route;
}

function routeToPathname(route) {
  if (!route) return '/';
  if (TAB_ROUTES[route.name]) return TAB_ROUTES[route.name];
  if (STACK_PATHS[route.name]) return STACK_PATHS[route.name];
  if (route.name === 'SetupDetail') {
    return `/setups/${route.params?.setupId || ''}`;
  }
  if (route.name === 'CRSchedule') {
    return `/cr-studio/${route.params?.scheduleId || ''}`;
  }
  return route.params?.__pathname || '/';
}

export function RouterSync({ children }) {
  const [loc, setLoc] = useState({
    pathname: '/',
    search: '',
    state: null,
    params: {},
  });

  const syncFromNav = useCallback(() => {
    if (!navigationRef.isReady()) return;
    const rootState = navigationRef.getRootState();
    const active = getDeepestRoute(rootState);
    if (!active) return;
    setLoc({
      pathname: routeToPathname(active),
      search: active.params?.__search || '',
      state: active.params?.__state ?? null,
      params: active.params || {},
    });
  }, []);

  const navigate = useCallback((to, options = {}) => {
    if (!navigationRef.isReady()) return;
    if (typeof to === 'number') {
      if (to < 0 && navigationRef.canGoBack()) {
        navigationRef.goBack();
      }
      return;
    }

    const target = resolveRouteTarget(to, options);
    if (options.replace) {
      if (target.isTab) {
        navigationRef.dispatch(
          StackActions.replace('MainTabs', {
            screen: target.screen,
            params: target.params,
          })
        );
      } else {
        navigationRef.dispatch(StackActions.replace(target.name, target.params));
      }
      return;
    }

    if (target.isTab) {
      navigationRef.navigate('MainTabs', {
        screen: target.screen,
        params: target.params,
      });
    } else {
      navigationRef.navigate(target.name, target.params);
    }
  }, []);

  const setSearchParams = useCallback(
    (nextInit, options = {}) => {
      if (!navigationRef.isReady()) return;
      const paramsObj = new URLSearchParams(
        typeof nextInit === 'function'
          ? nextInit(new URLSearchParams(loc.search))
          : nextInit
      );
      const q = paramsObj.toString();
      const search = q ? `?${q}` : '';
      navigationRef.setParams({
        __search: search,
        ...(options.state !== undefined ? { __state: options.state } : {}),
      });
      setLoc((prev) => ({
        ...prev,
        search,
        params: { ...prev.params, __search: search },
      }));
    },
    [loc.search]
  );

  const value = useMemo(
    () => ({
      ...loc,
      navigate,
      setSearchParams,
      syncFromNav,
    }),
    [loc, navigate, setSearchParams, syncFromNav]
  );

  return <RouterStateContext.Provider value={value}>{children}</RouterStateContext.Provider>;
}

export function useRouterBridge() {
  return useContext(RouterStateContext);
}

export function OutletDataProvider({ value, children }) {
  return <OutletDataContext.Provider value={value}>{children}</OutletDataContext.Provider>;
}

export function Outlet({ context, children }) {
  return (
    <OutletDataContext.Provider value={context}>
      {children || null}
    </OutletDataContext.Provider>
  );
}

export function useOutletContext() {
  return useContext(OutletDataContext);
}

export function useLocation() {
  const { pathname, search, state } = useContext(RouterStateContext);
  return { pathname, search, state };
}

export function useNavigate() {
  const { navigate } = useContext(RouterStateContext);
  return navigate;
}

export function useParams() {
  const { params } = useContext(RouterStateContext);
  return params || {};
}

export function useSearchParams() {
  const { search, setSearchParams } = useContext(RouterStateContext);
  const params = useMemo(() => new URLSearchParams(search || ''), [search]);
  return [params, setSearchParams];
}

export function Navigate({ to, replace = false, state = null }) {
  const navigate = useNavigate();
  const lastKeyRef = useRef('');
  useEffect(() => {
    const key = `${to}|${replace}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    navigate(to, { replace, state });
  }, [to, replace, state, navigate]);
  return null;
}

export function Link({ to, state, replace, onPress, children, style, ...rest }) {
  const navigate = useNavigate();
  return (
    <Pressable
      onPress={(e) => {
        onPress?.(e);
        if (to) navigate(to, { replace, state });
      }}
      style={style}
      accessibilityRole="link"
      {...rest}
    >
      {children}
    </Pressable>
  );
}
