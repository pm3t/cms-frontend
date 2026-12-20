export interface MinistryLike {
  id: string;
  name: string;
  parentId?: string | null;
  unitType?: string;
  sortOrder?: number;
}

export interface MinistryTreeOption<T extends MinistryLike = MinistryLike> {
  id: string;
  name: string;
  depth: number;
  label: string;
  item: T;
}

/**
 * Converts a flat list of ministries into a depth-first tree-ordered list
 * with visual tree indentation suitable for HTML <select> options:
 *
 *   Gembala Sidang
 *   ├── Bidang Musik & Pujian
 *   │   ├── Tim Worship
 *   │   └── Tim Multimedia
 *   └── Bidang Penggembalaan
 *
 * Optionally excludes a node and its entire subtree (e.g. when selecting a parent unit).
 */
export function flattenMinistryTree<T extends MinistryLike>(
  ministries: T[],
  excludeSubtreeOfId?: string
): MinistryTreeOption<T>[] {
  if (!Array.isArray(ministries) || ministries.length === 0) return [];

  const byId = new Map<string, T>();
  const childrenMap = new Map<string, T[]>();

  ministries.forEach((m) => {
    byId.set(m.id, m);
  });

  const roots: T[] = [];
  ministries.forEach((m) => {
    if (m.parentId && byId.has(m.parentId)) {
      const list = childrenMap.get(m.parentId) || [];
      list.push(m);
      childrenMap.set(m.parentId, list);
    } else {
      roots.push(m);
    }
  });

  const sortUnits = (list: T[]) =>
    list.sort((a, b) => {
      const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });

  sortUnits(roots);
  childrenMap.forEach((list) => sortUnits(list));

  const result: MinistryTreeOption<T>[] = [];
  const visited = new Set<string>();

  const walk = (nodes: T[], depth: number, ancestorHasMore: boolean[]) => {
    nodes.forEach((node, idx) => {
      if (visited.has(node.id)) return;
      if (excludeSubtreeOfId && node.id === excludeSubtreeOfId) return;
      visited.add(node.id);

      const isLast = idx === nodes.length - 1;
      let prefix = '';

      if (depth > 0) {
        // Non-breaking spaces (\u00A0) preserve alignment inside native <select> <option>
        for (let i = 0; i < depth - 1; i++) {
          prefix += ancestorHasMore[i] ? '│\u00A0\u00A0\u00A0' : '\u00A0\u00A0\u00A0\u00A0';
        }
        prefix += isLast ? '└─\u00A0' : '├─\u00A0';
      }

      result.push({
        id: node.id,
        name: node.name,
        depth,
        label: `${prefix}${node.name}`,
        item: node,
      });

      const kids = childrenMap.get(node.id) || [];
      if (kids.length > 0) {
        walk(kids, depth + 1, [...ancestorHasMore, !isLast]);
      }
    });
  };

  walk(roots, 0, []);
  return result;
}
