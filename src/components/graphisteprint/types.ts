export type ColorMode = 'bw' | 'color';
export type PrintSides = 'single' | 'double';

export interface BranchAvailableOptions {
  formats?: string[];
  doc_types?: string[];
  color_modes?: string[];
  sides?: string[];
  paper_types?: string[];
  finishings?: string[];
}

export interface PublicBranchInfo {
  id: string;
  name: string;
  slug: string;
  address: string;
  phone: string;
  opening_hours: string;
  available_options: BranchAvailableOptions;
}

export interface PublicShopInfo {
  id: string;
  name: string;
  slug: string;
  phone: string;
  email: string;
  address: string;
  currency: string;
  default_language: string;
}

export interface PublicBranchConfig {
  branch: PublicBranchInfo;
  shop: PublicShopInfo;
  available_options: BranchAvailableOptions;
  accepted_formats: string[];
  max_file_size_mb: number;
}

export interface PrintOrderItemDraft {
  localId: string;
  document_type: string;
  format_name: string;
  custom_format: string;
  color_mode: ColorMode;
  sides: PrintSides;
  paper_type: string;
  finishing_options: string[];
  quantity: number;
  instructions: string;
}

export interface PrintOrderItemPayload {
  document_type: string;
  format_name: string;
  color_mode: ColorMode;
  sides: PrintSides;
  paper_type: string;
  finishing_options: string[];
  quantity: number;
}

export interface UploadedFileEntry {
  id: string;
  file: File;
}

export interface PublicOrderCreateResponse {
  id: string;
  reference: string;
  tracking_token: string;
  status: string;
  status_display: string;
  files_count: number;
  items_count: number;
}
