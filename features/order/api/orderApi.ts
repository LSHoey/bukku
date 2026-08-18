import { baseApi, toApiError } from "@/lib/store/baseApi";
import { orderService } from "../services";
import type { UpdateOrderInput } from "../types/Order";

// Every write path that can touch InventoryAdjustment/Stock is modeled as a
// mutation here so it invalidates the shared cache — fulfilling posts,
// deleting reverses a posted order, and editing a posted order's items
// reverses-and-reposts (see OrderService). A direct orderService.* call
// from a component would do the write but never tell the dashboard's
// cached Stock query it's gone stale.
export const orderApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    fulfillOrder: builder.mutation<null, { orderId: string; date: string }>({
      queryFn: async ({ orderId, date }) => {
        try {
          await orderService.fulfillOrder(orderId, { date });
          return { data: null };
        } catch (err) {
          return toApiError(err);
        }
      },
      invalidatesTags: ["Stock", "InventoryAdjustment"],
    }),

    deleteOrder: builder.mutation<null, { orderId: string }>({
      queryFn: async ({ orderId }) => {
        try {
          await orderService.deleteOrder(orderId);
          return { data: null };
        } catch (err) {
          return toApiError(err);
        }
      },
      invalidatesTags: ["Stock", "InventoryAdjustment"],
    }),

    updateOrder: builder.mutation<
      null,
      { orderId: string; input: UpdateOrderInput }
    >({
      queryFn: async ({ orderId, input }) => {
        try {
          await orderService.updateOrder(orderId, input);
          return { data: null };
        } catch (err) {
          return toApiError(err);
        }
      },
      invalidatesTags: ["Stock", "InventoryAdjustment"],
    }),
  }),
});

export const {
  useFulfillOrderMutation,
  useDeleteOrderMutation,
  useUpdateOrderMutation,
} = orderApi;
