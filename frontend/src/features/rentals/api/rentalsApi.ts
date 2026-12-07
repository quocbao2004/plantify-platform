import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";

export interface CreateUserRentalOrderPayload {
  plant_detail_id: string;
  quantity: number;
  start_date: string;
  end_date: string;
  delivery_address: string;
  recipient_name: string;
  recipient_phone: string;
  notes?: string;
  contract_data?: Record<string, string | number>;
}

export interface UserRentalContractResult {
  id: string;
  contract_code: string;
  start_date: string;
  end_date: string;
  total_value: string | number;
  deposit_amount: string | number;
  status: string;
  terms_and_conditions: string;
}

export interface UserRentalOrderResult {
  id: string;
  order_code: string;
  start_date: string;
  end_date: string;
  total_rental_amount: string | number;
  deposit_amount: string | number;
  status: string;
  contract?: UserRentalContractResult | null;
}

export interface UserContractPreviewPayload {
  contract_code?: string;
  start_date?: string;
  end_date?: string;
  total_value?: number;
  deposit_amount?: number;
  contract_data?: Record<string, string | number>;
}

export interface UserContractPreviewResponse {
  template_id: string;
  template_name: string;
  header_text: string;
  footer_text: string;
  repeat_header_footer: boolean;
  rendered_html: string;
  deposit_percent: number;
}

export const rentalsApi = {
  createRentalOrder: async (
    payload: CreateUserRentalOrderPayload
  ): Promise<UserRentalOrderResult> => {
    const { data } = await httpClient.post<
      { data?: UserRentalOrderResult } | UserRentalOrderResult
    >(API_ENDPOINTS.RENTALS.ORDERS, payload);
    return data && "data" in data && data.data
      ? data.data
      : (data as UserRentalOrderResult);
  },

  renderContractPreview: async (
    payload: UserContractPreviewPayload
  ): Promise<UserContractPreviewResponse> => {
    const { data } = await httpClient.post<
      { data?: UserContractPreviewResponse } | UserContractPreviewResponse
    >(API_ENDPOINTS.RENTALS.CONTRACT_PREVIEW, payload);
    return data && "data" in data && data.data
      ? data.data
      : (data as UserContractPreviewResponse);
  },
};
