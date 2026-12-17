// Calls to api.arrazy.com from the /tools pages. The login is an HttpOnly cookie for
// api.arrazy.com, so it has to be sent on every call.
import { SITE } from "../config";

export const api = (path: string, init?: RequestInit) => fetch(SITE.api + path, { credentials: "include", ...init });

// GET /users/me. Admins (is_superuser) can use every tool and manage accounts.
export type Me = { id: string; email: string; is_active: boolean; is_superuser: boolean; tools: string[] };
