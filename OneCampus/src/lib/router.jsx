import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { NavigationContext, StackActions, createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

const RouterStateContext = createContext({
  pathname: '/',
  search: '',
  state: null,
  params: {},
  navigate: () => {},
  setSearchParams: () => {},
  syncFromNav: () => {},
});

const OutletDataContext = createContext(undefined);

const TAB_ROUTES = {
  Home: '/',
  Dashboard: '/dashboard',
  Timetable: '/timetable',
  Attendance: '/attendance',
  Calendar: '/calendar',
  Setups: '/setups',
};

const STACK_PATHS = {
  Login: '/login',
  Register: '/register',
  Onboarding: '/onboarding/setup',
  Official: '/official',
  SharedSetups: '/shared',
  Profile: '/profile',
  CRStudio: '/cr-studio',
  AdminUsers: '/admin/users',
  Explore: '/explore',
  Support: '/support',
  Privacy: '/privacy',
};

const DYNAMIC_ROUTES = [
  { name: 'SetupDetail', base: '/setups', param: 'setupId' },
  { name: 'CRSchedule', base: '/cr-studio', param: 'scheduleId' },
  { name: 'SharedSetups', base: '/shared', param: 'codeOrId' },
];

/* A malformed "%" in a link must not crash the app. */
const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/* Accepts "/path?query#hash" or { pathname, search }. */
function parseTo(to) {
  const raw =
    typeof to === 'string'
      ? to
      : `${to?.pathname || '/'}${to?.search ? `?${String(to.search).replace(/^\?/, '')}` : ''}`;
  const [beforeHash] = raw.trim().split('#');
  const idx = beforeHash.indexOf('?');
  const path = idx === -1 ? beforeHash : beforeHash.slice(0, idx);
  const search = idx === -1 ? '' : beforeHash.slice(idx);
  const pathname = `/${path}`.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
  return { pathname, search };
}

export function resolveRouteTarget(to, options = {}) {
  const { pathname, search } = parseTo(to);
  const meta = { __pathname: pathname, __search: search, __state: options.state ?? null };

  const tab = Object.keys(TAB_ROUTES).find((name) => TAB_ROUTES[name] === pathname);
  if (tab) return { isTab: true, name: 'MainTabs', screen: tab, params: meta };

  const screen = Object.keys(STACK_PATHS).find((name) => STACK_PATHS[name] === pathname);
  if (screen) return { isTab: false, name: screen, params: meta };

  for (const { name, base, param } of DYNAMIC_ROUTES) {
    const rest = pathname.startsWith(`${base}/`) ? pathname.slice(base.length + 1) : '';
    if (rest && !rest.includes('/')) {
      return { isTab: false, name, params: { ...meta, [param]: safeDecode(rest) } };
    }
  }

  return { isTab: false, name: 'NotFound', params: meta };
}

function getDeepestRoute(state) {
  if (!state?.routes?.length) return null;
  const route = state.routes[state.index ?? state.routes.length - 1];
  if (!route) return null;
  return (route.state && getDeepestRoute(route.state)) || route;
}

function routeToPathname(route) {
  if (!route) return '/';
  // Tabs may not have mounted their own state yet.
  if (route.name === 'MainTabs') return TAB_ROUTES[route.params?.screen] || TAB_ROUTES.Home;
  if (TAB_ROUTES[route.name]) return TAB_ROUTES[route.name];
  if (STACK_PATHS[route.name]) return STACK_PATHS[route.name];
  const dynamic = DYNAMIC_ROUTES.find((r) => r.name === route.name);
  if (dynamic) {
    const id = route.params?.[dynamic.param];
    return id ? `${dynamic.base}/${encodeURIComponent(id)}` : dynamic.base;
  }
  return route.params?.__pathname || '/';
}

function parseSearchParams(search) {
  const raw = String(search || '');
  try {
    return new URLSearchParams(raw);
  } catch {
    const p = new URLSearchParams();
    raw
      .replace(/^\?/, '')
      .split('&')
      .filter(Boolean)
      .forEach((pair) => {
        const [rawK, ...rest] = pair.split('=');
        const rawV = rest.join('=');
        try {
          p.append(decodeURIComponent(rawK.replace(/\+/g, ' ')), decodeURIComponent(rawV.replace(/\+/g, ' ')));
        } catch {
          p.append(rawK, rawV);
        }
      });
    return p;
  }
}

function serializeSearchParams(next) {
  if (!next) return '';
  if (typeof next === 'string') return parseSearchParams(next).toString();
  if (typeof next.entries === 'function') {
    const p = new URLSearchParams();
    for (const [k, v] of next.entries()) p.append(String(k), String(v));
    return p.toString();
  }
  return new URLSearchParams(next).toString();
}

export function RouterSync({ children }) {
  const [loc, setLoc] = useState({ pathname: '/', search: '', state: null, params: {} });
  const pendingRef = useRef(null);
  const searchRef = useRef('');
  searchRef.current = loc.search;

  const navigate = useCallback((to, options = {}) => {
    if (to === undefined || to === null) return;
    // Remember the request if the container is not ready yet.
    if (!navigationRef.isReady()) {
      pendingRef.current = { to, options };
      return;
    }
    if (typeof to === 'number') {
      if (to < 0) {
        if (navigationRef.canGoBack()) navigationRef.goBack();
        else navigationRef.navigate('Home');
      }
      return;
    }

    const target = resolveRouteTarget(to, options);
    const params = target.isTab ? { screen: target.screen, params: target.params } : target.params;
    const rootState = navigationRef.getRootState();
    const routes = rootState?.routes || [];
    const topRouteName = routes[rootState?.index ?? routes.length - 1]?.name;

    // Returning to MainTabs from an overlay screen (e.g. Login/Register) pops cleanly back to the
    // existing MainTabs navigator instead of stacking or remounting a duplicate MainTabs instance.
    const hasMainTabs = target.name === 'MainTabs' && routes.some((r) => r.name === 'MainTabs');
    if (options.replace && !hasMainTabs) {
      navigationRef.dispatch(StackActions.replace(target.name, params));
    } else {
      navigationRef.navigate(target.name, params);
    }
  }, []);

  const syncFromNav = useCallback(() => {
    if (!navigationRef.isReady()) return;

    const pending = pendingRef.current;
    if (pending) {
      pendingRef.current = null;
      navigate(pending.to, pending.options);
    }

    const active = getDeepestRoute(navigationRef.getRootState());
    if (!active) return;
    setLoc({
      pathname: routeToPathname(active),
      search: active.params?.__search || '',
      state: active.params?.__state ?? null,
      params: active.params || {},
    });
  }, [navigate]);

  const setSearchParams = useCallback((nextInit, options = {}) => {
    if (!navigationRef.isReady()) return;
    const next =
      typeof nextInit === 'function' ? nextInit(parseSearchParams(searchRef.current)) : nextInit;
    const q = serializeSearchParams(next);
    const search = q ? `?${q}` : '';
    const extra = options.state !== undefined ? { __state: options.state } : {};

    searchRef.current = search;
    navigationRef.setParams({ __search: search, ...extra });
    setLoc((prev) => ({
      ...prev,
      search,
      state: options.state !== undefined ? options.state : prev.state,
      params: { ...prev.params, __search: search, ...extra },
    }));
  }, []);

  const value = useMemo(
    () => ({ ...loc, navigate, setSearchParams, syncFromNav }),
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
  return <OutletDataContext.Provider value={context}>{children || null}</OutletDataContext.Provider>;
}

export function useOutletContext() {
  return useContext(OutletDataContext);
}

export function useLocation() {
  const { pathname, search, state } = useContext(RouterStateContext);
  return { pathname, search, state };
}

export function useNavigate() {
  return useContext(RouterStateContext).navigate;
}

export function useParams() {
  return useContext(RouterStateContext).params || {};
}

export function useSearchParams() {
  const { search, setSearchParams } = useContext(RouterStateContext);
  const params = useMemo(() => parseSearchParams(search), [search]);
  return [params, setSearchParams];
}

export function Navigate({ to, replace = false, state = null }) {
  const navigate = useNavigate();
  const nav = useContext(NavigationContext);
  const { pathname } = useLocation();
  const lastKeyRef = useRef('');

  useEffect(() => {
    const focused = typeof nav?.isFocused === 'function' ? nav.isFocused() : true;
    if (!focused) {
      lastKeyRef.current = '';
      return;
    }
    const key = `${typeof to === 'string' ? to : JSON.stringify(to)}|${replace}|${pathname}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    navigate(to, { replace, state });
  }, [to, replace, state, navigate, nav, pathname]);

  return null;
}

export function Link({ to, state, replace, onPress, children, style, disabled, ...rest }) {
  const navigate = useNavigate();
  return (
    <Pressable
      onPress={(e) => {
        onPress?.(e);
        if (to && !e?.defaultPrevented) navigate(to, { replace, state });
      }}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="link"
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={(press) => [
        typeof style === 'function' ? style(press) : style,
        press.pressed && { opacity: 0.65 },
        disabled && { opacity: 0.5 },
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}