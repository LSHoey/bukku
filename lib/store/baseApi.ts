import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react";

/// base api that is setup for backend calls
export interface ApiError {
  message: string;
}

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: fakeBaseQuery<ApiError>(),
  tagTypes: ["Stock", "InventoryAdjustment"],
  endpoints: () => ({}),
});

export function toApiError(err: unknown): { error: ApiError } {
  return {
    error: { message: err instanceof Error ? err.message : "Request failed." },
  };
}
