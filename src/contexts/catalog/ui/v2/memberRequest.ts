import { portfolioApiBase } from "../hooks/usePortfolioFeed";
import type { MemberRequest } from "./useMemberData";
export const memberRequest: MemberRequest = async <T>(
  path: string,
  body?: object,
): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${portfolioApiBase}${path}`, {
      method: body ? "PATCH" : "GET",
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok)
      throw Object.assign(new Error("Member request failed"), {
        status: response.status,
      });
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
};
