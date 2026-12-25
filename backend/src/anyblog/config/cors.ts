export function getAllowedOrigins(): string[] {
    return (process.env.CLIENT_URL || "http://localhost:5173")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean);
}

export function isAllowedOrigin(origin: string | undefined): boolean {
    if (!origin) return true;
    const normalized = origin.replace(/\/+$/, "");
    const allowedOrigins = getAllowedOrigins();
    return (
        allowedOrigins.includes("*") || allowedOrigins.includes(normalized)
    );
}
