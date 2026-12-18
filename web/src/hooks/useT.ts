import { use } from "react";
import { TextContext, type T } from "../i18n";

// useT returns the translator of the user's language.
export function useT(): T {
  return use(TextContext);
}
