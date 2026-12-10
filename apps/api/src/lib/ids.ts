import { randomUUID } from "node:crypto";

export type IdPrefix = "doc" | "seg" | "chk" | "ana" | "fnd" | "src";

/** Random, opaque, URL-safe identifier, e.g. `doc_3f2a…`. */
export const newId = (prefix: IdPrefix): string => `${prefix}_${randomUUID().replaceAll("-", "")}`;
