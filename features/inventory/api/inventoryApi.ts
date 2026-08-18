import { baseApi, toApiError } from "@/lib/store/baseApi";
import { inventoryAdjustmentRepository, stockRepository } from "../services";
import type { InventoryAdjustment, Stock } from "../types/Inventory";

// "Backend" endpoints for the inventory bounded context. queryFn plays the
// role a fetch() to a real API would: await the (simulated) network hop,
// then read from the store of record — Dexie — the same way a real handler
// would read from its database.
export const inventoryApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getStockOverview: builder.query<Stock[], void>({
      queryFn: async () => {
        try {
          return { data: await stockRepository.findAll() };
        } catch (err) {
          return toApiError(err);
        }
      },
      providesTags: ["Stock"],
    }),

    getAllAdjustments: builder.query<InventoryAdjustment[], void>({
      queryFn: async () => {
        try {
          return {
            data: await inventoryAdjustmentRepository.findAllAcrossProducts(),
          };
        } catch (err) {
          return toApiError(err);
        }
      },
      providesTags: ["InventoryAdjustment"],
    }),
  }),
});

export const { useGetStockOverviewQuery, useGetAllAdjustmentsQuery } =
  inventoryApi;
