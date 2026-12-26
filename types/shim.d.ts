/** Minimal stand-ins so `tsc` can check the app without @types packages installed. */
declare module 'react' {
  export function useState<T = any>(v?: T | (() => T)): [T, (v: any) => void];
  export function useEffect(f: () => any, d?: any[]): void;
  export function useRef<T = any>(v?: T): { current: T };
  export function useCallback<T>(f: T, d: any[]): T;
  export function useContext<T>(c: any): T;
  export function createContext<T>(v: T): any;
  export function useSyncExternalStore<T>(s: any, g: () => T): T;
}
declare module 'react/jsx-runtime';
declare module 'react-dom/client';
declare module 'react-icons/lu';
declare namespace JSX { interface IntrinsicElements { [k: string]: any } interface IntrinsicAttributes { key?: any } interface Element {} interface ElementChildrenAttribute { children: {} } }
