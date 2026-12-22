import type { QuestionInfo } from "./questions";

type Graph = ReadonlyMap<string, ReadonlySet<string>>;
const graphs = new WeakMap<readonly QuestionInfo[], Graph>();

/** A gives away B implies B and A cannot be played together in either order.
 * Cache only the sparse links. A draw must never have to unpack question texts. */
export function conflicts(questions: readonly QuestionInfo[]): Graph {
  const existing = graphs.get(questions);
  if (existing) return existing;
  const graph = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    const edges = graph.get(a) ?? new Set<string>();
    edges.add(b);
    graph.set(a, edges);
  };
  for (const q of questions) {
    if (!q.avoid_with) continue;
    for (const id of q.avoid_with) {
      link(q.id, id);
      link(id, q.id);
    }
  }
  graphs.set(questions, graph);
  return graph;
}

/** Carry the exclusions across selection tiers, votes and previous rounds. */
export function exclude(graph: Graph, blocked: Set<string>, id: string): void {
  blocked.add(id);
  graph.get(id)?.forEach(other => blocked.add(other));
}

export function compatible(graph: Graph, ids: readonly string[]): boolean {
  return !ids.some(id => {
    const others = graph.get(id);
    return others && ids.some(other => others.has(other));
  });
}

/** Only repair unpublished groups. Try a swap with an unrelated question of
 * the same kind to preserve the scope mix. Never publish an impossible set. */
export function separate(questions: readonly QuestionInfo[], groups: string[][]): string[][] {
  const graph = conflicts(questions);
  if (!graph.size) return groups;
  const scopes = new Map(questions.map(q => [q.id, q.scope]));
  for (const group of groups) {
    for (const [i, id] of group.entries()) {
      const others = graph.get(id);
      if (!others || !group.some(q => others.has(q))) continue;
      for (const sameScope of [true, false]) {
        const donor = groups.find(other => other !== group && !other.some(q => others.has(q))
          && other.some(q => !graph.has(q) && (!sameScope || scopes.get(q) === scopes.get(id))));
        if (!donor) continue;
        const j = donor.findIndex(q => !graph.has(q) && (!sameScope || scopes.get(q) === scopes.get(id)));
        group[i] = donor[j]!;
        donor[j] = id;
        break;
      }
    }
  }
  return groups.filter(group => compatible(graph, group));
}
