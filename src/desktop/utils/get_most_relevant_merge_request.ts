export function getMostRelevantMergeRequest(items?: RestMr[]): RestMr | undefined {
  if (!items || items.length === 0) {
    return undefined;
  }

  const sorted = [...items].sort((a, b) => {
    // `state` is being compared as a string, but the alphabetical order
    // also matches the priority.
    //
    // opened > merged > closed

    if (b.state > a.state) {
      return +1;
    }
    if (b.state < a.state) {
      return -1;
    }

    return b.iid - a.iid;
  });

  return sorted[0];
}
