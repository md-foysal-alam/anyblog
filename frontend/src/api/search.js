import { request } from "./base.js";

export const searchApi = {
  search: (query, { signal, token } = {}) => {
    const params = new URLSearchParams({ q: query });
    return request(`/search?${params.toString()}`, { signal, token }).then((response) => {
      if (response?.success === false) {
        throw new Error(response.message || "Search failed.");
      }

      return response?.data ?? { users: [], posts: [] };
    });
  },
};
