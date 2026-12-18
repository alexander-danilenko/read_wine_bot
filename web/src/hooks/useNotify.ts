import { createContext, use } from "react";

// Notify shows a short message at the bottom of the screen.
export const NotifyContext = createContext<(message: string) => void>(() => undefined);

// useNotify returns the function that shows a short message.
export function useNotify(): (message: string) => void {
  return use(NotifyContext);
}
