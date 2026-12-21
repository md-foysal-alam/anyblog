import { useCallback, useEffect, useMemo, useState } from "react";
import { findBloodApi } from "../../../api/findBlood.js";

const unwrapPeople = (response) => {
  const people = response?.data?.people;
  return Array.isArray(people) ? people : [];
};

export default function useFindBlood({ open, token }) {
  const requestKey = token ?? "";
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
    if (!open || !token) return undefined;
    let active = true;

    findBloodApi
      .getConnections(token)
      .then(unwrapPeople)
      .then((people) => {
        if (!active) return;
        setResult({
          key: requestKey,
          people,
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
  }, [open, token, requestKey, reloadKey]);

  const loading = open && Boolean(token) && result.key !== requestKey;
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
