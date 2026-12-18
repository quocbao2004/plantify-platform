export interface PlantReview {
  id: string;
  rating: number;
  comment: string;
  source: "PURCHASE" | "RENTAL";
  source_display: string;
  author: string;
  created_at: string;
  updated_at: string;
}

export interface PlantReviewPage {
  average: number | null;
  count: number;
  distribution: Record<string, number>;
  results: PlantReview[];
  my_review: PlantReview | null;
  can_review: boolean;
}

export interface AdminPlantReview extends PlantReview {
  plant: string;
  plant_name: string;
  customer_email: string;
  is_hidden: boolean;
}
