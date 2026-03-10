/**
 * Strings produced by this method are always equal if the `object`s were equal.
 * This is achieved by serializing the keys in deterministic order.
 */
export const jsonStringifyWithSortedKeys = (object: {
  [k: string | symbol | number]: unknown;
}) =>
  JSON.stringify(
    Object.fromEntries(Object.keys(object).sort().map(key => [key, object[key]])),
  );
