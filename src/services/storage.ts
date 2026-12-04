import type { Database } from "@/types";

const STORAGE_KEY = "workshop-pro-database-v1";

export function loadDatabase(): Database | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Database;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.clients) ||
      !Array.isArray(parsed.orders) ||
      !parsed.settings
    ) {
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn("Não foi possível carregar os dados locais.", error);
    return null;
  }
}

export function saveDatabase(database: Database) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
    return true;
  } catch (error) {
    console.warn("Não foi possível persistir os dados locais.", error);
    return false;
  }
}

export function clearDatabase() {
  localStorage.removeItem(STORAGE_KEY);
}
