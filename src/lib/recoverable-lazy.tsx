import { createElement, lazy, useSyncExternalStore, type ComponentType, type ComponentProps } from 'react';
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => version;
export function retryLazyModules() { version++; for (const listener of listeners) listener(); }
/** A rejected React.lazy is cached by React; a manual retry must create a new lazy instance. */
// The component may have required props; infer them from the loaded component, as React.lazy does.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function recoverableLazy<T extends ComponentType<any>>(loader: () => Promise<{ default: T }>): ComponentType<ComponentProps<T>> {
  // React discards hook memoization when an initial render suspends. Keep this
  // identity outside render so a resolved import can complete that first mount.
  let revision = version;
  let Module = lazy(loader);
  return function RecoverableModule(props: ComponentProps<T>) {
    const requested = useSyncExternalStore(subscribe, snapshot, snapshot);
    if (requested !== revision) {
      revision = requested;
      Module = lazy(loader);
    }
    return createElement(Module as ComponentType<ComponentProps<T>>, props);
  };
}
