import { useCallback, useEffect, useMemo, useState } from "react";
import { userApi } from "../../../api/users.js";

const unwrapUsers = (response) => {
  const users = response?.data?.users;
  return Array.isArray(users) ? users : [];
};

// Merges the signed-in user's following and followers into one list, each
// entry tagged with how they relate to the viewer.
const mergeConnections = (following, followers) => {
  const byId = new Map();

  for (const user of following) {
    if (!user?.id) continue;
    byId.set(user.id, { ...user, isFollowing: true, isFollower: false });
  }

  for (const user of followers) {
    if (!user?.id) continue;
    const existing = byId.get(user.id);
    byId.set(
      user.id,
      existing
        ? { ...existing, isFollower: true }
        : { ...user, isFollowing: false, isFollower: true }
    );
  }

  return [...byId.values()];
};

export default function useFindBlood({ open, username, token }) {
  const requestKey = `${username ?? ""}:${token ?? ""}`;
  const [result, setResult] = useState({ key: "", people: [], error: "" });
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState("all");
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");

  const reload = useCallback(() => {
    setResult({ key: "", people: [], error: "" });
    setReloadKey((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!open || !username || !token) return undefined;
    let active = true;

    Promise.all([
      userApi.getFollowing(username, token).then(unwrapUsers),
      userApi.getFollowers(username, token).then(unwrapUsers),
    ])
      .then(([following, followers]) => {
        if (!active) return;
        setResult({
          key: requestKey,
          people: mergeConnections(following, followers),
          error: "",
        });
      })
      .catch((error) => {
        if (!active) return;
        setResult({
          key: requestKey,
          people: [],
          error: error?.message || "Couldn't load your followers and following.",
        });
      });

    return () => {
      active = false;
    };
  }, [open, username, token, requestKey, reloadKey]);

  const loading = open && Boolean(username && token) && result.key !== requestKey;
  const people = useMemo(
    () => (result.key === requestKey ? result.people : []),
    [result, requestKey]
  );

  const counts = useMemo(
    () => ({
      all: people.length,
      following: people.filter((person) => person.isFollowing).length,
      followers: people.filter((person) => person.isFollower).length,
      withBloodGroup: people.filter((person) => Boolean(person.bloodGroup)).length,
    }),
    [people]
  );

  const filteredPeople = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^@/, "");

    return people
      .filter((person) => {
        if (tab === "following" && !person.isFollowing) return false;
        if (tab === "followers" && !person.isFollower) return false;
        if (group && person.bloodGroup !== group) return false;
        if (!needle) return true;

        return (
          String(person.username ?? "").toLowerCase().includes(needle) ||
          String(person.displayName ?? "").toLowerCase().includes(needle)
        );
      })
      .sort(
        (first, second) =>
          Number(Boolean(second.bloodGroup)) - Number(Boolean(first.bloodGroup))
      );
  }, [people, tab, group, query]);

  return {
    people: filteredPeople,
    total: people.length,
    counts,
    loading,
    error: result.key === requestKey ? result.error : "",
    tab,
    setTab,
    group,
    setGroup,
    query,
    setQuery,
    reload,
  };
}
