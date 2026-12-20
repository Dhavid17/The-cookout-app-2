/** Neighborhood of an event: the one the host set, or the host's own area (first part, e.g. "West End"). */
import type { CookoutEvent, User } from '@/data/types';

export const areaName = (s?: string | null) => (s ?? '').split(',')[0].trim();
export const areaOf = (e: Pick<CookoutEvent, 'area'>, host?: Pick<User, 'area'> | null) => areaName(e.area) || areaName(host?.area);
export const sameArea = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
