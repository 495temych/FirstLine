/** A desk for the ROI tests, at backend/roi.py's defaults. */
import type { Fixed, Inputs } from "./roi";

export const fixed: Fixed = {
  minutes: {
    closed: [35, 20],
    handover: [15, 4],
    failed_try: [-3, -8],
    approved: [5, 0],
  },
  failed_per_close: 0.5,
  review_minutes: 2,
  platform_chf_month: 500,
  teaching_hours_month: 8,
  upkeep_hours_week: 4,
  integration_chf: 30_000,
  integration_years: 3,
};

export const inputs: Inputs = {
  staff: 1200,
  tickets_per_person: 1.5,
  tech_chf_per_hour: 60,
  employee_chf_per_hour: 75,
  closed_share: 0.2,
  approved_share: 0.3,
};
