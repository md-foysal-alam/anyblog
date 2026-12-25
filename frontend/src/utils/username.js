export const RESERVED_USERNAME_MESSAGE = "We reject your name.";

const RESERVED_USERNAME_FRAGMENTS = ["aimoon", "maliha"];

export const isReservedUsername = (value) => {
  const compact = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return RESERVED_USERNAME_FRAGMENTS.some((fragment) =>
    compact.includes(fragment)
  );
};
