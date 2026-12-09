export interface Span {
  start: number;
  end: number;
}

/**
 * Side-by-side lanes for overlapping events. Returns, per input item, its lane index and how many lanes its
 * overlapping cluster needs (so width = 1 / lanes).
 */
export function layoutLanes(items: Span[]): { lane: number; lanes: number }[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a].start - items[b].start || items[b].end - items[a].end);
  const result: { lane: number; lanes: number }[] = items.map(() => ({ lane: 0, lanes: 1 }));
  let cluster: number[] = [];
  let clusterEnd = -Infinity;
  const laneEnds: number[] = [];

  const flush = () => {
    for (const i of cluster) result[i].lanes = laneEnds.length;
    cluster = [];
    laneEnds.length = 0;
    clusterEnd = -Infinity;
  };

  for (const i of order) {
    const it = items[i];
    if (it.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= it.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(it.end);
    } else laneEnds[lane] = it.end;
    result[i].lane = lane;
    cluster.push(i);
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  flush();
  return result;
}
