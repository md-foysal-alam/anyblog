import { request } from "./base.js";

export const findBloodApi = {
  // Signed-in user's own followers + following with blood groups.
  getConnections: (token, params = {}) => {
    const search = new URLSearchParams();
    if (params.scope) search.set("scope", params.scope);
    if (params.group) search.set("group", params.group);
    if (params.q) search.set("q", params.q);
    const query = search.toString();
    return request(`/findblood${query ? `?${query}` : ""}`, { token });
  },
};
