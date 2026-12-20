import L from 'leaflet';

export const UNASSIGNED_RAYON = 'Belum Ditentukan';

export const RAYON_PALETTE = [
  '#2563eb', // blue-600
  '#059669', // emerald-600
  '#d97706', // amber-600
  '#9333ea', // purple-600
  '#e11d48', // rose-600
  '#0891b2', // cyan-600
  '#4f46e5', // indigo-600
  '#ea580c', // orange-600
  '#0d9488', // teal-600
  '#c026d3', // fuchsia-600
  '#65a30d', // lime-600
  '#dc2626', // red-600
];

export const UNASSIGNED_COLOR = '#64748b'; // slate-500

export function normalizeRayon(rayon?: string | null): string {
  const trimmed = rayon?.trim();
  return trimmed ? trimmed : UNASSIGNED_RAYON;
}

export function buildRayonColorMap(rayons: string[]): Record<string, string> {
  const uniqueAssigned = Array.from(
    new Set(rayons.filter((r) => r && r !== UNASSIGNED_RAYON))
  ).sort((a, b) => a.localeCompare(b));

  const map: Record<string, string> = {
    [UNASSIGNED_RAYON]: UNASSIGNED_COLOR,
  };

  uniqueAssigned.forEach((rayon, idx) => {
    map[rayon] = RAYON_PALETTE[idx % RAYON_PALETTE.length];
  });

  return map;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

/**
 * Computes the 2D Convex Hull using Andrew's Monotone Chain algorithm.
 * Returns hull vertices in counter-clockwise order.
 */
export function computeConvexHull(points: LatLngPoint[]): LatLngPoint[] {
  // Deduplicate nearly identical points
  const uniqueMap = new Map<string, LatLngPoint>();
  for (const p of points) {
    const key = `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
    if (!uniqueMap.has(key)) uniqueMap.set(key, p);
  }
  const pts = Array.from(uniqueMap.values());
  if (pts.length < 3) return pts;

  pts.sort((a, b) => (a.lng !== b.lng ? a.lng - b.lng : a.lat - b.lat));

  const cross = (o: LatLngPoint, a: LatLngPoint, b: LatLngPoint) =>
    (a.lng - o.lng) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lng - o.lng);

  const lower: LatLngPoint[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: LatLngPoint[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Expands a polygon slightly outward from its centroid so edge pins stay comfortably inside.
 */
export function expandPolygon(points: LatLngPoint[], paddingDegrees = 0.0012): LatLngPoint[] {
  if (points.length < 3) return points;
  const centroidLat = points.reduce((acc, p) => acc + p.lat, 0) / points.length;
  const centroidLng = points.reduce((acc, p) => acc + p.lng, 0) / points.length;

  return points.map((p) => {
    const dLat = p.lat - centroidLat;
    const dLng = p.lng - centroidLng;
    const len = Math.hypot(dLat, dLng);
    if (len < 1e-9) return p;
    return {
      lat: p.lat + (dLat / len) * paddingDegrees,
      lng: p.lng + (dLng / len) * paddingDegrees,
    };
  });
}

export interface MemberCluster {
  center: LatLngPoint;
  members: any[];
}

/**
 * Groups mapped members into zoom-aware screen-space clusters.
 * Disabled automatically at high zoom (>= 17) so individual pins are always clickable.
 */
export function clusterMembers(
  map: L.Map,
  members: any[],
  pixelRadius = 46
): MemberCluster[] {
  const zoom = map.getZoom();
  if (zoom >= 17 || members.length <= 1) {
    return members.map((m) => ({
      center: { lat: m.latitude, lng: m.longitude },
      members: [m],
    }));
  }

  const projected = members.map((member) => ({
    member,
    point: map.latLngToLayerPoint([member.latitude, member.longitude]),
  }));

  const visited = new Array<boolean>(projected.length).fill(false);
  const clusters: MemberCluster[] = [];
  const radiusSq = pixelRadius * pixelRadius;

  for (let i = 0; i < projected.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;

    const group = [projected[i].member];
    const seedPt = projected[i].point;

    for (let j = i + 1; j < projected.length; j++) {
      if (visited[j]) continue;
      const dx = projected[j].point.x - seedPt.x;
      const dy = projected[j].point.y - seedPt.y;
      if (dx * dx + dy * dy <= radiusSq) {
        visited[j] = true;
        group.push(projected[j].member);
      }
    }

    const avgLat = group.reduce((sum, m) => sum + m.latitude, 0) / group.length;
    const avgLng = group.reduce((sum, m) => sum + m.longitude, 0) / group.length;

    clusters.push({
      center: { lat: avgLat, lng: avgLng },
      members: group,
    });
  }

  return clusters;
}
